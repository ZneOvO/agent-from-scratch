// 第七关的服务端包。教学文字不算进方案身份。
import { skillsDefinition, skillsHints, skillsTeaching } from '../src/skills-level';
import { createSessionLevelPackage } from './session-level';
import type { BackendLevelPackage } from './index';

const identity = { caseId: 'parcels-faq', seed: 'fixed-actual-session', scenario: { kind: 'session-input', materials: 'parcels' }, evaluator: { kind: 'fixed-faq', rule: { trials: 1, requiredSuccesses: 1 } } };
export const createSkillsPackage = (): BackendLevelPackage => createSessionLevelPackage(skillsDefinition, { teaching: structuredClone(skillsTeaching), hints: structuredClone(skillsHints), identity });
