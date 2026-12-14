import { afterEach, expect, it, vi } from 'vitest';
import { CanvasConnectionController, canvasConnectionApi, officialConnection } from '../src/credentials/connection-controller';
import { createBrowserBridge, parseCredentialFile } from '../src/local-backend/browser-bridge';
import type { PickedFile } from '../src/local-backend/browser-bridge';
import { dummySecret as dummy, localBackendFixture, uniqueDatabase } from './local-backend-fixture';

const closers: (() => Promise<unknown> | unknown)[] = [];
afterEach(async () => { for (const close of closers.splice(0).reverse()) await close(); vi.unstubAllGlobals(); });
const file = (value: unknown): PickedFile => { const text = typeof value === 'string' ? value : JSON.stringify(value); return { size: new TextEncoder().encode(text).length, text: async () => text }; };
/** 一个"页面"：本地后端、浏览器桥接，和页面里的连接控制器。connections 相同就是同一个浏览器。 */
async function page(connections = uniqueDatabase(), options: { now?: () => number } = {}) {
  const h = await localBackendFixture(); closers.push(h.close);
  const picks: (PickedFile | null)[] = [], downloads: { name: string; text: string }[] = [];
  const bridge = createBrowserBridge({ backend: h.backend, databaseName: connections, pickFile: async () => picks.shift() ?? null, download: (name, text) => { downloads.push({ name, text }); }, ...options });
  closers.push(() => bridge.dispose());
  const canvas = canvasConnectionApi(h.transport);
  const target = async (version = 1) => ({ ...await h.ok('/canvas/connection-scope', { workspaceId: h.workspaceId, sessionId: h.session.sessionId, documentKey: 'bridge-test' }), bindingId: 'model', selectionVersion: version });
  return { h, bridge, picks, downloads, connections, canvas, target };
}
const code = (value: string) => expect.objectContaining({ code: value });

it('joins the page controller, the page-side backend and the browser bridge: a remembered connection restores without the key crossing page code', async () => {
  const p = await page();
  expect(p.bridge.storage).toBe('browser');
  expect(await p.bridge.hello()).toMatchObject({ version: 1, workspaceId: p.h.workspaceId, test: false });
  await p.bridge.saveConnection(officialConnection(), dummy);
  const controller = new CanvasConnectionController(p.h.api, p.canvas, p.bridge);
  await controller.initialize(p.h.session.sessionId);
  expect(controller.snapshot()).toMatchObject({ ready: true, binding: { bindingId: 'model', state: 'bound', generation: 1 } });
  expect(p.h.routes).toEqual(['/api/v1/sessions', '/api/v1/canvas/workspace', '/api/v1/canvas/connection-scope', '/api/v1/canvas/connection']);
  expect(p.h.counts()).toEqual({ model: 0, tool: 0 });
  expect(JSON.stringify(controller.snapshot())).not.toContain(dummy);
  await controller.configure({ ...officialConnection(), endpoint: 'https://changed.example/v1' });
  expect((await p.h.api.getSession()).credentials.find(item => item.bindingId === 'model')?.state).toBe('revoked');
  await controller.bind(dummy, false); expect(() => p.h.guard.assertSafe({ text: dummy })).toThrow(); expect(controller.snapshot().binding?.origin).toBe('https://changed.example');
  expect(p.h.counts()).toEqual({ model: 0, tool: 0 });
});

it('keeps the key in page memory by default and stores it in the browser only when "remember" is ticked', async () => {
  const first = await page();
  const typed = new CanvasConnectionController(first.h.api, first.canvas, first.bridge);
  await typed.initialize(first.h.session.sessionId);
  expect((await typed.bind(dummy, false)).ok).toBe(true);
  // 没勾"记住"：浏览器存储里什么都没有。
  expect(await first.bridge.listConnections()).toEqual([]);
  expect((await typed.remember(true)).ok).toBe(true);
  const saved = await first.bridge.listConnections();
  expect(saved).toHaveLength(1); expect(saved[0]!.id).toMatch(/^saved-[0-9a-f]{32}$/); expect(JSON.stringify(saved)).not.toContain(dummy);
  expect(typed.snapshot()).toMatchObject({ remembered: true, preference: { savedConnectionId: saved[0]!.id, autoRestore: true } });
  // "刷新页面"：新的会话、新的本地后端，同一个浏览器存储。不用再填 key 就能恢复。
  const second = await page(first.connections);
  const scope = await second.canvas.activate({ workspaceId: second.h.workspaceId, sessionId: second.h.session.sessionId, documentKey: 'restored-document' });
  const restored = new CanvasConnectionController(second.h.api, second.canvas, second.bridge, 'model', saved[0]!, { scope, preference: { savedConnectionId: saved[0]!.id, autoRestore: true } });
  await restored.initialize(second.h.session.sessionId);
  expect(restored.snapshot()).toMatchObject({ ready: true, remembered: true, binding: { state: 'bound' } });
  const request = second.h.request('connect-model', { kind: 'teaching', round: 1, currentInput: 'fixture question', history: [] });
  expect((await second.h.run({ ...request, bindingRefs: [{ bindingId: 'model', generation: restored.snapshot().binding!.generation }] })).status).toBe('completed');
  // 同一个编号不能存第二次，原来的 key 不会被盖掉。
  await expect(second.bridge.saveConnection(saved[0]!, 'another-dummy-value')).rejects.toBeDefined();
  // 保存的连接改过地址就不能再用原来的 key。
  await expect(second.bridge.restoreConnection({ ...saved[0]!, endpoint: 'https://elsewhere.example/v1' }, await second.target(9))).rejects.toMatchObject(code('DESKTOP_OPERATION_FAILED'));
  expect((await restored.forget()).ok).toBe(true);
  expect(await second.bridge.listConnections()).toEqual([]);
  await expect(second.bridge.restoreConnection(saved[0]!, await second.target(10))).rejects.toMatchObject(code('CONNECTION_MISSING'));
});

it('exports a credential file as a download and imports it back after the learner confirms the metadata', async () => {
  const p = await page();
  const controller = new CanvasConnectionController(p.h.api, p.canvas, p.bridge);
  await controller.initialize(p.h.session.sessionId); await controller.bind(dummy, false);
  expect((await controller.exportFile()).ok).toBe(true);
  expect(p.downloads).toHaveLength(1); expect(p.downloads[0]!.name).toBe('connection.json');
  expect(JSON.parse(p.downloads[0]!.text)).toEqual({ connection: officialConnection(), secret: dummy });
  expect(controller.snapshot().message).toContain('明文');
  // 另一个浏览器里导入这份文件。
  const other = await page(); other.picks.push(file(p.downloads[0]!.text));
  const importer = new CanvasConnectionController(other.h.api, other.canvas, other.bridge);
  await importer.initialize(other.h.session.sessionId);
  expect((await importer.importFile()).ok).toBe(true);
  // 先给学习者看元数据，这时还没有连接，也看不到 key。
  expect(importer.snapshot()).toMatchObject({ ready: false, pendingImport: { format: 'native', bindingId: null, connection: officialConnection() } });
  expect(JSON.stringify(importer.snapshot())).not.toContain(dummy);
  expect((await importer.confirmImport()).ok).toBe(true);
  expect(importer.snapshot()).toMatchObject({ ready: true, binding: { state: 'bound' } }); expect(JSON.stringify(importer.snapshot())).not.toContain(dummy);
  // 导入的连接可以记住，也可以再导出。
  expect((await importer.remember(true)).ok).toBe(true); expect(await other.bridge.listConnections()).toHaveLength(1);
  expect((await importer.exportFile()).ok).toBe(true); expect(JSON.parse(other.downloads.at(-1)!.text).secret).toBe(dummy);
  // 取消选文件：什么都不变。
  expect((await importer.importFile()).ok).toBe(true); expect(importer.snapshot().message).toContain('已取消文件选择');
});

it('reads both credential file formats and rejects everything else with the same error codes as the desktop app', async () => {
  const native = parseCredentialFile({ connection: officialConnection('saved-1'), secret: dummy });
  expect(native).toMatchObject({ format: 'native', bindingId: null, connection: { id: 'saved-1' }, secret: dummy });
  const item = { bindingId: 'model', endpoint: 'https://api.deepseek.com', model: 'deepseek-flash', options: { thinking: 'disabled', temperature: 0.2 }, secret: dummy };
  const v1 = parseCredentialFile({ configVersion: '1.0.0', connections: [item] });
  expect(v1).toMatchObject({ format: 'credential-v1', bindingId: 'model', connection: { provider: 'openai-compatible', endpoint: item.endpoint, model: item.model, options: item.options } });
  expect(v1.connection.id).toMatch(/^import-[0-9a-f]{32}$/);
  expect(() => parseCredentialFile({ configVersion: '2.0.0', connections: [item] })).toThrow(code('IMPORT_VERSION_UNSUPPORTED'));
  expect(() => parseCredentialFile({ configVersion: '1.0.0', connections: [item, item] })).toThrow(code('IMPORT_SINGLE_CONNECTION_REQUIRED'));
  const p = await page(), target = await p.target();
  const invalid: unknown[] = [
    '{not json', [], { connection: officialConnection() }, { connection: officialConnection(), secret: dummy, extra: 1 }, { connection: officialConnection(), secret: '' },
    { connection: { ...officialConnection(), endpoint: 'ftp://files.example/v1' }, secret: dummy }, { connection: { ...officialConnection(), endpoint: 'https://user:pw@api.example/v1' }, secret: dummy },
    { connection: { ...officialConnection(), options: { apiKey: 'x' } }, secret: dummy }, { connection: { ...officialConnection(), id: 'bad id' }, secret: dummy },
    { configVersion: '1.0.0', connections: [{ ...item, endpoint: 'http://api.deepseek.com' }] }, { configVersion: '1.0.0', connections: [{ ...item, endpoint: 'https://api.deepseek.com:8443' }] },
    { configVersion: '1.0.0', connections: [{ ...item, endpoint: 'https://api.deepseek.com/?a=1' }] }, { configVersion: '1.0.0', connections: [{ ...item, options: { temperature: 3 } }] },
    { configVersion: '1.0.0', connections: [{ ...item, options: { maxTokens: 5 } }] }, { configVersion: '1.0.0', connections: [{ ...item, bindingId: '-bad' }] }, { configVersion: '1.0.0', connections: 'none' },
  ];
  for (const value of invalid) { p.picks.push(file(value)); await expect(p.bridge.importConnection(target), JSON.stringify(value)).rejects.toMatchObject(code('IMPORT_FILE_INVALID')); }
  p.picks.push({ size: 65_537, text: async () => JSON.stringify({ connection: officialConnection(), secret: dummy }) });
  await expect(p.bridge.importConnection(target)).rejects.toMatchObject(code('IMPORT_FILE_INVALID'));
  p.picks.push(file({ configVersion: '1.0.0', connections: [] })); await expect(p.bridge.importConnection(target)).rejects.toMatchObject(code('IMPORT_SINGLE_CONNECTION_REQUIRED'));
  expect(await p.bridge.importConnection(target)).toEqual({ cancelled: true });
  // 别的工作区的目标不能用来导入。
  await expect(p.bridge.importConnection({ ...target, workspaceId: crypto.randomUUID() })).rejects.toMatchObject(code('CREDENTIAL_REFERENCE_INVALID'));
});

it('makes an import token single-use and short-lived, and ties it to the exact target and metadata the learner saw', async () => {
  let now = 1_000_000; const p = await page(undefined, { now: () => now });
  const content = { connection: officialConnection(), secret: dummy };
  const begin = async (version: number) => { const target = await p.target(version); await p.h.ok('/canvas/connection', { target, connection: officialConnection() }); p.picks.push(file(content)); const result = await p.bridge.importConnection(target); if ('cancelled' in result) throw Error('cancelled'); return { target, result }; };
  // 元数据被换过：拒绝，而且这个凭证作废。
  const a = await begin(1);
  await expect(p.bridge.confirmImport(a.result.importToken, { ...a.result.connection, model: 'another-model' }, a.target)).rejects.toMatchObject(code('CREDENTIAL_METADATA_MISMATCH'));
  await expect(p.bridge.confirmImport(a.result.importToken, a.result.connection, a.target)).rejects.toMatchObject(code('CREDENTIAL_REFERENCE_INVALID'));
  // 目标不是选文件时的那个：拒绝。
  const b = await begin(2);
  await expect(p.bridge.confirmImport(b.result.importToken, b.result.connection, { ...b.target, selectionVersion: 99 })).rejects.toMatchObject(code('CREDENTIAL_REFERENCE_INVALID'));
  // 五分钟没确认：过期。
  const c = await begin(3); now += 5 * 60_000 + 1;
  await expect(p.bridge.confirmImport(c.result.importToken, c.result.connection, c.target)).rejects.toMatchObject(code('CREDENTIAL_REFERENCE_INVALID'));
  // 取消后不能再确认。
  const d = await begin(4); await p.bridge.cancelImport(d.result.importToken);
  await expect(p.bridge.confirmImport(d.result.importToken, d.result.connection, d.target)).rejects.toMatchObject(code('CREDENTIAL_REFERENCE_INVALID'));
  // 正常确认：拿到一个只在内存里的引用，里面没有 key。
  const e = await begin(5), confirmed = await p.bridge.confirmImport(e.result.importToken, e.result.connection, e.target);
  expect(confirmed).toMatchObject({ restored: true, binding: { state: 'bound' }, credential: { connection: e.result.connection, target: e.target } }); expect(JSON.stringify(confirmed)).not.toContain(dummy);
  // 记住时只能换编号，其他元数据必须和导入的一致。
  await expect(p.bridge.rememberImportedConnection(confirmed.credential, { ...officialConnection('saved-x'), model: 'another-model' })).rejects.toMatchObject(code('CREDENTIAL_METADATA_MISMATCH'));
  await p.bridge.rememberImportedConnection(confirmed.credential, officialConnection('saved-x'));
  expect((await p.bridge.listConnections()).map(item => item.id)).toEqual(['saved-x']);
  // 引用半小时后失效；释放后立刻失效。
  await p.bridge.exportConnection(confirmed.credential); expect(p.downloads).toHaveLength(1);
  now += 30 * 60_000 + 1;
  await expect(p.bridge.exportConnection(confirmed.credential)).rejects.toMatchObject(code('CREDENTIAL_REFERENCE_INVALID'));
  await p.bridge.exportConnection('saved-x'); expect(JSON.parse(p.downloads.at(-1)!.text)).toEqual({ connection: officialConnection('saved-x'), secret: dummy });
});

it('opens only http(s) links in a new tab and writes the clipboard through the browser', async () => {
  const open = vi.fn(), writeText = vi.fn(async () => undefined);
  vi.stubGlobal('window', { open }); vi.stubGlobal('navigator', { clipboard: { writeText } });
  const p = await page();
  await p.bridge.openExternal('https://platform.deepseek.com/api_keys');
  expect(open).toHaveBeenCalledWith('https://platform.deepseek.com/api_keys', '_blank', 'noopener,noreferrer');
  for (const url of ['javascript:alert(1)', 'file:///etc/passwd', 'https://user:pw@example.com/', 'not a url']) await expect(p.bridge.openExternal(url)).rejects.toBeDefined();
  expect(open).toHaveBeenCalledTimes(1);
  await p.bridge.writeClipboard('copied text'); expect(writeText).toHaveBeenCalledWith('copied text');
});
