// 第六关：接线的步骤，规则认不出的，看跑出来的结果。细案见 docs/plans/learner-experience/level-06-canvas-spec.md 第五节最后一段。
import type { SessionArchive, SolutionSpec } from '@agent-learning/contracts';
import { unreadPieces } from './context-management';
import { CONTEXT_STEPS } from './context-roles';
import type { ContextStep } from './context-roles';
import { runsWiredLike } from './session-results';

const NONE: ReadonlySet<ContextStep> = new Set(), ALL: ReadonlySet<ContextStep> = new Set(CONTEXT_STEPS);
/** 现在这样接，有一次跑的时候自己压缩过，十三份也都读完了：摘要写了、用量看了、压缩完也接着转了，三步都算做到。 */
export function provenContextSteps(solution: SolutionSpec, archives: readonly SessionArchive[]): ReadonlySet<ContextStep> {
  return runsWiredLike(solution, archives).some(({ archive, report }) => unreadPieces(archive).length === 0 && archive.context?.compactions.some(record => record.trigger === 'automatic' && record.runId === report.runId)) ? ALL : NONE;
}
