// 第八关的服务端包。教学文字不算进方案身份。
import { memoryDefinition, memoryHints, memoryTeaching } from '../src/memory-level';
import { createSessionLevelPackage } from './session-level';
import type { BackendLevelPackage } from './index';

const identity = { caseId: 'lost-and-found-letter', seed: 'fixed-actual-session', scenario: { kind: 'session-input', materials: 'lost-and-found' }, evaluator: { kind: 'fixed-letter', rule: { trials: 1, requiredSuccesses: 1 } } };
export const createMemoryPackage = (): BackendLevelPackage => createSessionLevelPackage(memoryDefinition, { teaching: structuredClone(memoryTeaching), hints: structuredClone(memoryHints), identity });
