// 只给测试用的会话关卡：第九关的规矩，再加上帮手名册、Tool Use 2.2.0 和“派活”工具。
// 第十关的关卡定义是第 4 步的事；这一关只用来证明页面控制、存储、引擎和派活工具连起来能跑通、能存好。
import type { LevelManifest, Roster, SolutionSpec } from '@agent-learning/contracts';
import { DELEGATE_TOOL, DELEGATE_TOOL_VERSION, ROSTER_COMPONENT, TOOL_USE_DELEGATE_VERSION } from '@agent-learning/contracts';
import { defineSessionLevel } from '../../../packages/levels/src/session-level';
import { codingDefinition, codingLevel, codingReference } from '../../../packages/levels/src/coding-level';
import { withDelegateTool, withDelegateToolUse, withRosterSettings, wireRoster } from '../../../packages/levels/src/roster-settings';
import { createSessionLevelPackage } from '../../../packages/levels/server/session-level';
import type { DeliveryRule } from '../../../packages/evaluation/src/delivery-check';

const ref = (id: string, version = '1.0.0') => ({ id, version });
const rules: typeof codingDefinition.rules = (round, maxModelCalls, solution, budgetPolicy) => {
  const base = codingDefinition.rules(round, maxModelCalls, solution, budgetPolicy);
  return { ...base, availableCapabilities: [...base.availableCapabilities, ref('tools.execute', TOOL_USE_DELEGATE_VERSION), ref(ROSTER_COMPONENT.kind, ROSTER_COMPONENT.version)], allowedTools: [...base.allowedTools ?? [], ref(DELEGATE_TOOL, DELEGATE_TOOL_VERSION)] };
};
/** 第九关走到第 round 轮的方案，换上 Tool Use 2.2.0、接好帮手名册、勾上“派活”，名册是 roster。 */
export function withHelpers(passed: SolutionSpec, roster: Roster): SolutionSpec {
  const next = withDelegateTool(withDelegateToolUse(passed), true);
  wireRoster(next.agents[0]!.flow);
  return withRosterSettings(next, roster);
}
const level: LevelManifest = {
  ...structuredClone(codingLevel), id: 'test-helpers', title: '测试关：帮手', prerequisites: ['coding-permissions'],
  teaching: { objective: '测试', instructions: ref('test-helpers-guide'), hints: [], firstVisitPrompt: '测试' }, starter: { template: codingLevel.starter.template, imports: [] },
  authoring: { view: { kind: 'session', version: '1.0.0' }, rules: rules(5, codingDefinition.modelCalls.maximum) },
  scenario: ref('test-helpers-input'), evaluator: ref('test-helpers-check'), rewards: [],
};
export const helpersDefinition = defineSessionLevel({
  ...codingDefinition, level, rules,
  inherits: { levelId: 'coding-permissions', start: passed => structuredClone(passed) },
  reference: (solution, round) => codingReference(solution, round),
});
export const helpersPackage = createSessionLevelPackage(helpersDefinition, {
  teaching: [{ ...ref('test-helpers-guide'), title: '测试', images: [], markdown: '测试' }], hints: [],
  identity: { caseId: 'test-helpers-check', seed: 'test', scenario: { kind: 'test' }, evaluator: { kind: 'test' } },
});
export const helpersRule: DeliveryRule = {
  definition: helpersDefinition,
  texts: { missingRuns: '请选好作品。', missingRequest: '找不到那次的消息。', mixedConfiguration: '要用现在的方案。', passed: '通过了。', notPassed: '没通过。' },
  check() {},
};
