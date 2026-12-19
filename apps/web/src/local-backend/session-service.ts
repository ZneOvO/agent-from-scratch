// 会话关卡在本地后端里的装配：可信编译、启动前的准备、交付检查，和每一关的会话控制（session-control.ts）。
// 运行记录的来源跟着宿主走：真实宿主写 real，演示的宿主写 test。交付检查只认 real，所以演示能跑，但成绩不算数。
import { PreparedRunSchema, SessionCompilationResponseSchema, SolutionSpecSchema } from '@agent-learning/contracts';
import type { SkillSnapshot } from '@agent-learning/contracts';
import type { CompileResult, Diagnostic, ExecutionProfile, FixedInput, LevelManifest, Result, RuntimeDependencies, SessionCompilationRequest, SessionCompilationResponse, SessionConfigurationSnapshot, SessionSubmissionService } from '@agent-learning/contracts';
import { COMPACTION_GROUP, compileSessionForExecution, configurationFingerprint } from '../../../../packages/authoring/src';
import { createCapabilityRegistry, stableJson as canonical } from '../../../../packages/capabilities/src';
import { createSessionDeliveryService } from '../../../../packages/evaluation/src/session-delivery';
import { verifyRealSessionSources } from '../../../../packages/integrations/src';
import type { IntegrationHost } from '../../../../packages/integrations/src';
import type { createCourseRegistration } from '../../../../packages/levels/server';
import { getSessionLevel } from '../../../../packages/levels/src/session-levels';
import type { SessionLevelDefinition } from '../../../../packages/levels/src/session-level';
import { createRuntimeService } from '../../../../packages/runtime/src';
import type { CredentialVault } from './credential-vault';
import type { PermissionPrompts } from './permission-prompt';
import { SessionControl, SessionFault } from './session-control';
import type { SessionHooks, SessionHost, SessionMemoryService, SessionRunResources } from './session-control';
import type { SessionProjectService } from './session-project';
import { createEvidenceRecorder } from './session-evidence';
import { createSessionDelivery } from './session-submissions';
import { SessionLease } from '../workspace/session-lease';
import type { SessionPresence } from '../workspace/session-presence';
import type { IndexedSessionStore } from '../workspace/session-store';

export interface SessionServiceOptions {
  host: IntegrationHost; vault: CredentialVault; registration: ReturnType<typeof createCourseRegistration>;
  /** 页面会话的 ID。key 的授权和运行记录都挂在它下面。 */
  principal: string;
  level(id: string, version: string): LevelManifest;
  noSecret(content: unknown): void;
  /** 第 1–4 关有没有正在进行的运行或评测。有的话会话关卡不能启动。 */
  canvasActive(): boolean;
  closed(): boolean;
  now?: () => number;
  /** 只给测试用。 */
  hooks?: SessionHooks;
  submissionService?: SessionSubmissionService;
  /** 只给测试用：正式登记以外的关卡。 */
  extraLevels?: readonly SessionLevelDefinition[];
}
export type { SessionHooks, SessionMemoryService } from './session-control';
export type { SessionProjectService } from './session-project';
/** skills：用 Skill 的关卡才给，读现在的可用列表。memory：用记忆的关卡才给，读写浏览器里的记忆。
 * permissions：第九关才给，门禁要问站长时确认卡挂在这里。project：第九关才给，派件程序。 */
export interface OpenSessionOptions { store: IndexedSessionStore; levelId: string; presence?: SessionPresence | undefined; ownerId?: string; selectedSession?: string | undefined; skills?: (() => Promise<SkillSnapshot>) | undefined; memory?: SessionMemoryService | undefined; permissions?: PermissionPrompts | undefined; project?: SessionProjectService | undefined; unattended?: ((topic: string) => boolean) | undefined }
const issue = (code: string, message: string): Diagnostic => ({ code, message, source: 'configuration', severity: 'error', path: [], retryable: false });
function unwrap<T>(result: Result<T>): T {
  if (result.ok) return result.value;
  throw new SessionFault('SESSION_SCOPE', 400, result.diagnostics.map(item => item.message).join('; '));
}
type TrustedSessionCompilation = { result: Extract<CompileResult, { ok: false }> } | { result: Extract<CompileResult, { ok: true }>; input: FixedInput; profile: ExecutionProfile; adapters: ReturnType<IntegrationHost['forRun']>; snapshot: SessionConfigurationSnapshot; fingerprint: string };

export function createSessionService(options: SessionServiceOptions) {
  const { host, vault, registration, principal } = options;
  const capabilities = createCapabilityRegistry();
  const runtime = createRuntimeService();
  const recorder = createEvidenceRecorder(host.origin);
  /** 预检和启动共用：只按登记的关卡和本地的连接说明来编译，不产生运行，也不发请求。 */
  async function compileTrustedSession(body: SessionCompilationRequest, skills?: SkillSnapshot, resources: SessionRunResources = {}): Promise<TrustedSessionCompilation> {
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
    if (!declared || body.maxModelCalls < declared.minimum || body.maxModelCalls > declared.maximum || body.maxModelCalls !== profile.limits.maxModelCalls || canonical(profile.adjustableModelCalls) !== canonical(declared) || profile.level.id !== manifest.id || profile.level.version !== manifest.version || !profile.allowedPurposes.includes('session') || canonical(profile.limits) !== canonical(authoring.rules.limits) || canonical({ ...profile.limits, maxModelCalls: declared.maximum }) !== canonical(manifest.challenge.limits)) throw new SessionFault('SESSION_SCOPE', 400);
    if (body.bindingRefs.length !== solution.bindings.length || new Set(body.bindingRefs.map(item => item.bindingId)).size !== body.bindingRefs.length) throw new SessionFault('SESSION_SCOPE', 400);
    const authorizations = solution.bindings.flatMap(binding => {
      const ref = body.bindingRefs.find(item => item.bindingId === binding.bindingId); if (!ref) throw new SessionFault('SESSION_SCOPE', 400);
      if (binding.kind === 'tool') { if (ref.generation !== null && ref.generation !== 0) throw new SessionFault('SESSION_SCOPE', 400); return []; }
      const authorization = unwrap(vault.service.authorize(principal, binding.bindingId, new URL(binding.endpoint).origin));
      if (authorization.generation !== ref.generation) throw new SessionFault('SESSION_SCOPE', 400, 'Existing credential binding generation has changed.');
      return [authorization];
    });
    // skills 是这次运行开始时存下的可用列表，read_skill 读的就是它；memory 是三个记忆工具改的那一份；project 是五个项目工具读改的派件程序。预检都不带，也不发请求。
    const { memory, project } = resources;
    const adapters = host.forRun(principal, authorizations, skills || memory || project ? { ...(skills ? { skills } : {}), ...(memory ? { memory } : {}), ...(project ? { project } : {}) } : undefined);
    const result = compileSessionForExecution({ solution: body.solution, baseline: authoring.baseline, rules: authoring.rules, capabilities, bindingDescriptions: solution.bindings.flatMap(binding => binding.kind === 'model' ? [adapters.model.describeBinding(binding)] : []), fixedInput: input, profile });
    if (!result.ok) return { result };
    const snapshot: SessionConfigurationSnapshot = { schemaVersion: '1.0.0', levelId: manifest.id, levelVersion: manifest.version, solution: result.solution, program: result.program, limits: profile.limits };
    return { result, input, profile, adapters, snapshot, fingerprint: await configurationFingerprint(snapshot) };
  }
  async function compile(request: SessionCompilationRequest): Promise<SessionCompilationResponse> {
    const compiled = await compileTrustedSession(request);
    return SessionCompilationResponseSchema.parse({ schemaVersion: '1.0.0', result: compiled.result, configurationFingerprint: 'snapshot' in compiled ? compiled.fingerprint : null, configuration: 'snapshot' in compiled ? compiled.snapshot : null });
  }
  const sessionHost: SessionHost = {
    runtime, recorder, hooks: options.hooks ?? {}, compile,
    noSecret: content => options.noSecret(content), canvasActive: () => options.canvasActive(), closed: () => options.closed(), now: options.now ?? Date.now,
    deliver: createSessionDelivery(recorder, options.submissionService ?? createSessionDeliveryService()),
    async prepare(configuration, topic, selectedInput, resources) {
      // 压缩不带任务：组件群不能读任务，编译时已经查过，这里填空文字。
      const compiled = await compileTrustedSession({ levelId: configuration.levelId, levelVersion: configuration.levelVersion, solution: configuration.solution, bindingRefs: configuration.bindingRefs, maxModelCalls: configuration.maxModelCalls, ...(configuration.budgetPolicy ? { budgetPolicy: configuration.budgetPolicy } : {}), topic, currentInput: selectedInput?.text ?? '' }, configuration.skills, resources);
      if (!('snapshot' in compiled)) throw new SessionFault('SESSION_SCOPE', 400, compiled.result.diagnostics.map(item => item.message).join('; '));
      const { result, snapshot, input, profile, adapters } = compiled;
      if (compiled.fingerprint !== configuration.configurationFingerprint) throw new SessionFault('SESSION_SCOPE', 400, 'Configuration fingerprint does not match the trusted compile.');
      const group = selectedInput ? undefined : result.program.groups?.find(item => item.groupId === COMPACTION_GROUP);
      if (!selectedInput && !group) throw new SessionFault('SESSION_COMPACTION_UNWIRED', 400, '压缩用的组件还没接好，请到“接线”里接好再试。');
      const evidence = host.evidence.forSession(principal);
      // 真实宿主的传输层必须是原装的：这样记成 real 的运行，请求确实是发给了真实模型和真实网页库。
      if (host.origin === 'real' && !verifyRealSessionSources({ sessionId: principal, model: adapters.model, tools: adapters.tools, evidenceSource: evidence })) throw new SessionFault('SESSION_EVIDENCE_INVALID');
      await options.hooks?.beforePrepared?.();
      const prepared = PreparedRunSchema.parse({ preparedRunId: crypto.randomUUID(), program: result.program, bindings: result.program.bindings, input, limits: group ? { ...profile.limits, maxModelCalls: 1, maxToolCalls: 0 } : profile.limits, ...(group ? { groupId: group.groupId } : {}), contextMeasurement: profile.contextMeasurement ?? 'wireMessages', environmentId: crypto.randomUUID(), evidenceOrigin: host.origin });
      const dependencies: RuntimeDependencies = { sessionId: principal, capabilities, model: adapters.model, tools: adapters.tools, authorize: (bindingId, kind) => options.closed() ? { ok: false, diagnostics: [issue('SESSION_EXPIRED', 'Local credential session has expired.')] } : adapters.authorize(bindingId, kind), redact: value => vault.transport.redactor(principal).redact(value), ...(adapters.workspaces ? { workspaces: adapters.workspaces } : {}) };
      return { prepared, dependencies, snapshot, evidence };
    },
  };
  const controls = new Set<SessionControl>();
  // 这个页面的标识。几个会话关卡共用一个占用标记：同一时间只能有一次运行。
  let shared: { lease: SessionLease; store: IndexedSessionStore } | undefined;
  return {
    /** 打开一关的会话。同一个页面里每关打开一次。 */
    async open({ store, levelId, presence, selectedSession, skills, memory, permissions, project, unattended, ownerId = crypto.randomUUID() }: OpenSessionOptions): Promise<SessionControl> {
      const definition = getSessionLevel(levelId) ?? options.extraLevels?.find(item => item.level.id === levelId); if (!definition) throw new SessionFault('SESSION_SCOPE', 404);
      if (!shared || shared.store !== store) { shared = { store, lease: new SessionLease(store, await store.workspaceId(), ownerId) }; presence?.announce(shared.lease.ownerId); }
      const control = SessionControl.open(sessionHost, { definition, store, lease: shared.lease, presence, selectedSession, skills, memory, permissions, project, unattended }); controls.add(control); return control;
    },
    /**
     * 页面看运行过程用的三样：报告、事件、调用内容。它们和第 1–4 关走同一组 `/runs/...` 接口。
     * 只在这个页面存活期间查得到；刷新以后页面改读已经保存的运行记录。
     */
    runs: {
      report: (runId: string) => runtime.getReport(runId),
      observe: (runId: string, afterSeq: number) => runtime.observe(runId, afterSeq),
      content: (runId: string, contentId: string) => runtime.getContent(runId, contentId) ?? host.evidence.getContent(principal, runId, contentId),
    },
    active: () => [...controls].some(control => control.running()),
    async drain() {
      const deadline = Date.now() + 14_000;
      while ([...controls].some(control => control.running())) { if (Date.now() >= deadline) throw new Error('Session archive or transport has not drained.'); await new Promise(resolve => setTimeout(resolve, 10)); }
      await Promise.all([...controls].map(control => control.flush().catch(() => undefined)));
    },
    close() { for (const control of controls) control.shutdown(); shared?.lease.close(); },
  };
}
export type SessionService = ReturnType<typeof createSessionService>;
