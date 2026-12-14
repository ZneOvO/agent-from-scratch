import Fastify from 'fastify';
import type { FastifyRequest } from 'fastify';
import cookie from '@fastify/cookie';
import fastifyStatic from '@fastify/static';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import {
  API_PREFIX, API_ROUTES, BindCredentialRequestSchema, CancelRequestSchema, CompileRequestSchema,
  CreateSessionRequestSchema, ConnectionScopeSchema, ConnectionTargetSchema, IdSchema, NonSensitiveJsonSchema, PLATFORM_DEFAULTS, PUBLIC_LEVEL_IDS,
  ResumeEvaluationRequestSchema, StartEvaluationRequestSchema, StartRunRequestSchema, VERSIONS, WORKSPACE_ID_HEADER, WorkspaceIdentityHeaderSchema, PreparedRunSchema, SolutionSpecSchema, SessionCompilationResponseSchema,
} from '@agent-learning/contracts';
import type { ApiError, CompileResult, Diagnostic, EvaluationStartRequest, ExecutionProfile, Result, RunHandle, RuntimeDependencies, RuntimeService, StartRunRequest, TaskAttemptResult, FixedInput, SessionConfigurationSnapshot, SessionCompilationRequest } from '@agent-learning/contracts';
import { compile, compileSessionForExecution, configurationFingerprint } from '../../../packages/authoring/src';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { createArchiveAuthenticator } from './agent-sessions/authentication';
import { AgentSessionCoordinator, SessionFault } from './agent-sessions/coordinator';
import type { SessionTiming } from './agent-sessions/coordinator';
import type { CoordinatorOptions } from './agent-sessions/coordinator';
import { registerAgentSessionRoutes } from './agent-sessions/routes';
import type { SessionSubmissionService } from './agent-sessions/submission';
import { verifyRealSessionSources, trackIntegrationSessionSources } from '../../../packages/integrations/src';
import { createCapabilityRegistry } from '../../../packages/capabilities/src';
import { createRuntimeService } from '../../../packages/runtime/src';
import { createTaskAttemptRunner } from '../../../packages/environments/src';
import { prepareEvaluation } from '../../../packages/evaluation/src';
import type { EvaluationServiceOptions } from '../../../packages/evaluation/src';
import type { MemoryEvaluationService } from '../../../packages/evaluation/src/service';
import type { IntegrationHost } from '../../../packages/integrations/src';
import type { createCredentialVault } from '../credentials';
import type { ApplicationRegistration } from './registration';
import { canonical, createSessions, hash, rateAllowed, type Session } from './session';
import { getDesktopContext, registerDesktopBackend, DesktopConnectionSchema } from './launcher-control';
import { ConnectionSelections } from './connection-selections';
import { CanvasStore, type CanvasStoreOptions } from './canvas/storage';
import { CanvasService } from './canvas/service';
import { CanvasCompileRequestSchema, CanvasStartRequestSchema, CanvasEvaluateRequestSchema, CanvasLatestAttemptRequestSchema, CanvasFault } from './canvas/protocol';
import { getCanvasTaskSet } from '../../../packages/levels/src/canvas-tasks';

const protocolVersion = VERSIONS.api;
const cookieName = 'agent_learning_session';
const live = (status: string) => status === 'queued' || status === 'running' || status === 'preparing';
const issue = (code: string, message: string): Diagnostic => ({ code, message, source: 'configuration', severity: 'error', path: [], retryable: false });
const apiMessages: Record<ApiError['error']['code'], string> = {
  VALIDATION_FAILED: '请求或配置无效，请检查当前方案。', UNSUPPORTED_VERSION: '当前执行版本不受支持。',
  SESSION_EXPIRED: '会话已失效，请建立新会话并重新绑定凭据。', RUN_EXPIRED: '此运行不属于当前会话或已经失效。',
  EVALUATION_EXPIRED: '此评测不属于当前会话或已经失效。', NOT_FOUND: '请求的资源不存在。', FORBIDDEN: '当前页面无权执行此操作。',
  IDEMPOTENCY_CONFLICT: '此请求编号已用于不同内容；请为新方案发起新的请求。', CAPACITY_EXCEEDED: '本会话运行队列已满，请等待活动任务结束后再试。',
  RATE_LIMITED: '操作过于频繁，请稍后重试。', INTERNAL_ERROR: '本地服务未能完成操作，请保留草稿并检查服务状态。',
};
class HttpFault extends Error {
  constructor(readonly status: number, readonly code: ApiError['error']['code'], readonly diagnostics: Diagnostic[] = [issue(code, apiMessages[code])]) { super(code); }
}
function unwrap<T>(result: Result<T>): T {
  if (result.ok) return result.value;
  const capacity = result.diagnostics.some(item => /CAPACITY|QUEUE_FULL/.test(item.code));
  const conflict = result.diagnostics.some(item => item.code === 'IDEMPOTENCY_CONFLICT');
  throw new HttpFault(capacity ? 429 : conflict ? 409 : 400, capacity ? 'CAPACITY_EXCEEDED' : conflict ? 'IDEMPOTENCY_CONFLICT' : 'VALIDATION_FAILED', result.diagnostics);
}
function parse<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) throw new HttpFault(400, 'VALIDATION_FAILED', [issue('REQUEST_SCHEMA', '请求字段或版本无效，请检查当前配置。')]);
  return result.data;
}
function identifier(request: FastifyRequest, key: string): string { return parse(IdSchema, Reflect.get(request.params as object, key)); }

export interface ApplicationCoreOptions {
  origins: string[]; webRoot?: string; registration: ApplicationRegistration;
  vault: ReturnType<typeof createCredentialVault>; host: IntegrationHost; mode: 'production' | 'test';
  evaluationFactory(options: Omit<EvaluationServiceOptions, 'verifyRealSessionSources'>): MemoryEvaluationService;
  now?: () => number;
  agentSessionUserDataDirectory?: string;
  agentSessionTiming?: SessionTiming;
  submissionService?: SessionSubmissionService;
  /** Deterministic boundary observers are available only to isolated server tests. */
  agentSessionTestBoundary?: CoordinatorOptions['afterSupplementBoundary'];
  agentSessionTestPrepare?: () => Promise<void>;
  agentSessionTestFinalize?: CoordinatorOptions['beforeTerminalArchive'];
  sessionModelContextValidator?: RuntimeDependencies['validateModelContext'];
  /** Isolated fixture storage only. Production receives its identity/key over the host pipe. */
  canvasStorage?: Omit<CanvasStoreOptions, 'origin'>;
}
interface SavedAttempt { sessionId: string; attemptId: string; request: EvaluationStartRequest; controller: AbortController; result?: TaskAttemptResult; settled?: Promise<unknown> }

/** Shared HTTP assembly. Only the separate testing entry can inject an external test transport. */
export async function createApplicationCore(options: ApplicationCoreOptions) {
  const { registration, vault, host } = options;
  const now = options.now ?? Date.now;
  const serviceInstance = randomUUID();
  const origins = new Set(options.origins.map(value => {
    const url = new URL(value);
    if (!['127.0.0.1', '[::1]', 'localhost'].includes(url.hostname) || !['http:', 'https:'].includes(url.protocol) || url.origin !== value) throw new Error('Explicit loopback origins are required.');
    return url.origin;
  }));
  const hosts = new Set([...origins].map(value => new URL(value).host));
  if (!origins.size || (options.mode === 'production' ? host.origin !== 'real' : host.origin !== 'test')) throw new Error('Application origin registration mismatch.');
  if (options.mode !== 'test' && (options.agentSessionTestBoundary || options.agentSessionTestPrepare || options.agentSessionTestFinalize)) throw new Error('Test boundary observers are not production options.');
  if (options.mode !== 'test' && options.canvasStorage) throw new Error('Injected canvas storage is test-only.');
  const app = Fastify({ logger: false, bodyLimit: PLATFORM_DEFAULTS.jsonBodyBytes, requestTimeout: 30_000, connectionTimeout: 0, trustProxy: false });
  await app.register(cookie);
  const runtime = createRuntimeService(), capabilities = createCapabilityRegistry();
  const attempts = new Map<string, SavedAttempt>();
  const legacyFlights = new Map<string, number>();
  const legacyDrain = new Map<string, Set<() => void>>();
  const sourceDrains = new WeakMap<RuntimeDependencies, () => Promise<void>>();
  const evaluationSources = new Map<string, RuntimeDependencies>();
  const desktop = getDesktopContext();
  const canvasConfiguration = options.canvasStorage ?? (desktop ? { directory: join(desktop.dataRoot, 'canvas-v2'), workspaceId: desktop.workspaceId, receiptKey: desktop.receiptKey } : undefined);
  const liveSessions = new Set<Session>();
  const sessionWorkspaces = new Map<string, string>();
  const selectedConnections = new ConnectionSelections({
    revoke: (sessionId, bindingId) => { vault.service.revoke(sessionId, bindingId); },
    describe: (sessionId, bindingId) => vault.service.describe(sessionId, bindingId),
    copy: (sessionId, from, to) => { const result = vault.copy(sessionId, from, to); return result.ok ? result.value : null; },
  });
  let canvas: CanvasService | undefined;
  function legacyAfterDrain(principal: string, release: () => void) {
    if (!(legacyFlights.get(principal) ?? 0)) { release(); return; }
    const callbacks = legacyDrain.get(principal) ?? new Set(); callbacks.add(release); legacyDrain.set(principal, callbacks);
  }

  const sessions = createSessions(now, session => !!canvas?.sessionActive(session.id) || session.pending > 0 || [...session.runs].some(id => live(runtime.getReport(id)?.status ?? 'expired')) || [...session.evaluations].some(id => live(evaluations.getEvaluation(id)?.status ?? 'expired')), session => {
    liveSessions.delete(session); sessionWorkspaces.delete(session.id); selectedConnections.dispose(session.id);
    canvas?.cancelSession(session.id);
    coordinator?.closePrincipal(session.id);
    runtime.cancelSession(session.id); evaluations.disposeSession(session.id);
    for (const id of session.evaluations) evaluationSources.delete(id);
    vault.disposeSession(session.id); host.evidence.disposeSession(session.id);
    for (const [id, attempt] of attempts) if (attempt.sessionId === session.id) attempts.delete(id);
  });
  // No second scheduler: capture ownership synchronously on the same runtime's start.
  const ownedRuntime: RuntimeService = {
    start(prepared, dependencies) {
      const session = sessions.get(dependencies.sessionId);
      if (!session) return { ok: false, diagnostics: [issue('SESSION_EXPIRED', '会话已失效。')] };
      const result = runtime.start(prepared, dependencies);
      if (result.ok) session.runs.add(result.value.runId);
      return result;
    },
    cancel: id => runtime.cancel(id), observe: (id, seq) => runtime.observe(id, seq), getReport: id => runtime.getReport(id),
    wait: (id, signal) => runtime.wait(id, signal),
  };
  const runner = createTaskAttemptRunner({ runtime: ownedRuntime });
  const evaluations = options.evaluationFactory({ runner, environments: registration.environments, judges: registration.judges });
  const requestSessions = new WeakMap<FastifyRequest, Session>();
  const createRate = { rate: new Map<string, { start: number; count: number }>() };
  const sessionOf = (request: FastifyRequest) => {
    const session = requestSessions.get(request);
    if (!session || !sessions.get(session.id)) throw new HttpFault(401, 'SESSION_EXPIRED', [issue('SESSION_EXPIRED', '本地会话已失效，请建立新会话并重新绑定凭据。')]);
    return session;
  };
  const canvasOf = () => { if (!canvas) throw new CanvasFault('DESKTOP_WORKSPACE_REQUIRED', '新版可信运行需要受控桌面 workspace；测试必须显式配置隔离存储。', 409); return canvas; };
  const canvasWorkspace = (session: Session, request?: FastifyRequest) => {
    const workspaceId = sessionWorkspaces.get(session.id);
    if (!workspaceId || workspaceId !== canvasConfiguration?.workspaceId) throw new CanvasFault('WORKSPACE_SCOPE', '会话未绑定当前桌面 workspace。', 403);
    const requested = request?.headers[WORKSPACE_ID_HEADER];
    const query = request?.query && typeof request.query === 'object' ? Reflect.get(request.query, 'workspaceId') : undefined;
    if (requested !== undefined && requested !== workspaceId || query !== undefined && query !== workspaceId) throw new CanvasFault('WORKSPACE_SCOPE', '请求 workspace 与受控宿主不符。', 403);
    return workspaceId;
  };
  if (canvasConfiguration) canvas = new CanvasService({ store: await CanvasStore.open({ ...canvasConfiguration, origin: host.origin }), host, vault, now, validSession: id => !!sessions.get(id), enterWorkspace: (id, workspaceId) => coordinator.legacyEnter(id, workspaceId), validateWorkspace: (id, workspaceId) => { if (sessionWorkspaces.get(id) !== workspaceId || workspaceId !== canvasConfiguration.workspaceId) throw new CanvasFault('WORKSPACE_SCOPE', '不能通过请求字段授予另一个 workspace。', 403); } });
  const noSecret = (session: Session, value: unknown) => {
    const content = parse(NonSensitiveJsonSchema, value);
    if (canonical(vault.transport.redactor(session.id).redact(content)) !== canonical(content)) throw new HttpFault(400, 'VALIDATION_FAILED', [issue('SENSITIVE_CONTENT', '作品或任务输入包含已登记凭据，请移除后再试。')]);
  };
  app.addHook('onRequest', async (request, reply) => {
    reply.header('Cache-Control', 'no-store').header('X-Content-Type-Options', 'nosniff').header('Referrer-Policy', 'no-referrer').header('X-Agent-Learning-Service-Instance', serviceInstance);
    const remote = request.ip;
    if (!['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(remote) || !hosts.has(request.headers.host ?? '')) throw new HttpFault(403, 'FORBIDDEN');
    if (!request.url.startsWith(`${API_PREFIX}/`) || request.url === `${API_PREFIX}/health`) return;
    const origin = request.headers.origin;
    if ((origin && (!origins.has(origin) || new URL(origin).host !== request.headers.host)) || (!origin && request.headers['sec-fetch-site'] !== 'same-origin')) throw new HttpFault(403, 'FORBIDDEN', [issue('SAME_ORIGIN_REQUIRED', '仅接受当前本地页面的同源请求。')]);
    if (request.headers['sec-fetch-site'] && request.headers['sec-fetch-site'] !== 'same-origin') throw new HttpFault(403, 'FORBIDDEN');
    if (request.method === 'POST' && request.url === `${API_PREFIX}/sessions`) return;
    const session = sessions.lookup(request.cookies[cookieName]);
    if (!session) throw new HttpFault(401, 'SESSION_EXPIRED', request.method === 'GET' && request.url === `${API_PREFIX}/session` && !request.cookies[cookieName] ? [issue('SESSION_MISSING', '当前浏览器尚未建立后端会话。')] : undefined);
    requestSessions.set(request, session);
    if (request.method === 'GET' && !rateAllowed(session, 'reads', 240, now())) throw new HttpFault(429, 'RATE_LIMITED');
  });
  app.setErrorHandler(async (error, request, reply) => {
    if (error instanceof CanvasFault) {
      const session = requestSessions.get(request);
      const diagnostics = session ? vault.transport.redactor(session.id).redact(NonSensitiveJsonSchema.parse(error.diagnostics)) : error.diagnostics;
      void reply.code(error.status).send({ protocolVersion, error: { code: error.code === 'IDEMPOTENCY_CONFLICT' ? 'IDEMPOTENCY_CONFLICT' : error.status === 403 ? 'FORBIDDEN' : error.status >= 500 ? 'INTERNAL_ERROR' : 'VALIDATION_FAILED', diagnostics, requestId: null } }); return;
    }
    if (error instanceof SessionFault) {
      const session = requestSessions.get(request);
      const diagnostics = session ? vault.transport.redactor(session.id).redact(NonSensitiveJsonSchema.parse([error.diagnostic])) : [error.diagnostic];
      void reply.code(error.status).send({ schemaVersion: '1.0.0', error: { code: error.code, commandId: null, diagnostics, currentInput: error.currentInput } }); return;
    }
    const statusCode: unknown = error && typeof error === 'object' ? Reflect.get(error, 'statusCode') : undefined;
    const clientError = typeof statusCode === 'number' && statusCode >= 400 && statusCode < 500;
    const fault = error instanceof HttpFault ? error : new HttpFault(statusCode === 413 ? 413 : clientError ? 400 : 500, clientError ? 'VALIDATION_FAILED' : 'INTERNAL_ERROR');
    const session = requestSessions.get(request);
    const diagnostics = session ? vault.transport.redactor(session.id).redact(NonSensitiveJsonSchema.parse(fault.diagnostics)) : fault.diagnostics;
    if (fault.status === 429) reply.header('Retry-After', '60');
    if (fault.status === 413) {
      // Discard without retaining/parsing, then reply after the upload ends. Early
      // response/close races Windows in-flight uploads and can hide the 413 behind RST.
      // Fastify's existing requestTimeout still bounds stalled incoming requests.
      if (!request.raw.readableEnded && !request.raw.destroyed) await new Promise<void>(resolve => {
        const finished = () => { request.raw.off('end', finished); request.raw.off('close', finished); request.raw.off('error', finished); resolve(); };
        request.raw.once('end', finished); request.raw.once('close', finished); request.raw.once('error', finished); request.raw.resume();
      });
      reply.header('Connection', 'close');
    }
    void reply.code(fault.status).send({ protocolVersion, error: { code: fault.code, diagnostics, requestId: null } });
  });
  app.setNotFoundHandler((_request, reply) => reply.code(404).send({ protocolVersion, error: { code: 'NOT_FOUND', diagnostics: [issue('NOT_FOUND', '请求的资源不存在。')], requestId: null } }));

  function idempotent<T>(session: Session, operation: string, requestId: string, body: unknown, costly: boolean, action: () => T | Promise<T>): Promise<T> {
    const key = `${operation}:${requestId}`, digest = hash(canonical(body)), prior = session.requests.get(key);
    if (prior) {
      if (prior.digest !== digest) throw new HttpFault(409, 'IDEMPOTENCY_CONFLICT');
      return prior.result as Promise<T>;
    }
    if (!rateAllowed(session, costly ? 'mutations' : 'controls', costly ? PLATFORM_DEFAULTS.mutationsPerMinute : 120, now())) throw new HttpFault(429, 'RATE_LIMITED');
    const result = Promise.resolve().then(action);
    session.requests.set(key, { digest, result });
    return result;
  }
  function level(id: string, version: string) {
    if (options.mode === 'production' && !PUBLIC_LEVEL_IDS.some(value => value === id)) throw new HttpFault(404, 'NOT_FOUND');
    const found = registration.catalog.getLevel(id, version);
    if (!found) throw new HttpFault(404, 'NOT_FOUND');
    return found;
  }
  function prepare(session: Session, body: StartRunRequest): EvaluationStartRequest {
    noSecret(session, { solution: body.solution, input: body.input });
    const manifest = level(body.levelId, body.levelVersion);
    if (!manifest.allowedPurposes.includes(body.purpose)) throw new HttpFault(403, 'FORBIDDEN', [issue('PURPOSE_NOT_ALLOWED', '当前关卡不允许该运行模式。')]);
    const profile = unwrap(registration.resolveProfile(manifest, body.input, body.purpose));
    const authoring = registration.resolveAuthoring ? unwrap(registration.resolveAuthoring(manifest, body.solution, body.input)) : { baseline: manifest.starter.template, rules: manifest.authoring.rules };
    const declared = manifest.authoring.rules.adjustableModelCalls;
    const publishedLimits = declared ? { ...profile.limits, maxModelCalls: declared.maximum } : profile.limits;
    if (declared && (!Number.isInteger(profile.limits.maxModelCalls) || profile.limits.maxModelCalls < declared.minimum || profile.limits.maxModelCalls > declared.maximum || canonical(declared) !== canonical(profile.adjustableModelCalls))) throw new HttpFault(400, 'VALIDATION_FAILED', [issue('PROFILE_LIMIT_DECLARATION', '有效模型上限不在公开声明中。')]);
    if (registration.validateRetainedInput) unwrap(registration.validateRetainedInput(manifest, body.input, runId => {
      const saved = attempts.get(runId);
      if (!saved || saved.sessionId !== session.id || !session.runs.has(runId) || !runtime.getReport(runId)) return undefined;
      return { ...(saved.result ? { result: saved.result } : { result: { preparedRun: null, report: null, evidence: null, cleanup: { disposed: true, diagnostics: [] }, diagnostics: [] } }), preparedRun: saved.request.preparedRun, evidenceSource: saved.request.evidenceSource };
    }));
    if (profile.level.id !== manifest.id || profile.level.version !== manifest.version || profile.origin !== options.mode || profile.requiredEvidenceOrigin !== host.origin || !profile.allowedPurposes.includes(body.purpose) || canonical(publishedLimits) !== canonical(manifest.challenge.limits) || canonical(publishedLimits) !== canonical(manifest.authoring.rules.limits) || canonical(profile.limits) !== canonical(authoring.rules.limits)) throw new HttpFault(400, 'VALIDATION_FAILED', [issue('PROFILE_MISMATCH', '服务端关卡注册内容不一致。')]);
    if (body.bindingRefs.length !== body.solution.bindings.length || new Set(body.bindingRefs.map(ref => ref.bindingId)).size !== body.bindingRefs.length) throw new HttpFault(400, 'VALIDATION_FAILED');
    const authorizations = body.solution.bindings.flatMap(binding => {
      const ref = body.bindingRefs.find(item => item.bindingId === binding.bindingId);
      if (!ref) throw new HttpFault(400, 'VALIDATION_FAILED');
      if (binding.kind === 'tool') return [];
      const authorization = unwrap(vault.service.authorize(session.id, binding.bindingId, new URL(binding.endpoint).origin));
      if (authorization.generation !== ref.generation) throw new HttpFault(400, 'VALIDATION_FAILED', [issue('CREDENTIAL_GENERATION', '凭据已变更，请重新绑定并发起新运行。')]);
      return [authorization];
    });
    const adapters = host.forRun(session.id, authorizations), evidenceSource = host.evidence.forSession(session.id);
    const redactor = vault.transport.redactor(session.id);
    const dependencies: RuntimeDependencies = { sessionId: session.id, capabilities, model: adapters.model, tools: adapters.tools,
      authorize(bindingId, kind) { return sessions.get(session.id) ? adapters.authorize(bindingId, kind) : { ok: false, diagnostics: [issue('SESSION_EXPIRED', '会话已失效。')] }; },
      redact: value => redactor.redact(value),
    };
    const prepared = unwrap(prepareEvaluation({ solution: body.solution, baseline: authoring.baseline, rules: authoring.rules, capabilities, fixedInput: body.input, profile, bindingDescriptions: body.solution.bindings.flatMap(binding => binding.kind === 'model' ? [adapters.model.describeBinding(binding)] : []) }));
    // Runtime terminal may precede an underlying adapter's finally. Keep the legacy workspace
    // claim until that original flight has stopped, including cancel/timeout and evaluation cleanup.
    let sourceFlights = 0;
    const drained = new Set<() => void>();
    sourceDrains.set(dependencies, () => new Promise<void>(resolve => { if (!sourceFlights) resolve(); else drained.add(resolve); }));
    const tracked = trackIntegrationSessionSources({ sessionId: session.id, model: adapters.model, tools: adapters.tools, evidenceSource },
      () => { sourceFlights++; legacyFlights.set(session.id, (legacyFlights.get(session.id) ?? 0) + 1); },
      () => {
        const remaining = (legacyFlights.get(session.id) ?? 1) - 1; legacyFlights.set(session.id, remaining);
        if (!remaining) { for (const release of legacyDrain.get(session.id) ?? []) release(); legacyDrain.delete(session.id); }
        if (!--sourceFlights) { for (const resolve of drained) resolve(); drained.clear(); }
      });
    dependencies.model = tracked.model; dependencies.tools = tracked.tools;
    return { requestId: body.requestId, ...prepared, dependencies, evidenceSource };
  }
  function ownRun(session: Session, runId: string) {
    if (!session.runs.has(runId)) throw new HttpFault(404, 'RUN_EXPIRED');
    const report = runtime.getReport(runId);
    if (!report) { session.runs.delete(runId); attempts.delete(runId); throw new HttpFault(404, 'RUN_EXPIRED'); }
    return report;
  }
  function ownEvaluation(session: Session, evaluationId: string) {
    if (!session.evaluations.has(evaluationId)) throw new HttpFault(404, 'EVALUATION_EXPIRED');
    const report = evaluations.getEvaluation(evaluationId);
    if (!report) throw new HttpFault(404, 'EVALUATION_EXPIRED');
    return report;
  }
  function describeSession(session: Session) {
    return { protocolVersion, sessionId: session.id, createdAt: new Date(session.createdAt).toISOString(), idleExpiresAt: new Date(Math.min(session.lastUsedAt + PLATFORM_DEFAULTS.sessionIdleMs, session.absoluteExpiresAt)).toISOString(), absoluteExpiresAt: new Date(session.absoluteExpiresAt).toISOString(), activeRuns: [...session.runs].flatMap(id => { const report = runtime.getReport(id); return report && live(report.status) ? [{ runId: id, status: report.status }] : []; }), activeEvaluations: [...session.evaluations].flatMap(id => { const report = evaluations.getEvaluation(id); return report && live(report.status) ? [{ evaluationId: id, status: report.status }] : []; }), credentials: [...session.bindings].map(id => vault.service.describe(session.id, id)) };
  }
  let authenticator: ReturnType<typeof createArchiveAuthenticator> | undefined;
  const authenticate = () => {
    if (!authenticator) {
      if (options.mode === 'test' && !options.agentSessionUserDataDirectory) throw new Error('Session tests require an isolated user data directory.');
      authenticator = createArchiveAuthenticator(options.agentSessionUserDataDirectory ?? join(process.env.LOCALAPPDATA ?? join(homedir(), 'AppData', 'Local'), 'AgentLearning'), host.origin);
    }
    return authenticator;
  };
  type TrustedSessionCompilation = { result: Extract<CompileResult, { ok: false }> } | { result: Extract<CompileResult, { ok: true }>; input: FixedInput; profile: ExecutionProfile; adapters: ReturnType<IntegrationHost['forRun']>; snapshot: SessionConfigurationSnapshot; fingerprint: string };
  /** Shared with start: trusted registration and local binding descriptions, no Run/evidence/probe. */
  async function compileTrustedSession(principal: string, body: SessionCompilationRequest): Promise<TrustedSessionCompilation> {
    const session = sessions.get(principal); if (!session) throw new SessionFault('SESSION_RUN_ENDED');
    noSecret(session, body);
    const published = level(body.levelId, body.levelVersion);
    const manifest = registration.resolveSessionLevel?.(published, body.budgetPolicy) ?? published;
    if (!manifest.allowedPurposes.includes('session')) throw new SessionFault('SESSION_SCOPE', 403);
    const input: FixedInput = { inputVersion: '1.0.0', task: { currentInput: body.currentInput, topic: body.topic, maxModelCalls: body.maxModelCalls }, messages: [{ role: 'user', content: body.currentInput }], conversationRevisionId: null, conversationGeneration: null };
    const profileResult = registration.resolveProfile(manifest, input, 'session', body.budgetPolicy);
    if (!profileResult.ok) return { result: { ok: false, diagnostics: profileResult.diagnostics } };
    const profile = profileResult.value;
    const parsed = SolutionSpecSchema.safeParse(body.solution);
    if (!parsed.success) return { result: { ok: false, diagnostics: parsed.error.issues.map(item => ({ ...issue('SOLUTION_SCHEMA', item.message), path: item.path.map(String) })) } };
    const solution = parsed.data;
    const authoringResult = registration.resolveAuthoring ? registration.resolveAuthoring(manifest, solution, input, body.budgetPolicy) : { ok: true as const, value: { baseline: manifest.starter.template, rules: manifest.authoring.rules } };
    if (!authoringResult.ok) return { result: { ok: false, diagnostics: authoringResult.diagnostics } };
    const authoring = authoringResult.value, declared = manifest.authoring.rules.adjustableModelCalls;
    if (!declared || declared.maximum !== 8 || body.maxModelCalls !== profile.limits.maxModelCalls || canonical(profile.adjustableModelCalls) !== canonical(declared) || profile.level.id !== manifest.id || profile.level.version !== manifest.version || profile.origin !== options.mode || profile.requiredEvidenceOrigin !== host.origin || !profile.allowedPurposes.includes('session') || canonical(profile.limits) !== canonical(authoring.rules.limits) || canonical({ ...profile.limits, maxModelCalls: declared.maximum }) !== canonical(manifest.challenge.limits)) throw new SessionFault('SESSION_SCOPE', 400);
    if (body.bindingRefs.length !== solution.bindings.length || new Set(body.bindingRefs.map(item => item.bindingId)).size !== body.bindingRefs.length) throw new SessionFault('SESSION_SCOPE', 400);
    const authorizations = solution.bindings.flatMap(binding => {
      const ref = body.bindingRefs.find(item => item.bindingId === binding.bindingId); if (!ref) throw new SessionFault('SESSION_SCOPE', 400);
      if (binding.kind === 'tool') { if (ref.generation !== null && ref.generation !== 0) throw new SessionFault('SESSION_SCOPE', 400); return []; }
      const authorization = unwrap(vault.service.authorize(principal, binding.bindingId, new URL(binding.endpoint).origin));
      if (authorization.generation !== ref.generation) throw new SessionFault('SESSION_SCOPE', 400, null, 'Existing credential binding generation has changed.');
      return [authorization];
    });
    const adapters = host.forRun(principal, authorizations);
    const result = compileSessionForExecution({ solution: body.solution, baseline: authoring.baseline, rules: authoring.rules, capabilities, bindingDescriptions: solution.bindings.flatMap(binding => binding.kind === 'model' ? [adapters.model.describeBinding(binding)] : []), fixedInput: input, profile });
    if (!result.ok) return { result };
    const snapshot: SessionConfigurationSnapshot = { schemaVersion: '1.0.0', levelId: manifest.id, levelVersion: manifest.version, solution: result.solution, program: result.program, limits: profile.limits };
    return { result, input, profile, adapters, snapshot, fingerprint: await configurationFingerprint(snapshot) };
  }
  const coordinator = new AgentSessionCoordinator({ runtime: ownedRuntime, authenticate, now, interrupt: runId => { runtime.interrupt(runId); },
    ...(options.agentSessionTestBoundary ? { afterSupplementBoundary: options.agentSessionTestBoundary } : {}),
    ...(options.agentSessionTestFinalize ? { beforeTerminalArchive: options.agentSessionTestFinalize } : {}),
    ...(options.agentSessionTiming ? { timing: options.agentSessionTiming } : {}),
    validPrincipal: principal => !!sessions.get(principal),
    legacyActive: principal => { const session = sessions.get(principal); return !!session && (session.pending > 0 || [...session.runs].some(id => live(runtime.getReport(id)?.status ?? '') && !coordinatorRunIds.has(id)) || [...session.evaluations].some(id => live(evaluations.getEvaluation(id)?.status ?? ''))); },
    async prepare(principal, body, selectedInput) {
      const compiled = await compileTrustedSession(principal, { schemaVersion: '1.0.0', workspaceId: body.workspaceId, levelId: body.levelId, levelVersion: body.levelVersion, solution: body.solution, bindingRefs: body.bindingRefs, maxModelCalls: body.maxModelCalls, ...(body.budgetPolicy ? { budgetPolicy: body.budgetPolicy } : {}), topic: coordinator.read(principal, body.workspaceId, body.agentSessionId).archive.session.topic, currentInput: selectedInput.text });
      if (!('snapshot' in compiled)) throw new SessionFault('SESSION_SCOPE', 400, null, compiled.result.diagnostics.map(item => item.message).join('; '));
      const { result, snapshot, input, profile, adapters } = compiled;
      if (compiled.fingerprint !== body.configurationFingerprint) throw new SessionFault('SESSION_SCOPE', 400, null, 'Configuration fingerprint does not match the trusted compile.');
      const evidence = host.evidence.forSession(principal);
      if (options.mode === 'production' && !verifyRealSessionSources({ sessionId: principal, model: adapters.model, tools: adapters.tools, evidenceSource: evidence })) throw new SessionFault('SESSION_EVIDENCE_INVALID');
      await authenticate();
      await options.agentSessionTestPrepare?.();
      const prepared = PreparedRunSchema.parse({ preparedRunId: randomUUID(), program: result.program, bindings: result.program.bindings, input, limits: profile.limits, contextMeasurement: profile.contextMeasurement ?? 'wireMessages', environmentId: randomUUID(), evidenceOrigin: host.origin });
      const dependencies: RuntimeDependencies = { sessionId: principal, capabilities, model: adapters.model, tools: adapters.tools, authorize: (bindingId, kind) => sessions.get(principal) ? adapters.authorize(bindingId, kind) : { ok: false, diagnostics: [issue('SESSION_EXPIRED', 'Local credential session has expired.')] }, redact: value => vault.transport.redactor(principal).redact(value) };
      if (options.sessionModelContextValidator) dependencies.validateModelContext = options.sessionModelContextValidator;
      return { prepared, dependencies, snapshot, evidence };
    },
  });
  const coordinatorRunIds = new Set<string>();
  // Track coordinator starts through the shared runtime without changing credential session identity.
  const startOwned = ownedRuntime.start;
  ownedRuntime.start = (prepared, dependencies) => { const result = startOwned(prepared, dependencies); if (result.ok && dependencies.sessionPort) coordinatorRunIds.add(result.value.runId); return result; };
  registerAgentSessionRoutes({ app, coordinator, sessionOf, noSecret, authenticate,
    async compileSession(principal, body) {
      const compiled = await compileTrustedSession(principal, body);
      return SessionCompilationResponseSchema.parse({ schemaVersion: '1.0.0', result: compiled.result, configurationFingerprint: 'snapshot' in compiled ? compiled.fingerprint : null, configuration: 'snapshot' in compiled ? compiled.snapshot : null });
    },
    mutation: session => { if (!rateAllowed(session, 'agent-controls', 480, now())) throw new HttpFault(429, 'RATE_LIMITED'); },
    ...(options.submissionService ? { submissionService: options.submissionService } : {}),
  });
  const legacyWorkspace = (request: FastifyRequest) => request.headers[WORKSPACE_ID_HEADER] === undefined ? undefined : parse(WorkspaceIdentityHeaderSchema, request.headers[WORKSPACE_ID_HEADER]);
  const route = (name: keyof typeof API_ROUTES) => `${API_PREFIX}${API_ROUTES[name]}`;
  app.get(route('health'), () => ({ status: 'ok', productVersion: VERSIONS.product, protocolVersion }));
  app.post(route('sessions'), (request, reply) => {
    parse(CreateSessionRequestSchema, request.body);
    const existing = sessions.lookup(request.cookies[cookieName]);
    if (existing) return describeSession(existing);
    if (!rateAllowed(createRate, 'create', 20, now())) throw new HttpFault(429, 'RATE_LIMITED');
    const { session, token } = sessions.create(); vault.protectSessionToken(session.id, token);
    liveSessions.add(session); if (canvasConfiguration) sessionWorkspaces.set(session.id, canvasConfiguration.workspaceId);
    reply.setCookie(cookieName, token, { path: API_PREFIX, httpOnly: true, sameSite: 'strict', secure: request.protocol === 'https', maxAge: PLATFORM_DEFAULTS.sessionAbsoluteMs / 1000 });
    return describeSession(session);
  });
  app.get(route('session'), request => describeSession(sessionOf(request)));
  app.get(`${API_PREFIX}/canvas/workspace`, request => ({ canvasVersion: '2.0.0', workspaceId: canvasWorkspace(sessionOf(request), request), origin: host.origin }));
  app.get(`${API_PREFIX}/canvas/levels/:levelId/tasks`, async request => {
    const session = sessionOf(request); canvasWorkspace(session, request);
    const levelId = identifier(request, 'levelId'), taskSet = getCanvasTaskSet(levelId); if (!taskSet) throw new CanvasFault('CANVAS_LEVEL', '没有此题组。', 404);
    return { canvasVersion: '2.0.0', taskSet, ...await canvasOf().levelState(session.id, canvasWorkspace(session, request), levelId) };
  });
  app.post(`${API_PREFIX}/canvas/compile`, request => { const session = sessionOf(request), body = parse(CanvasCompileRequestSchema, request.body); noSecret(session, body); return canvasOf().compile(session.id, body); });
  app.post(`${API_PREFIX}/canvas/latest-run`, request => { const session = sessionOf(request), body = parse(CanvasCompileRequestSchema, request.body); noSecret(session, body); return canvasOf().latest(session.id, body.workspaceId, body); });
  app.post(`${API_PREFIX}/canvas/latest-attempt`, request => { const session = sessionOf(request), body = parse(CanvasLatestAttemptRequestSchema, request.body); return canvasOf().latestAttempt(session.id, body); });
  app.get(`${API_PREFIX}/canvas/levels/:levelId/progress`, request => {
    const session = sessionOf(request), query = parse(z.strictObject({ workspaceId: z.uuid(), methodHash: z.string().regex(/^sha256:[a-f0-9]{64}$/) }), request.query);
    canvasWorkspace(session, request); return canvasOf().progress(session.id, query.workspaceId, identifier(request, 'levelId'), query.methodHash);
  });
  app.get(`${API_PREFIX}/canvas/levels/:levelId/last-passed`, async request => {
    const session = sessionOf(request); return canvasOf().lastPassedExecution(session.id, canvasWorkspace(session, request), identifier(request, 'levelId'));
  });
  const connectionUnlocked = (session: Session) => {
    if (canvas?.active() || coordinator.hasActiveWork() || session.pending > 0 || (legacyFlights.get(session.id) ?? 0) > 0 || [...session.runs].some(id => live(runtime.getReport(id)?.status ?? '')) || [...session.evaluations].some(id => live(evaluations.getEvaluation(id)?.status ?? '')))
      throw new CanvasFault('CONNECTION_BUSY', '运行中不可改变连接；请等待当前运行结束。', 409);
  };
  const connectionScope = (session: Session, target: { workspaceId: string; sessionId: string }, request?: FastifyRequest) => {
    if (target.sessionId !== session.id || target.workspaceId !== canvasWorkspace(session, request)) throw new CanvasFault('CONNECTION_SCOPE', '连接不属于当前会话和工作区。', 403);
  };
  app.post(`${API_PREFIX}/canvas/connection-scope`, request => {
    const session = sessionOf(request), input = parse(ConnectionScopeSchema.omit({ scopeId: true }), request.body); noSecret(session, input);
    connectionScope(session, input, request); connectionUnlocked(session);
    return selectedConnections.activate(input);
  });
  app.post(`${API_PREFIX}/canvas/connection`, request => {
    const session = sessionOf(request), body = parse(z.strictObject({ target: ConnectionTargetSchema, connection: DesktopConnectionSchema }), request.body); noSecret(session, body);
    connectionScope(session, body.target, request); connectionUnlocked(session);
    // A binding the previous level already authorized with this exact connection is taken over here.
    const binding = selectedConnections.select(body.target, body.connection);
    if (binding) session.bindings.add(body.target.bindingId);
    return { selected: true, binding };
  });
  app.post(`${API_PREFIX}/canvas/connection-bind`, request => {
    const session = sessionOf(request), body = parse(z.strictObject({ target: ConnectionTargetSchema, connection: DesktopConnectionSchema, secret: z.string().min(1).max(16384) }), request.body);
    connectionScope(session, body.target, request); connectionUnlocked(session); selectedConnections.require(body.target, body.connection);
    const binding = unwrap(vault.service.bind({ sessionId: session.id, bindingId: body.target.bindingId, endpoint: body.connection.endpoint, secret: body.secret, expiresAt: new Date(session.absoluteExpiresAt).toISOString() }));
    session.bindings.add(body.target.bindingId); selectedConnections.bound(body.target, binding); return { binding };
  });
  app.post(`${API_PREFIX}/canvas/connection-status`, request => {
    const session = sessionOf(request), target = parse(ConnectionTargetSchema, request.body); noSecret(session, target); connectionScope(session, target, request);
    return { binding: selectedConnections.status(target, vault.service.describe(session.id, target.bindingId)) };
  });
  app.post(`${API_PREFIX}/canvas/connection-unbind`, request => {
    const session = sessionOf(request), target = parse(ConnectionTargetSchema, request.body); noSecret(session, target); connectionScope(session, target, request); connectionUnlocked(session);
    selectedConnections.unbind(target); return { unbound: true };
  });
  app.post(`${API_PREFIX}/runs/:runId/evaluate`, request => {
    const session = sessionOf(request), body = parse(CanvasEvaluateRequestSchema, request.body); noSecret(session, body);
    return canvasOf().evaluate(session.id, identifier(request, 'runId'), body);
  });
  app.get(`${API_PREFIX}/runs/:runId/evidence`, request => { const session = sessionOf(request); return canvasOf().evidence(session.id, canvasWorkspace(session, request), identifier(request, 'runId')); });
  app.get(route('course'), request => {
    const course = registration.catalog.getCourse(identifier(request, 'version'));
    if (!course || options.mode === 'production' && course.levels.some(ref => !PUBLIC_LEVEL_IDS.some(id => id === ref.id))) throw new HttpFault(404, 'NOT_FOUND');
    return { protocolVersion, course };
  });
  app.get(route('level'), request => ({ protocolVersion, level: level(identifier(request, 'levelId'), identifier(request, 'version')) }));
  for (const name of ['teaching', 'hint'] as const) app.get(route(name), request => {
    const content = registration.catalog[name === 'teaching' ? 'getTeaching' : 'getHint'](identifier(request, 'contentId'), identifier(request, 'version'));
    if (!content) throw new HttpFault(404, 'NOT_FOUND');
    return { protocolVersion, content };
  });
  app.post(route('compile'), request => {
    const session = sessionOf(request), body = parse(CompileRequestSchema, request.body); noSecret(session, body.solution);
    if (!rateAllowed(session, 'compile', 60, now())) throw new HttpFault(429, 'RATE_LIMITED');
    const manifest = level(body.levelId, body.levelVersion);
    const authoring = registration.resolveAuthoring ? unwrap(registration.resolveAuthoring(manifest, body.solution)) : { baseline: manifest.starter.template, rules: manifest.authoring.rules };
    return { protocolVersion, result: compile(body.solution, authoring.rules, capabilities, { baseline: authoring.baseline }) };
  });
  app.post(route('credentials'), request => {
    const session = sessionOf(request), body = parse(BindCredentialRequestSchema, request.body);
    return idempotent(session, 'bind', body.requestId, body, true, () => {
      const binding = unwrap(vault.service.bind({ sessionId: session.id, bindingId: body.bindingId, endpoint: body.endpoint, secret: body.secret, expiresAt: new Date(session.absoluteExpiresAt).toISOString() }));
      session.bindings.add(body.bindingId); return { protocolVersion, binding };
    });
  });
  app.post(route('revokeCredential'), request => {
    const session = sessionOf(request), bindingId = identifier(request, 'bindingId'), body = parse(CancelRequestSchema, request.body);
    return idempotent(session, `revoke:${bindingId}`, body.requestId, body, true, () => { vault.service.revoke(session.id, bindingId); return { protocolVersion, binding: vault.service.describe(session.id, bindingId) }; });
  });
  app.post(route('runs'), request => {
    if (request.body && typeof request.body === 'object' && Reflect.get(request.body, 'canvasVersion') === '2.0.0') {
      const session = sessionOf(request), body = parse(CanvasStartRequestSchema, request.body); noSecret(session, body);
      if (!rateAllowed(session, 'canvas-run', PLATFORM_DEFAULTS.mutationsPerMinute, now())) throw new HttpFault(429, 'RATE_LIMITED');
      return canvasOf().start(session.id, body);
    }
    const session = sessionOf(request), body = parse(StartRunRequestSchema, request.body);
    if (body.purpose === 'evaluation') throw new HttpFault(400, 'VALIDATION_FAILED', [issue('USE_EVALUATIONS', '评分运行请使用评测操作。')]);
    return idempotent(session, 'startRun', body.requestId, body, true, async () => {
      if (body.purpose === 'session') throw new SessionFault('SESSION_PORT_REQUIRED', 400);
      const claim = coordinator.legacyEnter(session.id, legacyWorkspace(request)), release = () => legacyAfterDrain(session.id, claim);
      let prepared: EvaluationStartRequest;
      try { prepared = prepare(session, body); } catch (error) { release(); throw error; }
      const environment = registration.environments.get(prepared.profile.scenario.id, prepared.profile.scenario.version);
      if (!environment || prepared.profile.cases.length !== 1) { release(); throw new HttpFault(400, 'VALIDATION_FAILED'); }
      const controller = new AbortController(), attemptId = randomUUID();
      const saved: SavedAttempt = { sessionId: session.id, attemptId, request: prepared, controller };
      session.controllers.add(controller); session.pending++;
      let started!: (handle: RunHandle) => void;
      const ready = new Promise<RunHandle>(resolve => { started = resolve; });
      const unsubscribe = runner.subscribeRunStarted((id, handle) => { if (id === attemptId) { attempts.set(handle.runId, saved); started(handle); } });
      const work = runner.executeAttempt({ attemptId, preparedRun: prepared.preparedRun, scenario: prepared.profile.cases[0]!, environment, dependencies: prepared.dependencies, evidenceSource: prepared.evidenceSource, signal: controller.signal }).then(result => { saved.result = result; return result; }).finally(() => { release(); unsubscribe(); session.controllers.delete(controller); session.pending--; session.lastUsedAt = now(); });
      saved.settled = work;
      const handle = await Promise.race([ready, work.then(result => { if (result.report) return { runId: result.report.runId, status: result.report.status }; return unwrap<RunHandle>({ ok: false, diagnostics: result.diagnostics }); })]);
      return { protocolVersion, handle };
    });
  });
  app.get(route('run'), async request => {
    const session = sessionOf(request), runId = identifier(request, 'runId');
    if (canvas && await canvas.has(runId)) { const value = await canvas.getRun(session.id, canvasWorkspace(session, request), runId); return { protocolVersion, ...value, canvas: value }; }
    return { protocolVersion, report: ownRun(session, runId) };
  });
  app.post(route('cancelRun'), async request => {
    const activeSession = sessionOf(request), activeRunId = identifier(request, 'runId');
    if (canvas && await canvas.has(activeRunId)) { parse(CancelRequestSchema, request.body); const value = await canvas.cancel(activeSession.id, canvasWorkspace(activeSession, request), activeRunId); return { protocolVersion, ...value, canvas: value }; }
    const session = sessionOf(request), runId = identifier(request, 'runId'), body = parse(CancelRequestSchema, request.body); ownRun(session, runId);
    return idempotent(session, `cancelRun:${runId}`, body.requestId, body, false, async () => {
      const attempt = attempts.get(runId);
      attempt?.controller.abort(); runtime.cancel(runId);
      await attempt?.settled;
      // Evaluation-owned runs have no SavedAttempt. Wait for their runner cleanup too.
      const owners = [...session.evaluations].filter(id => evaluations.getEvaluation(id)?.slots.some(slot => slot.attempts.some(a => a.runId === runId)));
      await Promise.all(owners.map(id => evaluations.waitEvaluation(id)));
      // Runtime cancellation is a terminal latch, not proof that adapters have drained.
      // Scope this wait to its own preparation: queued cancellation must not wait
      // for another run in the same platform session and accidentally let it dispatch.
      if (attempt) await sourceDrains.get(attempt.request.dependencies)?.();
      await Promise.all(owners.map(id => { const dependencies = evaluationSources.get(id); return dependencies && sourceDrains.get(dependencies)?.(); }));
      return { protocolVersion, report: ownRun(session, runId) };
    });
  });
  app.post(route('evaluations'), request => {
    const session = sessionOf(request), body = parse(StartEvaluationRequestSchema, request.body);
    return idempotent(session, 'startEvaluation', body.requestId, body, true, () => {
      const claim = coordinator.legacyEnter(session.id, legacyWorkspace(request)), release = () => legacyAfterDrain(session.id, claim);
      try { const prepared = prepare(session, body), handle = unwrap(evaluations.startEvaluation(prepared)); session.evaluations.add(handle.evaluationId); evaluationSources.set(handle.evaluationId, prepared.dependencies); void evaluations.waitEvaluation(handle.evaluationId).finally(release).catch(() => {}); return { protocolVersion, handle }; } catch (error) { release(); throw error; }
    });
  });
  app.get(route('evaluation'), request => ({ protocolVersion, report: ownEvaluation(sessionOf(request), identifier(request, 'evaluationId')) }));
  app.post(route('resumeEvaluation'), request => {
    const session = sessionOf(request), id = identifier(request, 'evaluationId'), body = parse(ResumeEvaluationRequestSchema, request.body); ownEvaluation(session, id);
    return idempotent(session, `resume:${id}`, body.requestId, body, true, () => { const claim = coordinator.legacyEnter(session.id, legacyWorkspace(request)), release = () => legacyAfterDrain(session.id, claim); try { unwrap(evaluations.resumeEvaluation(id, body.requestId, body.slotIds)); void evaluations.waitEvaluation(id).finally(release).catch(() => {}); return { protocolVersion, report: ownEvaluation(session, id) }; } catch (error) { release(); throw error; } });
  });
  app.post(route('cancelEvaluation'), request => {
    const session = sessionOf(request), id = identifier(request, 'evaluationId'), body = parse(CancelRequestSchema, request.body); ownEvaluation(session, id);
    return idempotent(session, `cancelEvaluation:${id}`, body.requestId, body, false, async () => {
      evaluations.cancelEvaluation(id);
      await evaluations.waitEvaluation(id);
      const dependencies = evaluationSources.get(id);
      if (dependencies) await sourceDrains.get(dependencies)?.();
      return { protocolVersion, report: ownEvaluation(session, id) };
    });
  });
  app.get(route('content'), async request => {
    const contentSession = sessionOf(request), contentQuery = parse(z.strictObject({ runId: IdSchema }), request.query);
    if (canvas && await canvas.has(contentQuery.runId)) { const stored = await canvas.content(contentSession.id, canvasWorkspace(contentSession, request), contentQuery.runId, identifier(request, 'contentId')); if (!stored) throw new HttpFault(404, 'NOT_FOUND'); return { protocolVersion, runId: contentQuery.runId, contentRef: stored.ref, content: stored.value }; }
    const session = sessionOf(request), contentId = identifier(request, 'contentId'), { runId } = parse(z.strictObject({ runId: IdSchema }), request.query); ownRun(session, runId);
    const stored = runtime.getContent(runId, contentId) ?? host.evidence.getContent(session.id, runId, contentId);
    if (!stored) throw new HttpFault(404, 'NOT_FOUND');
    return { protocolVersion, runId, contentRef: stored.ref, content: stored.value };
  });
  app.get(route('events'), async (request, reply) => {
    const session = sessionOf(request), runId = identifier(request, 'runId');
    const canvasRun = canvas && await canvas.has(runId);
    if (canvasRun) await canvasOf().getRun(session.id, canvasWorkspace(session, request), runId); else ownRun(session, runId);
    const query = parse(z.strictObject({ afterSeq: z.string().regex(/^\d+$/).optional() }), request.query);
    const rawSeq = query.afterSeq ?? request.headers['last-event-id'] ?? '0';
    if (typeof rawSeq !== 'string' || !/^\d+$/.test(rawSeq) || !Number.isSafeInteger(Number(rawSeq))) throw new HttpFault(400, 'VALIDATION_FAILED');
    let afterSeq = Number(rawSeq);
    if (session.streams.size >= 4) throw new HttpFault(429, 'CAPACITY_EXCEEDED');
    reply.hijack();
    reply.raw.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', Connection: 'keep-alive' });
    let timer: ReturnType<typeof setTimeout> | undefined, closed = false, ticks = 0;
    const close = () => { if (closed) return; closed = true; if (timer) clearTimeout(timer); session.streams.delete(close); reply.raw.end(); };
    session.streams.add(close); reply.raw.once('close', close);
    const pump = async () => {
      if (closed) return;
      if (!sessions.get(session.id)) { close(); return; }
      const observation = canvasRun ? await canvasOf().observe(session.id, canvasWorkspace(session, request), runId, afterSeq) : runtime.observe(runId, afterSeq);
      if (!observation) { close(); return; }
      if (observation.events.length || observation.gap || !live(observation.status) || ticks++ % 100 === 0) {
        const writable = reply.raw.write(`id: ${observation.nextSeq}\ndata: ${JSON.stringify({ protocolVersion, observation })}\n\n`);
        afterSeq = observation.nextSeq;
        if (!live(observation.status)) { close(); return; }
        if (!writable) { reply.raw.once('drain', () => { void pump().catch(close); }); return; }
      }
      timer = setTimeout(() => { void pump().catch(close); }, 100); timer.unref();
    };
    void pump().catch(close);
  });
  if (options.webRoot) await app.register(fastifyStatic, { root: options.webRoot });
  const sweeper = setInterval(() => { sessions.sweep(); coordinator.sweep(); }, 1_000); sweeper.unref();
  // Close long-lived SSE sockets before Fastify waits for active HTTP connections.
  app.addHook('preClose', async () => { clearInterval(sweeper); coordinator.close(); await canvas?.cancelAll(); for (const session of liveSessions) { for (const controller of session.controllers) controller.abort(); runtime.cancelSession(session.id); } await Promise.all([...attempts.values()].map(a => a.settled)); await canvas?.close(); sessions.close(); });
  const desktopBackend = {
    async active() { return { active: !!canvas?.active() || coordinator.hasActiveWork() || [...liveSessions].some(session => session.pending > 0 || (legacyFlights.get(session.id) ?? 0) > 0 || [...session.runs].some(id => live(runtime.getReport(id)?.status ?? '')) || [...session.evaluations].some(id => live(evaluations.getEvaluation(id)?.status ?? ''))) }; },
    async cancel() { coordinator.close(); for (const session of liveSessions) { for (const controller of session.controllers) controller.abort(); runtime.cancelSession(session.id); for (const id of session.evaluations) evaluations.cancelEvaluation(id); } await canvas?.cancelAll(); },
    async drain() {
      await Promise.all([...attempts.values()].map(a => a.settled));
      await Promise.all([...liveSessions].flatMap(session => [...session.evaluations].map(id => evaluations.waitEvaluation(id))));
      await Promise.all([...liveSessions].map(session => new Promise<void>(resolve => legacyAfterDrain(session.id, resolve))));
      await coordinator.drain(); await canvas?.drain();
    },
    async restore({ target, connection, secret }: Parameters<import('./launcher-control').DesktopBackend['restore']>[0]) {
      if (!ConnectionTargetSchema.safeParse(target).success) throw new CanvasFault('CONNECTION_SCOPE', '连接恢复需要完整目标。', 403);
      const session = sessions.get(target.sessionId);
      if (!session || !canvasConfiguration || target.workspaceId !== canvasConfiguration.workspaceId || sessionWorkspaces.get(target.sessionId) !== target.workspaceId) throw new CanvasFault('CONNECTION_SCOPE', '连接恢复必须与当前会话和精确选择的连接一致。', 403);
      connectionUnlocked(session); selectedConnections.require(target, connection);
      const binding = unwrap(vault.service.bind({ sessionId: target.sessionId, bindingId: target.bindingId, endpoint: connection.endpoint, secret, expiresAt: new Date(session.absoluteExpiresAt).toISOString() }));
      session.bindings.add(target.bindingId); selectedConnections.bound(target, binding); return { restored: true as const, binding };
    },
  };
  registerDesktopBackend(app, desktopBackend);
  /** Trusted teaching controller only. No client-supplied receipt or new external call. */
  function acceptExistingRun(sessionId: string, runId: string, requestId: string) {
    const session = sessions.get(sessionId);
    if (!session) throw new HttpFault(401, 'SESSION_EXPIRED');
    ownRun(session, runId);
    const saved = attempts.get(runId);
    if (!saved?.result || saved.sessionId !== sessionId) throw new HttpFault(400, 'VALIDATION_FAILED');
    const handle = unwrap(evaluations.acceptExistingAttempt({ ...saved.request, requestId }, saved.attemptId, saved.result));
    session.evaluations.add(handle.evaluationId); return handle;
  }
  return { app, serviceInstance, desktopBackend, acceptExistingRun, sweepSessions: () => sessions.sweep(), sweepAgentSessions: () => coordinator.sweep() };
}
