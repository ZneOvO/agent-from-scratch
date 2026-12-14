// 测试用：把页面里的本地后端当作传输层，像页面一样只通过 /api/v1 的请求和它打交道。
// 模型和网页由 tests/fixtures/canvas.ts 的假线路回答，不出网。
import 'fake-indexeddb/auto';
import { VERSIONS } from '@agent-learning/contracts';
import type { CanvasEvaluationResponse, CanvasGraph, CanvasRunView, CanvasStartRequest, CanvasTarget, ConnectionTarget, CredentialBindingStatus, Message } from '@agent-learning/contracts';
import { createTestIntegrations } from '../../../packages/integrations/testing';
import { CANVAS_LEVEL_IDS, getCanvasTaskSet } from '../../../packages/levels/src/canvas-tasks';
import { BUILD_LOOP_PROMPTS } from '../../../packages/levels/src/build-loop';
import { COMPOSE_INPUTS } from '../../../packages/levels/src/compose-messages';
import { fixtureCanvas, fixtureContinuationGraph, fixtureDispatcher, fixtureEditor, fixtureModel, fixtureReturnGraph, FIXTURE_WORKSPACE } from '../../../tests/fixtures/canvas';
import type { FixtureBehavior } from '../../../tests/fixtures/canvas';
import { createLocalBackend } from '../src/local-backend/backend';
import type { LocalBackendOptions } from '../src/local-backend/backend';
import { HttpApiClient } from '../src/api/client';
import { WorkspaceHttpIdentity } from '../src/api/workspace-identity';
import { SecretGuard } from '../src/workspace/privacy';
import type { CanvasCatalog } from '../src/workspace/canvas-api';

export const dummySecret = ['dummy', 'local', 'never-real'].join('-');
export const fixtureConnection = { id: 'model', provider: 'deepseek', endpoint: fixtureModel.endpoint, model: fixtureModel.model, options: { ...fixtureModel.options } };
export const uniqueDatabase = () => `local-backend-test-${crypto.randomUUID()}`;

export interface LocalFixtureOptions {
  behavior?: FixtureBehavior; databaseName?: string; claim?: () => Promise<boolean>; backend?: Partial<LocalBackendOptions>; workspaceId?: string;
  /** 不换成测试替身，用页面正式用的那套接线（来源 real，走全局 fetch）。测试自己负责把 fetch 换掉。 */
  realHost?: boolean;
}
export async function localBackendFixture(options: LocalFixtureOptions = {}) {
  const wire = fixtureDispatcher(options.behavior), workspaceId = options.workspaceId ?? FIXTURE_WORKSPACE, databaseName = options.databaseName ?? uniqueDatabase();
  const backend = createLocalBackend({
    workspaceId,
    ...(options.realHost ? {} : { host: (credentials: Parameters<typeof createTestIntegrations>[0]) => createTestIntegrations(credentials, { dns: async () => [{ address: '93.184.216.34', family: 4 }], dispatch: wire.dispatch }) }),
    store: { databaseName, claim: options.claim ?? (async () => true) },
    ...options.backend,
  });
  const routes: string[] = [];
  const transport: typeof fetch = (input, init) => { routes.push(String(input)); return backend.fetch(input, init); };
  async function send<T = any>(path: string, body?: unknown): Promise<{ status: number; body: T; headers: Headers }> { // eslint-disable-line @typescript-eslint/no-explicit-any
    const response = await transport(`/api/v1${path}`, body === undefined ? { method: 'GET' } : { method: 'POST', body: JSON.stringify(body) });
    return { status: response.status, body: await response.json() as T, headers: response.headers };
  }
  async function ok<T = any>(path: string, body?: unknown): Promise<T> { // eslint-disable-line @typescript-eslint/no-explicit-any
    const response = await send<T>(path, body);
    if (response.status !== 200) throw Error(`${path}: ${response.status} ${JSON.stringify(response.body)}`);
    return response.body;
  }
  const guard = new SecretGuard();
  const api = new HttpApiClient(guard, transport, new WorkspaceHttpIdentity(), { read: () => undefined, write: () => undefined });
  const session = await api.createSession({ protocolVersion: VERSIONS.api });
  let generation: number | null = null;
  /** 像页面那样走"选连接 → 填 key"两步，把模型连接授权好。 */
  async function connect(secret = dummySecret, connection = fixtureConnection): Promise<{ target: ConnectionTarget; binding: CredentialBindingStatus }> {
    const scope = await ok('/canvas/connection-scope', { workspaceId, sessionId: session.sessionId, documentKey: 'fixture-document' });
    const target: ConnectionTarget = { ...scope, bindingId: 'model', selectionVersion: 1 };
    await ok('/canvas/connection', { target, connection });
    const { binding } = await ok<{ binding: CredentialBindingStatus }>('/canvas/connection-bind', { target, connection, secret });
    generation = binding.generation;
    return { target, binding };
  }
  function request(levelId: string, target: CanvasTarget, graph: CanvasGraph = fixtureCanvas(levelId)): CanvasStartRequest {
    return { canvasVersion: '2.0.0', workspaceId, levelId, graph, editorState: structuredClone(fixtureEditor), target, maxModelCalls: 4, requestId: crypto.randomUUID(), bindingRefs: graph.bindings.map(binding => ({ bindingId: binding.bindingId, generation: binding.kind === 'model' ? generation : null })) };
  }
  /** 读运行的事件流，一直读到流自己结束。 */
  async function watch(runId: string, afterSeq = 0) {
    const observations = [];
    for await (const item of api.observeRun(runId, afterSeq, new AbortController().signal)) observations.push(item.observation);
    return observations;
  }
  async function run(body: CanvasStartRequest): Promise<CanvasRunView> {
    const { requestId: _id, editorState: _editor, bindingRefs: _refs, ...preflight } = body;
    const checked = await ok('/canvas/compile', preflight);
    if (!checked.ok) throw Error(`${body.levelId} ${JSON.stringify(body.target)}: ${JSON.stringify(checked.diagnostics)}`);
    const started = await ok('/runs', body);
    await watch(started.handle.runId);
    return ok<CanvasRunView>(`/runs/${started.handle.runId}`);
  }
  async function evaluate(runId: string): Promise<CanvasEvaluationResponse> {
    const value = await ok<CanvasRunView>(`/runs/${runId}`);
    return ok<CanvasEvaluationResponse>(`/runs/${runId}/evaluate`, { canvasVersion: '2.0.0', workspaceId, methodHash: value.method.methodHash, input: value.input, requestId: crypto.randomUUID(), editorState: fixtureEditor });
  }
  const catalog = (levelId: string) => ok<CanvasCatalog>(`/canvas/levels/${levelId}/tasks`);
  /** 按课程顺序把这一关的教学轮跑完（前面的关没过就先过掉）。 */
  async function teach(levelId: string): Promise<string | undefined> {
    const index = CANVAS_LEVEL_IDS.findIndex(id => id === levelId);
    if (index > 0 && !(await ok(`/canvas/levels/${CANVAS_LEVEL_IDS[index - 1]!}/last-passed`)).completion) await pass(CANVAS_LEVEL_IDS[index - 1]!);
    if ((await catalog(levelId)).teaching.readyForCases) return undefined;
    let sourceRunId: string | undefined; const history: Message[] = [];
    for (let round = 1; round <= getCanvasTaskSet(levelId)!.teachingRounds; round++) {
      const prompt = levelId === 'compose-messages' ? COMPOSE_INPUTS[round - 1]! : levelId === 'build-loop' ? BUILD_LOOP_PROMPTS[round as 1 | 2 | 3] : String(getCanvasTaskSet(levelId)!.cases[0]!.input.task.currentInput);
      const graph = levelId === 'build-loop' && round === 1 ? fixtureReturnGraph() : levelId === 'build-loop' && round === 2 ? fixtureContinuationGraph() : fixtureCanvas(levelId);
      const finished = await run(request(levelId, { kind: 'teaching', round, currentInput: prompt, history: levelId === 'compose-messages' ? structuredClone(history) : [], ...(sourceRunId && levelId === 'build-loop' && round === 2 ? { sourceRunId } : {}) }, graph));
      const result = await evaluate(finished.runId);
      if (result.judgment.outcome !== 'success' || !result.judgment.teachingPassed || result.judgment.levelCompleted) throw Error(`${levelId} 教学第 ${round} 轮: ${JSON.stringify(result.judgment)}`);
      if (round === 1) sourceRunId = finished.runId;
      if (levelId === 'compose-messages') history.push({ role: 'user', content: prompt }, { role: 'assistant', content: String(finished.report?.outputs.result) });
    }
    return sourceRunId;
  }
  /** 教学轮加全部考题，直到这一关通关。返回最后一次评测。 */
  async function pass(levelId: string): Promise<CanvasEvaluationResponse> {
    await teach(levelId);
    let last: CanvasEvaluationResponse | undefined;
    for (const task of getCanvasTaskSet(levelId)!.cases) {
      const finished = await run(request(levelId, { kind: 'case', taskSetVersion: '2.0.0', caseId: task.caseId }));
      last = await evaluate(finished.runId);
      if (last.judgment.outcome !== 'success') throw Error(`${levelId} ${task.caseId}: ${JSON.stringify(last.judgment)}`);
    }
    return last!;
  }
  return { backend, databaseName, workspaceId, transport, routes, send, ok, api, guard, session, connect, request, watch, run, evaluate, catalog, teach, pass, ...wire, close: () => backend.close() };
}
