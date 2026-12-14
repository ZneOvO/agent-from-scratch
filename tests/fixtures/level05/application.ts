import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ExecutionProfile, FixedInput, Message, SessionConfigurationSnapshot, SessionConnection, SessionRunResponse, SolutionSpec } from '@agent-learning/contracts';
import { SessionRunResponseSchema, sessionControlLimits } from '@agent-learning/contracts';
import { createApplicationCore } from '../../../apps/server/src/application';
import { createCredentialVault } from '../../../apps/server/credentials';
import { createCourseRegistration, createConnectModelPackage, createComposeMessagesPackage, createCallToolsPackage, createBuildLoopPackage } from '../../../packages/levels/server';
import { fixtureRules } from '../../../packages/authoring/fixtures';
import { sessionKernelFixture } from '../../../packages/authoring/fixtures/session';
import { compileSessionForExecution, configurationFingerprint } from '../../../packages/authoring/src';
import { createCapabilityRegistry } from '../../../packages/capabilities/src';
import { createTestIntegrations } from '../../../packages/integrations/testing';
import { createTestEvaluationService } from '../../../packages/evaluation/testing';
import type { Dispatcher } from '../../../packages/integrations/testing';
import type { SessionSubmissionService } from '../../../apps/server/src/agent-sessions/submission';
import type { CoordinatorOptions } from '../../../apps/server/src/agent-sessions/coordinator';

export interface SessionFixtureOptions { directory?: string; origin?: string; now?: () => number; beforeModel?: () => Promise<void>; beforeTool?: () => Promise<void>; steps?: ({ text?: string; urls?: string[] })[]; solution?: SolutionSpec; submissionService?: SessionSubmissionService; afterSupplementBoundary?: CoordinatorOptions['afterSupplementBoundary']; toolStatus?: number; beforePrepared?: () => Promise<void>; beforeTerminalArchive?: CoordinatorOptions['beforeTerminalArchive'] }
/** Full real HTTP assembly with an explicitly test-origin deterministic wire transport. */
export async function sessionApplicationFixture(options: SessionFixtureOptions = {}) {
  const directory = options.directory ?? await mkdtemp(join(tmpdir(), 'agent-session-test-'));
  const origin = options.origin ?? 'http://127.0.0.1:30905', vault = createCredentialVault(), requests: Message[][] = [], toolRequests: string[] = [];
  let index = 0;
  const dispatch: Dispatcher = async request => {
    request.onSent();
    if (request.method === 'POST') {
      requests.push(JSON.parse(request.body!).messages); await options.beforeModel?.();
      const step = options.steps?.[index] ?? { text: `answer-${index}` }; index++;
      const tool_calls = step.urls?.map((url, i) => ({ index: i, id: `request-${index}-${i}`, type: 'function', function: { name: 'read_webpage', arguments: JSON.stringify({ url }) } }));
      return { status: 200, headers: { 'content-type': 'text/event-stream' }, body: { async *[Symbol.asyncIterator]() { yield Buffer.from(`data: ${JSON.stringify({ choices: [{ index: 0, delta: tool_calls ? { tool_calls } : { content: step.text }, finish_reason: null }] })}\n\ndata: ${JSON.stringify({ choices: [{ index: 0, delta: {}, finish_reason: tool_calls ? 'tool_calls' : 'stop' }] })}\n\ndata: [DONE]\n\n`); } }, close: async () => {} };
    }
    toolRequests.push(request.url.href); await options.beforeTool?.();
    return { status: options.toolStatus ?? 200, headers: { 'content-type': 'text/html' }, body: { async *[Symbol.asyncIterator]() { yield Buffer.from(`<html><head><title>Actual tutorial</title></head><body><article>${'<p>Python arithmetic and conditionals tutorial content.</p>'.repeat(50)}</article></body></html>`); } }, close: async () => {} };
  };
  const host = createTestIntegrations(vault.transport, { dns: async () => [{ address: '93.184.216.34', family: 4 }], dispatch });
  const solution = options.solution ?? sessionKernelFixture();
  const model = solution.bindings.find(binding => binding.kind === 'model')!;
  if (model.kind !== 'model') throw new Error('fixture binding'); model.endpoint = 'https://api.deepseek.com'; model.model = 'deepseek-flash';
  const adjustableModelCalls = { field: 'maxModelCalls' as const, minimum: 2 as const, maximum: 8 as const, default: 6 as const };
  const rules = { ...fixtureRules(true), limits: sessionControlLimits(8), adjustableModelCalls };
  const original = createCourseRegistration({ packages: [createConnectModelPackage(), createComposeMessagesPackage(), createCallToolsPackage(), createBuildLoopPackage()].map(entry => ({ ...entry, profile: { ...entry.profile, origin: 'test', requiredEvidenceOrigin: 'test' } })) });
  const level = { ...structuredClone(original.catalog.getLevel('build-loop', '1.0.0')!), id: 'session-control', title: 'Session fixture', allowedPurposes: ['session' as const], starter: { template: solution, imports: [] }, authoring: { view: { kind: 'session', version: '1.0.0' }, rules }, challenge: { goal: 'session', restrictions: [], limits: rules.limits } };
  const profile: ExecutionProfile = { level: { id: level.id, version: level.version }, origin: 'test', scenario: { id: 'session', version: '1.0.0' }, evaluator: { id: 'submission', version: '1.0.0' }, scenarioConfig: {}, evaluatorConfig: {}, cases: [], evaluation: { trials: 1, requiredSuccesses: 1 }, limits: sessionControlLimits(6), contextMeasurement: 'wireMessages', adjustableModelCalls, allowedPurposes: ['session'], requiredEvidenceOrigin: 'test', dependencies: [] };
  const registration = { ...original, catalog: { ...original.catalog, getLevel: (id: string, version: string) => id === level.id && version === level.version ? level : original.catalog.getLevel(id, version) }, resolveProfile: (manifest: typeof level, input: FixedInput, purpose: 'session' | 'teaching' | 'evaluation') => manifest.id === level.id ? { ok: true as const, value: { ...profile, limits: sessionControlLimits(Number(input.task.maxModelCalls)) } } : original.resolveProfile(manifest, input, purpose), resolveAuthoring: (manifest: typeof level, candidate: unknown, input?: FixedInput) => manifest.id === level.id ? { ok: true as const, value: { baseline: solution, rules: { ...rules, limits: sessionControlLimits(Number(input?.task.maxModelCalls ?? 6)) } } } : original.resolveAuthoring!(manifest, candidate, input) };
  const application = await createApplicationCore({ origins: [origin], vault, host, mode: 'test', registration, evaluationFactory: createTestEvaluationService, agentSessionUserDataDirectory: directory, ...(options.now ? { now: options.now } : {}), ...(options.submissionService ? { submissionService: options.submissionService } : {}), ...(options.afterSupplementBoundary ? { agentSessionTestBoundary: options.afterSupplementBoundary } : {}), ...(options.beforePrepared ? { agentSessionTestPrepare: options.beforePrepared } : {}), ...(options.beforeTerminalArchive ? { agentSessionTestFinalize: options.beforeTerminalArchive } : {}) });
  const session = await application.app.inject({ method: 'POST', url: '/api/v1/sessions', headers: { origin, host: new URL(origin).host }, payload: { protocolVersion: '1.0.0' } });
  const cookie = session.headers['set-cookie']!.toString().split(';')[0]!;
  const headers = { origin, host: new URL(origin).host, cookie, 'x-agent-workspace-id': 'workspace' };
  const send = (url: string, payload?: unknown, extra: Record<string, string> = {}) => application.app.inject({ method: payload === undefined ? 'GET' : 'POST', url, headers: { ...headers, ...extra }, ...(payload === undefined ? {} : { payload: JSON.stringify(payload), headers: { ...headers, ...extra, 'content-type': 'application/json' } }) });
  const binding = await send('/api/v1/credentials', { protocolVersion: '1.0.0', requestId: randomUUID(), bindingId: 'model', endpoint: model.endpoint, secret: 'explicit-test-only-session-key' });
  if (binding.statusCode !== 200) throw Error(binding.body);
  const generation: number = binding.json().binding.generation;
  const input: FixedInput = { inputVersion: '1.0.0', task: { currentInput: 'initial', topic: 'arithmetic', maxModelCalls: 6 }, messages: [{ role: 'user', content: 'initial' }], conversationRevisionId: null, conversationGeneration: null };
  const compiled = compileSessionForExecution({ solution, baseline: solution, rules: { ...rules, limits: profile.limits }, fixedInput: input, profile, capabilities: createCapabilityRegistry(), bindingDescriptions: [host.forRun(session.json().sessionId, []).model.describeBinding(model)] });
  if (!compiled.ok) throw new Error(JSON.stringify(compiled.diagnostics));
  const configuration: SessionConfigurationSnapshot = { schemaVersion: '1.0.0', levelId: level.id, levelVersion: level.version, solution, program: compiled.program, limits: profile.limits };
  const fingerprint = await configurationFingerprint(configuration);
  const base = (id = 'a') => ({ schemaVersion: '1.0.0' as const, workspaceId: 'workspace', agentSessionId: id, commandId: randomUUID() });
  const create = async (id = 'a', topic = 'arithmetic') => { const response = await send('/api/v1/agent-sessions', { ...base(id), levelId: level.id, name: id, topic }); if (response.statusCode !== 200) throw Error(response.body); return response.json(); };
  const add = async (kind = 'initial', text = 'initial', connection: SessionConnection | null = null, id = 'a') => {
    const body = { ...base(id), inputId: randomUUID(), kind, text, source: 'manual', connection, locallyPersisted: true };
    const response = await send(`/api/v1/agent-sessions/${id}/inputs`, body); if (response.statusCode !== 200) throw Error(response.body);
    const accepted = response.json().input;
    const confirm = await send(`/api/v1/agent-sessions/${id}/inputs/${accepted.inputId}/confirm`, { ...base(id), inputId: accepted.inputId, revision: accepted.revision, sequence: accepted.sequence, persisted: true });
    if (confirm.statusCode !== 200) throw Error(confirm.body); return { ...confirm.json().input, submissionCommandId: body.commandId };
  };
  const startBody = (inputId: string, id = 'a', fence = 1, revision = 0) => ({ ...base(id), levelId: level.id, levelVersion: level.version, purpose: 'session', bindingRefs: [{ bindingId: 'model', generation }, { bindingId: 'web', generation: 0 }], inputId, ownerId: 'tab-one', runChainId: randomUUID(), runLeaseFence: fence, connectionGeneration: 1, configurationFingerprint: fingerprint, solution, maxModelCalls: 6, expectedRevision: revision });
  const start = async (inputId: string, id = 'a', fence = 1, revision = 0) => { const response = await send(`/api/v1/agent-sessions/${id}/runs`, startBody(inputId, id, fence, revision)); if (response.statusCode !== 200) throw Error(response.body); return SessionRunResponseSchema.parse(response.json()); };
  const status = async (connection: SessionConnection): Promise<SessionRunResponse> => { const response = await send(`/api/v1/agent-sessions/${connection.agentSessionId}/runs/${connection.runId}?workspaceId=workspace`); if (response.statusCode !== 200) throw Error(response.body); return SessionRunResponseSchema.parse(response.json()); };
  const tick = () => new Promise<void>(resolve => setTimeout(resolve, 2));
  const until = async <T>(read: () => Promise<T>, predicate: (value: T) => boolean): Promise<T> => { for (let n = 0; n < 1000; n++) { const value = await read(); if (predicate(value)) return value; await tick(); } throw Error('session fixture wait timed out'); };
  const acknowledge = async (state: SessionRunResponse) => {
    const connection = state.state.connection, prefix = `/api/v1/agent-sessions/${connection.agentSessionId}/runs/${connection.runId}`;
    if (state.state.consumption) {
      const consumption = state.state.consumption;
      const response = await send(`${prefix}/consumptions/${consumption.consumptionId}/confirm`, { commandId: randomUUID(), connection, consumptionId: consumption.consumptionId, digest: consumption.digest, persisted: true }); if (response.statusCode !== 200) throw Error(response.body);
    }
    if (state.state.checkpoint) {
      const checkpoint = state.state.checkpoint;
      const response = await send(`${prefix}/checkpoints/${checkpoint.checkpointId}?workspaceId=workspace&runLeaseFence=${connection.runLeaseFence}&connectionGeneration=${connection.connectionGeneration}`); if (response.statusCode !== 200) throw Error(response.body);
      const bundle = response.json().bundle;
      const saved = await send(`${prefix}/checkpoints/${checkpoint.checkpointId}/confirm`, { commandId: randomUUID(), acknowledgement: { ...connection, checkpointId: checkpoint.checkpointId, digest: checkpoint.digest, revision: checkpoint.nextRevision, persisted: true }, archiveDigest: bundle.archiveDigest }); if (saved.statusCode !== 200) throw Error(saved.body);
    }
  };
  const finish = async (connection: SessionConnection) => until(async () => { const state = await status(connection); await acknowledge(state); return state; }, state => !['starting', 'running', 'stopping'].includes(state.state.status));
  return { ...application, directory, headers, send, base, create, add, start, startBody, status, acknowledge, until, finish, tick, requests, toolRequests, configuration, fingerprint, solution, cleanup: async () => { await application.app.close(); if (!options.directory) await rm(directory, { recursive: true, force: true }); } };
}
