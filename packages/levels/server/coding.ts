// 第九关的服务端包。教学文字不算进方案身份。
import { codingDefinition, codingHints, codingTeaching } from '../src/coding-level';
import { createSessionLevelPackage } from './session-level';
import type { BackendLevelPackage } from './index';

const identity = { caseId: 'dispatch-fees', seed: 'fixed-actual-session', scenario: { kind: 'session-input', materials: 'dispatch-program' }, evaluator: { kind: 'coding-check', rule: { trials: 1, requiredSuccesses: 1 } } };
export const createCodingPackage = (): BackendLevelPackage => createSessionLevelPackage(codingDefinition, { teaching: structuredClone(codingTeaching), hints: structuredClone(codingHints), identity });
