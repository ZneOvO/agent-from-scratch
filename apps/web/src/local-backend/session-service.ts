// 第五关在本地后端里的装配：可信编译、启动前的准备、调度器和交付检查。
// 可信编译和启动准备从 apps/server/src/application.ts 搬来，教学规则一条没改。
// 和原来不一样的地方：
// - 没有"生产 / 测试"两种模式。运行记录的来源跟着宿主走：真实宿主写 real，体验模式的宿主写 test。
//   交付检查只认 real，所以体验模式能跑第五关，但过不了交付。
// - 证据不签名（见 session-evidence.ts）。
// - 没有心跳判定：页面和后端在同一个进程里，页面没了后端也没了。
import { PreparedRunSchema, SessionCompilationResponseSchema, SolutionSpecSchema } from '@agent-learning/contracts';
import type { CompileResult, Diagnostic, ExecutionProfile, FixedInput, LevelManifest, Result, RuntimeDependencies, SessionCompilationRequest, SessionCompilationResponse, SessionConfigurationSnapshot, SessionSubmissionService } from '@agent-learning/contracts';
import { compileSessionForExecution, configurationFingerprint } from '../../../../packages/authoring/src';
import { createCapabilityRegistry, stableJson as canonical } from '../../../../packages/capabilities/src';
import { createSessionSubmissionService } from '../../../../packages/evaluation/src/session-submission';
import { verifyRealSessionSources } from '../../../../packages/integrations/src';
import type { IntegrationHost } from '../../../../packages/integrations/src';
import type { createCourseRegistration } from '../../../../packages/levels/server';
import { createRuntimeService } from '../../../../packages/runtime/src';
import type { CredentialVault } from './credential-vault';
import { AgentSessionCoordinator, SessionFault } from './session-coordinator';
import type { CoordinatorOptions, SessionTiming } from './session-coordinator';
import { createEvidenceRecorder } from './session-evidence';
import { SessionSubmissions } from './session-submissions';

export interface SessionServiceOptions {
  host: IntegrationHost; vault: CredentialVault; registration: ReturnType<typeof createCourseRegistration>;
  /** 页面会话的 ID。key 的授权和运行记录都挂在它下面。 */
  principal: string;
  level(id: string, version: string): LevelManifest;
  noSecret(content: unknown): void;
  /** 第 1–4 关有没有正在进行的运行或评测。有的话第五关不能启动。 */
  canvasActive(): boolean;
  closed(): boolean;
  now?: () => number;
  /** 只给测试用。 */
  timing?: SessionTiming;
  hooks?: SessionHooks;
  submissionService?: SessionSubmissionService;
}
/** 只给测试用：在调度的几个节点上停一下，用来验证抢先和停止的先后顺序。 */
export interface SessionHooks extends Pick<CoordinatorOptions, 'afterSupplementBoundary' | 'beforeTerminalArchive'> { beforePrepared?(): Promise<void> }
const issue = (code: string, message: string): Diagnostic => ({ code, message, source: 'configuration', severity: 'error', path: [], retryable: false });
function unwrap<T>(result: Result<T>): T {
  if (result.ok) return result.value;
  throw new SessionFault('SESSION_SCOPE', 400, null, result.diagnostics.map(item => item.message).join('; '));
}
type TrustedSessionCompilation = { result: Extract<CompileResult, { ok: false }> } | { result: Extract<CompileResult, { ok: true }>; input: FixedInput; profile: ExecutionProfile; adapters: ReturnType<IntegrationHost['forRun']>; snapshot: SessionConfigurationSnapshot; fingerprint: string };

export function createSessionService(options: SessionServiceOptions) {
  const { host, vault, registration, principal } = options;
  const capabilities = createCapabilityRegistry();
  const runtime = createRuntimeService();
  const recorder = createEvidenceRecorder(host.origin);
  /** 预检和启动共用：只按登记的关卡和本地的连接说明来编译，不产生运行，也不发请求。 */
  async function compileTrustedSession(body: SessionCompilationRequest): Promise<TrustedSessionCompilation> {
    if (options.closed()) throw new SessionFault('SESSION_RUN_ENDED');
    options.noSecret(body);
    const published = options.level(body.levelId, body.levelVersion);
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
    // 原来这里还要求"运行模式"和记录来源对得上。本地后端没有运行模式，来源由宿主决定，交付时再检查。
    if (!declared || declared.maximum !== 8 || body.maxModelCalls !== profile.limits.maxModelCalls || canonical(profile.adjustableModelCalls) !== canonical(declared) || profile.level.id !== manifest.id || profile.level.version !== manifest.version || !profile.allowedPurposes.includes('session') || canonical(profile.limits) !== canonical(authoring.rules.limits) || canonical({ ...profile.limits, maxModelCalls: declared.maximum }) !== canonical(manifest.challenge.limits)) throw new SessionFault('SESSION_SCOPE', 400);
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
  const coordinator: AgentSessionCoordinator = new AgentSessionCoordinator({
    runtime, recorder, interrupt: runId => { runtime.interrupt(runId); },
    ...(options.now ? { now: options.now } : {}), ...(options.timing ? { timing: options.timing } : {}),
    ...(options.hooks?.afterSupplementBoundary ? { afterSupplementBoundary: options.hooks.afterSupplementBoundary } : {}),
    ...(options.hooks?.beforeTerminalArchive ? { beforeTerminalArchive: options.hooks.beforeTerminalArchive } : {}),
    validPrincipal: () => !options.closed(),
    legacyActive: () => options.canvasActive(),
    async prepare(_principal, body, selectedInput) {
      const compiled = await compileTrustedSession({ schemaVersion: '1.0.0', workspaceId: body.workspaceId, levelId: body.levelId, levelVersion: body.levelVersion, solution: body.solution, bindingRefs: body.bindingRefs, maxModelCalls: body.maxModelCalls, ...(body.budgetPolicy ? { budgetPolicy: body.budgetPolicy } : {}), topic: coordinator.read(principal, body.workspaceId, body.agentSessionId).archive.session.topic, currentInput: selectedInput.text });
      if (!('snapshot' in compiled)) throw new SessionFault('SESSION_SCOPE', 400, null, compiled.result.diagnostics.map(item => item.message).join('; '));
      const { result, snapshot, input, profile, adapters } = compiled;
      if (compiled.fingerprint !== body.configurationFingerprint) throw new SessionFault('SESSION_SCOPE', 400, null, 'Configuration fingerprint does not match the trusted compile.');
      const evidence = host.evidence.forSession(principal);
      // 真实宿主的传输层必须是原装的：这样记成 real 的运行，请求确实是发给了真实模型和真实网页库。
      if (host.origin === 'real' && !verifyRealSessionSources({ sessionId: principal, model: adapters.model, tools: adapters.tools, evidenceSource: evidence })) throw new SessionFault('SESSION_EVIDENCE_INVALID');
      await options.hooks?.beforePrepared?.();
      const prepared = PreparedRunSchema.parse({ preparedRunId: crypto.randomUUID(), program: result.program, bindings: result.program.bindings, input, limits: profile.limits, contextMeasurement: profile.contextMeasurement ?? 'wireMessages', environmentId: crypto.randomUUID(), evidenceOrigin: host.origin });
      const dependencies: RuntimeDependencies = { sessionId: principal, capabilities, model: adapters.model, tools: adapters.tools, authorize: (bindingId, kind) => options.closed() ? { ok: false, diagnostics: [issue('SESSION_EXPIRED', 'Local credential session has expired.')] } : adapters.authorize(bindingId, kind), redact: value => vault.transport.redactor(principal).redact(value) };
      return { prepared, dependencies, snapshot, evidence };
    },
  });
  const submissions = new SessionSubmissions(coordinator, recorder, options.submissionService ?? createSessionSubmissionService());
  // 存盘确认超时由这个定时器发现。阶段 6 去掉"先存盘再确认"的握手以后，它也一起去掉。
  const sweeper = setInterval(() => { coordinator.sweep(); }, 1_000);
  return {
    coordinator, submissions,
    async compileSession(body: SessionCompilationRequest): Promise<SessionCompilationResponse> {
      const compiled = await compileTrustedSession(body);
      return SessionCompilationResponseSchema.parse({ schemaVersion: '1.0.0', result: compiled.result, configurationFingerprint: 'snapshot' in compiled ? compiled.fingerprint : null, configuration: 'snapshot' in compiled ? compiled.snapshot : null });
    },
    /**
     * 第五关页面看运行过程用的三样：报告、事件、调用内容。它们和第 1–4 关走同一组 `/runs/...` 接口。
     * 只在这个页面存活期间查得到；刷新以后页面改读已经保存的运行记录。
     */
    runs: {
      report: (runId: string) => runtime.getReport(runId),
      observe: (runId: string, afterSeq: number) => runtime.observe(runId, afterSeq),
      content: (runId: string, contentId: string) => runtime.getContent(runId, contentId) ?? host.evidence.getContent(principal, runId, contentId),
    },
    active: () => coordinator.hasActiveWork(),
    drain: () => coordinator.drain(),
    close() { clearInterval(sweeper); coordinator.close(); },
  };
}
export type SessionService = ReturnType<typeof createSessionService>;
