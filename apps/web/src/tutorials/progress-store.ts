import type { LevelTutorial } from './schema';
import { assertTutorialScope, initialTutorialProgress, tutorialScopeKey, validateTutorialProgress } from './progress';
import type { TutorialProgress, TutorialScope } from './progress';

export interface TutorialProgressBackend { read(key: string): Promise<unknown>; write(key: string, progress: TutorialProgress): Promise<void> }
export type TutorialPersistence = 'saved' | 'saving' | 'error';
export interface TutorialProgressSnapshot { progress: TutorialProgress; persistence: TutorialPersistence; message: string | null }
export interface TutorialFlushResult { ok: boolean; failures: { scope: TutorialScope; message: string }[] }
const saveError = '阅读记录未保存，下次可能需重读。当前会话可继续学习，请重试保存。';

export class IndexedDBTutorialBackend implements TutorialProgressBackend {
  private database: Promise<IDBDatabase> | undefined;
  constructor(private readonly name = 'agent-learning-tutorial-progress-v1') {}
  private open(): Promise<IDBDatabase> {
    if (this.database) return this.database;
    this.database = new Promise((resolve, reject) => {
      const request = indexedDB.open(this.name, 1);
      let rejected = false;
      request.onupgradeneeded = () => request.result.createObjectStore('progress');
      request.onsuccess = () => {
        if (rejected) { request.result.close(); return; }
        request.result.onversionchange = () => { request.result.close(); this.database = undefined; };
        resolve(request.result);
      };
      request.onerror = () => { rejected = true; reject(request.error); };
      request.onblocked = () => { rejected = true; reject(new Error('阅读数据库被其他窗口阻塞')); };
    });
    void this.database.catch(() => { this.database = undefined; });
    return this.database;
  }
  async read(key: string): Promise<unknown> {
    const database = await this.open();
    return new Promise((resolve, reject) => {
      const transaction = database.transaction('progress', 'readonly');
      const request = transaction.objectStore('progress').get(key);
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = transaction.onerror = () => reject(transaction.error ?? request.error);
    });
  }
  async write(key: string, progress: TutorialProgress): Promise<void> {
    const database = await this.open();
    return new Promise((resolve, reject) => {
      const transaction = database.transaction('progress', 'readwrite');
      transaction.objectStore('progress').put(progress, key);
      transaction.oncomplete = () => resolve();
      transaction.onabort = transaction.onerror = () => reject(transaction.error);
    });
  }
  async close(): Promise<void> { const database = this.database; this.database = undefined; (await database)?.close(); }
}
interface Entry { scope: TutorialScope; snapshot: TutorialProgressSnapshot; version: number; dirty: boolean; writing?: Promise<TutorialProgressSnapshot> }
/** A session-owned store. Keep one instance above workspaces; never recreate it on renderer polling. */
export class TutorialProgressStore {
  private entries = new Map<string, Entry>();
  private loads = new Map<string, Promise<TutorialProgressSnapshot>>();
  private listeners = new Map<string, Set<() => void>>();
  constructor(private readonly backend: TutorialProgressBackend = new IndexedDBTutorialBackend()) {}
  getSnapshot(scope: TutorialScope): TutorialProgressSnapshot | undefined { return this.entries.get(tutorialScopeKey(scope))?.snapshot; }
  subscribe(scope: TutorialScope, listener: () => void): () => void {
    const key = tutorialScopeKey(scope), listeners = this.listeners.get(key) ?? new Set();
    this.listeners.set(key, listeners); listeners.add(listener);
    return () => { listeners.delete(listener); if (!listeners.size) this.listeners.delete(key); };
  }
  private notify(key: string) { this.listeners.get(key)?.forEach(listener => listener()); }
  async load(scope: TutorialScope, tutorial: LevelTutorial): Promise<TutorialProgressSnapshot> {
    assertTutorialScope(scope, tutorial);
    const key = tutorialScopeKey(scope), cached = this.entries.get(key);
    if (cached) return cached.snapshot;
    const loading = this.loads.get(key); if (loading) return loading;
    const task = (async () => {
      let snapshot: TutorialProgressSnapshot;
      try {
        const value = await this.backend.read(key);
        snapshot = { progress: value === undefined ? initialTutorialProgress(tutorial) : validateTutorialProgress(tutorial, value), persistence: 'saved', message: null };
      } catch {
        snapshot = { progress: initialTutorialProgress(tutorial), persistence: 'error', message: '无法读取阅读记录。本次从入门开始；其他学习资料不受影响。可重试保存本次记录。' };
      }
      // A late read can never erase a newer session event.
      if (!this.entries.has(key)) this.entries.set(key, { scope: { ...scope }, snapshot, version: 0, dirty: snapshot.persistence === 'error' });
      this.notify(key); return this.entries.get(key)!.snapshot;
    })();
    this.loads.set(key, task);
    try { return await task; } finally { this.loads.delete(key); }
  }
  save(scope: TutorialScope, tutorial: LevelTutorial, candidate: TutorialProgress): Promise<TutorialProgressSnapshot> {
    assertTutorialScope(scope, tutorial);
    const progress = validateTutorialProgress(tutorial, candidate), key = tutorialScopeKey(scope);
    let entry = this.entries.get(key);
    if (!entry) { entry = { scope: { ...scope }, snapshot: { progress, persistence: 'saving', message: null }, version: 0, dirty: true }; this.entries.set(key, entry); }
    entry.snapshot = { progress, persistence: 'saving', message: null }; entry.version++; entry.dirty = true; this.notify(key);
    return this.write(key, entry);
  }
  private write(key: string, entry: Entry): Promise<TutorialProgressSnapshot> {
    if (entry.writing) return entry.writing;
    const task = (async () => {
      while (entry.dirty) {
        const version = entry.version, progress = structuredClone(entry.snapshot.progress);
        entry.snapshot = { ...entry.snapshot, persistence: 'saving', message: null }; this.notify(key);
        try { await this.backend.write(key, progress); }
        catch { entry.snapshot = { ...entry.snapshot, persistence: 'error', message: saveError }; this.notify(key); return entry.snapshot; }
        if (version === entry.version) {
          entry.dirty = false; entry.snapshot = { ...entry.snapshot, persistence: 'saved', message: null }; this.notify(key);
        }
      }
      return entry.snapshot;
    })();
    entry.writing = task;
    void task.finally(() => { delete entry.writing; });
    return task;
  }
  async retry(scope: TutorialScope): Promise<TutorialProgressSnapshot> {
    const key = tutorialScopeKey(scope), entry = this.entries.get(key);
    if (!entry) throw new Error('请先 load 阅读 scope');
    if (entry.writing) await entry.writing;
    return this.write(key, entry);
  }
  async flush(): Promise<TutorialFlushResult> {
    await Promise.all([...this.loads.values()]);
    const failures: TutorialFlushResult['failures'] = [];
    for (const [key, entry] of this.entries) {
      if (entry.writing) await entry.writing;
      const snapshot = await this.write(key, entry);
      if (snapshot.persistence !== 'saved') failures.push({ scope: entry.scope, message: snapshot.message ?? saveError });
    }
    return { ok: failures.length === 0, failures };
  }
}
