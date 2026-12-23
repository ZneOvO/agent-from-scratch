// 第十一关的定义：继承第十关、不开新组件、会话按“哪份题的上午下午”分主题、上限加了运行时长和电话超时、
// 参考答案第 2 轮起没人在旁边也能干。每轮粗看的完成条件拿真跑的存档试，在 tests/integration/level11.test.ts。
import { describe, expect, it } from 'vitest';
import { ANNIVERSARY_LIMITS, decidePermission, stackedPermission } from '@agent-learning/contracts';
import type { SolutionSpec } from '@agent-learning/contracts';
import { compile } from '../../authoring/src';
import { createCapabilityRegistry } from '../../capabilities/src';
import {
  ANNIVERSARY_SETS, DATA_DENY_RULE, HELPER_EXAMPLES, importBuildLoopToSession, INTEGRATED_TOPICS, integratedDefinition, integratedInputs, integratedLevel, integratedLimits, integratedReference,
  permissionPlacement, practiceTopic, publishedPackages, rosterPlacement, subagentsDefinition, topicPractice, trialGates
} from '../src';
import { getSessionLevel, SESSION_LEVELS } from '../src/session-levels';
import { lastRound } from '../src/session-level';
import type { SessionLevelDefinition } from '../src/session-level';
import { createCourseRegistration } from '../server';
import { buildLoopCompletion } from '../../../tests/fixtures/level04/completion';
import { sessionControlLevel } from '../src';

const registry = createCapabilityRegistry();
/** 走完第五到第十关的参考答案，就是学习者带进第十一关的方案。 */
function throughTen(): SolutionSpec {
  let solution = importBuildLoopToSession(buildLoopCompletion());
  for (const definition of SESSION_LEVELS.slice(0, SESSION_LEVELS.indexOf(subagentsDefinition) + 1) as SessionLevelDefinition[]) solution = definition.reference(definition === SESSION_LEVELS[0] ? solution : definition.inherits.start(solution), lastRound(definition));
  return integratedDefinition.inherits.start(solution);
}
const compiles = (solution: SolutionSpec, round: number, topic = practiceTopic('home', 'morning')) => compile(solution, integratedDefinition.rules(round, 30, solution), registry, { fixedInput: integratedDefinition.fixedInput(topic, '检查当前方案', 30) });

describe('第十一关的清单和登记', () => {
  it('登记在会话关卡、课程目录和服务端包里，接在第十关后面', () => {
    expect(SESSION_LEVELS.at(-1)).toBe(integratedDefinition);
    expect(getSessionLevel('integrated')).toBe(integratedDefinition);
    expect(integratedLevel.prerequisites).toEqual(['subagents']);
    expect(integratedDefinition.inherits.levelId).toBe('subagents');
    expect(publishedPackages.some(item => item.level.id === 'integrated')).toBe(true);
    const registration = createCourseRegistration(), profile = registration.getExecutionProfile('integrated', sessionControlLevel.version)!;
    expect(profile.allowedPurposes).toEqual(['session']);
    expect(profile.adjustableModelCalls).toMatchObject({ minimum: 4, maximum: 40, default: 30 });
    expect(profile.limits).toMatchObject({ maxDurationMs: ANNIVERSARY_LIMITS.runMs, modelTimeoutMs: ANNIVERSARY_LIMITS.callStallMs });
  });
  it('四轮都不开新组件；交付登记的是下午那次', () => {
    expect(integratedDefinition.rounds.map(round => [round.round, round.opens])).toEqual([[1, []], [2, []], [3, []], [4, []]]);
    expect(integratedDefinition.delivery.runs.map(run => run.role)).toEqual(['afternoon']);
    expect(integratedLimits(30)).toMatchObject({ maxModelCalls: 30, maxDurationMs: 20 * 60_000, modelTimeoutMs: 60_000 });
  });
  it('主题：两份练习题各有上午、下午，加彩排、评测、自由试运行；站长那天的话照题里的', () => {
    expect(integratedDefinition.topics.map(topic => [topic.id, topic.title])).toEqual([
      ['home-morning', '本站 · 上午'], ['home-afternoon', '本站 · 下午'], ['old-street-morning', '老街站 · 上午'], ['old-street-afternoon', '老街站 · 下午'],
      ['rehearsal', '彩排'], ['evaluation', '评测'], ['free', '自由试运行'],
    ]);
    expect(topicPractice('old-street-afternoon')).toEqual({ setId: 'old-street', half: 'afternoon' });
    expect(topicPractice(INTEGRATED_TOPICS.rehearsal)).toBeNull();
    expect(topicPractice('bridge-morning')).toBeNull();
    expect(integratedInputs(1, 'home-morning').initial).toBe(ANNIVERSARY_SETS.home.morningPrompt);
    expect(integratedInputs(1, 'old-street-afternoon').initial).toBe(ANNIVERSARY_SETS['old-street'].afternoonPrompt);
    expect(integratedInputs(1, INTEGRATED_TOPICS.free).initial).toBe('');
  });
});

describe('第十一关的参考答案', () => {
  const start = throughTen();
  it('第 1 轮是第十关做完的样子，过预检', () => {
    expect(integratedReference(start, 1)).toEqual(subagentsDefinition.reference(start, lastRound(subagentsDefinition)));
    for (const topic of integratedDefinition.topics.map(item => item.id)) expect(compiles(integratedReference(start, 1), 1, topic).ok).toBe(true);
  });
  it('第 2 轮起：她拦住改、删 data/，「修周报的」卡上的询问改成允许，没人在旁边也不会被拒绝', () => {
    for (const round of [2, 3, 4]) {
      const solution = integratedReference(start, round);
      expect(compiles(solution, round).ok).toBe(true);
      const her = permissionPlacement(solution).settings, report = rosterPlacement(solution).roster.helpers.find(card => card.name === HELPER_EXAMPLES.report.name)!;
      expect(her.rules).toContainEqual(DATA_DENY_RULE);
      expect(decidePermission(her, { tool: 'edit_file', kind: 'edit', path: 'data/parcels.csv' }).effect).toBe('deny');
      expect(stackedPermission(her, report.permissions, { tool: 'edit_file', kind: 'edit', path: 'src/report.py' }).effect).toBe('allow');
      expect(report.permissions.rules.some(rule => rule.effect === 'ask')).toBe(false);
    }
    // 再走一遍不会重复加规则。
    expect(permissionPlacement(integratedReference(integratedReference(start, 2), 2)).settings.rules.filter(rule => rule.path === 'data/**')).toHaveLength(1);
  });
  it('开始时的门禁：她的照接线读，帮手卡一张一份', () => {
    const gates = trialGates(integratedReference(start, 2));
    expect(gates.her).not.toBeNull();
    expect(Object.keys(gates.helpers)).toEqual(expect.arrayContaining([HELPER_EXAMPLES.fees.name, HELPER_EXAMPLES.report.name]));
  });
});

