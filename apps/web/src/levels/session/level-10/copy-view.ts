// 第十关项目页的“副本和合并”（细案第十一节）：每个改程序的帮手一行，副本是哪一刻拷的、改了哪些行、合进来没有；冲突的并排显示两边。
// 只照运行记录里帮手的 copy 写，不另算。
import { HELPER_COPY_MERGE_LABEL } from '@agent-learning/contracts';
import type { HelperCopy, HelperCopyConflict, HelperCopyMerge, RunReport } from '@agent-learning/contracts';

export interface CopyChangeRow { path: string; text: string }
export interface CopyRow {
  agentId: string; helper: string;
  /** “这一趟开始后 2.3 秒拷的”。 */
  taken: string;
  merge: HelperCopyMerge; label: string;
  changes: CopyChangeRow[]; conflicts: HelperCopyConflict[];
}
export interface CopyRun { runId: string; at: string; rows: CopyRow[] }

const seconds = (ms: number) => `${(Math.round(ms / 100) / 10).toLocaleString('zh-CN')} 秒`;
export const linesLabel = (lines: readonly [number, number] | null) => lines === null ? '整个文件' : lines[0] === lines[1] ? `第 ${lines[0]} 行` : `第 ${lines[0]}–${lines[1]} 行`;

/** 一个改程序的帮手那一行。taken 不写就照记录写“这一趟开始后几秒拷的”；第十关任务 4 的回放没有时间，自己写。 */
export function copyRow(run: { agentId: string; helper: string; copy: HelperCopy }, taken = `这一趟开始后 ${seconds(run.copy.takenAt)}拷的`): CopyRow {
  return {
    agentId: run.agentId, helper: run.helper, taken,
    merge: run.copy.merge, label: run.copy.merge === 'conflict' ? '冲突，一处也没合' : HELPER_COPY_MERGE_LABEL[run.copy.merge],
    changes: run.copy.changes.map(change => ({ path: change.path, text: change.after === null ? '删掉了这个文件' : `改了${linesLabel(change.lines)}` })),
    conflicts: run.copy.conflicts,
  };
}
/** 有改程序的帮手的运行，后跑的在前。 */
export function copyRuns(reports: readonly RunReport[], limit = 5): CopyRun[] {
  return reports
    .map(report => ({ runId: report.runId, at: report.createdAt, rows: (report.helpers ?? []).flatMap((run): CopyRow[] => run.copy ? [copyRow({ agentId: run.agentId, helper: run.helper, copy: run.copy })] : []) }))
    .filter(run => run.rows.length)
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, limit);
}
