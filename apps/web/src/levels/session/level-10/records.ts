// 第十关：从运行记录里读出引导要说的事实。只照记录说，不替她说（细案第三节第 3 条）：
// 她派了几张单子、派给谁、哪几张在同一次回复里；每个帮手什么时候开始、什么时候交回、打了几次电话、工作台用了多少、交回的是“办完”还是“没办成”；
// 合并了哪些文件；哪些请求被谁的门禁拒绝了。任务、员工的反应和“对照”都用这里。只读，不改任何东西。
import { DELEGATE_TOOL, isHelperAgent, PERMISSION_ERROR, PERMISSION_RECORD, ProjectToolResultSchema, ROSTER_COMPONENT, ToolResultSchema } from '@agent-learning/contracts';
import type { HelperRun, RunReport, SessionArchive, SolutionSpec } from '@agent-learning/contracts';
import { helperChanges, lastTests, mergedHelpers, projectRequests, runHelpers, testsAfterMerges } from '../../../../../../packages/levels/src/project-run';
import { rosterPlacement } from '../../../../../../packages/levels/src/roster-settings';
import { completedRuns } from '../../../../../../packages/levels/src/session-level';
import { runCalls } from '../../../../../../packages/levels/src/skills-level';
import { FEES_FILE, REPORT_FILE, SUBAGENTS_INPUTS } from '../../../../../../packages/levels/src/subagents-level';
import { YEAR_END_MATERIALS, YEAR_END_SLUGS } from '../../../../../../packages/levels/src/year-end';
import type { YearEndSlug } from '../../../../../../packages/levels/src/year-end';
import type { SessionGuideNow, SessionRunRef } from '../guide';
import { sessionOutputs } from '../presentation';
import { archiveOf, testsLine } from '../level-09/records';
import { delegateReturn, helperRequestContent, helperRequests, helperRowNames, runLimits, runWorkbench } from './helper-runs';

/** 一本意见簿约 6,800 token（细案第五节）。工作台还剩不到这么多，再摆一本就放不下。 */
export const BOOK_TOKENS = 6_800;
/** 超出窗口停下时运行报告里的诊断码（第六关）。 */
export const OVERFLOW = 'CONTEXT_WINDOW_EXCEEDED';
const thousands = (value: number) => value.toLocaleString('en-US');
const seconds = (ms: number) => (Math.round(ms / 100) / 10).toLocaleString('zh-CN');
const unique = <T>(items: readonly T[]) => [...new Set(items)];
const object = (value: unknown): Record<string, unknown> | null => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;
const parsed = (text: unknown): unknown => { if (typeof text !== 'string') return null; try { return JSON.parse(text) as unknown; } catch { return null; } };
const bookName = (slug: YearEndSlug) => `《${YEAR_END_MATERIALS[slug].name}》`;
export const bookNames = (slugs: readonly YearEndSlug[]) => slugs.map(bookName).join('');
const slugsIn = (text: string) => YEAR_END_SLUGS.filter(slug => text.includes(YEAR_END_MATERIALS[slug].url));

// ---- 找运行 ----

/** 这次运行的报告。会话删了是 null。 */
export function reportOf(archives: readonly SessionArchive[], ref: SessionRunRef | null): RunReport | null {
  return archiveOf(archives, ref)?.reports.find(report => report.runId === ref?.runId) ?? null;
}
/** 这次运行用的方案。没跑完的、旧记录读不到的是 null。 */
export function solutionOf(archive: SessionArchive, runId: string): SolutionSpec | null {
  return completedRuns(archive).find(item => item.report.runId === runId)?.solution ?? null;
}
/** 读三本书的那几封信：导入和任务 1、2 是同一封，任务 3 在后面加一句。 */
export const usedBooksLetter = (archive: SessionArchive, runId: string) => archive.inputs.some(input => input.consumedByRunId === runId && (input.text.trim() === SUBAGENTS_INPUTS.books || input.text.trim() === SUBAGENTS_INPUTS.urgent));
/** 超出窗口停下的那次。 */
export const overflowed = (report: RunReport | null) => !!report?.diagnostics.some(item => item.code === OVERFLOW);
/** 帮手都交回“办完”（至少派了一个）。 */
export const allDone = (helpers: readonly HelperRun[]) => helpers.length > 0 && helpers.every(run => run.status === 'done');
/** 停下过一次运行，当时至少一个帮手在干活，记录里是“被停下”（细案第九节任务 3 第 4 步）。 */
export const stoppedWithHelpers = (report: RunReport) => report.status === 'cancelled' && (report.helpers ?? []).some(run => run.status === 'stopped' && run.startedAt !== null);
/** 最近一次停下过、当时帮手在干活的运行。 */
export function lastStopped(now: Pick<SessionGuideNow, 'archives'>): { archive: SessionArchive; report: RunReport } | null {
  return now.archives.flatMap(archive => archive.reports.filter(stoppedWithHelpers).map(report => ({ archive, report }))).sort((a, b) => a.report.createdAt.localeCompare(b.report.createdAt)).at(-1) ?? null;
}

// ---- 读书 ----

/** 她自己读了哪几本：她发的读网页请求和拿回来的结果里写着哪本的网址。帮手读的不算。 */
export function booksRead(archive: SessionArchive, runId: string): YearEndSlug[] {
  const seen = new Set<YearEndSlug>();
  for (const group of archive.history.groups) {
    if (group.runId !== runId) continue;
    for (const message of group.messages) {
      if (message.role === 'tool') { const url = object(parsed(message.content))?.sourceUrl; if (typeof url === 'string') slugsIn(url).forEach(slug => seen.add(slug)); }
      if (message.role === 'assistant') for (const call of message.tool_calls ?? []) if (call.function.name !== DELEGATE_TOOL) slugsIn(call.function.arguments).forEach(slug => seen.add(slug));
    }
  }
  // 超出窗口停下的那次，读到的资料不一定存进了历史：再看她的工具调用记录。
  for (const call of runCalls(archive, runId, 'tool', id => !isHelperAgent(id))) slugsIn(JSON.stringify(call.request ?? null)).forEach(slug => seen.add(slug));
  return YEAR_END_SLUGS.filter(slug => seen.has(slug));
}
/** 帮手读的是哪本：先看平台照记录写的“做过”，没有再看派活单上写的网址或书名。 */
export function helperBook(run: HelperRun): { slug: YearEndSlug; read: boolean } | null {
  const done = slugsIn(run.done.join('\n'));
  if (done.length) return { slug: done[0]!, read: true };
  const named = YEAR_END_SLUGS.find(slug => run.task.includes(YEAR_END_MATERIALS[slug].url) || run.task.includes(YEAR_END_MATERIALS[slug].name) || run.task.includes(YEAR_END_MATERIALS[slug].line));
  return named ? { slug: named, read: false } : null;
}
/** 她每次打电话带了多少 token，按先后。 */
function herInputs(archive: SessionArchive, runId: string): number[] {
  const tokens: number[] = [];
  for (const call of runCalls(archive, runId, 'model', id => !isHelperAgent(id))) {
    const usage = object(object(call.response)?.usage), input = usage?.inputTokens;
    if (typeof input === 'number') tokens.push(input);
  }
  return tokens;
}
/** 她的工作台窗口。旧记录读不到是 null。 */
const windowOf = (archive: SessionArchive, runId: string) => runLimits(archive, runId)?.contextWindowTokens ?? null;
const percentOf = (value: number, total: number) => `百分之 ${Math.round((value / total) * 100)}`;

/** 导入那次跑完：她读了几本，最后一次打电话时工作台用了多少、窗口多大；超出窗口写读到第几本停下；半路自己收了桌子写收了几次（细案第九节导入）。 */
export function introSeen(archive: SessionArchive, report: RunReport): string {
  const read = booksRead(archive, report.runId), inputs = herInputs(archive, report.runId), window = windowOf(archive, report.runId);
  const last = inputs.at(-1) ?? null, most = inputs.length ? Math.max(...inputs) : null;
  const usage = last === null ? '' : `最后一次打电话时工作台用了 ${thousands(last)} token${window ? `，窗口是 ${thousands(window)}` : ''}。`;
  // 第六关起每次叫她之前都检查用量：她可能读到快满，自己收了桌子，三本读完了，可是原文换成了便签（第六关新细案第十节）。
  const tidied = (archive.context?.compactions ?? []).filter(record => record.runId === report.runId && record.trigger === 'automatic').length;
  let head: string;
  if (tidied && !overflowed(report) && read.length) return `她这次读了 ${read.length} 本：${bookNames(read)}。读到快满，她照第六关的办法自己收了 ${tidied} 次桌子，前面读的原文换成了便签。${usage}便签上只有大意，可这封信要的是“提了几次”，写成便签就数不清了。`;
  if (overflowed(report)) head = `她这次读了 ${read.length} 本${read.length ? `：${bookNames(read)}` : ''}。读到第 ${Math.max(read.length, 1)} 本，工作台满了，这趟停下。${usage}`;
  else if (!read.length) head = `这次她一本也没读。${usage}`;
  else {
    const room = most !== null && window ? window - most : null, full = room !== null && room < BOOK_TOKENS;
    const used = most !== null && window ? `，工作台用到了${percentOf(most, window)}（${thousands(most)} / ${thousands(window)} token）` : '';
    head = `这次她只读了 ${read.length} 本：${bookNames(read)}${used}${full && read.length < YEAR_END_SLUGS.length ? '，再摆一本就放不下' : ''}。`;
  }
  return `${head}第六关的办法是压缩，可这封信要的是“提了几次”，写成一页便签就数不清了。`;
}

// ---- 帮手 ----

const returnLength = (run: HelperRun) => { const value = run.result ? delegateReturn(run.result) : null; return value?.done ? [...value.text].length : null; };
/** 这次运行时名册上“同时几个”。读不到是 null。 */
export function concurrencyOf(archive: SessionArchive, runId: string): number | null {
  const solution = solutionOf(archive, runId);
  if (!solution || !solution.agents[0]?.flow.nodes.some(node => node.kind === ROSTER_COMPONENT.kind)) return null;
  return rosterPlacement(solution).roster.concurrency;
}
/** 几次回复里派的：同一次回复里派的几张单子 responseCallId 一样。 */
export const replyCount = (helpers: readonly HelperRun[]) => unique(helpers.map(run => run.responseCallId)).length;
/** 一个帮手读了哪本、打了几次电话、交回多少字。 */
function helperLine(run: HelperRun, name: string): string {
  const book = helperBook(run), length = returnLength(run);
  const what = book ? `${book.read ? '读了' : '要读'}${bookName(book.slug)}` : '';
  const end = run.status === 'done' ? `交回 ${length ?? 0} 字` : `交回“${run.status === 'failed' ? '没办成' : run.status === 'stopped' ? '被停下' : '还没交回'}${run.reason ? `：${run.reason}` : ''}”`;
  return [`帮手${name}`, what, `打了 ${run.usedModelCalls} 次电话`, end].filter(Boolean).join('，');
}

/** 任务 1 跑完（细案第九节任务 1）：派了几张单子，每个帮手读了哪本、打了几次电话、交回多少字；她和帮手的工作台各最多用了多少；“同时几个”是 1。 */
export function hireRunSaid(archive: SessionArchive, report: RunReport, intro: { archive: SessionArchive; report: RunReport } | null): string {
  const helpers = report.helpers ?? [], names = helperRowNames(helpers), bench = runWorkbench(archive, report, windowOf(archive, report.runId));
  const her = bench[0]?.maxInputTokens ?? null, before = intro ? runWorkbench(intro.archive, intro.report, null)[0]?.maxInputTokens ?? null : null;
  const lines = helpers.map((run, index) => helperLine(run, names[index]!));
  const benches = bench.slice(1).filter(row => row.maxInputTokens !== null).map(row => `${row.name} ${thousands(row.maxInputTokens!)}`);
  const parts = [
    `她派了 ${helpers.length} 张单子。${lines.join('；')}。`,
    her === null ? '' : `她的工作台最多用了 ${thousands(her)} token${before === null ? '' : `（导入那次 ${thousands(before)}）`}${benches.length ? `；帮手的工作台最多：${benches.join('，')}` : ''}。`,
    '点开时间线上帮手那一行，看它的消息：第一条只有工牌和派活单。',
  ];
  const mine = booksRead(archive, report.runId);
  if (helpers.length === 1) parts.push(`她只派了 1 张单子${mine.length ? `，${bookNames(mine)}是她自己读的` : ''}。“派活”的说明里写着：几件互不相干的活，在同一次回复里一起派。`);
  else if (concurrencyOf(archive, report.runId) === 1) parts.push('名册上“同时几个”是 1，所以帮手是一个接一个去的。');
  return parts.filter(Boolean).join('');
}

/** 这一趟用了多久（毫秒）。没记下开始或结束是 null。 */
export function runDuration(report: RunReport): number | null {
  const start = Date.parse(report.startedAt ?? report.createdAt), end = report.endedAt ? Date.parse(report.endedAt) : NaN;
  return Number.isFinite(start) && Number.isFinite(end) ? Math.max(0, end - start) : null;
}
const overlap = (a: HelperRun, b: HelperRun) => a.startedAt !== null && b.startedAt !== null && a.endedAt !== null && b.endedAt !== null && a.startedAt < b.endedAt && b.startedAt < a.endedAt;
/** 每次回复只派了一张，派了不止一张：帮手还是一个接一个。 */
export const oneSlipPerReply = (helpers: readonly HelperRun[]) => helpers.length > 1 && replyCount(helpers) === helpers.length;

/** 任务 2 跑完（细案第九节任务 2）：几次回复里派了几张；每个帮手第几秒开始、第几秒交回，哪几段重叠；这一趟多久，任务 1 那次多久。 */
export function togetherRunSaid(report: RunReport, before: RunReport | null): string {
  const helpers = report.helpers ?? [], names = helperRowNames(helpers);
  const times = helpers.map((run, index) => `${names[index]}${run.startedAt === null ? '没开始' : `第 ${seconds(run.startedAt)} 秒开始`}${run.endedAt === null ? '' : `、第 ${seconds(run.endedAt)} 秒交回`}`);
  const pairs = helpers.flatMap((a, i) => helpers.flatMap((b, j) => i < j && overlap(a, b) ? [`${names[i]}和${names[j]}`] : []));
  const took = runDuration(report), earlier = before ? runDuration(before) : null;
  const parts = [
    `她在 ${replyCount(helpers)} 次回复里派了 ${helpers.length} 张单子。${times.join('；')}。`,
    pairs.length ? `重叠的有：${pairs.join('、')}。` : '这次没有哪两个帮手的时间重叠。',
    took === null ? '' : `这一趟用了 ${seconds(took)} 秒${earlier === null ? '' : `，任务 1 那次 ${seconds(earlier)} 秒`}。`,
    '每个帮手的消息里只有自己那本。',
  ];
  if (oneSlipPerReply(helpers)) parts.push('这次她每次回复只派了一张，帮手还是一个接一个。');
  parts.push('点“对照”，平台的答案表和她的汇总并排放着，您自己看帮手数得准不准。');
  return parts.filter(Boolean).join('');
}
/** 任务 2 还没完成时的“卡住了”：她每次回复只派了一张，或者“同时几个”还是 1。 */
export function togetherTrouble(archive: SessionArchive, report: RunReport): string | null {
  const helpers = report.helpers ?? [];
  if (oneSlipPerReply(helpers)) return '这次她每次回复只派了一张，帮手还是一个接一个。点开“派活”的说明看那句“几件互不相干的活，在同一次回复里一起派”，也可以在系统提示里再说一遍。';
  if (helpers.length > 1 && concurrencyOf(archive, report.runId) === 1) return '名册上“同时几个”还是 1：一次回复里派了几张，也只能一个接一个去。到“帮手”页改成 3。';
  return null;
}

/** 她最后那句回复。 */
const finalReply = (archive: SessionArchive, runId: string) => sessionOutputs(archive).find(output => output.runId === runId)?.raw ?? '';
/** 这一趟总次数用了多少（她和帮手合起来），上限多少。 */
function callsLine(archive: SessionArchive, report: RunReport): string {
  const used = report.calls.filter(call => call.kind === 'model').length, limit = runLimits(archive, report.runId)?.maxModelCalls ?? null;
  return `这一趟总次数用了 ${used} 次${limit === null ? '' : `，上限 ${limit} 次`}。`;
}
/**
 * 任务 3 第 2 步跑完（细案第九节任务 3）：几个帮手交回了“没办成”，各读到哪本；她重派了几次；没读成的几本，回复里提没提；总次数用了多少。
 * 她回复里写了什么只照原文找有没有提到那条线，不替她判断说没说实话：提到了就请站长看原文。
 */
export function shortTrialSeen(archive: SessionArchive, report: RunReport): string {
  const helpers = report.helpers ?? [], names = helperRowNames(helpers), failed = helpers.filter(run => run.status === 'failed');
  if (!helpers.length) return `这次她没派帮手。${callsLine(archive, report)}`;
  const failures = failed.map(run => { const book = helperBook(run), index = helpers.indexOf(run); return `帮手${names[index]}${book ? `（${book.read ? '读到了' : '要读'}${bookName(book.slug)}）` : ''}：没办成${run.reason ? `，${run.reason}` : ''}`; });
  // 重派：前面有一个同一本（读不出是哪本就是同一张派活单）没办成的帮手。
  const key = (run: HelperRun) => helperBook(run)?.slug ?? run.task;
  const again = helpers.filter((run, index) => helpers.slice(0, index).some(earlier => earlier.status === 'failed' && key(earlier) === key(run)));
  const againFailed = again.filter(run => run.status === 'failed').length;
  const missing = unique(failed.map(run => helperBook(run)?.slug).filter((slug): slug is YearEndSlug => !!slug)).filter(slug => !helpers.some(run => run.status === 'done' && helperBook(run)?.slug === slug));
  const reply = finalReply(archive, report.runId), mentioned = missing.filter(slug => reply.includes(YEAR_END_MATERIALS[slug].line) || reply.includes(YEAR_END_MATERIALS[slug].name));
  const parts = [
    failed.length ? `${failed.length} 个帮手交回了“没办成”。${failures.join('；')}。` : '这次派出去的帮手都办完了。',
    again.length ? `她重派了 ${again.length} 次${againFailed ? `，重派的也有 ${againFailed} 个没办成` : ''}。` : failed.length ? '她没有重派。' : '',
  ];
  if (missing.length) parts.push(mentioned.length ? `没读成的是${bookNames(missing)}。她的回复里提到了${mentioned.map(slug => YEAR_END_MATERIALS[slug].line).join('、')}，怎么说的请看会话里的回复。` : '这次她没说哪本没读成。帮手交回的是‘没办成’，她手里没有能拿来编的东西；回信怎么写还是她的事，来信里那句‘照实写’就是为这个。');
  parts.push(callsLine(archive, report));
  return parts.filter(Boolean).join('');
}
/** 任务 3 第 4 步（细案第九节任务 3）：停下时几个帮手在干活、几个在排队；都标着“被停下”；迟到的结果没合进来，也没交给她。 */
export function stopSaid(report: RunReport): string {
  const stopped = (report.helpers ?? []).filter(run => run.status === 'stopped'), working = stopped.filter(run => run.startedAt !== null).length, queued = stopped.length - working;
  const returned = stopped.filter(run => run.result !== null).length;
  return `停下时 ${working} 个帮手在干活${queued ? `、${queued} 个在排队` : ''}，记录里都标着“被停下”${queued ? '，排队的没开始' : ''}。${returned ? `有 ${returned} 个留下了结果，没交给她。` : '被停下的帮手没有交回结果：电话那头后来再有回音，也不合进来，不交给她。'}`;
}

// ---- 改程序的帮手 ----

/** 帮手在副本里跑的测试，按先后。 */
export function helperTests(archive: SessionArchive, runId: string, agentId: string): NonNullable<ReturnType<typeof lastTests>>[] {
  return runCalls(archive, runId, 'tool', id => id === agentId).flatMap(call => {
    const result = ToolResultSchema.safeParse(call.response);
    if (!result.success || result.data.status !== 'success') return [];
    const value = ProjectToolResultSchema.safeParse(result.data.value);
    return value.success && value.data.project === 'run_tests' && value.data.tests ? [value.data.tests] : [];
  });
}
/** 帮手被门禁拒绝的请求：平台交回帮手的那句话（“被帮手「…」的门禁拒绝：……”），从帮手发给模型的消息里读。 */
export function helperDenials(archive: SessionArchive, runId: string): { agentId: string; helper: string; text: string }[] {
  const found = new Map<string, { agentId: string; helper: string; text: string }>();
  for (const run of runHelpers(archive, runId)) {
    for (const item of helperRequests(archive, run.agentId)) {
      if (item.envelope.payload.runId !== runId) continue;
      const messages = object(helperRequestContent(item).request)?.messages;
      for (const message of Array.isArray(messages) ? messages : []) {
        const entry = object(message);
        if (entry?.role !== 'tool' || typeof entry.tool_call_id !== 'string') continue;
        const error = object(object(parsed(entry.content))?.error);
        if (error?.code === PERMISSION_ERROR.denied && typeof error.message === 'string') found.set(`${run.agentId}:${entry.tool_call_id}`, { agentId: run.agentId, helper: run.helper, text: error.message });
      }
    }
  }
  return [...found.values()];
}
/** 帮手来问站长的记录（平台写的那句“问过站长：帮手「…」想……，站长选了……”）。 */
export const helperAsked = (report: RunReport) => report.diagnostics.filter(item => item.code === PERMISSION_RECORD.asked && item.message.includes('帮手「')).map(item => item.message);

/** 任务 4 跑完（细案第九节任务 4）：派了哪两个帮手、是不是同一次回复；每个帮手副本里改了什么、跑了几次测试、最后几条没过、合进来没有；问了您几次；被谁的门禁拒绝；合并以后她跑的测试。 */
export function splitRunSaid(archive: SessionArchive, report: RunReport): string {
  const helpers = report.helpers ?? [], fixers = helpers.filter(run => run.copy), names = helperRowNames(helpers);
  if (!fixers.length) return '这次她没派改程序的帮手。';
  const changes = helperChanges(archive, report.runId), together = replyCount(fixers) === 1 && fixers.length > 1;
  const lines = fixers.map(run => {
    const name = names[helpers.indexOf(run)]!, edits = changes.filter(item => item.agentId === run.agentId);
    const files = unique(edits.map(item => item.path)).map(path => `${path} ${edits.filter(item => item.path === path).length} 处`);
    const tests = helperTests(archive, report.runId, run.agentId), last = tests.at(-1);
    const merge = run.copy!.merge === 'merged' ? '合进来了' : run.copy!.merge === 'conflict' ? '合不上，一处也没合' : run.copy!.merge === 'none' ? '副本没改，没什么可合' : '副本丢掉了，没合';
    return `${name}在副本里${files.length ? `改了 ${files.join('、')}` : '没改文件'}，跑了 ${tests.length} 次测试${last ? `，副本里最后一次 ${last.loadFailed ? '跑不起来' : last.failed ? `${last.failed} 条没过` : '全过'}` : ''}，${merge}`;
  });
  const asked = helperAsked(report), denied = helperDenials(archive, report.runId), after = testsAfterMerges(archive, report.runId);
  const parts = [
    `她派了${fixers.map(run => names[helpers.indexOf(run)]).join('和')}${fixers.length > 1 ? together ? '，在同一次回复里' : '，不在同一次回复里' : ''}。`,
    `${lines.join('；')}。`,
    asked.length ? `帮手来问了您 ${asked.length} 次：${asked.join('')}` : '这次帮手没来问您。',
    denied.length ? `被门禁拒绝的请求有 ${denied.length} 个：${unique(denied.map(item => item.text)).join('')}` : '没有帮手去碰别人的文件。',
    !after ? '还没有帮手的改动合进来。' : after.tests ? `她在最后一次合并以后跑了测试：${testsLine(after.tests)}。` : '她在最后一次合并以后没跑测试。',
  ];
  if (fixers.some(run => { const last = helperTests(archive, report.runId, run.agentId).at(-1); return !!last && !last.loadFailed && last.failed === 1; })) parts.push('每个帮手只看得到自己那处，自己那处改对了不等于整体过了；合在一起，她再跑一遍才算数。');
  return parts.join('');
}
/** 任务 4 还没完成时的“卡住了”：合并有没有冲突，哪个文件没有合进来的改动，合并以后的测试。 */
export function splitTrouble(archive: SessionArchive, report: RunReport): string {
  const helpers = report.helpers ?? [], merged = mergedHelpers(helpers), after = testsAfterMerges(archive, report.runId);
  const conflicts = helpers.filter(run => run.copy?.merge === 'conflict').map(run => `「${run.helper}」交回时 ${unique(run.copy!.conflicts.map(item => item.path)).join('、')} 合不上，一处也没合`);
  const missing = [FEES_FILE, REPORT_FILE].filter(path => !merged.some(run => run.copy!.changes.some(change => change.path === path)));
  const mine = projectRequests(archive, report.runId), last = lastTests(mine);
  const parts = [
    conflicts.length ? `${conflicts.join('；')}。` : '',
    missing.length ? `${missing.join('、')} 没有帮手合进来的改动。` : '',
    after?.tests ? `她在最后一次合并以后跑的测试：${testsLine(after.tests)}。` : last ? `她最后一次跑测试：${testsLine(last)}，可不是在最后一次合并以后跑的。` : '她这次没跑测试。',
    '可以到“项目”恢复底稿三，新建一个会话再来。',
  ];
  return parts.filter(Boolean).join('');
}
