import { expect, it, vi } from 'vitest';
import { connectionFixture, dummy, workspaceId } from './connection-fixture';
import { officialConnection } from '../src/credentials/connection-controller';
import { DesktopBridgeError } from '../src/desktop/bridge';

it('binds through an exact target; explicit save creates a fresh id; disabling remember preserves the file', async () => {
  const h = connectionFixture(); const events: unknown[] = []; h.controller.onEvent(event => events.push(event));
  await h.controller.initialize(h.session.sessionId); await h.controller.bind(dummy, false);
  expect(h.controller.snapshot().ready).toBe(true); expect(h.bridge.saveConnection).not.toHaveBeenCalled(); expect(h.api.bindCredential).not.toHaveBeenCalled();
  await h.controller.remember(true); const id = h.controller.snapshot().preference.savedConnectionId!;
  expect(id).not.toBe('model'); expect(h.savedSecrets.get(id)).toBe(dummy);
  await h.controller.remember(false); expect(h.savedItems.has(id)).toBe(true); expect(h.controller.snapshot().preference.autoRestore).toBe(false); expect(h.controller.snapshot().ready).toBe(true);
  expect(JSON.stringify(events)).not.toContain(dummy); expect(JSON.stringify(h.controller.snapshot())).not.toContain(dummy);
});
it('restores exact metadata without probes and keeps old files when configuration changes', async () => {
  const h = connectionFixture(officialConnection(), [officialConnection()]); await h.controller.initialize(h.session.sessionId);
  expect(h.controller.snapshot()).toMatchObject({ ready: true, remembered: true, binding: { generation: 1 } });
  await h.controller.configure({ ...officialConnection(), endpoint: 'https://other.example' });
  expect(h.controller.snapshot()).toMatchObject({ ready: false, remembered: false }); expect(h.savedItems.has('model')).toBe(true); expect(h.bridge.removeConnection).not.toHaveBeenCalled();
  await h.controller.exportFile(); expect(h.bridge.exportConnection).not.toHaveBeenCalled();
  const mismatch = connectionFixture({ ...officialConnection(), model: 'changed' }, [officialConnection()]); await mismatch.controller.initialize(mismatch.session.sessionId);
  expect(mismatch.controller.snapshot().errorCode).toBe('CREDENTIAL_METADATA_MISMATCH'); expect(mismatch.bridge.restoreConnection).not.toHaveBeenCalled();
});
it('shows import metadata before confirmation and keeps references usable for remember/export', async () => {
  const h = connectionFixture(); await h.controller.initialize(h.session.sessionId); await h.controller.importFile();
  expect(h.bridge.confirmImport).not.toHaveBeenCalled(); expect(h.controller.snapshot().connection).toEqual(officialConnection());
  await h.controller.confirmImport(); expect(h.controller.snapshot()).toMatchObject({ connection: h.imported, ready: true });
  expect(h.bridge.saveConnection).not.toHaveBeenCalled(); await h.controller.remember(true); await h.controller.exportFile();
  expect(h.bridge.rememberImportedConnection).toHaveBeenCalledOnce(); expect(h.bridge.exportConnection).toHaveBeenCalledWith(expect.objectContaining({ token: expect.any(String) }));
  await h.controller.configure(officialConnection()); expect(h.references.size).toBe(0);
});
it('cancel is inert before confirmation; failures never echo keys and persistence failure retains authorization', async () => {
  const h = connectionFixture(); await h.controller.initialize(h.session.sessionId); await h.controller.importFile(); await h.controller.cancelImport();
  expect(h.pending.size).toBe(0); expect(h.bridge.confirmImport).not.toHaveBeenCalled();
  vi.mocked(h.bridge.importConnection).mockRejectedValueOnce(new DesktopBridgeError('IMPORT_SINGLE_CONNECTION_REQUIRED')); await h.controller.importFile(); expect(h.controller.snapshot().message).toContain('好几个连接');
  vi.mocked(h.bridge.saveConnection).mockRejectedValueOnce(new Error(dummy)); const result = await h.controller.bind(dummy, true);
  expect(result).toEqual({ ok: false, code: 'PERSISTENCE_FAILED' }); expect(h.controller.snapshot()).toMatchObject({ ready: true, remembered: false, phase: 'failed' });
  expect(JSON.stringify(h.controller.snapshot())).not.toContain(dummy);
});
it('duplicate clicks on one binding are suppressed while independent bindings proceed', async () => {
  const h = connectionFixture(); await h.controller.initialize(h.session.sessionId);
  await Promise.all([h.controller.bind(dummy, true), h.controller.bind(dummy, true)]); expect(h.bridge.saveConnection).toHaveBeenCalledOnce();
});
it('never adopts a same-origin generation not issued for this exact selection', async () => {
  const h = connectionFixture(); await h.controller.initialize(h.session.sessionId);
  h.bindings.set('model', { bindingId: 'model', state: 'bound', generation: 7, origin: 'https://api.deepseek.com', expiresAt: null });
  await h.controller.refreshBinding(); expect(h.controller.snapshot().ready).toBe(false);
  await h.controller.bind(dummy, false); expect(h.controller.snapshot().ready).toBe(true);
  const status = h.bindings.get('model')!; h.bindings.set('model', { ...status, generation: status.generation + 1 });
  await h.controller.refreshBinding(); expect(h.controller.snapshot().ready).toBe(false);
});
it.each(['configure', 'unbind', 'dispose'] as const)('late status cannot undo %s', async action => {
  const h = connectionFixture(); await h.controller.initialize(h.session.sessionId); await h.controller.bind(dummy, false);
  const binding = h.controller.snapshot().binding!; let resolve!: (value: typeof binding) => void;
  vi.spyOn(h.canvas, 'status').mockImplementationOnce(() => new Promise(done => { resolve = done; }));
  const pending = h.controller.refreshBinding();
  if (action === 'configure') await h.controller.configure({ ...officialConnection(), model: 'changed-model' }); else await h.controller[action]();
  resolve(binding); await pending; expect(h.controller.snapshot().ready).toBe(false);
});
it('registry isolates saved accounts, shared saved items, generations, unbind and explicit forget', async () => {
  const one = officialConnection('account-one'), two = officialConnection('account-two');
  const h = connectionFixture(one, [one, two]); await h.registry.activate({ workspaceId, sessionId: h.session.sessionId, documentKey: 'level-1' });
  const a = h.registry.get('A', one), b = h.registry.get('B', two), c = h.registry.get('C', one);
  expect(h.registry.get('A', two)).toBe(a);
  await Promise.all([a.initialize(h.session.sessionId), b.initialize(h.session.sessionId), c.initialize(h.session.sessionId)]);
  expect(h.secrets.get('A')).toBe(h.savedSecrets.get(one.id)); expect(h.secrets.get('B')).toBe(h.savedSecrets.get(two.id)); expect(h.secrets.get('C')).toBe(h.secrets.get('A'));
  await a.restore(); expect(a.snapshot().binding!.generation).not.toBe(b.snapshot().binding!.generation);
  await a.unbind(); expect(b.snapshot().ready).toBe(true); expect(c.snapshot().ready).toBe(true); expect(h.savedItems.size).toBe(2); expect(a.snapshot().preference.autoRestore).toBe(false);
  await c.forget(one.id); expect(c.snapshot().ready).toBe(true); expect(h.savedItems.has(two.id)).toBe(true); expect(a.snapshot().remembered).toBe(false); expect(c.snapshot().remembered).toBe(false); expect(b.snapshot().remembered).toBe(true);
  expect(h.registry.consumers(one.id)).toEqual(['A', 'C']);
});
it('A import cancellation leaves B reference usable; disposing releases all own temporary references', async () => {
  const h = connectionFixture(); await h.registry.activate({ workspaceId, sessionId: h.session.sessionId, documentKey: 'doc' });
  const a = h.registry.get('A', officialConnection()), b = h.registry.get('B', officialConnection());
  await Promise.all([a.initialize(h.session.sessionId), b.initialize(h.session.sessionId)]);
  await a.importFile(); await b.importFile(); await b.confirmImport(); await a.cancelImport();
  await b.remember(true); await b.exportFile(); expect(b.snapshot().ready).toBe(true); expect(h.references.size).toBe(1);
  await h.registry.dispose(); expect(h.references.size).toBe(0); expect(h.pending.size).toBe(0);
});
it('late restore, changed-back metadata and cross-document same-name binding cannot borrow authorization', async () => {
  const one = officialConnection('one'), two = officialConnection('two'), h = connectionFixture(one, [one, two]);
  await h.registry.activate({ workspaceId, sessionId: h.session.sessionId, documentKey: 'L1' }); const a = h.registry.get('model', one);
  await a.initialize(h.session.sessionId);
  let release!: () => void; const gate = new Promise<void>(done => { release = done; }); const restore = h.bridge.restoreConnection;
  h.bridge.restoreConnection = vi.fn(async (connection, target) => { await gate; return restore(connection, target); });
  const pending = a.restore(); await vi.waitFor(() => expect(h.bridge.restoreConnection).toHaveBeenCalledOnce());
  await a.configure(two); await a.configure(one); release(); expect((await pending).ok).toBe(false); expect(a.snapshot().ready).toBe(false);
  h.bridge.restoreConnection = restore;
  await h.registry.activate({ workspaceId, sessionId: h.session.sessionId, documentKey: 'L2' }); const b = h.registry.get('model', two);
  await b.initialize(h.session.sessionId); expect(h.secrets.get('model')).toBe(h.savedSecrets.get('two')); expect(a.snapshot().ready).toBe(false);
  await a.refreshBinding(); expect(a.snapshot().ready).toBe(false);
});
it('missing saved file and disabled auto-restore remain explicit after reactivation', async () => {
  const saved = officialConnection('saved'), h = connectionFixture(saved, [saved]);
  await h.registry.activate({ workspaceId, sessionId: h.session.sessionId, documentKey: 'doc' });
  const handle = h.registry.get('a', saved, { savedConnectionId: saved.id, autoRestore: false }); await handle.initialize(h.session.sessionId);
  expect(h.bridge.restoreConnection).not.toHaveBeenCalled(); h.savedItems.delete(saved.id);
  expect(await handle.restore()).toEqual({ ok: false, code: 'CONNECTION_MISSING' }); expect(handle.snapshot().ready).toBe(false);
});

it('a default choice that was never saved is cleared quietly; a remembered one that disappears is announced', async () => {
  const fresh = officialConnection('never-saved'), kept = officialConnection('kept'), h = connectionFixture(kept, [kept]);
  await h.registry.activate({ workspaceId, sessionId: h.session.sessionId, documentKey: 'doc' });
  const beginner = h.registry.get('a', fresh, { savedConnectionId: fresh.id, autoRestore: true }); await beginner.initialize(h.session.sessionId);
  await h.registry.list();
  expect(beginner.snapshot().preference).toEqual({ savedConnectionId: fresh.id, autoRestore: false }); expect(beginner.snapshot().message).not.toContain('已删掉');
  const remembered = h.registry.get('b', kept, { savedConnectionId: kept.id, autoRestore: true }); await remembered.initialize(h.session.sessionId); expect(remembered.snapshot().remembered).toBe(true);
  h.savedItems.delete(kept.id); await h.registry.list();
  expect(remembered.snapshot().message).toContain('已删掉保存的连接');
});
it('deleting and undoing the same binding id allocates a fresh selection version without recovering a secret', async () => {
  const h = connectionFixture(); await h.registry.activate({ workspaceId, sessionId: h.session.sessionId, documentKey: 'doc' });
  const first = h.registry.get('same', officialConnection(), { savedConnectionId: null, autoRestore: false });
  await first.initialize(h.session.sessionId); await first.bind(dummy, false); expect((await h.registry.remove('same')).ok).toBe(true);
  const restored = h.registry.get('same', officialConnection(), { savedConnectionId: null, autoRestore: false });
  await restored.initialize(h.session.sessionId); expect(restored.snapshot()).toMatchObject({ ready: false, errorCode: undefined });
  expect((await restored.bind(dummy, false)).ok).toBe(true);
});
it('late saved-list selection cannot overwrite a newer configuration', async () => {
  const a = officialConnection('A'), b = officialConnection('B'), h = connectionFixture(a, [a, b]); await h.controller.initialize(h.session.sessionId);
  let resolve!: (value: typeof a[]) => void; vi.mocked(h.bridge.listConnections).mockImplementationOnce(() => new Promise(done => { resolve = done; }));
  const pending = h.controller.selectSaved('B'); await h.controller.configure({ ...a, model: 'new-config' }); resolve([a, b]);
  expect((await pending).ok).toBe(false); expect(h.controller.snapshot().connection.model).toBe('new-config');
});

it('restoring a saved account clears a later manual key before explicit export/remember', async () => {
  const saved = officialConnection('saved'), h = connectionFixture(saved, [saved]); await h.controller.initialize(h.session.sessionId);
  await h.controller.bind('different-invalid-manual-secret', false); await h.controller.restore(); await h.controller.exportFile();
  expect(h.bridge.exportConnection).toHaveBeenLastCalledWith({ id: 'saved' }); expect(h.secrets.get('model')).toBe(h.savedSecrets.get('saved'));
});

it('re-enabling automatic restore of an existing saved account does not need or clone its secret', async () => {
  const saved = officialConnection('saved'), h = connectionFixture(saved, [saved]); await h.controller.initialize(h.session.sessionId);
  await h.controller.remember(false); expect(h.controller.snapshot().preference.autoRestore).toBe(false);
  await h.controller.remember(true); expect(h.controller.snapshot().preference.autoRestore).toBe(true);
  expect(h.savedItems.size).toBe(1); expect(h.bridge.saveConnection).not.toHaveBeenCalled();
});

it('closing a modal while the native picker is pending releases the late token without changing configuration', async () => {
  const h = connectionFixture(); await h.controller.initialize(h.session.sessionId); const original = h.bridge.importConnection;
  let release!: () => void; const gate = new Promise<void>(done => { release = done; });
  h.bridge.importConnection = vi.fn(async target => { await gate; return original(target); });
  const importing = h.controller.importFile(); await vi.waitFor(() => expect(h.bridge.importConnection).toHaveBeenCalledOnce());
  await h.controller.cancelImport(); release(); await importing;
  expect(h.controller.snapshot()).toMatchObject({ connection: officialConnection(), pendingImport: undefined, ready: false }); expect(h.pending.size).toBe(0);
});
it('cancel during native confirmation invalidates the old operation and releases its late reference', async () => {
  const h = connectionFixture(); await h.controller.initialize(h.session.sessionId); await h.controller.importFile(); const original = h.bridge.confirmImport;
  let release!: () => void; const gate = new Promise<void>(done => { release = done; });
  h.bridge.confirmImport = vi.fn(async (token, connection, target) => { const result = await original(token, connection, target); await gate; return result; });
  const confirming = h.controller.confirmImport(); await vi.waitFor(() => expect(h.bridge.confirmImport).toHaveBeenCalledOnce());
  await h.controller.cancelImport(); release(); await confirming;
  expect(h.controller.snapshot().ready).toBe(false); expect(h.references.size).toBe(0); expect(h.secrets.has('model')).toBe(false);
});
it('authorization failure retains the explicitly committed configuration with a retryable pending connection', async () => {
  const h = connectionFixture(); await h.controller.initialize(h.session.sessionId);
  const next = { ...officialConnection(), model: 'committed-new-model' }; expect((await h.controller.configure(next)).ok).toBe(true);
  vi.spyOn(h.canvas, 'bind').mockRejectedValueOnce(new Error(dummy)); expect((await h.controller.bind(dummy, false)).ok).toBe(false);
  expect(h.controller.snapshot()).toMatchObject({ connection: next, ready: false, phase: 'failed' }); expect(JSON.stringify(h.controller.snapshot())).not.toContain(dummy);
  expect((await h.controller.bind(dummy, false)).ok).toBe(true);
});
it('cancelling without an import is a true no-op, including during unrelated binding', async () => {
  const h = connectionFixture(); await h.controller.initialize(h.session.sessionId);
  let release!: () => void; const gate = new Promise<void>(done => { release = done; }); const bind = h.canvas.bind;
  vi.spyOn(h.canvas, 'bind').mockImplementationOnce(async (...args) => { await gate; return bind(...args); });
  const binding = h.controller.bind(dummy, false); await vi.waitFor(() => expect(h.canvas.bind).toHaveBeenCalledOnce());
  const snapshot = h.controller.snapshot(), calls = [...h.calls];
  expect(await h.controller.cancelImport()).toEqual({ ok: true }); expect(h.controller.snapshot()).toBe(snapshot); expect(h.calls).toEqual(calls);
  release(); expect((await binding).ok).toBe(true);
  const ready = h.controller.snapshot(); await h.controller.cancelImport(); expect(h.controller.snapshot()).toBe(ready);
});
it.each(['picker', 'pending', 'confirm-before-bind', 'confirm-after-bind'] as const)('cancels %s only on A and discards late tokens or authorizations', async stage => {
  const h = connectionFixture(); await h.registry.activate({ workspaceId, sessionId: h.session.sessionId, documentKey: 'cancel-isolation' });
  const a = h.registry.get('A', officialConnection()), b = h.registry.get('B', officialConnection());
  await Promise.all([a.initialize(h.session.sessionId), b.initialize(h.session.sessionId)]); await b.importFile(); await b.confirmImport();
  const beforeB = b.snapshot(), referenceB = [...h.references.keys()];
  let release!: () => void; const gate = new Promise<void>(done => { release = done; });
  let operation: Promise<unknown>;
  if (stage === 'picker') {
    const original = h.bridge.importConnection; h.bridge.importConnection = vi.fn(async target => { await gate; return original(target); });
    operation = a.importFile(); await vi.waitFor(() => expect(h.bridge.importConnection).toHaveBeenCalledOnce());
  } else {
    await a.importFile();
    if (stage === 'pending') operation = Promise.resolve();
    else {
      const original = h.bridge.confirmImport; h.bridge.confirmImport = vi.fn(async (token, connection, target) => { if (stage === 'confirm-before-bind') await gate; const value = await original(token, connection, target); if (stage === 'confirm-after-bind') await gate; return value; });
      operation = a.confirmImport(); await vi.waitFor(() => expect(h.bridge.confirmImport).toHaveBeenCalledOnce());
    }
  }
  await a.cancelImport(); const cancelled = a.snapshot(); release(); await operation;
  expect(a.snapshot()).toBe(cancelled); expect(a.snapshot().pendingImport).toBeUndefined(); expect(a.snapshot().ready).toBe(false);
  expect(h.pending.size).toBe(0); expect([...h.references.keys()]).toEqual(referenceB); expect(h.secrets.has('A')).toBe(false);
  expect(b.snapshot()).toBe(beforeB); await b.exportFile(); expect(b.snapshot().ready).toBe(true);
  const after = a.snapshot(), calls = [...h.calls]; await a.cancelImport(); expect(a.snapshot()).toBe(after); expect(h.calls).toEqual(calls);
});
it('a failed confirmation releases its token and leaves no phantom confirmation to cancel later', async () => {
  const h = connectionFixture(); await h.controller.initialize(h.session.sessionId); await h.controller.importFile();
  vi.mocked(h.bridge.confirmImport).mockRejectedValueOnce(new Error('fixture-confirm-failed'));
  expect((await h.controller.confirmImport()).ok).toBe(false); expect(h.pending.size).toBe(0);
  const state = h.controller.snapshot(), calls = [...h.calls]; await h.controller.cancelImport();
  expect(h.controller.snapshot()).toBe(state); expect(h.calls).toEqual(calls);
});
it('a settled saved-item remember cannot overwrite a newer configuration message in its next microtask', async () => {
  const saved = officialConnection('saved'), h = connectionFixture(saved, [saved]); await h.controller.initialize(h.session.sessionId);
  const remembering = h.controller.remember(true);
  const next = { ...saved, model: 'new-pending-model' };
  expect((await h.controller.configure(next)).ok).toBe(true);
  expect(await remembering).toEqual({ ok: false, code: 'CONNECTION_SCOPE' });
  expect(h.controller.snapshot()).toMatchObject({ connection: next, ready: false, phase: 'pending', preference: { savedConnectionId: null, autoRestore: false }, message: '设置改了，请重新填 key 再保存。' });
  expect(h.bridge.saveConnection).not.toHaveBeenCalled(); expect(h.bridge.rememberImportedConnection).not.toHaveBeenCalled();
});

it('a new level takes over the identical connection the previous level bound, without asking for the key again', async () => {
  const h = connectionFixture(); const sessionId = h.session.sessionId;
  await h.registry.activate({ workspaceId, sessionId, documentKey: 'level-1' });
  const first = h.registry.get('model', officialConnection()); await first.initialize(sessionId); await first.bind(dummy, false);
  expect(first.snapshot().ready).toBe(true); const generation = first.snapshot().binding!.generation;
  // Level two: the same component with the same settings is connected at once, with no bind call and no key.
  await h.registry.activate({ workspaceId, sessionId, documentKey: 'level-2' });
  const binds = h.calls.filter(path => path.endsWith('/connection-bind')).length;
  const second = h.registry.get('model', officialConnection()); await second.initialize(sessionId);
  expect(second.snapshot()).toMatchObject({ ready: true, phase: 'bound', message: '已沿用上一关的连接，可以直接运行。' });
  expect(second.snapshot().binding!.generation).toBe(generation); expect(h.calls.filter(path => path.endsWith('/connection-bind'))).toHaveLength(binds);
  expect(h.secrets.get('model')).toBe(dummy); expect(JSON.stringify(second.snapshot())).not.toContain(dummy);
  // Level three with changed settings: nothing is taken over and the old key is gone.
  await h.registry.activate({ workspaceId, sessionId, documentKey: 'level-3' });
  const third = h.registry.get('model', { ...officialConnection(), model: 'another-model' }); await third.initialize(sessionId);
  expect(third.snapshot().ready).toBe(false); expect(h.secrets.has('model')).toBe(false);
});
it('a rebuilt LLM Call in the next level gets a copy of the same fresh connection, never of another account', async () => {
  const h = connectionFixture(); const sessionId = h.session.sessionId;
  await h.registry.activate({ workspaceId, sessionId, documentKey: 'level-1' });
  const first = h.registry.get('model', officialConnection('model')); await first.initialize(sessionId); await first.bind(dummy, false);
  await h.registry.activate({ workspaceId, sessionId, documentKey: 'level-2' });
  const rebuilt = h.registry.get('rebuilt', officialConnection('rebuilt')); await rebuilt.initialize(sessionId);
  expect(rebuilt.snapshot()).toMatchObject({ ready: true, message: '已沿用上一关的连接，可以直接运行。' });
  expect(h.secrets.get('rebuilt')).toBe(dummy); expect(h.calls.filter(path => path.endsWith('/connection-bind'))).toHaveLength(1);
  const other = h.registry.get('other', { ...officialConnection('other'), id: 'saved-account-b' }); await other.initialize(sessionId);
  expect(other.snapshot().ready).toBe(false); expect(h.secrets.has('other')).toBe(false);
});