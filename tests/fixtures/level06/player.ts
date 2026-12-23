// 测试用：学员真正带进第六关的方案。第四关画布上的工具循环（一处叫模型），走完第五关的五轮。
import type { SolutionSpec } from '@agent-learning/contracts';
import { sessionRoundReference } from '../../../packages/levels/src';
import { solvedBuildLoop } from '../level04/solved';

/** 第五关通关时的方案，玩家的形状。每次给一份新的。 */
export function playerSessionSolution(): SolutionSpec {
  const solution = sessionRoundReference(solvedBuildLoop(), 5);
  for (const node of solution.agents[0]!.flow.nodes) if (node.kind === 'llm.call') node.config.maxOutputTokens = 4096;
  return solution;
}
