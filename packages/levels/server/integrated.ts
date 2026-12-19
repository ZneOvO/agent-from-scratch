// 第十一关的服务端包。教学文字不算进方案身份。评测是 3 次 2 过（packages/evaluation/src/anniversary-round.ts），规则写进身份。
import { ANNIVERSARY_RULE } from '@agent-learning/contracts';
import { integratedDefinition, integratedHints, integratedTeaching } from '../src/integrated-level';
import { createSessionLevelPackage } from './session-level';
import type { BackendLevelPackage } from './index';

const identity = { caseId: 'anniversary-three-sets', seed: 'fixed-actual-session', scenario: { kind: 'session-input', materials: 'anniversary' }, evaluator: { kind: 'anniversary-check', rule: { trials: ANNIVERSARY_RULE.trials, requiredSuccesses: ANNIVERSARY_RULE.requiredSuccesses } } };
export const createIntegratedPackage = (): BackendLevelPackage => createSessionLevelPackage(integratedDefinition, { teaching: structuredClone(integratedTeaching), hints: structuredClone(integratedHints), identity });
