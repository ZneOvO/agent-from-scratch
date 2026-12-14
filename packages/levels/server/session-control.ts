import { SolutionSpecSchema, sessionControlLimits, ExecutionProfileSchema, LevelManifestSchema, SESSION_CURRENT_BUDGET, SESSION_LEGACY_BUDGET, SessionBudgetPolicySchema, type SessionBudgetPolicy } from '@agent-learning/contracts';
import type { CasePlan, ExecutionProfile, Result } from '@agent-learning/contracts';
import { createModelInputEnvironment } from '../../environments/src';
import { sessionControlLevel, sessionControlTeaching, sessionControlHints, sessionControlRules, sessionFixedInput, SESSION_CONTROL_ADJUSTABLE_MODEL_CALLS } from '../src/session-control';
import legacy from './session-legacy-v1.json';
import { dependency } from './index';
import type { BackendLevelPackage } from './index';
export { createSessionSubmissionService } from '../../evaluation/src/session-submission';
const fail = (message: string): Result<never> => ({ ok: false, diagnostics: [{ code: 'SESSION_COURSE_INPUT', message, source: 'configuration', severity: 'error', retryable: false, path: ['input'] }] });
export function createSessionControlPackage(budgetPolicy: SessionBudgetPolicy = SESSION_CURRENT_BUDGET): BackendLevelPackage {
  SessionBudgetPolicySchema.parse(budgetPolicy);
  const old = budgetPolicy === SESSION_LEGACY_BUDGET;
  const level = old ? LevelManifestSchema.parse(legacy.public.level) : structuredClone(sessionControlLevel);
  const content = { level, teaching: structuredClone(old ? legacy.public.teaching : sessionControlTeaching), hints: structuredClone(old ? legacy.public.hints : sessionControlHints) };
  const modelEnvironment = createModelInputEnvironment();
  const caseFor = (input: CasePlan['input']): CasePlan[] => [{ caseId: 'session-two-works', slotId: 'combined', seed: 'fixed-actual-session', input: structuredClone(input), scenarioConfig: {} }];
  const profile: ExecutionProfile = { level: { id: level.id, version: level.version }, origin: 'production', scenario: level.scenario, evaluator: level.evaluator, scenarioConfig: {}, evaluatorConfig: {}, cases: caseFor(sessionFixedInput()), evaluation: level.evaluation, limits: sessionControlLimits(6, budgetPolicy), contextMeasurement: 'wireMessages', adjustableModelCalls: SESSION_CONTROL_ADJUSTABLE_MODEL_CALLS, allowedPurposes: ['session'], requiredEvidenceOrigin: 'real', dependencies: [dependency('level', level, level), dependency('scenario', level.scenario, { kind: 'controlled-session-input', savedHistory: 'explicit-load', noDynamicInput: true }), dependency('evaluator', level.evaluator, { kind: 'pure-fixed-dual-submission', rule: { trials: 1, requiredSuccesses: 1 } }), ...[...content.teaching, ...content.hints].map(item => dependency('resource', item, item))] };
  // The legacy dependency bundle is copied byte-for-byte from ca08e4b. No new
  // resource enters old fingerprints. Course is appended once by the registration.
  if (old) profile.dependencies = ExecutionProfileSchema.parse(legacy.profile).dependencies.filter(item => item.kind !== 'course');
  return { public: content, profile, environment: { ...level.scenario, prepare: modelEnvironment.prepare.bind(modelEnvironment), collectEvidence: modelEnvironment.collectEvidence.bind(modelEnvironment), dispose: modelEnvironment.dispose.bind(modelEnvironment) }, judge: { ...level.evaluator, judge: () => ({ outcome: 'inconclusive', summary: '本关只交付已有双作品，不提供生成型evaluation；请使用/submissions。', diagnostics: [], evidenceRefs: [] }) },
    resolveCases(input, purpose) {
      if (purpose !== 'session' || typeof input.task.currentInput !== 'string' || !['arithmetic', 'conditionals'].includes(String(input.task.topic)) || typeof input.task.maxModelCalls !== 'number' || Object.keys(input.task).some(key => !['currentInput', 'topic', 'maxModelCalls'].includes(key)) || JSON.stringify(input.messages) !== JSON.stringify([{ role: 'user', content: input.task.currentInput }]) || input.conversationRevisionId !== null || input.conversationGeneration !== null) return fail('本关只接受当前Session输入、主题与2–8预算；历史必须通过显式load装入。');
      try { sessionControlLimits(input.task.maxModelCalls); } catch { return fail('模型调用只能是2–8整数，默认6。'); }
      return { ok: true, value: caseFor(input) };
    },
    resolveAuthoring(_manifest, raw, input) {
      const parsed = SolutionSpecSchema.safeParse(raw); if (!parsed.success) return fail('方案版本或结构无效。');
      const solution = parsed.data, nodes = solution.agents[0]!.flow.nodes;
      const round = nodes.some(node => node.kind === 'session.nextTask' || node.kind === 'session.control') ? 5 : nodes.some(node => node.kind === 'session.takeSupplements') ? 4 : nodes.some(node => node.kind === 'session.load') ? 3 : nodes.some(node => node.kind === 'session.save') ? 2 : 1;
      try { return { ok: true, value: { baseline: solution, rules: sessionControlRules(round, Number(input?.task.maxModelCalls ?? 6), solution, budgetPolicy) } }; } catch { return fail('运行预算无效。'); }
    }
  };
}
