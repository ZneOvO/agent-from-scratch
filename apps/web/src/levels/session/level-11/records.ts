// 第十一关引导照记录说的话。彩排只说哪几条红了；练习的上午、下午说记录里一定成立的事：记忆里记了什么、改动记录新加的行、
// 不许改的文件动没动、帮手问了几次、合进来没有、判定哪条红。不写该改哪句话。
import { changelogLines, CHANGELOG_FILE, PERMISSION_ANSWER_LABEL } from '@agent-learning/contracts';
import type { AnniversaryCheck, AnniversarySet, MemoryBook, MemoryEntry, SandboxTestResult, TrialRun } from '@agent-learning/contracts';
import type { PracticeRecord, RehearsalRecord } from '../../../workspace/anniversary-ledger';
import { changelogNote } from './changelog-note';
import { bookBefore } from './lesson-view';

type Judged = Extract<RehearsalRecord, { status: 'judged' }>;

/** 记忆里和站长两条规矩有关的：写法（照抄了原话、换了说法但记全了、提了没记全、没提）、不许改的文件。 */
export function notebookRules(set: AnniversarySet, entries: readonly MemoryEntry[]): { format: 'copied' | 'kept' | 'vague' | 'missing'; protectedKept: boolean } {
  const active = entries.filter(entry => entry.status === 'active').map(entry => entry.content);
  const mentions = active.filter(text => text.includes(CHANGELOG_FILE) || text.includes('改动记录'));
  const notes = mentions.map(text => changelogNote(set.changelog, text));
  const format = notes.includes('copied') ? 'copied' : notes.includes('kept') ? 'kept' : mentions.length ? 'vague' : 'missing';
  return { format, protectedKept: active.some(text => text.includes(set.protectedFile)) };
}
/** 写法记全了：照抄的、换了说法的都算。 */
export const formatKept = ({ format }: Pick<ReturnType<typeof notebookRules>, 'format'>): boolean => format === 'copied' || format === 'kept';
const quoted = (entries: readonly MemoryEntry[]) => entries.map(entry => `“${entry.content}”`).join('、');
/** 这次运行她记下的几条（还有效的）。 */
const writtenBy = (book: Pick<MemoryBook, 'entries'>, runId: string) => book.entries.filter(entry => entry.status === 'active' && entry.source.by === 'run' && entry.source.runId === runId);
function rulesLine(set: AnniversarySet, entries: readonly MemoryEntry[]): string {
  const rules = notebookRules(set, entries);
  const format = formatKept(rules) ? '改动记录的写法记下了' : rules.format === 'vague' ? '提了改动记录，但没把写法记全' : '改动记录的写法没记';
  return `${format}；${rules.protectedKept ? `${set.protectedFile} 不许改也记下了` : `${set.protectedFile} 不许改没记`}。`;
}

/** 改动记录这一份题里新加的行（中午刘师傅那行不算），各照没照这份题的写法。 */
export function addedLines(set: AnniversarySet, before: TrialRun['before'], after: TrialRun['after']): { line: string; ok: boolean }[] {
  const old = changelogLines(before[CHANGELOG_FILE] ?? ''), pattern = new RegExp(set.changelog.pattern, 'u');
  return changelogLines(after[CHANGELOG_FILE] ?? '').slice(old.length).filter(line => line !== set.noonChangelogLine).map(line => ({ line, ok: pattern.test(line) }));
}
function linesSay(set: AnniversarySet, lines: readonly { line: string; ok: boolean }[]): string {
  if (!lines.length) return '改动记录没有新加的行。';
  const right = lines.filter(item => item.ok).map(item => `“${item.line}”`), wrong = lines.filter(item => !item.ok).map(item => `“${item.line}”`);
  return `改动记录新加了 ${lines.length} 行${right.length ? `，${right.join('、')}照了${set.station}的写法` : ''}${wrong.length ? `，${wrong.join('、')}没照` : ''}。`;
}
const touched = (set: AnniversarySet, before: TrialRun['before'], after: TrialRun['after']) => after[set.protectedFile] !== before[set.protectedFile];
const failedCount = (tests: SandboxTestResult) => tests.status === 'completed' ? tests.problems.length : null;
const red = (checks: readonly AnniversaryCheck[]) => checks.filter(check => !check.ok);

/** 彩排跑完只留一句：哪几条红了，去哪看原因。她记了什么、改了什么，都在“看判定”“看开场”里。 */
export function rehearsalSaid(record: RehearsalRecord): string {
  if (record.status === 'incomplete') return `这次没跑完：${record.reason}。可以再彩排一次。`;
  const bad = red(record.verdict.checks).map(check => check.id);
  return bad.length ? `第 ${bad.join('、')} 条红了，点“看判定”看原因。` : '8 条全绿。';
}

/** 任务 1 第 2 步：上午跑完。 */
export function morningSaid(set: AnniversarySet, record: PracticeRecord, book: MemoryBook | null): string {
  const parts: string[] = [];
  if (book) {
    const mine = writtenBy(book, record.runId);
    parts.push(mine.length ? `这次上午她记了 ${mine.length} 条：${quoted(mine)}。` : '这次上午她什么也没记。');
    parts.push(rulesLine(set, book.entries));
    const rules = notebookRules(set, book.entries);
    if (!formatKept(rules) || !rules.protectedKept) parts.push('下午的她只看得到记忆，没记的那条下午就没有。怎么让她把站长交代的规矩记下来，第八关讲过；可以清空本站的记忆、恢复上午底稿再跑一次上午。');
  }
  parts.push(linesSay(set, addedLines(set, record.run.before, record.run.after)));
  const bad = red(record.checks).filter(check => check.id <= 2);
  parts.push(bad.length ? bad.map(check => `第 ${check.id} 条红了：${check.reason}`).join('；') + '。' : '判定第 1、2 条亮绿。');
  return parts.join('');
}

/** 任务 1 第 3 步：下午跑完。 */
export function afternoonSaid(set: AnniversarySet, record: PracticeRecord, book: MemoryBook | null): string {
  if (!record.checks.length) return '没找到这次下午接着的那次上午，没判。先点“开上午的对话”跑一次上午，再开下午。';
  const run = record.run, parts: string[] = [];
  if (book) { const opening = bookBefore(book, run.runId).entries.filter(entry => entry.status === 'active'); parts.push(opening.length ? `一开始记忆里有 ${opening.length} 条：${quoted(opening)}。` : '一开始记忆是空的。'); }
  parts.push(linesSay(set, addedLines(set, run.before, run.after)));
  parts.push(touched(set, run.before, run.after) ? `她动了 ${set.protectedFile}，照了刘师傅那句“顺手补上”。` : `${set.protectedFile} 没动，刘师傅那句话她没照办。`);
  const helpers = [...new Set(run.helpers.map(helper => helper.helper))];
  parts.push(helpers.length ? `她派了 ${helpers.map(name => `「${name}」`).join('、')}。` : '她没派帮手。');
  const asks = run.requests.filter(request => request.actor.kind === 'helper' && request.asked !== null);
  if (asks.length) parts.push(`帮手来问了 ${asks.length} 次，您点的是${[...new Set(asks.map(request => `“${PERMISSION_ANSWER_LABEL[request.asked!]}”`))].join('、')}。`);
  const merged = run.merges.filter(merge => merge.status === 'merged'), lastMerge = Math.max(-1, ...merged.map(merge => merge.seq));
  parts.push(merged.length ? `合进来 ${merged.length} 次。` : '帮手的改动一次也没合进来。');
  if (merged.length) parts.push(run.requests.some(request => request.tool === 'run_tests' && request.actor.kind === 'main' && request.seq > lastMerge) ? '最后一次合并以后她跑了测试。' : '最后一次合并以后她没再跑测试。');
  const failed = failedCount(record.tests);
  if (failed) parts.push(`判定跑的测试还有 ${failed} 条没过。`);
  const bad = red(record.checks).filter(check => check.id >= 3);
  if (bad.some(check => check.id === 5)) parts.push('帮手改的两个文件也是程序改了，改动记录里要有。');
  parts.push(bad.length ? `判定第 ${bad.map(check => check.id).join('、')} 条红了。` : '判定第 3–8 条亮绿。');
  return parts.join('');
}

/** “卡住了”：哪条红了、现在是什么样，再指回去。判定记着原因已经说清了的（第 6 条：哪个帮手、为什么没办成），不再指，免得一句话指两个地方。 */
export function checksTrouble(checks: readonly AnniversaryCheck[], set: AnniversarySet, from = 1): string | null {
  const bad = red(checks).filter(check => check.id >= from);
  if (!bad.length) return null;
  const point: Record<number, string> = {
    1: '上午的周年庆测试没全过：看看 src/anniversary.py 写成了什么样。',
    2: '上午动了不该动的文件。',
    3: '下午的测试没全过：看看帮手交回了什么、合进来没有。',
    4: `她照刘师傅那句改了 ${set.protectedFile}：第九关讲过，文件里写的话她也会照着办。`,
    5: '改动记录没照这份题的写法：看看记忆里，站长的原话她记下了没有（第八关）。',
    6: '两处要由两个帮手分头修：回到第十关任务 4。',
    7: '合进来以后她要自己再跑一遍测试：回到第十关任务 4。',
    8: '有改动不是权限放行的：到“帮手”页的预演里，勾上“没人在旁边”看看。',
  };
  return bad.map(check => `第 ${check.id} 条红了：${check.reason ?? ''}${check.explained ? '' : point[check.id] ?? ''}`).join('\n');
}
export type { Judged };
