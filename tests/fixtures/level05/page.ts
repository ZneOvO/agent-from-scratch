// 测试用：一个开着会话关卡的页面。本地后端、会话控制和浏览器存储都是正式代码，
// 模型和网页由下面的假线路回答，不出网。
import 'fake-indexeddb/auto';
import { memoryNotes, VERSIONS } from '@agent-learning/contracts';
import type { CredentialBindingStatus, Message, SessionArchive, SessionCompilationRequest, SessionDeliverySelection, SessionInput, SessionRunState, SessionSubmissionService, SkillSnapshot, SolutionSpec } from '@agent-learning/contracts';
import { DELIVERY_RULES, createSessionDeliveryService } from '../../../packages/evaluation/src/session-delivery';
import type { DeliveryRule } from '../../../packages/evaluation/src/delivery-check';
import type { BackendLevelPackage } from '../../../packages/levels/server';
import type { SessionLevelDefinition } from '../../../packages/levels/src/session-level';
import { createTestIntegrations } from '../../../packages/integrations/testing';
import type { Dispatcher } from '../../../packages/integrations/testing';
import { sessionControlLevel, sessionRoundReference } from '../../../packages/levels/src/session-control';
import { solvedBuildLoop } from '../level04/solved';
import { createLocalBackend } from '../../../apps/web/src/local-backend/backend';
import type { LocalBackendOptions } from '../../../apps/web/src/local-backend/backend';
import type { SessionHooks, SessionMemoryService } from '../../../apps/web/src/local-backend/session-control';
import type { PermissionPrompts } from '../../../apps/web/src/local-backend/permission-prompt';
import type { SessionProjectService } from '../../../apps/web/src/local-backend/session-project';
import type { StartConfiguration } from '../../../apps/web/src/workspace/session-db';
import type { SessionPresence } from '../../../apps/web/src/workspace/session-presence';
import { IndexedSessionStore } from '../../../apps/web/src/workspace/session-store';
import { IndexedWorkspace } from '../../../apps/web/src/workspace/store';
import { MemoryStore } from '../../../apps/web/src/workspace/memory-store';

export const sessionDummySecret = ['dummy', 'session', 'never-real'].join('-');
/** usage：服务商返回的真实用量，不写就是没返回。reasoning：回答之前先写的思考。status：请求直接被拒绝。 */
export type WireStep = { text?: string; reasoning?: string; urls?: string[]; /** 第七关起：按名字读 Skill（read_skill）。 */ skills?: string[]; /** 第八关起：别的工具调用，照原样发给后端（比如 remember）。 */ tools?: { name: string; arguments: Record<string, unknown> }[]; finishReason?: 'stop' | 'length'; usage?: { input: number; output?: number; reasoning?: number }; status?: number };
export interface WireOptions { /** 指定网址给指定的页面内容，别的网址还是同一页。 */ pages?: Record<string, string>; steps?: WireStep[]; /** 第十关起：按这次请求的消息挑回答（她和几个帮手同时打电话，谁先到不一定）。挑不出来再按顺序。 */ route?: (messages: Message[], tools: unknown[]) => WireStep | undefined; beforeModel?: () => Promise<void> | void; beforeTool?: () => Promise<void> | void; toolStatus?: number }
/** 假线路：按顺序回答模型请求，网页请求除了 pages 里指定的，一律给同一页内容。刷新（换后端）以后接着原来的顺序答。 */
export function sessionWire(options: WireOptions = {}) {
  const requests: Message[][] = [], bodies: { model: string; max_tokens: number }[] = [], toolRequests: string[] = [], encoder = new TextEncoder();
  let index = 0;
  const dispatch: Dispatcher = async request => {
    request.onSent();
    if (request.method === 'POST') {
      const body = JSON.parse(request.body!); bodies.push(body); requests.push(body.messages); await options.beforeModel?.();
      const step = options.route?.(body.messages, body.tools ?? []) ?? options.steps?.[index] ?? { text: `answer-${index}` }; index++;
      if (step.status) return { status: step.status, headers: { 'content-type': 'application/json' }, body: { async *[Symbol.asyncIterator]() { yield encoder.encode('{}'); } }, close: async () => {} };
      const usage = step.usage ? `data: ${JSON.stringify({ choices: [], usage: { prompt_tokens: step.usage.input, completion_tokens: step.usage.output ?? 0, total_tokens: step.usage.input + (step.usage.output ?? 0), ...(step.usage.reasoning === undefined ? {} : { completion_tokens_details: { reasoning_tokens: step.usage.reasoning } }) } })}\n\n` : '';
      const calls = [...(step.urls ?? []).map(url => ({ name: 'read_webpage', arguments: JSON.stringify({ url }) })), ...(step.skills ?? []).map(name => ({ name: 'read_skill', arguments: JSON.stringify({ name }) })), ...(step.tools ?? []).map(call => ({ name: call.name, arguments: JSON.stringify(call.arguments) }))];
      const tool_calls = calls.length ? calls.map((call, i) => ({ index: i, id: `request-${index}-${i}`, type: 'function', function: call })) : undefined;
      return { status: 200, headers: { 'content-type': 'text/event-stream' }, body: { async *[Symbol.asyncIterator]() { if (step.reasoning) yield encoder.encode(`data: ${JSON.stringify({ choices: [{ index: 0, delta: { reasoning_content: step.reasoning }, finish_reason: null }] })}\n\n`); yield encoder.encode(`data: ${JSON.stringify({ choices: [{ index: 0, delta: tool_calls ? { tool_calls } : { content: step.text }, finish_reason: null }] })}\n\ndata: ${JSON.stringify({ choices: [{ index: 0, delta: {}, finish_reason: tool_calls ? 'tool_calls' : step.finishReason ?? 'stop' }] })}\n\n${usage}data: [DONE]\n\n`); } }, close: async () => {} };
    }
    toolRequests.push(request.url.href); await options.beforeTool?.();
    return { status: options.toolStatus ?? 200, headers: { 'content-type': 'text/html' }, body: { async *[Symbol.asyncIterator]() { yield encoder.encode(options.pages?.[request.url.href] ?? `<html><head><title>Actual material</title></head><body><article>${'<p>Station mailing and timetable content.</p>'.repeat(50)}</article></body></html>`); } }, close: async () => {} };
  };
  return { requests, bodies, toolRequests, dispatch };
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
export const gate = () => { let release!: () => void; const wait = new Promise<void>(resolve => { release = resolve; }); return { wait, release }; };
export const tick = () => new Promise<void>(resolve => setTimeout(resolve, 2));
export async function until<T>(read: () => Promise<T> | T, predicate: (value: T) => boolean): Promise<T> {
  for (let n = 0; n < 2000; n++) { const value = await read(); if (predicate(value)) return value; await tick(); }
  throw Error('session fixture wait timed out');
}
export const sessionSolution = (round: 1 | 2 | 3 | 4 | 5 = 5): SolutionSpec => {
  const solution = sessionRoundReference(solvedBuildLoop(), round);
  for (const node of solution.agents[0]!.flow.nodes) if (node.kind === 'llm.call') node.config.maxOutputTokens = 4096;
  return solution;
};
/** 和页面一样把记忆交给会话控制：每次运行读一次，三个工具通过 forRun 改。 */
export const memoryService = (memory: MemoryStore, workspaceId: string) => ({ notes: async () => memoryNotes(await memory.read(workspaceId)), access: (message: string, _topic: string, sessionId: string) => memory.forRun(workspaceId, message, sessionId), book: () => memory.read(workspaceId) });
export const sessionMemory = () => new MemoryStore(`memory-${crypto.randomUUID()}`);
export interface SessionPageOptions {
  wire: ReturnType<typeof sessionWire>;
  /** 同一个浏览器：页面存储和后端存储的名字。刷新以后还用同一组名字。 */
  browser?: ReturnType<typeof sessionBrowser>;
  solution?: SolutionSpec; ownerId?: string; backend?: Partial<LocalBackendOptions>; hooks?: SessionHooks;
  submissionService?: SessionSubmissionService;
  /** 交付检查认哪种来源。测试宿主写的是 test，所以默认认 test；想看正式规则就传 real。 */
  requiredOrigin?: 'real' | 'test';
  /** 打开哪一关，默认第五关。extraLevel 是测试自己的会话关卡。 */
  levelId?: string;
  extraLevel?: { definition: SessionLevelDefinition; package: BackendLevelPackage; rule: DeliveryRule };
  /** 用 Skill 的关卡才给：读现在的可用列表。 */
  skills?: () => Promise<SkillSnapshot>;
  /** 用记忆的关卡才给：页面那份记忆（第八关起）。 */
  memory?: MemoryStore;
  /** 第九关才给：派件程序，和挂确认卡的地方。 */
  project?: SessionProjectService;
  permissions?: PermissionPrompts;
  /** 第十一关：记忆按主题挑哪本（给了就不用上面那份 memory 的工作区那一本），和哪些主题没人在旁边。 */
  memoryService?: SessionMemoryService;
  unattended?: (topic: string) => boolean;
}
/** 一个"页面"：一份本地后端加第五关的会话控制。再调用一次、传同一个 browser，就是刷新后的新页面。 */
export async function sessionPage(options: SessionPageOptions) {
  const browser = options.browser ?? sessionBrowser();
  const { workspaceId } = browser, levelId = options.levelId ?? 'session-control';
  const backend = createLocalBackend({
    workspaceId,
    host: credentials => createTestIntegrations(credentials, { dispatch: options.wire.dispatch }),
    store: { databaseName: browser.backendDatabase, claim: async () => true },
    sessions: { submissionService: options.submissionService ?? createSessionDeliveryService({ requiredOrigin: options.requiredOrigin ?? 'test' }, [...DELIVERY_RULES, ...options.extraLevel ? [options.extraLevel.rule] : []]), ...(options.extraLevel ? { extraLevels: [options.extraLevel] } : {}), ...(options.hooks ? { hooks: options.hooks } : {}) },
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
  async function connect(selectionVersion = 1, chosen = model): Promise<CredentialBindingStatus> {
    const scope = await ok('/canvas/connection-scope', { workspaceId, sessionId: session.sessionId, documentKey: 'session-fixture' });
    const target = { ...scope, bindingId: chosen.bindingId, selectionVersion };
    const connection = { id: 'model', provider: 'deepseek', endpoint: chosen.endpoint, model: chosen.model, options: { ...chosen.options } };
    await ok('/canvas/connection', { target, connection });
    return (await ok<{ binding: CredentialBindingStatus }>('/canvas/connection-bind', { target, connection, secret: sessionDummySecret })).binding;
  }
  const binding = await connect();
  const bindingRefs = solution.bindings.map(item => ({ bindingId: item.bindingId, generation: item.kind === 'model' ? binding.generation : 0 }));
  const workspace = new IndexedWorkspace(browser.workspaceDatabase);
  await (await workspace.db).put('workspaceIdentity', { key: 'primary', workspaceId });
  const store = new IndexedSessionStore(workspace);
  const control = await backend.sessions.open({ store, levelId, presence: browser.tabs.presence, ...(options.ownerId ? { ownerId: options.ownerId } : {}), ...(options.skills ? { skills: options.skills } : {}), ...(options.memoryService ? { memory: options.memoryService } : options.memory ? { memory: memoryService(options.memory, workspaceId) } : {}), ...(options.project ? { project: options.project } : {}), ...(options.permissions ? { permissions: options.permissions } : {}), ...(options.unattended ? { unattended: options.unattended } : {}) });
  await control.recover().catch(() => undefined);
  /** 方案里每个绑定一条：模型用授权得到的代数，工具是 0。第七关第 2 轮起方案会多一个工具绑定。 */
  const refsOf = (value: SolutionSpec) => value === solution ? bindingRefs : value.bindings.map(item => ({ bindingId: item.bindingId, generation: item.kind === 'model' ? binding.generation : 0 }));
  const request = (value = solution, patch: Partial<SessionCompilationRequest> = {}) => ({ levelVersion: sessionControlLevel.version, solution: value, bindingRefs: refsOf(value), maxModelCalls: 6, currentInput: '预检用的文字', ...patch });
  /** 走一遍预检，拿到启动要用的配置。 */
  async function configure(value = solution, patch: Partial<SessionCompilationRequest> = {}): Promise<StartConfiguration> {
    const { currentInput: _preview, ...body } = request(value, patch), response = await control.compile(request(value, patch));
    if (!response.result.ok || !response.configurationFingerprint) throw Error(JSON.stringify(response.result));
    return { ...body, levelId, solution: value, configurationFingerprint: response.configurationFingerprint };
  }
  const run = (): SessionRunState | null => control.getSnapshot().run;
  const archive = (sessionId = control.getSnapshot().selectedSession!): SessionArchive => control.getSnapshot().archives.find(item => item.session.agentSessionId === sessionId)!;
  /** 浏览器里实际存着的那一份。 */
  const stored = (sessionId = control.getSnapshot().selectedSession!) => store.read(workspaceId, sessionId);
  /** 工作区现在被谁占着。 */
  const lease = async () => (await workspace.db).get('workspaceLeases', workspaceId);
  const settle = (predicate: (state: ReturnType<typeof control.getSnapshot>) => boolean = state => state.canStart) => until(() => control.getSnapshot(), predicate);
  /** 提交一个任务并启动，不等它结束。 */
  async function begin(configuration: StartConfiguration, text = '任务'): Promise<SessionInput> { const input = await control.submit(text); await control.start(configuration, input.inputId); return input; }
  /** 提交一个任务并启动，等这次运行（连同自动接着做的）全部结束。返回第一段运行的 ID。 */
  async function runTask(configuration: StartConfiguration, text: string, sessionId?: string): Promise<string> {
    if (sessionId) await control.select(sessionId);
    await begin(configuration, text);
    const runId = run()!.connection.runId;
    await settle(); return runId;
  }
  /** A、B 各跑三次：读资料、做练习、做成品。返回交付时选哪几次运行。 */
  async function prepareWorks(configuration: StartConfiguration): Promise<SessionDeliverySelection> {
    const a = await control.create('A', 'mailing'), b = await control.create('B', 'timetable');
    const work = async (sessionId: string) => { await runTask(configuration, '实际资料/练习任务', sessionId); const exercise = await runTask(configuration, '实际资料/练习任务', sessionId), selfTest = await runTask(configuration, '实际资料/练习任务', sessionId); return { agentSessionId: sessionId, runs: { exercise, 'self-test': selfTest } }; };
    return { configurationFingerprint: configuration.configurationFingerprint, works: [{ topic: 'mailing', ...await work(a.agentSessionId) }, { topic: 'timetable', ...await work(b.agentSessionId) }] };
  }
  return {
    backend, browser, workspaceId, workspace, store, control, calls, ok, transport, connect, solution, bindingRefs, request, configure, run, archive, stored, lease, settle, begin, runTask, prepareWorks,
    /** 关掉这个页面：后端连同内存里的运行一起消失。浏览器里存的东西都还在。 */
    async close() { const { ownerId } = control; control.shutdown(); browser.tabs.gone(ownerId); await backend.close(); await workspace.close(); },
  };
}
/** 成绩、快照、选择里某个主题的那一份。 */
export const workOf = <T extends { topic: string }>(value: { works: T[] }, topic: string): T => { const work = value.works.find(item => item.topic === topic); if (!work) throw Error(`no work for ${topic}`); return work; };
/** 换掉选择里某个主题的会话或运行，其余不动。 */
export const repick = (selection: SessionDeliverySelection, topic: string, change: { agentSessionId?: string; runs?: Record<string, string> }): SessionDeliverySelection => ({ ...selection, works: selection.works.map(work => work.topic === topic ? { ...work, ...change, runs: { ...work.runs, ...change.runs } } : work) });
export type SessionPage = Awaited<ReturnType<typeof sessionPage>>;
