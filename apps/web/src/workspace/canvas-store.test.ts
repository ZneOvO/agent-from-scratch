import 'fake-indexeddb/auto';
import { describe, it, expect, vi } from 'vitest';
import { CanvasWorkspaceStore, newCanvasLearningDraft } from './canvas-store';
import { officialConnection } from '../credentials/connection-controller';
import { planBudgetMigration } from './output-budget-migration';
describe('canvas workspace transaction barrier', () => {
  it('CAS refuses an older migration after another writer changes the same draft, without erasing the new input', async () => {
    const store = new CanvasWorkspaceStore(), other = new CanvasWorkspaceStore(), workspace = crypto.randomUUID();
    const original = newCanvasLearningDraft(officialConnection(), 'before');
    await store.save(workspace, 'connect-model', original);
    const changed = { ...original, currentInput: 'newer window' }; await other.save(workspace, 'connect-model', changed);
    const migrated = planBudgetMigration(original, `${workspace}/connect-model`, 'connect-model')!;
    await expect(store.save(workspace, 'connect-model', migrated, () => true, original)).rejects.toThrow('另一窗口');
    expect(await other.load(workspace, 'connect-model')).toEqual(changed);
    await store.save(workspace, 'connect-model', planBudgetMigration(changed, `${workspace}/connect-model`, 'connect-model')!, () => true, changed);
    expect((await store.load(workspace, 'connect-model'))!.currentInput).toBe('newer window');
  });
  it('CAS compares object contents regardless of schema property order', async () => {
    const store = new CanvasWorkspaceStore(), workspace = crypto.randomUUID(), value = newCanvasLearningDraft(officialConnection(), 'input');
    const { bindings, ...graph } = value.graph, { viewport, ...editorState } = value.editorState;
    const reordered = { ...value, graph: { bindings, ...graph }, editorState: { viewport, ...editorState } };
    await store.save(workspace, 'connect-model', reordered);
    await expect(store.save(workspace, 'connect-model', planBudgetMigration(reordered, `${workspace}/connect-model`, 'connect-model')!, () => true, reordered)).resolves.toBeUndefined();
  });
  it('preserves independent snapshots, layout and non-sensitive selected connection', async () => {
    const store = new CanvasWorkspaceStore(), workspace = crypto.randomUUID();
    const first = newCanvasLearningDraft({ ...officialConnection('imported-custom'), provider: 'custom', endpoint: 'https://explicit.example/v1' }, 'first');
    await store.save(workspace, 'a', first);
    const second = structuredClone(first); second.currentInput = 'second'; second.editorState.viewport.x = 123;
    await store.save(workspace, 'b', second); await store.flush();
    expect((await store.load(workspace, 'a'))?.currentInput).toBe('first');
    expect((await store.load(workspace, 'b'))?.editorState.viewport.x).toBe(123);
    expect((await store.load(workspace, 'a'))?.connection).toEqual(first.connection);
  });
  it('does not acknowledge A failure after B succeeds; only a full A save repairs it', async () => {
    const store = new CanvasWorkspaceStore(), workspace = crypto.randomUUID();
    const original = IDBObjectStore.prototype.put;
    const put = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function (this: IDBObjectStore, value, key) {
      if (key === `${workspace}/a`) throw new DOMException('fixture disk failure', 'QuotaExceededError');
      return original.call(this, value, key);
    });
    const draft = newCanvasLearningDraft(officialConnection(), 'unsaved');
    await expect(store.save(workspace, 'a', draft)).rejects.toThrow();
    await store.save(workspace, 'b', draft); await expect(store.flush()).rejects.toThrow('仍有草稿');
    put.mockRestore(); await store.save(workspace, 'a', draft); await expect(store.flush()).resolves.toBeUndefined();
  });
  it('主动放弃的那次保存只告诉叫它的人：草稿没被动过，后面的读、写和 flush 照常；真写不进去的照样拦着', async () => {
    const store = new CanvasWorkspaceStore(), workspace = crypto.randomUUID(), kept = newCanvasLearningDraft(officialConnection(), 'kept');
    await store.save(workspace, 'a', kept);
    const dropped = expect(store.save(workspace, 'a', { ...kept, currentInput: 'dropped' }, () => false)).rejects.toThrow('草稿或运行锁已变化，未保存旧配置。');
    // 紧跟着就 flush、就读：放弃的那次还在排队。
    const settled = Promise.all([expect(store.flush()).resolves.toBeUndefined(), store.load(workspace, 'a')]); await dropped; expect((await settled)[1]?.currentInput).toBe('kept');
    await store.save(workspace, 'a', { ...kept, currentInput: 'next' }); await expect(store.flush()).resolves.toBeUndefined(); expect((await store.load(workspace, 'a'))?.currentInput).toBe('next');
    // 先有一次真没写进去，再放弃一次：没存上的还是没存上。
    const put = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(() => { throw new DOMException('fixture disk failure', 'QuotaExceededError'); });
    await expect(store.save(workspace, 'a', kept)).rejects.toThrow(); put.mockRestore();
    await expect(store.save(workspace, 'a', kept, () => false)).rejects.toThrow('未保存旧配置'); await expect(store.flush()).rejects.toThrow('仍有草稿');
  });
  it('rejects credentials and runtime identity in all persisted source maps, not just the current selection', () => {
    const store = new CanvasWorkspaceStore(), value = newCanvasLearningDraft(officialConnection(), '');
    const selection = { connection: officialConnection(), preference: { savedConnectionId: null, autoRestore: false }, generation: 3 };
    expect(() => store.save('scope', 'level', { ...value, connectionHistoryByBinding: { model: [selection] } })).toThrow();
    expect(() => store.save('scope', 'level', { ...value, passedConnectionSelections: { hash: { model: selection } } })).toThrow();
    expect(() => store.save('scope', 'level', { ...value, runConnectionSelections: { run: { model: selection } } })).toThrow();
  });
});
