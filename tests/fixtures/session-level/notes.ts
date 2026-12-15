// 一个只给测试用的会话关卡：两轮、一个主题、交一份笔记，从第五关通过的方案开始。
// 它和第五关哪里都不一样，用来证明框架只认定义，不认第五关。
import type { LevelManifest, LimitSpec, SolutionSpec } from '@agent-learning/contracts';
import { SESSION_CURRENT_BUDGET, sessionControlLimits } from '@agent-learning/contracts';
import { defineSessionLevel } from '../../../packages/levels/src/session-level';
import { advanceSessionSolution, sessionControlLevel, sessionControlRules, sessionRoundReference, sessionRoundScope } from '../../../packages/levels/src/session-control';
import type { SessionRound } from '../../../packages/levels/src/session-control';
import { createSessionLevelPackage } from '../../../packages/levels/server/session-level';
import type { DeliveryRule } from '../../../packages/evaluation/src/delivery-check';

const ref = (id: string) => ({ id, version: '1.0.0' });
/** 第 1 轮只存，第 2 轮加上载入：借用第五关第 2、3 轮的组件。 */
const borrowed = (round: number) => round + 1 as SessionRound;
const modelCalls = { minimum: 1, maximum: 12, default: 9 };
const limits = (maxModelCalls: number): LimitSpec => ({ ...sessionControlLimits(8, SESSION_CURRENT_BUDGET), maxModelCalls, maxToolCalls: 10 });
const rules = (round: number, maxModelCalls: number, solution?: SolutionSpec) => ({ ...sessionControlRules(borrowed(round), 8, solution, SESSION_CURRENT_BUDGET), limits: limits(maxModelCalls), adjustableModelCalls: { field: 'maxModelCalls' as const, ...modelCalls } });
const level: LevelManifest = {
  ...structuredClone(sessionControlLevel), id: 'test-notes', title: '测试关：一份笔记', prerequisites: ['session-control'],
  teaching: { objective: '测试', instructions: ref('test-notes-guide'), hints: [], firstVisitPrompt: '测试' }, starter: { template: sessionControlLevel.starter.template, imports: [] },
  authoring: { view: { kind: 'session', version: '1.0.0' }, rules: rules(2, modelCalls.maximum) }, challenge: { goal: '交一份笔记', restrictions: [], limits: limits(modelCalls.maximum) },
  scenario: ref('test-notes-input'), evaluator: ref('test-notes-check'), rewards: [],
};
export const notesDefinition = defineSessionLevel({
  level, modelCalls, limits,
  inherits: { levelId: 'session-control', start: passed => structuredClone(passed) },
  topics: [{ id: 'notes', title: '笔记' }],
  rounds: [{ round: 1, opens: ['session.save'], inputs: ['initial'], runs: true }, { round: 2, opens: ['session.load'], inputs: ['initial'], runs: true }],
  delivery: { runs: [{ role: 'note', title: '笔记' }] },
  rules: (round, maxModelCalls, solution) => rules(round, maxModelCalls, solution),
  reference: (solution, round) => sessionRoundReference(solution, borrowed(round)),
  advance: (solution, round) => advanceSessionSolution(solution, borrowed(round)),
  scope: (solution, round) => sessionRoundScope(solution, borrowed(round)),
  inputs: () => ({ initial: '写一份笔记', supplement: '', followUp: '' }),
  fixedInput: (topic, currentInput, maxModelCalls) => ({ inputVersion: '1.0.0', task: { currentInput, topic, maxModelCalls }, messages: [{ role: 'user', content: currentInput }], conversationRevisionId: null, conversationGeneration: null }),
  reward: solution => structuredClone(solution),
});
export const notesPackage = createSessionLevelPackage(notesDefinition, {
  teaching: [{ ...ref('test-notes-guide'), title: '测试', images: [], markdown: '测试' }], hints: [],
  identity: { caseId: 'test-notes-check', seed: 'test', scenario: { kind: 'test' }, evaluator: { kind: 'test' } },
});
/** 笔记里要有"笔记"两个字。 */
export const notesRule: DeliveryRule = {
  definition: notesDefinition,
  texts: { missingRuns: '请选好笔记。', missingRequest: '找不到写笔记时的消息。', mixedConfiguration: '笔记要用现在的方案写。', passed: '笔记通过了。', notPassed: '笔记没通过。' },
  check({ final, reject }) { if (!final.output.includes('笔记')) reject('TEST_NOTE', '这不是一份笔记。'); },
};
