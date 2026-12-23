// 一次运行最多走几步，够不够转满（细案 docs/plans/learner-experience/session-canvas-spec.md 附录三“引擎怎么改”）。
// 换成“更新本轮上下文”以后每圈多走 3 步，第六到十一关的上限跟着提过。以后哪一关的圈又变长了，这里先红。
import { expect, it } from 'vitest';
import type { FlowSpec, SolutionSpec } from '@agent-learning/contracts';
import { solvedBuildLoop } from '../../../tests/fixtures/level04/solved';
import { compile } from '../../authoring/src';
import { createCapabilityRegistry } from '../../capabilities/src';
import { lastRound, SESSION_LEVELS } from '../src';

/** 从叫模型出发、再回到叫模型，最长的一圈走几步。 */
function longestLap(flow: FlowSpec, call: string): number {
  let longest = 0;
  const walk = (id: string, seen: ReadonlySet<string>) => {
    for (const { to } of flow.edges.filter(edge => edge.from === id)) if (to === call) longest = Math.max(longest, seen.size); else if (!seen.has(to)) walk(to, new Set([...seen, to]));
  };
  walk(call, new Set([call]));
  return longest;
}

it('第五到十一关：模型次数调到最大，每圈都走最长的那条路，步数也够', () => {
  let solution: SolutionSpec = solvedBuildLoop(); const registry = createCapabilityRegistry(), laps: Record<string, number> = {};
  for (const definition of SESSION_LEVELS) {
    solution = definition.reference(definition.inherits.start(solution), lastRound(definition));
    const calls = definition.modelCalls.maximum, rules = definition.rules(lastRound(definition), calls, solution);
    const compiled = compile(solution, rules, registry, { fixedInput: definition.fixedInput(definition.topics[0]!.id, '任务', calls) });
    expect(compiled.ok, `${definition.level.id} ${JSON.stringify(compiled.diagnostics)}`).toBe(true); if (!compiled.ok) return;
    const flow = compiled.program.agents[0]!.flow, lap = longestLap(flow, 'call'); laps[definition.level.id] = lap;
    // 进圈以前和出圈以后还有几步，算上整张图的张数，怎么都够。
    expect(lap * calls + flow.nodes.length, definition.level.id).toBeLessThanOrEqual(rules.limits.maxSteps);
  }
  expect(Math.min(...Object.values(laps))).toBeGreaterThan(9);
});
