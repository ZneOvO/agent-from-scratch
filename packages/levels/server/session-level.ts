// 会话关卡的服务端包：按一份关卡定义（../src/session-level.ts）生成编译规则、输入检查和执行绑定。
// 会话关卡不在运行时判分：交付检查读已经做好的作品，规则在 packages/evaluation。
import { SolutionSpecSchema } from '@agent-learning/contracts';
import type { CasePlan, DependencySnapshot, ExecutionProfile, JsonObject, LevelManifest, Result, SessionBudgetPolicy, TeachingContent } from '@agent-learning/contracts';
import { createModelInputEnvironment } from '../../environments/src';
import { roundOfSolution } from '../src/session-level';
import type { SessionLevelDefinition } from '../src/session-level';
import { dependency } from './index';
import type { BackendLevelPackage } from './index';

export interface SessionLevelPackageOptions {
  teaching: TeachingContent[]; hints: TeachingContent[];
  /** 评测案例的身份，和写进方案身份的任务、评测说明。 */
  identity: { caseId: string; seed: string; scenario: JsonObject; evaluator: JsonObject };
  /** 教学文字要不要算进方案身份。只有第五关要：它开放时就是这样，改了会让已有的作品作废。新关卡不要。 */
  teachingInIdentity?: boolean;
  budgetPolicy?: SessionBudgetPolicy;
  /** 换掉清单或整套依赖，只给第五关的旧预算用。 */
  level?: LevelManifest; dependencies?: DependencySnapshot[];
}
const fail = (message: string): Result<never> => ({ ok: false, diagnostics: [{ code: 'SESSION_COURSE_INPUT', message, source: 'configuration', severity: 'error', retryable: false, path: ['input'] }] });
export function createSessionLevelPackage(definition: SessionLevelDefinition, options: SessionLevelPackageOptions): BackendLevelPackage {
  const level = structuredClone(options.level ?? definition.level), { teaching, hints, identity, budgetPolicy } = options, { minimum, maximum, default: usual } = definition.modelCalls;
  const modelEnvironment = createModelInputEnvironment(), topics = definition.topics.map(topic => topic.id);
  const casesFor = (input: CasePlan['input']): CasePlan[] => [{ caseId: identity.caseId, slotId: 'combined', seed: identity.seed, input: structuredClone(input), scenarioConfig: {} }];
  const profile: ExecutionProfile = { level: { id: level.id, version: level.version }, origin: 'production', scenario: level.scenario, evaluator: level.evaluator, scenarioConfig: {}, evaluatorConfig: {}, cases: casesFor(definition.fixedInput(topics[0]!, '准备资料任务', usual)), evaluation: level.evaluation, limits: definition.limits(usual, budgetPolicy), contextMeasurement: 'wireMessages',
    adjustableModelCalls: { field: 'maxModelCalls', minimum, maximum, default: usual }, allowedPurposes: ['session'], requiredEvidenceOrigin: 'real',
    dependencies: options.dependencies ?? [dependency('level', level, level), dependency('scenario', level.scenario, identity.scenario), dependency('evaluator', level.evaluator, identity.evaluator), ...(options.teachingInIdentity ? [...teaching, ...hints].map(item => dependency('resource', item, item)) : [])] };
  return {
    public: { level, teaching, hints }, profile,
    environment: { ...level.scenario, prepare: modelEnvironment.prepare.bind(modelEnvironment), collectEvidence: modelEnvironment.collectEvidence.bind(modelEnvironment), dispose: modelEnvironment.dispose.bind(modelEnvironment) },
    judge: { ...level.evaluator, judge: () => ({ outcome: 'inconclusive', summary: '会话关卡只检查已经做好的作品，不在运行时评分。', diagnostics: [], evidenceRefs: [] }) },
    resolveCases(input, purpose) {
      const { currentInput, topic, maxModelCalls } = input.task;
      if (purpose !== 'session' || typeof currentInput !== 'string' || typeof topic !== 'string' || !topics.includes(topic) || Object.keys(input.task).some(key => !['currentInput', 'topic', 'maxModelCalls'].includes(key)) || JSON.stringify(input.messages) !== JSON.stringify([{ role: 'user', content: currentInput }]) || input.conversationRevisionId !== null || input.conversationGeneration !== null) return fail('这一关只接受会话里的当前任务；以前的对话要在接线里载入。');
      if (typeof maxModelCalls !== 'number' || !Number.isInteger(maxModelCalls) || maxModelCalls < minimum || maxModelCalls > maximum) return fail(`每次运行调用模型的次数要是 ${minimum}–${maximum} 的整数。`);
      return { ok: true, value: casesFor(input) };
    },
    resolveAuthoring(_manifest, raw, input) {
      const parsed = SolutionSpecSchema.safeParse(raw); if (!parsed.success) return fail('方案版本或结构无效。');
      try { return { ok: true, value: { baseline: parsed.data, rules: definition.rules(roundOfSolution(definition, parsed.data), Number(input?.task.maxModelCalls ?? usual), parsed.data, budgetPolicy) } }; } catch { return fail('运行预算无效。'); }
    },
  };
}
