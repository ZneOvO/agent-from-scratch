import { SESSION_CURRENT_BUDGET, SESSION_LEGACY_BUDGET, SessionBudgetPolicySchema, type SessionBudgetPolicy } from '@agent-learning/contracts';
import { sessionControlDefinition, sessionControlTeaching, sessionControlHints } from '../src/session-control';
import { createSessionLevelPackage } from './session-level';
import type { BackendLevelPackage } from './index';
export { createSessionSubmissionService } from '../../evaluation/src/session-submission';

const identity = { caseId: 'session-two-works', seed: 'fixed-actual-session', scenario: { kind: 'controlled-session-input', savedHistory: 'explicit-load', noDynamicInput: true }, evaluator: { kind: 'pure-fixed-dual-submission', rule: { trials: 1, requiredSuccesses: 1 } } };
export function createSessionControlPackage(budgetPolicy: SessionBudgetPolicy = SESSION_CURRENT_BUDGET): BackendLevelPackage {
  const created = createSessionLevelPackage(sessionControlDefinition, { teaching: structuredClone(sessionControlTeaching), hints: structuredClone(sessionControlHints), identity, teachingInIdentity: true, budgetPolicy });
  return SessionBudgetPolicySchema.parse(budgetPolicy) === SESSION_LEGACY_BUDGET ? created : { ...created, legacyBudget: () => createSessionControlPackage(SESSION_LEGACY_BUDGET) };
}
