import { ExecutionProfileSchema, LevelManifestSchema, SESSION_CURRENT_BUDGET, SESSION_LEGACY_BUDGET, SessionBudgetPolicySchema, type SessionBudgetPolicy } from '@agent-learning/contracts';
import { sessionControlDefinition, sessionControlTeaching, sessionControlHints } from '../src/session-control';
import legacy from './session-legacy-v1.json';
import { createSessionLevelPackage } from './session-level';
import type { BackendLevelPackage } from './index';
export { createSessionSubmissionService } from '../../evaluation/src/session-submission';

const identity = { caseId: 'session-two-works', seed: 'fixed-actual-session', scenario: { kind: 'controlled-session-input', savedHistory: 'explicit-load', noDynamicInput: true }, evaluator: { kind: 'pure-fixed-dual-submission', rule: { trials: 1, requiredSuccesses: 1 } } };
export function createSessionControlPackage(budgetPolicy: SessionBudgetPolicy = SESSION_CURRENT_BUDGET): BackendLevelPackage {
  if (SessionBudgetPolicySchema.parse(budgetPolicy) !== SESSION_LEGACY_BUDGET) return { ...createSessionLevelPackage(sessionControlDefinition, { teaching: structuredClone(sessionControlTeaching), hints: structuredClone(sessionControlHints), identity, teachingInIdentity: true, budgetPolicy }), legacyBudget: () => createSessionControlPackage(SESSION_LEGACY_BUDGET) };
  // 旧预算的依赖原样照搬自 ca08e4b，新的内容不会进到旧指纹里。课程那一项由登记处统一加上。
  return createSessionLevelPackage(sessionControlDefinition, { teaching: structuredClone(legacy.public.teaching), hints: structuredClone(legacy.public.hints), identity, budgetPolicy, level: LevelManifestSchema.parse(legacy.public.level), dependencies: ExecutionProfileSchema.parse(legacy.profile).dependencies.filter(item => item.kind !== 'course') });
}
