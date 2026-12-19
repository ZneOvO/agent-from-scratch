import { DELEGATE_TOOL, DELEGATE_TOOL_VERSION, MEMORY_TOOL_NAMES, PROJECT_TOOL_NAMES, PROJECT_TOOL_VERSION, NonSensitiveJsonSchema, SESSION_LEGACY_BUDGET, SessionBudgetPolicySchema, sha256Hex, type SessionBudgetPolicy } from '@agent-learning/contracts';
import type { ApplicationRegistration, CapabilityRegistry, CasePlan, CourseManifest, DependencySnapshot, ExecutionProfile, FixedInput, Judge, Result, RunPurpose, TaskEnvironment, VersionedRef } from '@agent-learning/contracts';
import { createCapabilityRegistry } from '../../capabilities/src';
import { createEnvironmentRegistry, createModelInputEnvironment } from '../../environments/src';
import { createJudgeRegistry } from '../../evaluation/src';
import { createLevelCatalog, publishedPackages, courseMetadata, connectModelInput, connectModelInputProblem, MEMORY_TOOL_VERSION, READ_SKILL_VERSION } from '../src';
import type { PublicLevelPackage } from '../src';
import { validatePackage } from './validation';
import { createComposeMessagesPackage } from './compose-messages';
import { createCallToolsPackage } from './call-tools';
import { createBuildLoopPackage } from './build-loop';
import { createSessionControlPackage } from './session-control';
import { createContextManagementPackage } from './context-management';
import { createSkillsPackage } from './skills-resources';
import { createMemoryPackage } from './memory';
import { createCodingPackage } from './coding';
import { createSubagentsPackage } from './subagents';
import { createIntegratedPackage } from './integrated';
export { createSessionControlPackage, createSessionSubmissionService } from './session-control';
export { createContextManagementPackage } from './context-management';
export { createSkillsPackage } from './skills-resources';
export { createMemoryPackage } from './memory';
export { createCodingPackage } from './coding';
export { createSubagentsPackage } from './subagents';
export { createIntegratedPackage } from './integrated';
export { createSessionLevelPackage } from './session-level';
export type { SessionLevelPackageOptions } from './session-level';
export { createComposeMessagesPackage } from './compose-messages';
export { createBuildLoopPackage } from './build-loop';
export { createCallToolsPackage } from './call-tools';
export { validatePackage } from './validation';

export interface BackendLevelPackage {
  public: PublicLevelPackage; environment: TaskEnvironment; judge: Judge;
  profile: ExecutionProfile;
  resolveAuthoring?: NonNullable<ApplicationRegistration['resolveAuthoring']>;
  validateRetainedInput?: NonNullable<ApplicationRegistration['validateRetainedInput']>;
  resolveCases(input: FixedInput, purpose: RunPurpose): Result<CasePlan[]>;
  /** 旧预算（单次回复 4096）时用的那一份包。只有第五关有：它开放时用的是旧预算，没写明预算的方案按它算。 */
  legacyBudget?: () => BackendLevelPackage;
}
const fail = (code: string, message: string, path: string[] = []): Result<never> => ({ ok: false, diagnostics: [{ code, message, path, source: 'configuration', severity: 'error', retryable: false }] });
/**
 * 课程目录在方案身份里的样子，固定成 0.5.0 的内容。
 * 目录文字和产品版本号不影响方案怎么运行，但第五关开放时已经把它们算进了配置指纹。
 * 固定住以后，登记新关卡、升版本号不会平白让指纹变掉。
 */
const COURSE_IDENTITY = { id: 'agent-learning', version: '1.2.0', productVersion: '0.5.0', title: '从零开始的 Agent 学习', futureRoute: [{ title: '已开放 · 前五关', description: '连接模型 → 组装消息 → 调用工具 → 搭建循环 → 会话与运行控制。' }, { title: '第六至十一关 · 尚未开放', description: '上下文管理与压缩 → Skill 与项目资源 → 长期记忆 → 编程工具与权限 → 子 Agent → 综合挑战。' }], levels: ['connect-model', 'compose-messages', 'call-tools', 'build-loop', 'session-control'].map(id => ({ id, version: '1.0.0' })) };
export function dependency(kind: DependencySnapshot['kind'], ref: VersionedRef, value: unknown): DependencySnapshot {
  const content = NonSensitiveJsonSchema.parse(value);
  return { kind, id: ref.id, version: ref.version, digest: sha256Hex(JSON.stringify(content)), content };
}
/** Judge code stays in the server entry; snapshots include only the disclosed rule. */
export function createConnectModelPackage(): BackendLevelPackage {
  const content = structuredClone(publishedPackages[0]!); const level = content.level;
  const judge: Judge = { ...level.evaluator, judge(report, evidence) {
    const calls = evidence.calls.filter(call => call.kind === 'model'); const call = calls[0];
    const response = evidence.modelResponses.find(item => item.callId === call?.callId);
    const intact = report.status === 'completed' && calls.length === 1 && evidence.calls.length === 1 && evidence.runId === report.runId && call?.runId === report.runId && call.status === 'completed' && report.calls.some(item => item.callId === call.callId && item.status === 'completed') && response?.completion === 'complete' && Boolean(response.finishReason);
    const hasText = Boolean(response?.message.content?.trim());
    return { outcome: !intact ? 'inconclusive' : hasText ? 'success' : 'failure', summary: !intact ? '回复未完成。停止、超时或断连的部分文字不通关；已有成绩保留。' : !hasText ? '请求已结束，但未收到非空文本回复。' : response?.finishReason === 'length' ? '连接成功，收到完整结束信号；回复达到长度上限。' : '连接成功，收到真实完整非空回复。', diagnostics: [], evidenceRefs: evidence.artifacts };
  } };
  const cases = (input: FixedInput): CasePlan[] => [{ caseId: 'first-complete-response', slotId: 'connection', seed: 'learner-input', input: structuredClone(input), scenarioConfig: {} }];
  const profile: ExecutionProfile = { level: { id: level.id, version: level.version }, origin: 'production', scenario: level.scenario, evaluator: level.evaluator, scenarioConfig: {}, evaluatorConfig: {}, cases: cases(connectModelInput()), evaluation: level.evaluation, limits: level.challenge.limits, allowedPurposes: level.allowedPurposes, requiredEvidenceOrigin: 'real', dependencies: [
    dependency('level', level, level), dependency('scenario', level.scenario, { kind: 'fixed-model-input', version: '1.0.0' }), dependency('evaluator', level.evaluator, { rule: level.challenge.goal, restrictions: level.challenge.restrictions }),
    dependency('view', { id: level.authoring.view.kind, version: level.authoring.view.version }, { kind: level.authoring.view.kind, version: level.authoring.view.version, slots: level.authoring.rules.editableSlots }),
    ...[...content.teaching, ...content.hints].map(item => dependency('resource', item, item))
  ] };
  return { public: content, environment: createModelInputEnvironment(), judge, profile,
    resolveCases(input, purpose) {
      if (purpose !== 'evaluation') return fail('PURPOSE_NOT_ALLOWED', '第一关每次运行都检验本次连接，不提供额外探测或自动重试。');
      const prompt = input.task.prompt;
      if (typeof prompt !== 'string' || Object.keys(input.task).some(key => key !== 'prompt') || input.messages.length !== 1 || input.messages[0]?.role !== 'user' || input.messages[0].content !== prompt) return fail('FIRST_INPUT', '第一关只能发送当前输入，不能附加历史、system 或额外任务参数。', ['input']);
      const problem = connectModelInputProblem(prompt);
      if (problem) return fail(problem.code, problem.message, ['input', 'task', 'prompt']);
      return { ok: true, value: cases(input) };
    }
  };
}
/** This is the real registration path; architecture tests inject local packages,
 * registries and test profiles without exporting them from the production catalog. */
export function createCourseRegistration(options: { packages?: readonly BackendLevelPackage[]; /** 正式关卡以外再加几关。只给测试用。 */ extra?: readonly BackendLevelPackage[]; capabilities?: CapabilityRegistry; views?: readonly VersionedRef[]; tools?: readonly VersionedRef[]; metadata?: Omit<CourseManifest, 'levels'> } = {}): ApplicationRegistration & { getExecutionProfile(id: string, version: string): ExecutionProfile | undefined } {
  const entries = options.packages ?? [createConnectModelPackage(), createComposeMessagesPackage(), createCallToolsPackage(), createBuildLoopPackage(), createSessionControlPackage(), createContextManagementPackage(), createSkillsPackage(), createMemoryPackage(), createCodingPackage(), createSubagentsPackage(), createIntegratedPackage(), ...options.extra ?? []]; const metadata = options.metadata ?? courseMetadata;
  const catalog = createLevelCatalog(entries.map(item => item.public), metadata);
  const unique = <T extends VersionedRef>(items: T[]) => [...new Map(items.map(item => [`${item.id}@${item.version}`, item])).values()];
  const environments = createEnvironmentRegistry(unique(entries.map(item => item.environment)));
  const judges = createJudgeRegistry(unique(entries.map(item => item.judge)));
  for (const entry of entries) {
    const result = validatePackage(entry.public.level, entry.profile, { catalog, environments, judges, capabilities: options.capabilities ?? createCapabilityRegistry(), views: options.views ?? [{ id: 'connect-model', version: '1.0.0' }, { id: 'compose-messages', version: '1.0.0' }, { id: 'call-tools', version: '1.0.0' }, { id: 'build-loop', version: '1.0.0' }, { id: 'session', version: '1.0.0' }], tools: options.tools ?? [{ id: 'read_webpage', version: '1.0.0' }, { id: 'read_skill', version: READ_SKILL_VERSION }, ...MEMORY_TOOL_NAMES.map(id => ({ id, version: MEMORY_TOOL_VERSION })), ...PROJECT_TOOL_NAMES.map(id => ({ id, version: PROJECT_TOOL_VERSION })), { id: DELEGATE_TOOL, version: DELEGATE_TOOL_VERSION }] });
    if (!result.ok) throw new Error(result.diagnostics.map(item => `${item.code}: ${item.message}`).join('\n'));
  }
  const find = (id: string, version: string, budgetPolicy?: SessionBudgetPolicy) => {
    const entry = entries.find(item => item.public.level.id === id && item.public.level.version === version);
    if (!entry?.legacyBudget) return entry;
    const policy = SessionBudgetPolicySchema.parse(budgetPolicy ?? SESSION_LEGACY_BUDGET);
    if (policy !== SESSION_LEGACY_BUDGET) return entry;
    const historical = entry.legacyBudget();
    return { ...historical, profile: { ...historical.profile, origin: entry.profile.origin, requiredEvidenceOrigin: entry.profile.requiredEvidenceOrigin } };
  };
  const profileFor = (entry: BackendLevelPackage): ExecutionProfile => ({ ...structuredClone(entry.profile), dependencies: [...structuredClone(entry.profile.dependencies), dependency('course', { id: metadata.id, version: metadata.version }, options.packages || options.metadata ? catalog.getCourse(metadata.version) : COURSE_IDENTITY)] });
  return { catalog, environments, judges, getExecutionProfile: (id, version) => { const entry = entries.find(item => item.public.level.id === id && item.public.level.version === version); return entry ? profileFor(entry) : undefined; },
    resolveSessionLevel(level, budgetPolicy) { return structuredClone(find(level.id, level.version, budgetPolicy)?.public.level ?? level); },
    resolveAuthoring(level, solution, input, budgetPolicy) {
      const entry = find(level.id, level.version, budgetPolicy);
      return entry?.resolveAuthoring ? entry.resolveAuthoring(level, solution, input) : { ok: true, value: { baseline: structuredClone(level.starter.template), rules: structuredClone(level.authoring.rules) } };
    },
    validateRetainedInput(level, input, source) {
      const entry = find(level.id, level.version);
      return entry?.validateRetainedInput ? entry.validateRetainedInput(level, input, source) : { ok: true, value: null };
    },
    resolveProfile(level, input, purpose, budgetPolicy) {
      const entry = find(level.id, level.version, budgetPolicy); if (!entry) return fail('LEVEL_UNREGISTERED', '关卡尚未发布。');
      if (!entry.public.level.allowedPurposes.includes(purpose)) return fail('PURPOSE_NOT_ALLOWED', '此关卡不支持这个运行目的。');
      const resolved = entry.resolveCases(input, purpose); if (!resolved.ok) return resolved;
      return { ok: true, value: { ...profileFor(entry), cases: structuredClone(resolved.value), ...(entry.profile.adjustableModelCalls ? { limits: { ...entry.profile.limits, maxModelCalls: Number(input.task.maxModelCalls) } } : {}) } };
    }
  };
}
export function getExecutionProfile(id: string, version: string): ExecutionProfile | undefined { return createCourseRegistration().getExecutionProfile(id, version); }
