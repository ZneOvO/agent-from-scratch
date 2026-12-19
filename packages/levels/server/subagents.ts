// 第十关的服务端包。教学文字不算进方案身份。
import { subagentsDefinition, subagentsHints, subagentsTeaching } from '../src/subagents-level';
import { createSessionLevelPackage } from './session-level';
import type { BackendLevelPackage } from './index';

const identity = { caseId: 'year-end-split', seed: 'fixed-actual-session', scenario: { kind: 'session-input', materials: 'year-end' }, evaluator: { kind: 'subagents-check', rule: { trials: 1, requiredSuccesses: 1 } } };
export const createSubagentsPackage = (): BackendLevelPackage => createSessionLevelPackage(subagentsDefinition, { teaching: structuredClone(subagentsTeaching), hints: structuredClone(subagentsHints), identity });
