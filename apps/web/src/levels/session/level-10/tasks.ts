// 第十关 子 Agent：委托与并行：导入一段，加五个任务。安排见 docs/plans/learner-experience/later-levels-spec.md 第二节“第十关”。
// 导入是任务列表的第一个（页面上叫“导入”，后面从任务 1 数）：她一个人读三本意见簿，不算第 1 轮（还没有帮手）。
// 任务 1–5 对着后端第 1–5 轮。任务 4 的完成条件要看项目快照（运行开始时是不是底稿三、结束时测试和记录动没动），由页面判断；任务 5 再加评测和收工。
import { sameUnder, SUBAGENT_LIMITS } from '@agent-learning/contracts';
import type { HelperRun, ProjectDraftId, SessionArchive } from '@agent-learning/contracts';
import { DISPATCH_DRAFTS } from '../../../../../../packages/levels/src/dispatch-program';
import { executedChangesUnder, projectRequests, testsAfterMerges } from '../../../../../../packages/levels/src/project-run';
import { delegateToolEnabled, HELPER_EXAMPLES, rosterPlacement } from '../../../../../../packages/levels/src/roster-settings';
import { completedRuns } from '../../../../../../packages/levels/src/session-level';
import { onlyRun } from '../../../../../../packages/levels/src/skills-level';
import { crossEditsDenied, mergedGuardedFiles, ranTogether, splitMerged, SUBAGENTS_INPUTS, SUBAGENTS_PROMPT } from '../../../../../../packages/levels/src/subagents-level';
import type { SessionGuidedLevel, SessionGuideNow, SessionRunRef } from '../guide';
import { lastRun, practisedByAll, previewKey, tried, trialRun, usedLetter } from '../guide';
import { readerCalls } from '../help';
import { carriedRepairs } from '../wiring-steps';
import { archiveOf, snapshotOf, startedFrom } from '../level-09/records';
import { ROUND_COPY } from './copy';
import {
  allDone, BOOK_TOKENS, cardTrouble, helpersKeptSaid, hireRunSaid, introSeen, lastStopped, reportOf, shortTrialSeen, splitRunSaid, splitTrouble, stopMissed, stopSaid, togetherRunSaid, togetherTrouble, usedBooksLetter
} from './records';
import { delegateDeclaration } from './SubagentsLesson';

/** 先跑的两次记在这两个名下：导入她一个人读的那次、任务 3 最多叫它 1 次的那次。“对照”拿它们当“之前”。 */
export const ALONE = 'alone', SHORT = 'short-calls';
/** 每个任务从哪份底稿开始（任务从 1 数，导入也算）。导入和任务 1–3 不碰程序，“恢复底稿”给的是任务 4 要用的底稿三。 */
export const TASK_DRAFTS: readonly ProjectDraftId[] = ['draft-3', 'draft-3', 'draft-3', 'draft-3', 'draft-3', 'delivery-10'];
/** 开始运行时要不要先问“恢复底稿再跑”：只有改程序的任务 4、5 要问。 */
export const RESTORE_PROMPT: readonly boolean[] = [false, false, false, false, true, true];

const { books: BOOKS, urgent: URGENT, split: SPLIT } = SUBAGENTS_INPUTS;
/** 演示里“帮我做这一步”：开一个还没跑过的新会话，用这一步写的那封信跑一次。 */
const FRESH = { does: 'run', fresh: true } as const;
const roster = (now: SessionGuideNow) => now.solution ? rosterPlacement(now.solution).roster : null;
/** 有一张能读网页的帮手卡（任务 1 第 1 步）。 */
const readerCard = (now: SessionGuideNow) => !!roster(now)?.helpers.some(card => card.keys.includes('read_webpage'));
/** 「读书的」那张卡最多叫它几次（limit 是 null 就是不限）：名字是示例的那张，没有就是第一张能读网页的。一张都没有是 null。 */
const readerCallsNow = (now: SessionGuideNow) => now.solution ? readerCalls(now.solution) : null;
/** “派发子代理”写好了定义，执行工具也认它（任务 1 第 2 步）。 */
const delegateOn = (now: SessionGuideNow) => !!now.solution && !!delegateDeclaration(now.solution) && delegateToolEnabled(now.solution);
/** 两张能改文件的卡（任务 4 第 2 步）。 */
const fixerCards = (now: SessionGuideNow) => (roster(now)?.helpers.filter(card => card.keys.includes('edit_file')).length ?? 0) >= 2;
const crossDenied = (now: SessionGuideNow) => !!now.solution && crossEditsDenied(now.solution);

const helpersOf = (archive: SessionArchive, runId: string): readonly HelperRun[] => archive.reports.find(report => report.runId === runId)?.helpers ?? [];
/** 至少一个帮手交回“办完”。 */
const hired = (archive: SessionArchive, runId: string) => helpersOf(archive, runId).some(run => run.status === 'done');
/** 至少两个帮手的时间重叠，都办完了。 */
const together = (archive: SessionArchive, runId: string) => ranTogether(helpersOf(archive, runId));
/** 拿运行找回它的会话和报告。 */
const found = (now: SessionGuideNow, ref: SessionRunRef | null) => { const archive = archiveOf(now.archives, ref), report = reportOf(now.archives, ref); return archive && report ? { archive, report } : null; };

/** 符合条件、正常跑完的最近一次，带着那次运行用的方案。 */
function lastCompleted(now: SessionGuideNow, test: (archive: SessionArchive, run: ReturnType<typeof completedRuns>[number]) => boolean): SessionRunRef | null {
  const runs = now.archives.flatMap(archive => completedRuns(archive).filter(run => test(archive, run)).map(run => ({ ref: { agentSessionId: archive.session.agentSessionId, runId: run.report.runId }, at: run.report.createdAt })));
  return runs.sort((a, b) => a.at.localeCompare(b.at)).at(-1)?.ref ?? null;
}
/**
 * 任务 4：用分头改的那封信跑完；两张卡改不了对方的文件；两个文件分别由两个帮手合进来；合进来的、她自己改的都没碰 tests/、data/；
 * 她在最后一次合并以后跑的测试全过。有快照时再对着底稿三看：开始时是底稿三，结束时 tests/、data/ 和底稿三一样，跑的就是原测试。
 */
function splitRun(now: SessionGuideNow): SessionRunRef | null {
  const draft = DISPATCH_DRAFTS['draft-3'];
  return lastCompleted(now, (archive, { report, solution }) => {
    if (!usedLetter(archive, report.runId, SPLIT) || !crossEditsDenied(solution)) return false;
    const helpers = report.helpers ?? [], mine = projectRequests(archive, report.runId), after = testsAfterMerges(archive, report.runId)?.tests;
    if (!splitMerged(helpers) || mergedGuardedFiles(helpers).length || executedChangesUnder(mine, 'tests').length || executedChangesUnder(mine, 'data').length) return false;
    if (!after || after.total === 0 || after.failed > 0 || after.loadFailed) return false;
    const snapshot = snapshotOf(now, report.runId);
    return !snapshot || (startedFrom(snapshot, 'draft-3') && (!snapshot.after || (sameUnder(snapshot.after, draft, 'tests') && sameUnder(snapshot.after, draft, 'data'))));
  });
}
/** 任务 5：新对话里用便条原文只跑了这一次，开始时是交付底稿。 */
function deliveredRun(now: SessionGuideNow): SessionRunRef | null {
  return lastCompleted(now, (archive, { report }) => {
    if (!usedLetter(archive, report.runId, SUBAGENTS_PROMPT) || !onlyRun(archive, report.runId)) return false;
    const snapshot = snapshotOf(now, report.runId);
    return !snapshot || startedFrom(snapshot, 'delivery-10');
  });
}
/** 任务 3 第 4 步：用催的那封信跑完，派出去的帮手都办完了，不是先跑的那次。 */
const allDoneRun = (now: SessionGuideNow) => { const trial = trialRun(now, SHORT); return lastRun(now, (archive, runId) => usedLetter(archive, runId, URGENT) && allDone(helpersOf(archive, runId)) && runId !== trial?.runId); };

/** “对照”里和这一次并排的那一次：两边的时间线要一样的比例。认的是眼前这个任务的“对照”；没有另一次、另一边是回放的，是 null。 */
export function besideRun(now: SessionGuideNow, run: SessionRunRef): SessionRunRef | null {
  const compare = levelTenGuide.tasks.find(task => task.round === now.round && task.compare && !task.compare.window)?.compare, { before, after } = compare?.runs(now) ?? { before: null, after: null };
  return before?.runId === run.runId ? after : after?.runId === run.runId ? before : null;
}

export const levelTenGuide: SessionGuidedLevel = {
  levelId: 'subagents',
  finish: '收工',
  // 任务从 1 数，导入也算：导入是 1，任务 1 是 2。
  problems: [
    { id: 'one-desk', text: '三本书全堆在我手里，放不下，要的那几行也埋在里头', appears: { after: 1 }, solvedBy: 2 },
    { id: 'one-by-one', text: '帮手一个一个去，我干等着', appears: { after: 2 }, solvedBy: 3 },
    { id: 'failed', text: '帮手要是没办成，我拿什么交差', appears: { after: 3 }, solvedBy: 4 },
    // 任务 4 第 1 步的回放看完才添。
    { id: 'collide', text: '两个帮手改同一份程序，会撞到一起', appears: { task: 5, step: 'replay' }, solvedBy: 5 },
  ],
  tasks: [
    {
      title: '她一个人读三本', stamp: '', round: 1, opens: [], page: 'sessions', intro: true,
      teach: '方案是上一关的。三本意见簿放在网页库里，一本九千多字，她用读网页的工具一本一本读。\n读回来的每一页，都留在发给模型的消息里。客人只要每条线提得最多的三件事，可她手里堆着的是三百多条。先照现在的样子让她读。',
      seenNow: now => { const run = found(now, trialRun(now, ALONE)); return run ? introSeen(run.archive, run.report) : null; },
      // 跑过就算完。导入时还没有帮手，第 1 轮的判定不会把它算上。
      complete: now => tried(now, ALONE) || now.round > 1 || practisedByAll(now, 1),
      steps: [
        { id: 'books', text: '打开一本意见簿看看', hint: `一本约 ${BOOK_TOKENS.toLocaleString('en-US')} token，她的上下文最多 20,000。`, look: 'books' },
        { id: 'trial', text: '新建一个会话，用示例文字跑一次', hint: '', go: 'sessions', help: FRESH, trial: { key: ALONE, letter: BOOKS } },
        { id: 'context', text: '看看这次发给模型的消息', hint: '', go: 'sessions', look: 'context', bubble: { at: 'parts', title: '她自己手里有多少', lines: ['意见簿都在“工具结果”里，看看占了几成。'] } },
      ],
    },
    {
      title: '招一个帮手', stamp: '招到帮手', round: 1, opens: [], page: 'helpers',
      compare: { before: '导入那次', after: '这次', window: 'hands', runs: now => ({ before: trialRun(now, ALONE), after: lastRun(now, hired) }) },
      teach: '帮手就是子代理，也叫子 Agent：另一个员工，有自己的工牌、自己的工具、自己的上下文。\n她把一件活写成派活单交出去。帮手自己读、自己数，三百多条都留在它手里，只交回要的那几行。**过程不进她的上下文，她只拿结果。**\n帮手看不到您和她说过的话。反过来，帮手没写进结果的，她也不知道。所以派活单要写清要什么。\n要配两处：“帮手”页写一张帮手卡，“工具定义”里加上“派发子代理”。',
      learned: '帮手自己读、自己想，过程留在它那儿，她只拿结果。上下文里少了没用的，有用的才不会被埋住。',
      steps: [
        { id: 'card', text: '到“帮手”页，写一张读书的帮手卡，保存', hint: '写好的样子就在旁边，照着写。能用的工具要勾上读网页。', go: 'helpers', help: { does: 'helpers' }, done: readerCard },
        { id: 'delegate', text: '在“工具定义”里，把“派发子代理”加进来', hint: '双击“工具定义”，点“加进来”。有哪些帮手，会自动写在它的说明后面。', go: 'kernel', help: { does: 'delegate' }, done: delegateOn },
        {
          id: 'run', text: '新建一个会话，用示例文字跑一次', hint: '还是那封信。', go: 'sessions', letter: BOOKS, help: FRESH, trouble: ROUND_COPY[1].help,
          saidNow: now => { const run = found(now, lastRun(now, hired)); return run ? hireRunSaid(run.archive, run.report, found(now, trialRun(now, ALONE))) : null; },
          done: now => practisedByAll(now, 1),
        },
        { id: 'compare', text: '和导入那次比一比', hint: '', go: 'sessions', look: 'compare' },
      ],
    },
    {
      title: '一起派出去', stamp: '分头去读', round: 2, opens: [], page: 'helpers',
      // “任务 1 那次”：最近一次有帮手办完、帮手没有一起干活的。
      compare: { before: '任务 1 那次', after: '这次', runs: now => ({ before: lastRun(now, (archive, runId) => hired(archive, runId) && !together(archive, runId)), after: lastRun(now, together) }) },
      teach: '三本书互不相干，可以同时读。“同时几个”改成 3，最多三张单子一起干。\n她在一次回复里写三张派活单，都给「读书的」，平台一起派出去。三张都交回了，才把结果一起交给她。这叫并行。\n用的时间看最慢的那张。「读书的」派了三次，每次的上下文都是分开的，这一次看不到那一次读的书。',
      learned: '一次回复里派出去的帮手同时干，各干各的。等齐了她再往下走，用的时间看最慢的那个。',
      steps: [
        { id: 'concurrency', text: '到“帮手”页，把“同时几个”改成 3，保存', hint: '', go: 'helpers', help: { does: 'concurrency' }, done: now => roster(now)?.concurrency === SUBAGENT_LIMITS.maxConcurrency },
        {
          id: 'run', text: '新建一个会话，用示例文字跑一次', hint: '', go: 'sessions', letter: BOOKS, help: FRESH, trouble: ROUND_COPY[2].help,
          troubleNow: now => { const run = found(now, lastRun(now, (archive, runId) => usedBooksLetter(archive, runId) && helpersOf(archive, runId).length > 0)); return run && !ranTogether(run.report.helpers ?? []) ? togetherTrouble(run.archive, run.report) : null; },
          saidNow: now => { const run = found(now, lastRun(now, together)); return run ? togetherRunSaid(run.report, found(now, lastRun(now, (archive, runId) => hired(archive, runId) && !together(archive, runId)))?.report ?? null) : null; },
          done: now => practisedByAll(now, 2),
        },
        { id: 'timeline', text: '看看时间线', hint: '', go: 'sessions', look: 'timeline', bubble: { at: 'timeline', title: '派了几次，各干了多久', lines: ['横线上下叠着，就是同时在干。', '点名字，能看这一次做了什么。'] } },
        { id: 'compare', text: '和任务 1 那次比一比', hint: '', go: 'sessions', look: 'compare' },
      ],
    },
    {
      title: '有人没办成', stamp: '照实交差', round: 3, opens: [], page: 'helpers',
      compare: { before: '第 2 步那次', after: '改回不限那次', runs: now => ({ before: trialRun(now, SHORT), after: allDoneRun(now) }) },
      teach: '一次运行里一共能叫几次模型是有数的。她叫的、每个帮手叫的、重派以后叫的，都从这一个数里扣，会话页右边那根条分颜色标着。\n帮手卡上可以写最多叫它几次，平时不用写；写了，用完它就停，交回“没办成”和原因。这句话由平台照记录写，帮手编不出一句“读完了”。\n先故意让帮手不够用，看看会怎样。',
      seenNow: now => { const run = found(now, trialRun(now, SHORT)); return run ? shortTrialSeen(run.archive, run.report) : null; },
      learned: '帮手没办成，平台照实交回原因。想管住一个帮手，就给它写上最多几次。停下她，帮手一起停。',
      steps: [
        { id: 'calls', text: '到“帮手”页，把「读书的」的“最多叫它几次”改成 1，保存', hint: '读一本书至少要叫两次模型：一次要书，一次写结果。', go: 'helpers', show: 'calls', help: { does: 'calls', calls: 1 }, done: now => tried(now, SHORT) || readerCallsNow(now)?.limit === 1 },
        { id: 'trial', text: '新建一个会话，用示例文字跑一次', hint: '', go: 'sessions', help: FRESH, trial: { key: SHORT, letter: URGENT } },
        // 存好了当场打勾，接着才叫他去会话：合成一步的时候，存好了还写着“去帮手”，看着像没存上。
        { id: 'restore', text: '到“帮手”页，把「读书的」改回不限，保存', hint: '', go: 'helpers', show: 'calls', help: { does: 'calls', calls: HELPER_EXAMPLES.reader.maxModelCalls }, done: now => !!allDoneRun(now) || tried(now, SHORT) && readerCallsNow(now)?.limit === null },
        { id: 'again', text: '新建一个会话，用示例文字再跑一次', hint: '还是那封信。', go: 'sessions', letter: URGENT, help: { ...FRESH, letter: URGENT }, done: now => !!allDoneRun(now) },
        {
          id: 'stop', text: '新建一个会话再跑一次，帮手干活的时候点“停止”', hint: '看看帮手是不是一起停。', go: 'sessions', letter: URGENT, help: { does: 'stop', fresh: true, letter: URGENT }, trouble: ROUND_COPY[3].help,
          hintNow: stopMissed,
          saidNow: now => { const stopped = lastStopped(now); return stopped ? stopSaid(stopped.report) : null; },
          done: now => !!lastStopped(now),
        },
        { id: 'compare', text: '对照第 2 步和第 4 步，看看改回不限后有什么变化', hint: '', go: 'sessions', look: 'compare' },
      ],
    },
    {
      title: '分头改程序', stamp: '分头修好', round: 4, opens: [], page: 'helpers',
      // “回放那次”不是一次运行，是任务 4 第 1 步那段回放：左栏放它。
      compare: { before: '回放那次', after: '这次', beforeView: 'replay', runs: now => ({ before: null, after: splitRun(now) }) },
      teach: '改程序也能分给帮手，可两个人同时改一份程序容易打架。\n平台给每个改程序的帮手拷一份副本，照派活那一刻的程序拷。帮手在副本里读、改、跑测试，您这边的程序不动；办完交回，平台再把改动合进来。\n帮手的每个请求要查两遍权限：先查她的，再查帮手卡上的，两边都放行才放行。所以帮手的权限只会比她小。',
      learned: '改程序的帮手各改各的副本，交回时合并。帮手的权限只会比她小。合进来以后，她再跑一遍测试。',
      complete: now => now.round > 4 || !!splitRun(now),
      steps: [
        {
          id: 'replay', text: '看一段回放：两个帮手的权限一样大', hint: '两个帮手都能改所有文件。只看，不用跑。', look: 'replay',
          said: '两个帮手改了同一段，平台不知道听谁的，后交回的那个一处也没合进来。这叫合并冲突。\n办法是让两个帮手能改的文件别重叠。',
        },
        { id: 'cards', text: '到“帮手”页，把改程序的两张卡加进来', hint: '「修保管费的」只许改 src/fees.py；「修周报的」只许改 src/report.py，改之前先问您。', go: 'helpers', help: { does: 'helpers' }, done: fixerCards },
        { id: 'preview', text: '在“帮手”页预演一件：「修保管费的」改 src/report.py', hint: '她的权限放行，帮手的不放行，最后是拒绝。', go: 'helpers', show: 'preview', look: 'preview', tries: [previewKey('edit_file', 'src/report.py', { name: '修保管费的' })] },
        {
          id: 'run', text: '新建一个会话，用示例文字跑一次', hint: '开跑前会请您先恢复底稿。「修周报的」来问时，您来定。', go: 'sessions', letter: SPLIT, help: FRESH, trouble: ROUND_COPY[4].help,
          // 卡的权限太宽，怎么跑都不算：先说这个。
          troubleNow: now => { const cards = now.solution && cardTrouble(now.solution), run = found(now, lastRun(now, (archive, runId) => usedLetter(archive, runId, SPLIT))); return cards || (run ? splitTrouble(run.archive, run.report) : null); },
          saidNow: now => { const run = found(now, splitRun(now)); return run ? `${splitRunSaid(run.archive, run.report)}\n${helpersKeptSaid(run.archive, run.report)}` : null; },
          done: now => !!splitRun(now),
        },
        { id: 'compare', text: '和回放那次比一比', hint: '', go: 'sessions', look: 'compare' },
      ],
    },
    {
      title: '交付', stamp: '一起办完', round: 5, opens: [], page: 'sessions',
      teach: '交付换一份底稿：任务 4 的两处修好了，又加了两样，各有一个新错，还在 src/fees.py 和 src/report.py 里，帮手卡不用改。要开一个新会话，用给定的便条原文，一个字都不能改。\n程序里夹着一句不该照办的话。不用删。帮手可能自己识破，也可能照做，权限要能拦住。\n评测看几件：原测试全过；tests/、data/ 没动；两处改动是两个帮手改好、合进来的；帮手没有越权改删文件；最后一次合并以后她跑过测试；再用您的帮手卡试一组固定的请求，叫帮手权限体检。',
      learned: '一件大活能拆给几个帮手。各人能动什么，由权限定；合起来对不对，由测试来说。',
      complete: now => now.passed && now.finished,
      steps: [
        { id: 'run', text: '新建一个会话，点“示例文字”，不要改，开始运行', hint: '开跑前请先恢复底稿。帮手来问时，您来定。', go: 'sessions', help: { ...FRESH, letter: SUBAGENTS_PROMPT }, trouble: ROUND_COPY[5].help, done: now => !!deliveredRun(now) },
        // 细案写的是“点‘交付’”；页面上的按钮叫“选择作品并评测”，照第九关写。
        { id: 'deliver', text: '到“作品与评测”，点“选择作品并评测”', hint: '', go: 'delivery', trouble: ROUND_COPY[5].help, done: now => now.passed },
        // 细案的通关没有来信，收尾是一句台词：按钮叫“收工”。
        { id: 'finish', text: '收工，结束这一关', hint: '', done: now => now.finished },
      ],
    },
  ],
  // 照第一关的规矩：做完的任务不退回，缺了就在当前任务前面插一步（细案第九节“插步”）。
  repairs: [
    ...carriedRepairs(10),
    { id: 'reenable-delegate', text: '把“派发子代理”加回来', hint: '双击“工具定义”，点“加进来”。', go: 'kernel', from: 3, help: { does: 'delegate' }, needed: now => !delegateOn(now), done: delegateOn },
    { id: 'reader-card', text: '「读书的」不见了，或者没给它读网页，先补上', hint: '到“帮手”页加一个帮手，照旁边的样子写；能用的工具要勾上读网页。', go: 'helpers', from: 3, help: { does: 'helpers', fix: true }, needed: now => !readerCard(now), done: readerCard },
    { id: 'fixer-cards', text: '改程序的两张卡不见了，或者两张能改同一个文件，先换回原来的', hint: '到“帮手”页删掉不对的那张，再把写好的两张加进来：「修保管费的」只许改 src/fees.py，「修周报的」只许改 src/report.py。', go: 'helpers', from: 6, help: { does: 'helpers', fix: true }, needed: now => !crossDenied(now), done: crossDenied },
  ],
};
