// 会话的上下文存档怎么变：记下用量、加一份压缩、撤销、选定。
// 浏览器里存的和内存里的用的是同一组函数，所以两边不会走样。每变一次 version 加 1，别的标签页靠它看出有变化。
import type { CompactionPurpose, CompactionRecord, ContextUsage, RunReport, SessionContextArchive } from '@agent-learning/contracts';

export type ContextState = Pick<SessionContextArchive, 'version' | 'applied' | 'usage'>;
export const emptyContext = (): SessionContextArchive => ({ version: 0, applied: [], compactions: [], usage: null, runs: [] });
/** 现在用的是哪一份压缩。 */
export const activeCompaction = (context: ContextState | undefined): string | null => context?.applied.at(-1) ?? null;
export const withUsage = <T extends ContextState>(context: T, usage: ContextUsage): T => ({ ...context, usage, version: context.version + 1 });
/** 换成另一串“生效过、还没撤销的压缩”：加一份、撤销一份都是它。 */
export const withApplied = <T extends ContextState>(context: T, applied: string[]): T => ({ ...context, applied, version: context.version + 1 });
/** 加一份压缩记录。apply：马上生效；试压缩只存下来。 */
export const withCompaction = (context: SessionContextArchive, record: CompactionRecord, apply: boolean): SessionContextArchive => withApplied({ ...context, compactions: [...context.compactions.filter(item => item.compactionId !== record.compactionId), record] }, apply ? [...context.applied, record.compactionId] : context.applied);
export const withCompactionRun = (context: SessionContextArchive, purpose: CompactionPurpose, report: RunReport): SessionContextArchive => ({ ...context, runs: [...context.runs.filter(run => run.report.runId !== report.runId), { purpose, report }] });
