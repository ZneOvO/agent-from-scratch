import { createHash } from 'node:crypto';
import type { Browser, BrowserContext } from '@playwright/test';

type StoredState = Awaited<ReturnType<BrowserContext['storageState']>>;
type KeyPath = { keyPath?: string; keyPathArray?: string[] };
type State = Omit<StoredState, 'origins'> & { origins: { origin: string; localStorage: { name: string; value: string }[]; indexedDB?: { name: string; version: number; stores: (KeyPath & { name: string; autoIncrement: boolean; indexes: (KeyPath & { name: string; unique: boolean; multiEntry: boolean })[]; records: { value: unknown; key?: IDBValidKey }[] })[] }[] }[] };
/** Full storageState import in bounded protocol messages, without dropping any row. */
export async function restoreActualState(browser: Browser, state: State) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, storageState: { cookies: state.cookies, origins: state.origins.map(({ origin, localStorage }) => ({ origin, localStorage })) } });
  const checks: unknown[] = [];
  const page = await context.newPage();
  for (const origin of state.origins) {
    await page.route(origin.origin + '/**', route => route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Complete archive restoration</title>' }));
    await page.goto(origin.origin);
    for (const database of origin.indexedDB ?? []) {
      await page.evaluate(async db => {
        await new Promise<void>((resolve, reject) => { const request = indexedDB.open(db.name, db.version); request.onerror = () => reject(request.error); request.onupgradeneeded = () => { for (const spec of db.stores) { const store = request.result.createObjectStore(spec.name, { keyPath: spec.keyPathArray ?? spec.keyPath ?? null, autoIncrement: spec.autoIncrement }); for (const index of spec.indexes) store.createIndex(index.name, index.keyPathArray ?? index.keyPath!, { unique: index.unique, multiEntry: index.multiEntry }); } }; request.onsuccess = () => { request.result.close(); resolve(); }; });
      }, { ...database, stores: database.stores.map(store => ({ ...store, records: [] })) });
      for (const store of database.stores) {
        const hashes: string[] = [];
        for (const record of store.records) {
          const encoded = JSON.stringify(record), expected = createHash('sha256').update(JSON.stringify(record.value)).digest('hex');
          await page.evaluate(() => { Reflect.set(globalThis, '__archiveChunks', []); });
          for (let offset = 0; offset < encoded.length; offset += 262144) await page.evaluate(chunk => { (Reflect.get(globalThis, '__archiveChunks') as string[]).push(chunk); }, encoded.slice(offset, offset + 262144));
          const actual = await page.evaluate(async ({ dbName, storeName }) => {
            const row = JSON.parse((Reflect.get(globalThis, '__archiveChunks') as string[]).join('')) as { value: unknown; key?: IDBValidKey }; Reflect.deleteProperty(globalThis, '__archiveChunks');
            const db = await new Promise<IDBDatabase>((resolve, reject) => { const r = indexedDB.open(dbName); r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });
            const key = await new Promise<IDBValidKey>((resolve, reject) => { const tx = db.transaction(storeName, 'readwrite'), store = tx.objectStore(storeName), r = store.keyPath === null ? store.put(row.value, row.key) : store.put(row.value); let key: IDBValidKey; r.onsuccess = () => { key = r.result; }; tx.oncomplete = () => resolve(key); tx.onerror = () => reject(tx.error); });
            const value = await new Promise<unknown>((resolve, reject) => { const r = db.transaction(storeName).objectStore(storeName).get(key); r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); }); db.close();
            return [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(value))))].map(x => x.toString(16).padStart(2, '0')).join('');
          }, { dbName: database.name, storeName: store.name });
          if (actual !== expected) throw Error('Restored complete row digest mismatch: ' + store.name); hashes.push(actual);
        }
        const count = await page.evaluate(async ({ dbName, storeName }) => { const db = await new Promise<IDBDatabase>(resolve => { const r = indexedDB.open(dbName); r.onsuccess = () => resolve(r.result); }); const count = await new Promise<number>(resolve => { const r = db.transaction(storeName).objectStore(storeName).count(); r.onsuccess = () => resolve(r.result); }); db.close(); return count; }, { dbName: database.name, storeName: store.name });
        if (count !== store.records.length) throw Error('Restored store count differs');
        checks.push({ origin: origin.origin, database: database.name, store: store.name, count, everyRowHashMatched: true, orderedRowHashesSha256: createHash('sha256').update(JSON.stringify(hashes)).digest('hex') });
      }
    }
    const actualLocal = await page.evaluate(() => Object.fromEntries(Object.entries(localStorage)));
    for (const entry of origin.localStorage) if (actualLocal[entry.name] !== entry.value) throw Error('Restored localStorage differs');
    await page.unroute(origin.origin + '/**');
  }
  await page.close();
  const expectedStateSha256 = createHash('sha256').update(JSON.stringify(state)).digest('hex');
  const actualStateSha256 = createHash('sha256').update(JSON.stringify(await context.storageState({ indexedDB: true }))).digest('hex');
  if (actualStateSha256 !== expectedStateSha256) throw Error('Complete restored storageState differs from original backup.');
  return { context, checks, expectedStateSha256, actualStateSha256 };
}
