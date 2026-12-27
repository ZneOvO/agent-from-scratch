// 现在点“压缩”走不走得通。红字、按钮、灰字三样都照这里说，不各说各的（第八轮走查第 2 条）。
import type { CanvasModule, CompileResult, SolutionSpec } from '@agent-learning/contracts';
import { COMPACTION_GROUP } from '../../../../../../packages/authoring/src';
import { connected } from '../wiring-help';
import { wiringProblems } from '../wiring-problems';
import type { WiringProblem } from '../wiring-problems';

/** summary：写摘要的那一串还没接好；wiring：那一串好了，别处的接线跑不起来。 */
export type CompactionBlock = 'summary' | 'wiring';
export interface CompactionReadiness {
  /** 压不了的原因。能压缩是 null。 */
  readonly block: CompactionBlock | null;
  /** 接错了的卡，去接线页时标上“需检查”。一张都还没拿的时候是空的。 */
  readonly problems: readonly WiringProblem[];
}
/** 和点了“压缩”以后查的是同一套：编译得过、没有接错的卡、认得出写摘要的那一组。三样都有才压得了。 */
export function compactionReadiness(solution: SolutionSpec, compiled: CompileResult | undefined, groups: readonly CanvasModule[] = []): CompactionReadiness {
  const problems = wiringProblems(solution, compiled?.diagnostics ?? [], true, groups);
  if (compiled?.ok && !problems.length && compiled.program.groups?.some(group => group.groupId === COMPACTION_GROUP)) return { block: null, problems };
  return { block: connected(solution, 'summary') ? 'wiring' : 'summary', problems };
}
