// 第五关的测试夹具：页面里的本地后端，模型和网页由按顺序回答的假线路应答。
// 用例像页面一样只发 /api/v1 的请求，不碰调度器内部。
import 'fake-indexeddb/auto';
import type { FixedInput, Message, SessionConfigurationSnapshot, SessionConnection, SessionRunResponse, SessionSubmissionService, SolutionSpec } from '@agent-learning/contracts';
import { SessionRunResponseSchema } from '@agent-learning/contracts';
import { createLocalBackend } from '../../../apps/web/src/local-backend/backend';
import type { SessionHooks } from '../../../apps/web/src/local-backend/session-service';
import { createCredentialVault } from '../../../apps/web/src/local-backend/credential-vault';
import { compileSessionForExecution, configurationFingerprint } from '../../../packages/authoring/src';
import { createCapabilityRegistry } from '../../../packages/capabilities/src';
import { createSessionSubmissionService } from '../../../packages/evaluation/src/session-submission';
import { createTestIntegrations } from '../../../packages/integrations/testing';
import type { Dispatcher } from '../../../packages/integrations/testing';
import { createCourseRegistration } from '../../../packages/levels/server';
import { sessionControlLevel, sessionControlRules, sessionRoundReference } from '../../../packages/levels/src';
import { solvedBuildLoop } from '../level04/solved';

export interface SessionFixtureOptions extends SessionHooks {
  now?: () => number; beforeModel?: () => Promise<void>; beforeTool?: () => Promise<void>;
  steps?: { text?: string; urls?: string[]; finishReason?: 'stop' | 'length' }[];
  solution?: SolutionSpec; submissionService?: SessionSubmissionService; toolStatus?: number; modelName?: string;
}
export async function sessionApplicationFixture(options: SessionFixtureOptions = {}) {
  const requests: Message[][] = [], requestBodies: { max_tokens: number; messages: Message[] }[] = [], toolRequests: string[] = [], encoder = new TextEncoder();
  let index = 0;
  const dispatch: Dispatcher = async request => {
    if (request.method === 'POST') {
      const sent = JSON.parse(request.body!); requestBodies.push(sent); requests.push(sent.messages); await options.beforeModel?.();
      const step = options.steps?.[index] ?? { text: `answer-${index}` }; index++;
      const tool_calls = step.urls?.map((url, i) => ({ index: i, id: `request-${index}-${i}`, type: 'function', function: { name: 'read_webpage', arguments: JSON.stringify({ url }) } }));
      const frames = [{ delta: tool_calls ? { tool_calls } : { content: step.text }, finish_reason: null }, { delta: {}, finish_reason: tool_calls ? 'tool_calls' : step.finishReason ?? 'stop' }];
      return { status: 200, headers: { 'content-type': 'text/event-stream' }, body: { async *[Symbol.asyncIterator]() { yield encoder.encode(`${frames.map(frame => `data: ${JSON.stringify({ choices: [{ index: 0, ...frame }] })}\n\n`).join('')}data: [DONE]\n\n`); } }, close: async () => {} };
    }
    toolRequests.push(request.url.href); await options.beforeTool?.();
    return { status: options.toolStatus ?? 200, headers: { 'content-type': 'text/html' }, body: { async *[Symbol.asyncIterator]() { yield encoder.encode(`<html><head><title>Actual tutorial</title></head><body><article>${'<p>Python arithmetic and conditionals tutorial content.</p>'.repeat(50)}</article></body></html>`); } }, close: async () => {} };
  };
  const hooks: SessionHooks = Object.fromEntries((['beforePrepared', 'afterSupplementBoundary', 'beforeTerminalArchive'] as const).flatMap(name => options[name] ? [[name, options[name]]] : []));
  const backend = createLocalBackend({
    workspaceId: '00000000-0000-4000-8000-000000000001', host: credentials => createTestIntegrations(credentials, { dispatch }),
    store: { databaseName: `session-fixture-${crypto.randomUUID()}`, claim: async () => true },
    sessions: { hooks, submissionService: options.submissionService ?? createSessionSubmissionService({ requiredOrigin: 'test' }) },
    ...(options.now ? { now: options.now } : {}),
  });
  /** 页面用的 fetch。 */
  const transport: typeof fetch = (input, init) => backend.fetch(input, init);
  async function send(url: string, payload?: unknown) {
    const response = await transport(url, payload === undefined ? { method: 'GET' } : { method: 'POST', body: JSON.stringify(payload) }), body = await response.text();
    return { statusCode: response.status, body, json: (): any => JSON.parse(body) }; // eslint-disable-line @typescript-eslint/no-explicit-any
  }
  async function ok(url: string, payload?: unknown) { const response = await send(url, payload); if (response.statusCode !== 200) throw Error(`${url}: ${response.body}`); return response.json(); }

  const solution = options.solution ?? sessionRoundReference(solvedBuildLoop(3), 5), model = solution.bindings.find(binding => binding.kind === 'model')!;
  if (model.kind !== 'model') throw new Error('fixture binding'); model.endpoint = 'https://api.deepseek.com'; model.model = options.modelName ?? 'deepseek-flash';
  for (const node of solution.agents[0]!.flow.nodes) if (node.kind === 'llm.call') node.config.maxOutputTokens = 4096;
  const session = await ok('/api/v1/sessions', { protocolVersion: '1.0.0' });
  /** 选连接、填 key。再调用一次就是换了一把 key。 */
  async function connect(selectionVersion = 1): Promise<number> {
    const scope = await ok('/api/v1/canvas/connection-scope', { workspaceId: '00000000-0000-4000-8000-000000000001', sessionId: session.sessionId, documentKey: 'session-fixture' });
    const target = { ...scope, bindingId: model.bindingId, selectionVersion }, connection = { id: 'model', provider: 'deepseek', endpoint: (model as { endpoint: string }).endpoint, model: (model as { model: string }).model, options: { ...(model as { options: object }).options } };
    await ok('/api/v1/canvas/connection', { target, connection });
    return (await ok('/api/v1/canvas/connection-bind', { target, connection, secret: 'explicit-test-only-session-key' })).binding.generation;
  }
  const generation = await connect();
  // 配置和指纹在这里独立算一遍，和后端预检算出来的要一样。
  const input: FixedInput = { inputVersion: '1.0.0', task: { currentInput: 'initial', topic: 'arithmetic', maxModelCalls: 6 }, messages: [{ role: 'user', content: 'initial' }], conversationRevisionId: null, conversationGeneration: null };
  const level = sessionControlLevel, resolved = createCourseRegistration().resolveProfile(level, input, 'session');
  if (!resolved.ok) throw new Error(JSON.stringify(resolved.diagnostics));
  const profile = resolved.value, describe = createTestIntegrations(createCredentialVault().transport, { dispatch }).forRun('fixture', []).model;
  const compiled = compileSessionForExecution({ solution, baseline: solution, rules: { ...sessionControlRules(5, 6, solution), limits: profile.limits }, fixedInput: input, profile, capabilities: createCapabilityRegistry(), bindingDescriptions: [describe.describeBinding(model)] });
  if (!compiled.ok) throw new Error(JSON.stringify(compiled.diagnostics));
  const configuration: SessionConfigurationSnapshot = { schemaVersion: '1.0.0', levelId: level.id, levelVersion: level.version, solution, program: compiled.program, limits: profile.limits };
  const fingerprint = await configurationFingerprint(configuration);

  const base = (id = 'a') => ({ schemaVersion: '1.0.0' as const, workspaceId: '00000000-0000-4000-8000-000000000001', agentSessionId: id, commandId: crypto.randomUUID() });
  const create = (id = 'a', topic = 'arithmetic') => ok('/api/v1/agent-sessions', { ...base(id), levelId: level.id, name: id, topic });
  const add = async (kind = 'initial', text = 'initial', connection: SessionConnection | null = null, id = 'a') => {
    const body = { ...base(id), inputId: crypto.randomUUID(), kind, text, source: 'manual', connection, locallyPersisted: true };
    const accepted = (await ok(`/api/v1/agent-sessions/${id}/inputs`, body)).input;
    const confirmed = await ok(`/api/v1/agent-sessions/${id}/inputs/${accepted.inputId}/confirm`, { ...base(id), inputId: accepted.inputId, revision: accepted.revision, sequence: accepted.sequence, persisted: true });
    return { ...confirmed.input, submissionCommandId: body.commandId };
  };
  const startBody = (inputId: string, id = 'a', fence = 1, revision = 0) => ({ ...base(id), levelId: level.id, levelVersion: level.version, purpose: 'session' as const, bindingRefs: solution.bindings.map(binding => ({ bindingId: binding.bindingId, generation: binding.kind === 'model' ? generation : 0 })), inputId, ownerId: 'tab-one', runChainId: crypto.randomUUID(), runLeaseFence: fence, connectionGeneration: 1, configurationFingerprint: fingerprint, solution, maxModelCalls: 6, expectedRevision: revision });
  const start = async (inputId: string, id = 'a', fence = 1, revision = 0) => SessionRunResponseSchema.parse(await ok(`/api/v1/agent-sessions/${id}/runs`, startBody(inputId, id, fence, revision)));
  const status = async (connection: SessionConnection): Promise<SessionRunResponse> => SessionRunResponseSchema.parse(await ok(`/api/v1/agent-sessions/${connection.agentSessionId}/runs/${connection.runId}?workspaceId=00000000-0000-4000-8000-000000000001`));
  const tick = () => new Promise<void>(resolve => setTimeout(resolve, 2));
  const until = async <T>(read: () => Promise<T>, predicate: (value: T) => boolean): Promise<T> => { for (let n = 0; n < 1000; n++) { const value = await read(); if (predicate(value)) return value; await tick(); } throw Error('session fixture wait timed out'); };
  /** 页面存好以后的两次确认：输入已经存下、存档已经存下。 */
  const acknowledge = async (state: SessionRunResponse) => {
    const connection = state.state.connection, prefix = `/api/v1/agent-sessions/${connection.agentSessionId}/runs/${connection.runId}`;
    const { consumption, checkpoint } = state.state;
    if (consumption) await ok(`${prefix}/consumptions/${consumption.consumptionId}/confirm`, { commandId: crypto.randomUUID(), connection, consumptionId: consumption.consumptionId, digest: consumption.digest, persisted: true });
    if (checkpoint) {
      const { bundle } = await ok(`${prefix}/checkpoints/${checkpoint.checkpointId}?workspaceId=00000000-0000-4000-8000-000000000001&runLeaseFence=${connection.runLeaseFence}&connectionGeneration=${connection.connectionGeneration}`);
      await ok(`${prefix}/checkpoints/${checkpoint.checkpointId}/confirm`, { commandId: crypto.randomUUID(), acknowledgement: { ...connection, checkpointId: checkpoint.checkpointId, digest: checkpoint.digest, revision: checkpoint.nextRevision, persisted: true }, archiveDigest: bundle.archiveDigest });
    }
  };
  const finish = async (connection: SessionConnection) => until(async () => { const state = await status(connection); await acknowledge(state); return state; }, state => !['starting', 'running', 'stopping'].includes(state.state.status));
  return { backend, transport, send, connect, base, create, add, start, startBody, status, acknowledge, until, finish, tick, requests, requestBodies, toolRequests, configuration, fingerprint, solution, cleanup: () => backend.close() };
}
