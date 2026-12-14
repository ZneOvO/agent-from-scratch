import { openDB } from 'idb';
import { parseCanvasDocument } from './state';
import type { CanvasDocument } from './state';
/** Serialized IndexedDB transactions, reusable by the host's awaited flush handshake. */
export function createCanvasDraftStore(namespace: string) {
  const db = openDB('agent-learning-canvas-v2', 1, { upgrade(database) { database.createObjectStore('drafts'); } });
  let pending: Promise<void> = Promise.resolve();
  let failure: unknown;
  return {
    async load() { const value = await (await db).get('drafts', namespace); return value === undefined ? undefined : parseCanvasDocument(value); },
    save(value: CanvasDocument) {
      const snapshot = parseCanvasDocument(value);
      pending = pending.catch(() => undefined).then(async () => { const tx = (await db).transaction('drafts', 'readwrite'); await tx.store.put(snapshot, namespace); await tx.done; failure = undefined; }).catch(error => { failure = error; throw error; });
      return pending;
    },
    async flush() { await pending; if (failure) throw failure; },
    async close() { await pending; (await db).close(); }
  };
}
