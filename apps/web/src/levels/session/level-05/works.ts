// 第五关的卷子：每次运行做的是练习卷还是自测卷，哪位客人的两份都用现在的方案做好了。
import { SessionConfigurationSnapshotSchema } from '@agent-learning/contracts';
import type { LimitSpec, RunReport, SessionArchive, SolutionSpec } from '@agent-learning/contracts';
import { withoutSpares } from '../../../../../../packages/authoring/src';
import { evidenceConfiguration } from '../../../../../../packages/authoring/src/session-archive';
import { stableJson } from '../../../../../../packages/capabilities/src';
import type { SessionArtifact } from '../../../../../../packages/levels/src/session-artifact';
import { sessionControlDefinition } from '../../../../../../packages/levels/src/session-control';
import type { SessionGuideNow } from '../guide';
import type { SessionWork } from '../page';
import { sessionOutputs } from '../presentation';

/** 从实际输出认卷种。已经出了题的卷子即使答错、少了题，也要让人能选、能看到评测的解释。 */
function paperKind(raw: string): SessionArtifact['kind'] | null {
  let value: unknown;
  try { value = JSON.parse(raw); } catch { return null; }
  if (!value || typeof value !== 'object' || !('kind' in value) || !('questions' in value) || !Array.isArray(value.questions) || !value.questions.length) return null;
  return value.kind === 'exercise' || value.kind === 'self-test' ? value.kind : null;
}
/** 选作品和判断两份卷子是否齐全，都以实际输出为准。笔记仍留在会话里。 */
export function readArtifacts(archive: SessionArchive): SessionWork[] {
  return sessionOutputs(archive).flatMap(output => {
    const role = paperKind(output.raw);
    return role ? [{ ...output, role }] : [];
  });
}
const used = new WeakMap<RunReport, string | null>();
/** 评测认的是那次运行的配置指纹，指纹由方案和运行上限算出来。这里比的就是这两样，和指纹一起存着的那一份。引导问得勤，读过的记下来。 */
const kernel = (solution: SolutionSpec, limits: LimitSpec) => stableJson({ solution, limits });
function usedBy(archive: SessionArchive, report: RunReport): string | null {
  const known = used.get(report); if (known !== undefined) return known;
  const item = archive.evidence.find(({ envelope: { payload } }) => payload.kind === 'report' && payload.runId === report.runId), saved = item ? SessionConfigurationSnapshotSchema.safeParse(evidenceConfiguration(archive, item)) : null;
  const text = saved?.success ? kernel(saved.data.solution, saved.data.limits) : null; used.set(report, text); return text;
}
/**
 * 这位客人的两份卷子，是不是都用现在这份方案、现在的运行上限做好了，在同一个会话里。排队接着做的、分两次跑的都算。
 * 改过接线、换过模型、改过运行上限，以前做的就不算了，和选作品时写的“旧方案做的，不能用”是一回事。
 */
export const papersReady = ({ archives, solution, limits }: Pick<SessionGuideNow, 'archives' | 'solution' | 'limits'>, topic: string): boolean => {
  if (!solution || !limits) return false;
  const now = kernel(withoutSpares(solution, sessionControlDefinition.spares ?? []), limits);
  return made(archives, topic, (archive, report) => usedBy(archive, report) === now);
};
/** 两份都做过，用的是哪份方案不管：做过、又不算现在的，就是旧的了。 */
export const papersMade = (archives: readonly SessionArchive[], topic: string): boolean => made(archives, topic, () => true);
const made = (archives: readonly SessionArchive[], topic: string, fits: (archive: SessionArchive, report: RunReport) => boolean): boolean => archives.some(archive => {
  if (archive.session.topic !== topic) return false;
  const roles = new Set(readArtifacts(archive).filter(({ report }) => report.status === 'completed' && fits(archive, report)).map(({ role }) => role));
  return sessionControlDefinition.delivery.runs.every(({ role }) => roles.has(role));
});
