// 第五关的卷子：每次运行做的是练习卷还是自测卷，哪位客人的两份都用现在的方案做好了。
import type { RunReport, SessionArchive, SolutionSpec } from '@agent-learning/contracts';
import { withoutSpares } from '../../../../../../packages/authoring/src';
import { stableJson } from '../../../../../../packages/capabilities/src';
import { parseSessionArtifact } from '../../../../../../packages/levels/src';
import { sessionControlDefinition } from '../../../../../../packages/levels/src/session-control';
import { runSolution } from '../../../../../../packages/levels/src/session-level';
import type { SessionWork } from '../page';
import { sessionOutputs } from '../presentation';

/** 认出每次运行做的是练习卷还是自测卷。格式不对、认不出来时，按它是当前任务还是排队的下一任务来分。 */
export function readArtifacts(archive: SessionArchive): SessionWork[] {
  return sessionOutputs(archive).map(output => {
    const artifact = parseSessionArtifact(output.raw), input = archive.inputs.find(item => item.consumedByRunId === output.runId);
    return { ...output, role: artifact.ok ? artifact.value.kind : input?.kind === 'followUp' ? 'self-test' : 'exercise' };
  });
}
const used = new WeakMap<RunReport, string>();
/** 那次运行用的方案。引导问得勤，读过的记下来。 */
function solutionOf(archive: SessionArchive, report: RunReport): string {
  const known = used.get(report); if (known !== undefined) return known;
  const text = stableJson(runSolution(archive, report)); used.set(report, text); return text;
}
/**
 * 这位客人的两份卷子，是不是都用现在这份方案做好了，在同一个会话里。排队接着做的、分两次跑的都算。
 * 改过接线、换过模型，以前做的就不算了，和选作品时写的“旧方案做的，不能用”是一回事。运行上限不在方案里，改了它这里认不出来。
 */
export const papersReady = (archives: readonly SessionArchive[], topic: string, solution: SolutionSpec | null): boolean => {
  if (!solution) return false;
  const now = stableJson(withoutSpares(solution, sessionControlDefinition.spares ?? []));
  return made(archives, topic, (archive, report) => solutionOf(archive, report) === now);
};
/** 两份都做过，用的是哪份方案不管：做过、又不算现在的，就是旧的了。 */
export const papersMade = (archives: readonly SessionArchive[], topic: string): boolean => made(archives, topic, () => true);
const made = (archives: readonly SessionArchive[], topic: string, fits: (archive: SessionArchive, report: RunReport) => boolean): boolean => archives.some(archive => {
  if (archive.session.topic !== topic) return false;
  const roles = new Set(readArtifacts(archive).filter(({ report }) => report.status === 'completed' && fits(archive, report)).map(({ role }) => role));
  return sessionControlDefinition.delivery.runs.every(({ role }) => roles.has(role));
});
