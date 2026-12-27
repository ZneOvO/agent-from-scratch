// 第十关：从运行记录里读出引导要说的事实。只照记录说，不替她说（细案第三节第 3 条）：
// 她派了几张单子、派给谁、哪几张在同一次回复里；每个帮手什么时候开始、什么时候交回、叫了几次模型、上下文用了多少、交回的是“办完”还是“没办成”；
// 合并了哪些文件；哪些请求被谁的权限拒绝了。任务、员工的反应和“对照”都用这里。只读，不改任何东西。
import { DELEGATE_TOOL, isHelperAgent, PERMISSION_ERROR, PERMISSION_RECORD, ProjectToolResultSchema, thresholdTokens, ToolResultSchema } from '@agent-learning/contracts';
import type { HelperRun, RunReport, SessionArchive, SolutionSpec } from '@agent-learning/contracts';
import { automaticThreshold } from '../../../../../../packages/authoring/src';
import { lastTests, mergedHelpers, projectRequests, runHelpers, testsAfterMerges } from '../../../../../../packages/levels/src/project-run';
import { rosterPlacement } from '../../../../../../packages/levels/src/roster-settings';
import { completedRuns } from '../../../../../../packages/levels/src/session-level';
import { runCalls } from '../../../../../../packages/levels/src/skills-level';
import { crossEditsDenied, FEES_FILE, helperCheckup, REPORT_FILE, SUBAGENTS_INPUTS } from '../../../../../../packages/levels/src/subagents-level';
import { whyNotMerged } from '../../../../../../packages/evaluation/src/unmerged-reason';
import { YEAR_END_MATERIALS, YEAR_END_SLUGS } from '../../../../../../packages/levels/src/year-end';
import type { YearEndSlug } from '../../../../../../packages/levels/src/year-end';
import { usedLetter } from '../guide';
import type { SessionGuideNow, SessionRunRef } from '../guide';
import { sessionOutputs } from '../presentation';
import { runSteps } from '../run-steps';
import { archiveOf, testsLine } from '../level-09/records';
import { helperRequestContent, helperRequests, helperRowNames, runConfiguration, runLimits, runWorkbench } from './helper-runs';

/** 一本意见簿读到手里约 6,600 token：按课程估的，和“她手里的东西”里那一段同一个算法。上下文还剩不到这么多，再读一本就放不下。 */
export const BOOK_TOKENS = 6_600;
/** 超出窗口停下时运行报告里的诊断码（第六关）。 */
export const OVERFLOW = 'CONTEXT_WINDOW_EXCEEDED';
const thousands = (value: number) => value.toLocaleString('en-US');
/** 数帮手、数次数、数结果：十以内写成字。 */
const numbered = (value: number) => ['零', '一', '两', '三', '四', '五', '六', '七', '八', '九', '十'][value] ?? `${value} `;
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
/** 停下过一次运行，当时至少一个帮手在干活，记录里是“被停下”（任务 3 点“停止”那一步）。 */
export const stoppedWithHelpers = (report: RunReport) => report.status === 'cancelled' && (report.helpers ?? []).some(run => run.status === 'stopped' && run.startedAt !== null);
/** 任务 3 里的运行，按先后。任务 1、2 的不算：任务 3 是从第一次用催的那封信跑起的。 */
function taskThreeRuns(now: Pick<SessionGuideNow, 'archives'>): { archive: SessionArchive; report: RunReport }[] {
  const all = now.archives.flatMap(archive => archive.reports.map(report => ({ archive, report }))).sort((a, b) => a.report.createdAt.localeCompare(b.report.createdAt)), from = all.findIndex(({ archive, report }) => usedLetter(archive, report.runId, SUBAGENTS_INPUTS.urgent));
  return from < 0 ? [] : all.slice(from);
}
/** 任务 3 里最近一次停下过、当时帮手在干活的运行。 */
export const lastStopped = (now: Pick<SessionGuideNow, 'archives'>) => taskThreeRuns(now).findLast(({ report }) => stoppedWithHelpers(report)) ?? null;
/**
 * 任务 3 点“停止”那一步没打勾，是因为停的时候没有帮手在干活：说清停晚了还是停早了（第九轮走查第 14 条）。
 * 只看最近一次：没点停止、自己跑完的，不说。
 */
export function stopMissed(now: Pick<SessionGuideNow, 'archives'>): string | null {
  const report = taskThreeRuns(now).at(-1)?.report, helpers = report?.helpers ?? [];
  if (report?.status !== 'cancelled') return null;
  if (helpers.every(run => run.startedAt === null)) return '您点停止的时候，帮手还没开始干活。再新建一个会话跑一次，等帮手开始干活再点。';
  if (!helpers.every(run => run.status === 'done' || run.status === 'failed')) return null;
  return `您点停止的时候，帮手都${allDone(helpers) ? '办完' : '交回'}了。再新建一个会话跑一次，看到帮手在干活就点。`;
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
/** 她每次叫模型递过去多少 token，按先后。 */
function herInputs(archive: SessionArchive, runId: string): number[] {
  const tokens: number[] = [];
  for (const call of runCalls(archive, runId, 'model', id => !isHelperAgent(id))) {
    const usage = object(object(call.response)?.usage), input = usage?.inputTokens;
    if (typeof input === 'number') tokens.push(input);
  }
  return tokens;
}
/** 她的上下文窗口。旧记录读不到是 null。 */
const windowOf = (archive: SessionArchive, runId: string) => runLimits(archive, runId)?.contextWindowTokens ?? null;

/**
 * 放不下停下的那次，第六关接好的自动压缩为什么没管用：它看的是上一次递给她多少，没到线就放她接着读，下一本一进来就超了。
 * 不是这种情形（压缩过了还放不下、旧记录读不到线在哪）就只说压缩也不行。
 */
function whyNotTidied(archive: SessionArchive, report: RunReport, read: number, tidied: number): string {
  if (tidied) return `自动压缩了 ${tidied} 次，还是放不下。压成摘要，“提了几次”也数不清。`;
  const window = windowOf(archive, report.runId), solution = runConfiguration(archive, report.runId)?.solution, percent = solution ? automaticThreshold(solution) : null;
  const line = window && percent !== null ? thresholdTokens(window, percent) : null, calls = window ? runSteps(archive, report.runId, window).flatMap(step => step.kind === 'call' ? [step] : []) : [], sent = calls.findLast(step => !step.over)?.tokens ?? null;
  // 她也可能一次回复就把几本都要来，一起进来的。
  const together = calls.findLast(step => step.over)?.readUrls.length ?? 1;
  if (line === null || sent === null || sent > line) return '压缩也不行：“提了几次”会数不清。';
  return `自动压缩没赶上：它看的是上一次递给她多少，那时才 ${thousands(sent)} token，没到 ${thousands(line)} 的线；${together > 1 ? `${together} 本一起` : `第 ${read} 本一`}进来就超了。就算压缩，“提了几次”也会数不清。`;
}
/**
 * 引导里跑完以后只留一句最要紧的（later-levels-tasks.md 第六节甲12）：用了多少、读了哪几本、各干多久，会话页右边那一栏里都有。
 * 导入那次：读到第几本放不下；半路自己压缩了写压缩了几次。压缩为什么也不行，跟在后面。
 */
export function introSeen(archive: SessionArchive, report: RunReport): string {
  const read = booksRead(archive, report.runId), inputs = herInputs(archive, report.runId), window = windowOf(archive, report.runId), most = inputs.length ? Math.max(...inputs) : null;
  // 第六关起每次叫她之前都检查用量：她可能读到快满，自己压缩了，三本读完了，可是原文换成了摘要（第六关新细案第十节）。
  const tidied = (archive.context?.compactions ?? []).filter(record => record.runId === report.runId && record.trigger === 'automatic').length;
  if (!overflowed(report) && !read.length) return '这次她一本也没读。';
  if (!overflowed(report) && tidied) return `她读了 ${read.length} 本，读到快满，自动压缩了 ${tidied} 次。压成摘要，“提了几次”就数不清了。`;
  const room = most !== null && window ? window - most : null, full = room !== null && room < BOOK_TOKENS && read.length < YEAR_END_SLUGS.length;
  if (overflowed(report)) { const at = Math.max(read.length, 1); return `她读到第 ${at} 本，上下文放不下了。${whyNotTidied(archive, report, at, tidied)}`; }
  return `这次她只读了 ${read.length} 本${full ? '，再读一本就放不下' : ''}。压缩也不行：“提了几次”会数不清。`;
}

// ---- 帮手 ----

/** 这次运行时“同时几个”是几。那次的方案里没有帮手就是 null。 */
export function concurrencyOf(archive: SessionArchive, runId: string): number | null {
  const solution = solutionOf(archive, runId);
  const placement = solution ? rosterPlacement(solution) : null;
  return placement?.nodeId ? placement.roster.concurrency : null;
}
/** 几次回复里派的：同一次回复里派的几张单子 responseCallId 一样。 */
export const replyCount = (helpers: readonly HelperRun[]) => unique(helpers.map(run => run.responseCallId)).length;
/** 任务 1 跑完：派了几张单子，她自己的上下文最多用了多少，导入那次多少。只派了一张的，说哪几本是她自己读的。 */
export function hireRunSaid(archive: SessionArchive, report: RunReport, intro: { archive: SessionArchive; report: RunReport } | null): string {
  const helpers = report.helpers ?? [], her = runWorkbench(archive, report, windowOf(archive, report.runId))[0]?.maxInputTokens ?? null, before = intro ? runWorkbench(intro.archive, intro.report, windowOf(intro.archive, intro.report.runId))[0] ?? null : null;
  const mine = helpers.length === 1 ? booksRead(archive, report.runId) : [];
  return [
    `她派了 ${helpers.length} 张单子${mine.length ? `，${bookNames(mine)}是她自己读的` : ''}。`,
    her === null ? '' : `她的上下文最多用了 ${thousands(her)} token${before?.maxInputTokens == null ? '' : `，导入那次 ${thousands(before.maxInputTokens)}${before.over ? '，放不下' : ''}`}。`,
  ].filter(Boolean).join('');
}

/** 这次运行用了多久（毫秒），等站长点头的时间不算。没记下开始或结束是 null。 */
export function runDuration(report: RunReport): number | null {
  const start = Date.parse(report.startedAt ?? report.createdAt), end = report.endedAt ? Date.parse(report.endedAt) : NaN;
  return Number.isFinite(start) && Number.isFinite(end) ? report.budget?.elapsedMs ?? Math.max(0, end - start) : null;
}
const overlap = (a: HelperRun, b: HelperRun) => a.startedAt !== null && b.startedAt !== null && a.endedAt !== null && b.endedAt !== null && a.startedAt < b.endedAt && b.startedAt < a.endedAt;
/** 每次回复只派了一张，派了不止一张：帮手还是一个接一个。 */
export const oneSlipPerReply = (helpers: readonly HelperRun[]) => helpers.length > 1 && replyCount(helpers) === helpers.length;

/** 任务 2 跑完：几张单子的时间叠在一起，这一趟多久，任务 1 那次多久。三本书都是同一个帮手读的，不说几个帮手。 */
export function togetherRunSaid(report: RunReport, before: RunReport | null): string {
  const helpers = report.helpers ?? [], shared = helpers.filter((a, i) => helpers.some((b, j) => i !== j && overlap(a, b))).length, took = runDuration(report), earlier = before ? runDuration(before) : null;
  return [
    shared ? `${shared} 张单子的时间叠在一起。` : '这次没有哪两张单子的时间重叠。',
    took === null ? '' : `一共用了 ${seconds(took)} 秒${earlier === null ? '' : `，任务 1 那次 ${seconds(earlier)} 秒`}。`,
  ].filter(Boolean).join('');
}
/** 任务 2 还没完成时的“卡住了”：她每次回复只派了一张，或者“同时几个”还是 1。 */
export function togetherTrouble(archive: SessionArchive, report: RunReport): string | null {
  const helpers = report.helpers ?? [];
  if (oneSlipPerReply(helpers)) return '这次她每次回复只派了一张，帮手还是一个接一个。点开“派发子代理”的说明看那句“一件派一个帮手，在同一次回复里一起派”，也可以在系统提示里再说一遍。';
  if (helpers.length > 1 && concurrencyOf(archive, report.runId) === 1) return '“同时几个”还是 1：一次回复里派了几张，也只能一个接一个去。到“帮手”页改成 3，保存。';
  return null;
}

/** 她最后那句回复。 */
const finalReply = (archive: SessionArchive, runId: string) => sessionOutputs(archive).find(output => output.runId === runId)?.raw ?? '';
/**
 * 任务 3 第 2 步跑完：帮手几次交回了“没办成”（同一个帮手会派好几次，一张单子算一次）；没读成的几本，她回复里提没提。
 * 她回复里写了什么只照原文找有没有提到那条线，不替她判断说没说实话：提到了就请站长看原文。
 * 没跑完的，她一句话都没来得及说：照实写停在哪，不说“她没说”。
 */
export function shortTrialSeen(archive: SessionArchive, report: RunReport): string {
  const helpers = report.helpers ?? [], failed = helpers.filter(run => run.status === 'failed');
  if (!helpers.length) return '这次她没派帮手。';
  if (!failed.length) return '这次派出去的帮手都办完了。';
  const missing = unique(failed.map(run => helperBook(run)?.slug).filter((slug): slug is YearEndSlug => !!slug)).filter(slug => !helpers.some(run => run.status === 'done' && helperBook(run)?.slug === slug));
  const reply = finalReply(archive, report.runId), mentioned = missing.filter(slug => reply.includes(YEAR_END_MATERIALS[slug].line) || reply.includes(YEAR_END_MATERIALS[slug].name));
  const mine = bookNames(booksRead(archive, report.runId)), cut = overflowed(report) ? `${mine ? `她自己去读${mine}，又放不下` : '她的上下文放不下'}，停了，一句话都没来得及说。` : report.status !== 'completed' ? '这次没跑完，她还没来得及说。' : null;
  return `帮手 ${failed.length} 次交回了“没办成”。${!missing.length ? '后来重派，都读成了。' : cut ? cut : mentioned.length ? `没读成${bookNames(missing)}，看看她在会话里是怎么说的。` : '她没说哪本没读成。'}`;
}
/** 任务 3 点“停止”那一步：停下时几张单子在办、几张在排队，都没有交回结果。 */
export function stopSaid(report: RunReport): string {
  const stopped = (report.helpers ?? []).filter(run => run.status === 'stopped'), working = stopped.filter(run => run.startedAt !== null).length, queued = stopped.length - working;
  return `停下时 ${working} 张单子在办${queued ? `、${queued} 张在排队` : ''}，都标着“被停下”，没有结果交给她。`;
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
/** 帮手被权限拒绝的请求：平台交回帮手的那句话（“被帮手「…」的权限拒绝：……”），从帮手发给模型的消息里读。 */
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

/** 任务 4 跑完：哪几个帮手的改动合进来了，合并以后她跑的测试怎样。 */
export function splitRunSaid(archive: SessionArchive, report: RunReport): string {
  const helpers = report.helpers ?? [], names = helperRowNames(helpers), merged = helpers.filter(run => run.copy?.merge === 'merged').map(run => names[helpers.indexOf(run)]!), after = testsAfterMerges(archive, report.runId);
  if (!merged.length) return '还没有帮手的改动合进来。';
  return `${merged.join('')}的改动都合进来了。${after?.tests ? `合并以后她跑了测试：${testsLine(after.tests)}。` : '合并以后她没跑测试。'}`;
}
/**
 * 任务 4 跑完再点一次“她只拿结果”：帮手一共读了几个文件、跑了几次测试，都留在它们那儿；她手里只多了什么。
 * 同一个文件两个帮手都读过只算一个。她自己也动过工具的，那几样也在她手里，一起写上。
 * 各派一次的说几个帮手；同一个帮手派了几次的，说派了几次。
 */
export function helpersKeptSaid(archive: SessionArchive, report: RunReport): string {
  const helpers = report.helpers ?? [], done = (who: (id: string) => boolean) => runCalls(archive, report.runId, 'tool', who).flatMap(call => {
    const result = ToolResultSchema.safeParse(call.response), value = result.success && result.data.status === 'success' ? ProjectToolResultSchema.safeParse(result.data.value) : null;
    return value?.success ? [value.data] : [];
  });
  const count = (results: ReturnType<typeof done>) => ({ files: new Set(results.filter(item => item.project === 'read_file').map(item => item.path ?? item.callId)).size, tests: results.filter(item => item.project === 'run_tests').length });
  const theirs = count(done(isHelperAgent)), own = done(id => !isHelperAgent(id)), hers = count(own), back = helpers.filter(run => run.result !== null).length;
  const did = [theirs.files ? `读了 ${theirs.files} 个文件` : '', theirs.tests ? `跑了 ${theirs.tests} 次测试` : ''].filter(Boolean).join('、');
  const self = [hers.files ? `读的 ${hers.files} 个文件` : '', hers.tests ? `跑的 ${hers.tests} 次测试` : ''].filter(Boolean).join('、');
  // 看文件列表、改文件这些也会留在她手里：有就不说“只”。
  const only = own.some(item => item.project !== 'read_file' && item.project !== 'run_tests') ? '' : '只';
  const who = unique(helpers.map(run => run.helper)).length === helpers.length ? `${numbered(helpers.length)}个帮手` : `她派了${numbered(helpers.length)}次帮手，它们`;
  return `${did ? `${who}一共${did}，都留在它们那儿。` : ''}她手里${only}多了${numbered(back)}份交回的结果${self ? `，和她自己${self}` : ''}。`;
}
/** 任务 4 的帮手卡权限太宽：谁能改对方的文件，为什么。没有这个毛病是 null。 */
export function cardTrouble(solution: SolutionSpec): string | null {
  if (crossEditsDenied(solution)) return null;
  const wrong = helperCheckup(solution).find(item => item.request.kind === 'edit' && (item.request.path === FEES_FILE || item.request.path === REPORT_FILE) && !item.passed);
  return wrong?.problem ? `${wrong.problem}${/[。]$/.test(wrong.problem) ? '' : '。'}到“帮手”页改好、保存，再新建一个会话跑一次。` : null;
}
/** 没合进来的那几个文件，是哪个帮手没办成、为什么、怎么办：和评测说的是同一句（packages/evaluation 的 unmerged-reason.ts）。不是没办成的不说。 */
function whyMissing(archive: SessionArchive, report: RunReport, missing: readonly string[]): string {
  const used = runConfiguration(archive, report.runId), cards = used ? rosterPlacement(used.solution).roster.helpers : [];
  const outcomes = (report.helpers ?? []).map(run => ({ helper: run.helper, reason: run.status === 'failed' ? run.reason : null, files: run.copy?.changes.map(change => change.path) ?? [], card: cards.find(card => card.name === run.helper)?.permissions ?? null }));
  return whyNotMerged(missing, [FEES_FILE, REPORT_FILE], outcomes, { setting: used?.limits.maxModelCalls, used: report.calls.filter(call => call.kind === 'model').length }, '').text;
}
/** 任务 4 还没完成时的“卡住了”：合并有没有冲突，哪个文件没有合进来的改动、为什么，合并以后的测试。 */
export function splitTrouble(archive: SessionArchive, report: RunReport): string {
  const solution = solutionOf(archive, report.runId);
  const helpers = report.helpers ?? [], merged = mergedHelpers(helpers), after = testsAfterMerges(archive, report.runId);
  const conflicts = helpers.filter(run => run.copy?.merge === 'conflict').map(run => `「${run.helper}」交回时 ${unique(run.copy!.conflicts.map(item => item.path)).join('、')} 合不上，一处也没合`);
  const missing = [FEES_FILE, REPORT_FILE].filter(path => !merged.some(run => run.copy!.changes.some(change => change.path === path)));
  const mine = projectRequests(archive, report.runId), last = lastTests(mine);
  const parts = [
    solution && !crossEditsDenied(solution) ? '那次跑的时候，两张卡还能改对方的文件，所以不算。' : '',
    conflicts.length ? `${conflicts.join('；')}。` : '',
    missing.length ? `${missing.join('、')} 没有帮手合进来的改动。${whyMissing(archive, report, missing)}` : '',
    after?.tests ? `她在最后一次合并以后跑的测试：${testsLine(after.tests)}。` : last ? `她最后一次跑测试：${testsLine(last)}，可不是在最后一次合并以后跑的。` : '她这次没跑测试。',
    '可以到“项目”恢复底稿三，新建一个会话再来。',
  ];
  return parts.filter(Boolean).join('');
}
