// 测试用：第五关走页面里的本地后端。页面这一侧用正式的 SessionController、会话存储和接口客户端，
// 模型和网页由下面的假线路回答，不出网。
import 'fake-indexeddb/auto';
import { VERSIONS } from '@agent-learning/contracts';
import type { CredentialBindingStatus, Message, SessionRunState, SolutionSpec } from '@agent-learning/contracts';
import { createSessionSubmissionService } from '../../../packages/evaluation/src/session-submission';
import { createTestIntegrations } from '../../../packages/integrations/testing';
import type { Dispatcher } from '../../../packages/integrations/testing';
import { sessionRoundReference } from '../../../packages/levels/src/session-control';
import { solvedBuildLoop } from '../../../tests/fixtures/level04/solved';
import { HttpSessionApiClient } from '../src/api/session-client';
import { createLocalBackend } from '../src/local-backend/backend';
import type { LocalBackendOptions } from '../src/local-backend/backend';
import { SessionController } from '../src/workspace/session-controller';
import type { StartConfiguration } from '../src/workspace/session-controller';
import type { SessionPresence } from '../src/workspace/session-presence';
import { IndexedSessionStore } from '../src/workspace/session-store';
import { IndexedWorkspace } from '../src/workspace/store';

export const sessionDummySecret = ['dummy', 'session', 'never-real'].join('-');
export type WireStep = { text?: string; urls?: string[]; finishReason?: 'stop' | 'length' };
export interface WireOptions { steps?: WireStep[]; beforeModel?: () => Promise<void>; beforeTool?: () => Promise<void> }
/** 假线路：按顺序回答模型请求，网页请求一律给同一页内容。刷新（换后端）以后接着原来的顺序答。 */
export function sessionWire(options: WireOptions = {}) {
  const requests: Message[][] = [], toolRequests: string[] = [], encoder = new TextEncoder();
  let index = 0;
  const dispatch: Dispatcher = async request => {
    request.onSent();
    if (request.method === 'POST') {
      requests.push(JSON.parse(request.body!).messages); await options.beforeModel?.();
      const step = options.steps?.[index] ?? { text: `answer-${index}` }; index++;
      const tool_calls = step.urls?.map((url, i) => ({ index: i, id: `request-${index}-${i}`, type: 'function', function: { name: 'read_webpage', arguments: JSON.stringify({ url }) } }));
      return { status: 200, headers: { 'content-type': 'text/event-stream' }, body: { async *[Symbol.asyncIterator]() { yield encoder.encode(`data: ${JSON.stringify({ choices: [{ index: 0, delta: tool_calls ? { tool_calls } : { content: step.text }, finish_reason: null }] })}\n\ndata: ${JSON.stringify({ choices: [{ index: 0, delta: {}, finish_reason: tool_calls ? 'tool_calls' : step.finishReason ?? 'stop' }] })}\n\ndata: [DONE]\n\n`); } }, close: async () => {} };
    }
    toolRequests.push(request.url.href); await options.beforeTool?.();
    return { status: 200, headers: { 'content-type': 'text/html' }, body: { async *[Symbol.asyncIterator]() { yield encoder.encode(`<html><head><title>Actual tutorial</title></head><body><article>${'<p>Python arithmetic and conditionals tutorial content.</p>'.repeat(50)}</article></body></html>`); } }, close: async () => {} };
  };
  return { requests, toolRequests, dispatch };
}
/** Web Locks 的替身：记着哪些页面还开着。页面关掉时调用 gone，等着它的页面就会被叫醒。 */
export function presenceDouble() {
  const open = new Set<string>(), waiters = new Map<string, (() => void)[]>();
  const presence: SessionPresence = {
    announce(ownerId) { open.add(ownerId); },
    async alive(ownerId) { return open.has(ownerId); },
    whenGone(ownerId) { return open.has(ownerId) ? new Promise<void>(resolve => { waiters.set(ownerId, [...(waiters.get(ownerId) ?? []), resolve]); }) : Promise.resolve(); },
  };
  return { presence, gone(ownerId: string) { open.delete(ownerId); for (const wake of waiters.get(ownerId) ?? []) wake(); waiters.delete(ownerId); } };
}
export const sessionBrowser = () => ({ workspaceDatabase: crypto.randomUUID(), backendDatabase: `local-backend-session-${crypto.randomUUID()}`, workspaceId: crypto.randomUUID(), tabs: presenceDouble() });
export const tick = () => new Promise<void>(resolve => setTimeout(resolve, 2));
export async function until<T>(read: () => Promise<T> | T, predicate: (value: T) => boolean): Promise<T> {
  for (let n = 0; n < 2000; n++) { const value = await read(); if (predicate(value)) return value; await tick(); }
  throw Error('session fixture wait timed out');
}
export const sessionSolution = (round: 1 | 2 | 3 | 4 | 5 = 5): SolutionSpec => {
  const solution = sessionRoundReference(solvedBuildLoop(3), round);
  for (const node of solution.agents[0]!.flow.nodes) if (node.kind === 'llm.call') node.config.maxOutputTokens = 4096;
  return solution;
};
export interface SessionPageOptions {
  wire: ReturnType<typeof sessionWire>;
  /** 同一个浏览器：页面存储和后端存储的名字。刷新以后还用同一组名字。 */
  browser?: ReturnType<typeof sessionBrowser>;
  solution?: SolutionSpec; ownerId?: string; backend?: Partial<LocalBackendOptions>;
  /** 交付检查认哪种来源。测试宿主写的是 test，所以默认认 test；想看正式规则就传 real。 */
  requiredOrigin?: 'real' | 'test';
}
/** 一个"页面"：一份本地后端加一个控制器。再调用一次、传同一个 browser，就是刷新后的新页面。 */
export async function sessionPage(options: SessionPageOptions) {
  const browser = options.browser ?? sessionBrowser();
  const { workspaceId } = browser;
  const backend = createLocalBackend({
    workspaceId,
    host: credentials => createTestIntegrations(credentials, { dns: async () => [{ address: '93.184.216.34', family: 4 }], dispatch: options.wire.dispatch }),
    store: { databaseName: browser.backendDatabase, claim: async () => true },
    sessions: { submissionService: createSessionSubmissionService({ requiredOrigin: options.requiredOrigin ?? 'test' }) },
    ...options.backend,
  });
  const calls: { url: string; method: string; status: number }[] = [];
  const transport: typeof fetch = async (input, init) => { const response = await backend.fetch(input, init); calls.push({ url: String(input), method: init?.method ?? 'GET', status: response.status }); return response; };
  async function ok<T = any>(path: string, body?: unknown): Promise<T> { // eslint-disable-line @typescript-eslint/no-explicit-any
    const response = await transport(`/api/v1${path}`, body === undefined ? { method: 'GET' } : { method: 'POST', body: JSON.stringify(body) });
    if (response.status !== 200) throw Error(`${path}: ${response.status} ${await response.text()}`);
    return await response.json() as T;
  }
  const session = await ok<{ sessionId: string }>('/sessions', { protocolVersion: VERSIONS.api });
  const solution = options.solution ?? sessionSolution();
  const model = solution.bindings.find(binding => binding.kind === 'model')!;
  if (model.kind !== 'model') throw Error('fixture binding');
  /** 像页面那样走"选连接 → 填 key"两步，把模型连接授权好。 */
  async function connect(): Promise<CredentialBindingStatus> {
    const scope = await ok('/canvas/connection-scope', { workspaceId, sessionId: session.sessionId, documentKey: 'session-fixture' });
    const target = { ...scope, bindingId: model.bindingId, selectionVersion: 1 };
    const connection = { id: 'model', provider: 'deepseek', endpoint: model.endpoint, model: model.model, options: { ...model.options } };
    await ok('/canvas/connection', { target, connection });
    return (await ok<{ binding: CredentialBindingStatus }>('/canvas/connection-bind', { target, connection, secret: sessionDummySecret })).binding;
  }
  const binding = await connect();
  const bindingRefs = solution.bindings.map(item => ({ bindingId: item.bindingId, generation: item.kind === 'model' ? binding.generation : 0 }));
  const workspace = new IndexedWorkspace(browser.workspaceDatabase);
  await (await workspace.db).put('workspaceIdentity', { key: 'primary', workspaceId });
  const store = new IndexedSessionStore(workspace), api = new HttpSessionApiClient(workspace.secrets, transport);
  const controller = await SessionController.open(store, api, 'session-control', options.ownerId, { presence: browser.tabs.presence });
  /** 走一遍预检接口，拿到启动要用的配置。 */
  async function configure(topic: 'arithmetic' | 'conditionals' = 'arithmetic', value = solution): Promise<StartConfiguration> {
    const response = await api.compileSession({ schemaVersion: '1.0.0', workspaceId, levelId: 'session-control', levelVersion: '1.0.0', solution: value, bindingRefs, maxModelCalls: 6, topic, currentInput: 'initial' });
    if (!response.result.ok || !response.configurationFingerprint) throw Error(JSON.stringify(response.result));
    return { levelId: 'session-control', levelVersion: '1.0.0', bindingRefs, solution: value, maxModelCalls: 6, configurationFingerprint: response.configurationFingerprint };
  }
  const run = (): SessionRunState | null => controller.getSnapshot().run;
  /** 像页面的轮询那样反复同步，直到条件满足。 */
  const settle = (predicate: (state: ReturnType<typeof controller.getSnapshot>) => boolean = state => state.canStart) => until(async () => { await controller.synchronize(); return controller.getSnapshot(); }, predicate);
  /** 提交一个任务并启动，等这次运行（连同自动续跑）全部结束。返回第一段运行的 ID。 */
  async function runTask(configuration: StartConfiguration, text: string, agentSessionId?: string): Promise<string> {
    if (agentSessionId) await controller.select(agentSessionId);
    const input = (await controller.submit(text)).input!;
    await controller.start(configuration, input.inputId);
    const runId = run()!.connection.runId;
    await settle(); return runId;
  }
  return {
    backend, browser, workspaceId, workspace, store, api, controller, calls, ok, transport, solution, bindingRefs, configure, run, settle, runTask,
    /** 关掉这个页面：控制器停下，后端连同内存里的运行一起消失。浏览器里存的东西都还在。 */
    async close() { controller.shutdown(); browser.tabs.gone(controller.ownerId); await backend.close(); await workspace.close(); },
  };
}
