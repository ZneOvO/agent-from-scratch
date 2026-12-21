// 测试用：学员真正带进第六关的方案。第四关画布上的工具循环（一处叫模型），走完第五关的五轮。
// 夹具 sessionSolution 是老的形状（两处叫模型）；第六关的检查用量要接在每次叫模型之前，两种形状都要测。
import type { SolutionSpec } from '@agent-learning/contracts';
import { canvasExplorationLimits, compileCanvasForExecution } from '../../../packages/authoring/src';
import { fixtureRules } from '../../../packages/authoring/fixtures';
import { createCapabilityRegistry, teachingComponentsForLevel } from '../../../packages/capabilities/src';
import { canvasFixedInput, importBuildLoopExecution, publishedPackages, sessionRoundReference } from '../../../packages/levels/src';
import { fixtureCanvas } from '../canvas';

/** 第五关通关时的方案，玩家的形状。每次给一份新的。 */
export function playerSessionSolution(): SolutionSpec {
  const registry = createCapabilityRegistry(), source = compileCanvasForExecution(fixtureCanvas('build-loop'), { ...fixtureRules(), limits: canvasExplorationLimits(publishedPackages.find(item => item.level.id === 'build-loop')!.level.challenge.limits), availableCapabilities: teachingComponentsForLevel(4).map(item => ({ id: item.kind, version: item.version })) }, registry, { fixedInput: canvasFixedInput('画布上的工具循环'), bindingDescriptions: [{ bindingId: 'model', capabilities: { streaming: 'known', toolCalls: 'known', jsonOutput: 'known' }, diagnostics: [] }] });
  if (!source.ok) throw Error(JSON.stringify(source.diagnostics));
  let solution = importBuildLoopExecution(source.solution);
  for (const round of [1, 2, 3, 4, 5] as const) solution = sessionRoundReference(solution, round);
  for (const node of solution.agents[0]!.flow.nodes) if (node.kind === 'llm.call') node.config.maxOutputTokens = 4096;
  return solution;
}
