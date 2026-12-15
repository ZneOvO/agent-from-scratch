// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { afterEach, expect, it, vi } from 'vitest';
import { VERSIONS } from '@agent-learning/contracts';
import { createTestIntegrations } from '../../../packages/integrations/testing';
import { fixtureCanvas, fixtureDispatcher, fixtureEditor, FIXTURE_WORKSPACE } from '../../../tests/fixtures/canvas';
import { HttpApiClient } from '../src/api/client';
import { WorkspaceHttpIdentity } from '../src/api/workspace-identity';
import { installLocalBackend } from '../src/local-backend/install';
import type { InstalledLocalBackend } from '../src/local-backend/install';
import { SecretGuard } from '../src/workspace/privacy';
import { dummySecret, fixtureConnection, uniqueDatabase } from './local-backend-fixture';

let installed: InstalledLocalBackend | undefined;
afterEach(async () => { installed?.uninstall(); await installed?.backend.close(); installed = undefined; vi.unstubAllGlobals(); });

/** 页面原来的 fetch：记下所有真正"出网"的请求。 */
function network() {
  const seen: string[] = [];
  const fetcher = vi.fn(async (input: RequestInfo | URL) => { seen.push(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url); return new Response('from network'); });
  vi.stubGlobal('fetch', fetcher);
  return { seen, fetcher };
}
function install(behavior: Parameters<typeof fixtureDispatcher>[0] = {}) {
  const wire = fixtureDispatcher(behavior);
  installed = installLocalBackend({
    workspaceId: async () => FIXTURE_WORKSPACE,
    host: credentials => createTestIntegrations(credentials, { dns: async () => [{ address: '93.184.216.34', family: 4 }], dispatch: wire.dispatch }),
    store: { databaseName: uniqueDatabase(), claim: async () => true },
    bridge: { databaseName: uniqueDatabase() },
  });
  return installed;
}

it('answers same-origin /api/v1 requests inside the page and lets every other request through untouched', async () => {
  const net = network(), original = globalThis.fetch;
  const local = install();
  expect(globalThis.fetch).not.toBe(original);
  // 页面的接口客户端不用改：它照常发 /api/v1 的请求，回答来自页面里的本地后端。
  const api = new HttpApiClient(new SecretGuard(), globalThis.fetch, new WorkspaceHttpIdentity(), { read: () => undefined, write: () => undefined });
  const session = await api.createSession({ protocolVersion: VERSIONS.api });
  expect((await api.getCourse(VERSIONS.course)).course.levels).toHaveLength(5);
  expect(await (await fetch(new URL('/api/v1/health', location.href))).json()).toMatchObject({ status: 'ok' });
  expect(await (await fetch(new Request(new URL('/api/v1/canvas/workspace', location.href)))).json()).toMatchObject({ workspaceId: FIXTURE_WORKSPACE, origin: 'test' });
  expect((await fetch('/api/v1/not-a-route')).status).toBe(404);
  expect(net.seen).toEqual([]);
  // 其他地址原样放行：静态文件、课程网页库、模型接口，还有别的站点上碰巧同名的路径。
  for (const url of ['/webpage-library/index.json', '/api/v2/health', '/apiv1', 'https://api.deepseek.com/chat/completions', 'https://elsewhere.example/api/v1/health']) expect(await (await fetch(url)).text()).toBe('from network');
  expect(net.seen).toHaveLength(5);
  // 桌面桥接接口由浏览器版顶上，工作区和本地后端是同一个。
  expect(local.bridge.storage).toBe('browser');
  expect((await local.bridge.hello()).workspaceId).toBe(FIXTURE_WORKSPACE);
  expect(session.sessionId).toMatch(/^[0-9a-f-]{36}$/);
  // 卸掉以后恢复原样。
  local.uninstall();
  expect(globalThis.fetch).toBe(original);
  expect(await (await fetch('/api/v1/health')).text()).toBe('from network');
});

it('asks before the page closes only while a run is still going', async () => {
  network();
  let release!: () => void; const hold = new Promise<void>(resolve => { release = resolve; });
  const local = install({ hold });
  const leaving = () => { const event = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(event); return event.defaultPrevented; };
  const post = async (path: string, body: unknown) => { const response = await fetch(`/api/v1${path}`, { method: 'POST', body: JSON.stringify(body) }); expect(response.status, path).toBe(200); return response.json(); };
  expect(leaving()).toBe(false);
  const session = await post('/sessions', { protocolVersion: VERSIONS.api });
  const scope = await post('/canvas/connection-scope', { workspaceId: FIXTURE_WORKSPACE, sessionId: session.sessionId, documentKey: 'install-document' });
  const target = { ...scope, bindingId: 'model', selectionVersion: 1 };
  await post('/canvas/connection', { target, connection: fixtureConnection });
  const { binding } = await post('/canvas/connection-bind', { target, connection: fixtureConnection, secret: dummySecret });
  const graph = fixtureCanvas('connect-model');
  const started = await post('/runs', { canvasVersion: '2.0.0', workspaceId: FIXTURE_WORKSPACE, levelId: 'connect-model', graph, editorState: fixtureEditor, target: { kind: 'teaching', round: 1, currentInput: 'fixture question', history: [] }, maxModelCalls: 4, requestId: crypto.randomUUID(), bindingRefs: graph.bindings.map(item => ({ bindingId: item.bindingId, generation: item.kind === 'model' ? binding.generation : null })) });
  expect(local.backend.active()).toBe(true);
  expect(leaving()).toBe(true);
  release();
  await expect.poll(() => local.backend.active()).toBe(false);
  expect(leaving()).toBe(false);
  expect((await (await fetch(`/api/v1/runs/${started.handle.runId}`)).json()).status).toBe('completed');
  // 卸掉以后不再拦。
  local.uninstall();
  expect(leaving()).toBe(false);
});
