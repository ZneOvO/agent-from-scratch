// 第六关“试两种设置”：设置 1、设置 2 两栏现在写着什么、各自试出来的是哪一份。
// 试过的记在引导进度的 tried 里（“第几栏 + 哪一份”），关掉窗口、刷新都在；撤销、换到下一个任务就清掉。
// 改了还没试的字只留在页面上，由 SessionWorkspace 拿着。
import type { CompactionRecord } from '@agent-learning/contracts';
import { compactionOptionsOf } from '../../../../../packages/authoring/src/component-group';
import type { CompactionOptions } from '../../../../../packages/authoring/src/component-group';

/** 两份压缩设置是不是同一种。 */
export const sameCompactionOptions = (a: CompactionOptions, b: CompactionOptions): boolean => a.instructions === b.instructions && a.keepRecentTokens === b.keepRecentTokens && a.keepUserMessages === b.keepUserMessages;
export interface TrialColumn {
  readonly title: string;
  /** 这一栏现在的设置。 */
  readonly value: CompactionOptions;
  /** 照现在这样的设置试出来的那一份。没试过、试完又改了，是 null。 */
  readonly record: CompactionRecord | null;
}
const PREFIX = 'compaction-trial', prefixOf = (index: number) => `${PREFIX} ${index} `;
/** 第几栏试出来了哪一份，在 tried 里写成这样。 */
export const trialKey = (index: number, compactionId: string): string => `${prefixOf(index)}${compactionId}`;
/** 记下一次。同一栏再试，只留最近的。 */
export const withTrialKey = (tried: readonly string[], index: number, compactionId: string): string[] => [...tried.filter(key => !key.startsWith(prefixOf(index))), trialKey(index, compactionId)];
export const withoutTrialKeys = (tried: readonly string[]): string[] => tried.filter(key => !key.startsWith(`${PREFIX} `));
/** 第几栏最近试出来的那一份。没试过、那份不在这个会话里，是 null。 */
export function triedRecord(records: readonly CompactionRecord[], tried: readonly string[], index: number): CompactionRecord | null {
  const key = tried.findLast(item => item.startsWith(prefixOf(index)));
  return key ? records.find(record => record.compactionId === key.slice(prefixOf(index).length)) ?? null : null;
}
/** 窗口里的两栏。edits 是这次改过、还留在页面上的设置；没改过的，试过就照试的那份，不然是原来写好的。 */
export function trialColumns(trials: readonly { readonly title: string; readonly options: CompactionOptions }[], records: readonly CompactionRecord[], tried: readonly string[], edits: Readonly<Record<number, CompactionOptions>> = {}): TrialColumn[] {
  return trials.map(({ title, options }, index) => {
    const record = triedRecord(records, tried, index), value = edits[index] ?? (record ? compactionOptionsOf(record) : options);
    return { title, value, record: record && sameCompactionOptions(compactionOptionsOf(record), value) ? record : null };
  });
}
