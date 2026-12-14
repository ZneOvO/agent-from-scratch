import 'fake-indexeddb/auto';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { CredentialFiles, CredentialSession } from '../src/credentials/files';
import type { AuthorizedFileHandle, CredentialFileAccess } from '../src/credentials/files';
import { IndexedWorkspace } from '../src/workspace/store';
import { HttpApiClient } from '../src/api/client';
import { SecretGuard } from '../src/workspace/privacy';
import type { CredentialFile } from '@agent-learning/contracts';
import { credentialFieldErrors, draftCredentialErrors } from '../src/credentials/validation';
import { fixtureDraft } from '../../../packages/contracts/fixtures';
it('validates each field independently before binding without echoing input', () => {
  expect(credentialFieldErrors(' \n', '\t', ' ', 'model').map(item => item.field)).toEqual(['服务地址', '模型名称', 'API key model']);
  for (const endpoint of ['http://example.com', 'https://u:fixture-secret@example.com', 'https://example.com?q=fixture-secret', 'https://example.com#fragment', 'https://example.com:8443', 'invalid']) {
    const errors = credentialFieldErrors(endpoint, 'model', 'fixture-key', 'model');
    expect(errors.map(item => item.field)).toEqual(['服务地址']); expect(JSON.stringify(errors)).not.toContain('fixture-secret');
  }
  expect(credentialFieldErrors('https://example.com:443/v1', 'model', 'fixture-key', 'model')).toEqual([]);
  const draft = structuredClone(fixtureDraft); const binding = draft.solution.bindings.find(item => item.kind === 'model')!;
  draft.editorState.fieldValues.endpoint = 'http://invalid.example';
  expect(draftCredentialErrors(draft, binding.bindingId, 'fixture-key')[0]?.field).toBe('服务地址');
});
const config: CredentialFile = { configVersion: '1.0.0', connections: [{ bindingId: 'model-main', endpoint: 'https://model.example.com/v1', model: 'fixture-model', options: {}, secret: 'fixture-key-only-for-tests' }] };
let store: IndexedWorkspace;
let guard: SecretGuard;
beforeEach(() => { guard = new SecretGuard(); store = new IndexedWorkspace(crypto.randomUUID(), guard); });
afterEach(async () => store.close());
function access(permission: PermissionState = 'granted') {
  const writer = { write: vi.fn(async (_data: string) => undefined), close: vi.fn(async () => undefined), abort: vi.fn(async () => undefined) };
  const handle: AuthorizedFileHandle = { queryPermission: vi.fn(async () => permission), requestPermission: vi.fn(async () => permission), getFile: vi.fn(async () => new File([JSON.stringify(config)], 'credentials.json')), createWritable: vi.fn(async () => writer) };
  const files: CredentialFileAccess = { supported: true, pickOpen: vi.fn(async () => handle), pickSave: vi.fn(async () => handle) };
  return { files, handle, writer };
}
it('has no automatic secret persistence; explicit import binds again with a new generation', async () => {
  const transport = vi.fn<typeof fetch>(async () => Response.json({ protocolVersion: '1.0.0', binding: { bindingId: 'model-main', state: 'bound', generation: 2, origin: 'https://model.example.com', expiresAt: null } }));
  const session = new CredentialSession(new HttpApiClient(guard, transport), guard);
  session.set('model-main', 'f'); session.set('model-main', config.connections[0]!.secret);
  expect(await (await store.db).getAll('credentialFileHandles')).toEqual([]); expect(transport).not.toHaveBeenCalled();
  const test = access(); const files = new CredentialFiles(test.files, store, guard);
  const result = await files.importConfig(new File([JSON.stringify(config)], 'credentials.json'));
  expect(result.status).toBe('read'); if (result.status !== 'read') return;
  await session.loadAndBind(result.config);
  expect(session.status('model-main')?.generation).toBe(2); expect(transport).toHaveBeenCalledOnce();
  expect(await (await store.db).getAll('credentialFileHandles')).toEqual([]);
  expect(() => guard.assertSafe({ text: 'field is fine after the initial f is replaced' })).not.toThrow();
});
it('explicit save writes a credential file and stores only the handle reference', async () => {
  const test = access(); const db = await store.db; const put = vi.spyOn(db, 'put').mockResolvedValue('current');
  const files = new CredentialFiles(test.files, store, guard); expect(test.writer.write).not.toHaveBeenCalled();
  expect((await files.saveConfig(config)).status).toBe('saved');
  expect(JSON.parse(test.writer.write.mock.calls[0]![0])).toEqual(config); expect(test.writer.close).toHaveBeenCalledOnce();
  expect(put.mock.calls[0]?.[0]).toBe('credentialFileHandles'); expect(put.mock.calls[0]?.[1]).toEqual({ id: 'current', handle: test.handle });
});
it('valid restored handles are read only on a click, invalid permissions require explicit reauthorization', async () => {
  const test = access('prompt'); const db = await store.db;
  vi.spyOn(db, 'get').mockResolvedValue({ id: 'current', handle: test.handle as unknown as FileSystemFileHandle }); vi.spyOn(db, 'put').mockResolvedValue('current');
  const files = new CredentialFiles(test.files, store, guard);
  expect(await files.restoreHandle()).toBe(true); expect(test.handle.getFile).not.toHaveBeenCalled();
  expect((await files.readConfig()).status).toBe('permission_required'); expect(test.handle.requestPermission).not.toHaveBeenCalled();
  vi.mocked(test.handle.requestPermission).mockResolvedValue('granted');
  expect((await files.readConfig({ authorize: true })).status).toBe('read'); expect(test.handle.requestPermission).toHaveBeenCalledOnce();
});
it('file deletion, cancel, denied permission, and invalid import preserve workspace content', async () => {
  const test = access(); const files = new CredentialFiles(test.files, store, guard);
  vi.mocked(test.handle.getFile).mockRejectedValue(new DOMException('file missing', 'NotFoundError'));
  expect((await files.readConfig()).status).toBe('file_missing');
  vi.mocked(test.files.pickOpen).mockRejectedValue(new DOMException('cancel', 'AbortError'));
  expect((await files.readConfig({ reselect: true })).status).toBe('cancelled');
  const denied = access('denied'); expect((await new CredentialFiles(denied.files, store, guard).saveConfig(config)).status).toBe('permission_required');
  expect((await files.importConfig(new File(['invalid fixture-key-only-for-tests'], 'bad.json'))).status).toBe('failed');
  expect(await (await store.db).getAll('drafts')).toEqual([]);
});
it('unsupported browsers get explicit credential import/export without any workspace export', async () => {
  const test = access(); test.files.supported = false; const files = new CredentialFiles(test.files, store, guard);
  expect((await files.readConfig()).status).toBe('unsupported'); expect((await files.saveConfig(config)).status).toBe('unsupported');
  expect(await files.exportConfig(config).text()).toContain(config.connections[0]!.secret);
  expect((await files.importConfig(new File([await files.exportConfig(config).text()], 'credentials.json'))).status).toBe('read');
  expect(await (await store.db).getAll('credentialFileHandles')).toEqual([]);
});
it.each(['set', 'forget', 'revoke'] as const)('rejects an old binding response after %s and emits only non-sensitive invalidations', async action => {
  let release: ((response: Response) => void) | undefined;
  const transport = vi.fn<typeof fetch>(async (input, _init) => {
    if (String(input).endsWith('/revoke')) return Response.json({ protocolVersion: '1.0.0', binding: { bindingId: 'model-main', state: 'revoked', generation: 3, origin: 'https://model.example.com', expiresAt: null } });
    return new Promise<Response>(resolve => { release = resolve; });
  });
  const session = new CredentialSession(new HttpApiClient(guard, transport), guard);
  const changed = vi.fn(); const unsubscribe = session.subscribe(changed);
  session.set('model-main', config.connections[0]!.secret);
  const pending = session.bind('model-main', config.connections[0]!.endpoint);
  if (action === 'set') session.set('model-main', 'replacement-key');
  else if (action === 'forget') session.forgetBindings();
  else await session.revoke('model-main');
  release!(Response.json({ protocolVersion: '1.0.0', binding: { bindingId: 'model-main', state: 'bound', generation: 2, origin: 'https://model.example.com', expiresAt: null } }));
  await pending;
  expect(session.status('model-main')?.state).not.toBe('bound');
  expect(changed.mock.calls.length).toBeGreaterThan(1);
  expect(changed.mock.calls.every(call => call.length === 0)).toBe(true);
  unsubscribe(); const calls = changed.mock.calls.length; session.forgetBindings(); expect(changed).toHaveBeenCalledTimes(calls);
});
