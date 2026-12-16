// 第六关的服务端包。教学文字不算进方案身份。
import { contextManagementDefinition, contextManagementHints, contextManagementTeaching } from '../src/context-management';
import { createSessionLevelPackage } from './session-level';
import type { BackendLevelPackage } from './index';

const identity = { caseId: 'rain-night-notice', seed: 'fixed-actual-session', scenario: { kind: 'session-input', materials: 'rain-night' }, evaluator: { kind: 'fixed-notice', rule: { trials: 1, requiredSuccesses: 1 } } };
export const createContextManagementPackage = (): BackendLevelPackage => createSessionLevelPackage(contextManagementDefinition, { teaching: structuredClone(contextManagementTeaching), hints: structuredClone(contextManagementHints), identity });
