// 测试用：搭一个和页面里一样的演示后端。模型由回放脚本回答，网页读仓库里的课程网页库文件。
import 'fake-indexeddb/auto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createSessionDeliveryService } from '../../../packages/evaluation/src/session-delivery';
import { createReplayIntegrations, REPLAY_INSTANT } from '../../../packages/integrations/src/replay';
import type { ReplayPace, ReplayRequest } from '../../../packages/integrations/src/replay';
import { createHttpWebpageLibrary } from '../../../packages/integrations/src/webpage-library';
import type { CredentialBindingStatus } from '@agent-learning/contracts';
import { officialConnection } from '../src/credentials/connection-controller';
import { demoSecret } from '../src/demo/entry';
import { createLocalBackend } from '../src/local-backend/backend';
import { demoScript } from '../src/demo/script';

const libraryDirectory = join(process.cwd(), 'apps/web/public/webpage-library');
/** 课程网页库：从磁盘读页面随附的快照文件，不联网。 */
export const diskLibrary = () => createHttpWebpageLibrary('https://library.invalid/', async input => {
  try { return new Response(await readFile(join(libraryDirectory, new URL(input).pathname.slice(1)), 'utf8'), { status: 200 }); }
  catch { return new Response('', { status: 404 }); }
});
export const demoWorkspace = '7d0c0a1e-4b6f-4f0e-9a39-0d2a6c9d5b11';
/** pace 可以是函数：每次打电话时现取，测试里只把某一趟放慢（比如等帮手开始干活再点停止）。 */
export function demoBackend(options: { databaseName?: string; pace?: ReplayPace | (() => ReplayPace) } = {}) {
  const requests: ReplayRequest[] = [];
  const databaseName = options.databaseName ?? `demo-test-${crypto.randomUUID()}`;
  const backend = createLocalBackend({
    workspaceId: demoWorkspace,
    host: credentials => createReplayIntegrations(credentials, { script: request => { requests.push(structuredClone(request)); return demoScript(request); }, library: diskLibrary(), pace: options.pace ?? REPLAY_INSTANT }),
    everyLevelOpen: true,
    store: { databaseName, claim: async () => true },
    sessions: { submissionService: createSessionDeliveryService({ requiredOrigin: 'test' }) },
  });
  const transport = (input: string, init?: RequestInit) => backend.fetch(input, init);
  async function ok<T = any>(path: string, body?: unknown): Promise<T> { // eslint-disable-line @typescript-eslint/no-explicit-any
    const response = await transport(`/api/v1${path}`, body === undefined ? { method: 'GET' } : { method: 'POST', body: JSON.stringify(body) });
    const value = await response.json() as T;
    if (response.status !== 200) throw Error(`${path}: ${response.status} ${JSON.stringify(value)}`);
    return value;
  }
  /** 开一个会话，用占位 key 连上参考方案里的模型。 */
  async function connect() {
    const { sessionId } = await ok<{ sessionId: string }>('/sessions', { protocolVersion: (await ok('/health')).protocolVersion }), { workspaceId } = await ok<{ workspaceId: string }>('/canvas/workspace');
    const target = { ...await ok<object>('/canvas/connection-scope', { workspaceId, sessionId, documentKey: 'demo-test' }), bindingId: 'model', selectionVersion: 1 }, connection = officialConnection();
    await ok('/canvas/connection', { target, connection });
    return (await ok<{ binding: CredentialBindingStatus }>('/canvas/connection-bind', { target, connection, secret: demoSecret() })).binding;
  }
  return { backend, databaseName, transport, ok, connect, requests, close: () => backend.close() };
}
