// 第十关 子 Agent：委托与并行：导入一段，加五个任务。文字照抄 docs/plans/browser-only/level-10-spec.md 第九节，要改先改那里。
// 导入是任务列表的第一个（页面上叫“导入”，后面从任务 1 数）：她一个人读三本意见簿，不算第 1 轮（还没有帮手）。
// 任务 1–5 对着后端第 1–5 轮。任务 4 的完成条件要看项目快照（运行开始时是不是底稿三、结束时测试和记录动没动），由页面判断；任务 5 再加评测和收工。
import { ROSTER_COMPONENT, ROSTER_PORT, sameUnder, SUBAGENT_LIMITS } from '@agent-learning/contracts';
import type { HelperRun, ProjectDraftId, SessionArchive } from '@agent-learning/contracts';
import { DISPATCH_DRAFTS } from '../../../../../../packages/levels/src/dispatch-program';
import { executedChangesUnder, projectRequests, testsAfterMerges } from '../../../../../../packages/levels/src/project-run';
import { delegateToolEnabled, HELPER_EXAMPLES, rosterPlacement, ROSTER_NODE } from '../../../../../../packages/levels/src/roster-settings';
import { completedRuns } from '../../../../../../packages/levels/src/session-level';
import { onlyRun } from '../../../../../../packages/levels/src/skills-level';
import { crossEditsDenied, mergedGuardedFiles, ranTogether, splitMerged, SUBAGENTS_INPUTS, SUBAGENTS_PROMPT } from '../../../../../../packages/levels/src/subagents-level';
import type { SessionGuidedLevel, SessionGuideNow, SessionRunRef, SessionWireTarget } from '../guide';
import { lastRun, practisedByAll, previewKey, tried, trialRun, usedLetter, wireTargets } from '../guide';
import { readerCalls } from '../help';
import { archiveOf, projectIs, snapshotOf, startedFrom } from '../level-09/records';
import { ROSTER_WIRING, ROUND_COPY } from './copy';
import {
  allDone, hireRunSaid, introSeen, lastStopped, reportOf, shortTrialSeen, splitRunSaid, splitTrouble, stopSaid, togetherRunSaid, togetherTrouble, usedBooksLetter
} from './records';
import { delegateDeclaration } from './SubagentsLesson';

/** 先跑的两次记在这两个名下：导入她一个人读的那次、任务 3 电话次数调成 1 的那次。“对照”拿它们当“之前”。 */
export const ALONE = 'alone', SHORT = 'short-calls';
/** 每个任务从哪份底稿开始（任务从 1 数，导入也算）。导入和任务 1–3 不碰程序，“恢复底稿”给的是任务 4 要用的底稿三。 */
export const TASK_DRAFTS: readonly ProjectDraftId[] = ['draft-3', 'draft-3', 'draft-3', 'draft-3', 'draft-3', 'delivery-10'];
/** 开始运行时要不要先问“恢复底稿再跑”：只有改程序的任务 4、5 要问。 */
export const RESTORE_PROMPT: readonly boolean[] = [false, false, false, false, true, true];

const { books: BOOKS, urgent: URGENT, split: SPLIT } = SUBAGENTS_INPUTS;
/**
 * 帮手名册接到哪几处：名册自己的“系统提示”；消息组装的“系统提示”；每个 Tool Use 的“帮手”。三根都是数据线，名册只给数据，不接执行线。
 * 和第七关的 Skill 清单一样接在系统提示那一段和消息组装中间，多一根“帮手”线。
 */
export const ROSTER_WIRE: readonly SessionWireTarget[] = [
  ROSTER_NODE, { kind: 'messages.build', except: ['compact-messages'], port: 'system' }, { kind: 'tools.execute', port: ROSTER_PORT },
];
const roster = (now: SessionGuideNow) => now.solution ? rosterPlacement(now.solution).roster : null;
/** 名册里有一张钥匙里有读网页的卡（任务 1 第 1 步）。 */
const readerCard = (now: SessionGuideNow) => !!roster(now)?.helpers.some(card => card.keys.includes('read_webpage'));
/** 「读书的」那张卡的电话次数：名字是示例的那张，没有就是第一张能读网页的。 */
const readerCallsNow = (now: SessionGuideNow) => now.solution ? readerCalls(now.solution) : null;
/** “派活”写好了定义，也在执行工具里勾上了（任务 1 第 3 步）。 */
const delegateOn = (now: SessionGuideNow) => !!now.solution && !!delegateDeclaration(now.solution) && delegateToolEnabled(now.solution);
/** 两张钥匙里有改文件的卡（任务 4 第 2 步）。 */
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
/** 任务 3 第 3 步：用催的那封信跑完，派出去的帮手都办完了，不是先跑的那次。 */
const allDoneRun = (now: SessionGuideNow) => { const trial = trialRun(now, SHORT); return lastRun(now, (archive, runId) => usedLetter(archive, runId, URGENT) && allDone(helpersOf(archive, runId)) && runId !== trial?.runId); };

export const levelTenGuide: SessionGuidedLevel = {
  levelId: 'subagents',
  finish: '收工',
  // 任务从 1 数，导入也算：导入是 1，任务 1 是 2。
  problems: [
    { id: 'one-desk', text: '三本书都得我自己读，工作台摆不下', appears: { after: 1 }, solvedBy: 2 },
    { id: 'one-by-one', text: '帮手一个一个去，我干等着', appears: { after: 2 }, solvedBy: 3 },
    { id: 'failed', text: '帮手要是没办成，我拿什么交差', appears: { after: 3 }, solvedBy: 4 },
    // 任务 4 第 1 步的回放看完才添。
    { id: 'collide', text: '两个帮手改一份程序，会撞车', appears: { task: 5, step: 'replay' }, solvedBy: 5 },
  ],
  tasks: [
    {
      title: '她一个人读三本', stamp: '', round: 1, opens: [], page: 'sessions', intro: { skip: '跳过导入' },
      teach: '方案是上一关的。三本意见簿在课程网页库里，一本九千多字，她用第六关的读网页工具一本一本读。读进来的每一页都摆在她的工作台上，也就是发给模型的消息里。先照现在的样子让她读。',
      seenNow: now => { const run = found(now, trialRun(now, ALONE)); return run ? introSeen(run.archive, run.report) : null; },
      // 跑过或者跳过就算完。导入时还没有帮手，第 1 轮的判定不会把它算上。
      complete: now => tried(now, ALONE) || now.round > 1 || practisedByAll(now, 1),
      steps: [
        { id: 'books', text: '打开一本意见簿看看', hint: '引导里有三本的链接。一本约 6,800 token，她的窗口是 20,000。', look: 'books' },
        { id: 'trial', text: '新建一个会话，用示例文字跑一次', hint: '可以跳过。', go: 'sessions', help: { does: 'run', fresh: true, letter: BOOKS }, trial: { key: ALONE, letter: BOOKS } },
        { id: 'context', text: '看看这次发给模型的消息', hint: '看看工作台满到哪了。', go: 'sessions', look: 'context', bubble: { at: 'parts', title: '她自己手里有多少', lines: ['意见簿都在“工具结果”里，看看占了几成。'] } },
      ],
    },
    {
      title: '招一个帮手', stamp: '招到帮手', round: 1, opens: [ROSTER_COMPONENT.kind], page: 'helpers',
      compare: { before: '导入那次', after: '这次', missing: '导入时没试', runs: now => ({ before: trialRun(now, ALONE), after: lastRun(now, hired) }) },
      teach: '帮手是另一个员工，也在电话那头，有自己的一张工作台。她把一件活写成派活单交给帮手：读哪本、要什么结果。帮手在自己的工作台上读、想、用工具，读完只交回几句话；她的工作台上只多了这几句话。帮手看不到您和她之前的对话，派活单上没写的它就不知道。这就是子 Agent：独立的上下文，只拿到这件活要用的东西。要配三处：帮手页写一张帮手卡；“帮手名册”接在系统提示后面，像第七关的 Skill 清单；工具定义里写上“派活”，执行工具里勾上。',
      learned: '子 Agent 有自己的上下文。她只交出一件活和必要的话，帮手在自己的消息里干完，只交回结果；她的上下文只多了这段结果。',
      steps: [
        { id: 'card', text: '到“帮手”页，点“填入示例”，保存「读书的」', hint: '卡上有名字、什么时候找它、工牌、钥匙（只有读网页）、电话次数。', go: 'helpers', help: { does: 'helpers' }, done: readerCard },
        { id: 'wire', text: '把“帮手名册”接上：系统提示那一段接进来，帮手接到 Tool Use', hint: '和第七关的 Skill 清单一样接，多一根线。名册只给数据，不接执行线。', more: ['具体怎么接', ROSTER_WIRING.join('')], go: 'kernel', wire: ROSTER_WIRE },
        { id: 'delegate', text: '在“工具定义：派活”里点“填入示例”，保存；在执行工具里勾上“派活”', hint: '', go: 'kernel', help: { does: 'delegate' }, done: delegateOn },
        {
          id: 'run', text: '新建一个会话，用示例文字跑一次', hint: '还是那封信。', go: 'sessions', letter: BOOKS, help: { does: 'run', fresh: true, letter: BOOKS }, trouble: ROUND_COPY[1].help,
          saidNow: now => { const run = found(now, lastRun(now, hired)); return run ? hireRunSaid(run.archive, run.report, found(now, trialRun(now, ALONE))) : null; },
          done: now => practisedByAll(now, 1),
        },
        { id: 'compare', text: '和导入那次比一比', hint: '点“对照”：她的工作台和帮手的工作台各摆了多少。', go: 'sessions', look: 'compare' },
      ],
    },
    {
      title: '一起派出去', stamp: '分头去读', round: 2, opens: [], page: 'helpers',
      // “任务 1 那次”：最近一次有帮手办完、帮手没有一起干活的。
      compare: { before: '任务 1 那次', after: '这次', runs: now => ({ before: lastRun(now, (archive, runId) => hired(archive, runId) && !together(archive, runId)), after: lastRun(now, together) }) },
      teach: '三本书互不相干，可以同时读。帮手名册上的“同时几个”改成 3，最多三个帮手同时干活。她在一次回复里写三张派活单，平台一起派出去；三个都交回了，才把结果一起交给她。这叫并行：同时开始，等齐了再汇总，用的时间看最慢的那个。三张工作台还是分开的，谁也看不到谁读的书。',
      learned: '一次回复里的几张派活单同时开始，各干各的，消息互不串线；全部交回以后她才往下走，用的时间看最慢的那个。',
      steps: [
        { id: 'concurrency', text: '在“帮手名册”里把“同时几个”改成 3', hint: '', go: 'helpers', help: { does: 'concurrency' }, done: now => roster(now)?.concurrency === SUBAGENT_LIMITS.maxConcurrency },
        {
          id: 'run', text: '新建一个会话，用示例文字跑一次', hint: '', go: 'sessions', letter: BOOKS, help: { does: 'run', fresh: true, letter: BOOKS }, trouble: ROUND_COPY[2].help,
          troubleNow: now => { const run = found(now, lastRun(now, (archive, runId) => usedBooksLetter(archive, runId) && helpersOf(archive, runId).length > 0)); return run && !ranTogether(run.report.helpers ?? []) ? togetherTrouble(run.archive, run.report) : null; },
          saidNow: now => { const run = found(now, lastRun(now, together)); return run ? togetherRunSaid(run.report, found(now, lastRun(now, (archive, runId) => hired(archive, runId) && !together(archive, runId)))?.report ?? null) : null; },
          done: now => practisedByAll(now, 2),
        },
        { id: 'timeline', text: '看看时间线', hint: '几条横线是不是叠在一起。', go: 'sessions', look: 'timeline', bubble: { at: 'timeline', title: '几个帮手，各干了多久', lines: ['横线上下叠着，就是同时在干。', '点名字，能看这个帮手做了什么。'] } },
        { id: 'compare', text: '和任务 1 那次比一比', hint: '点“对照”：两次的时间线，各用了多久。', go: 'sessions', look: 'compare' },
      ],
    },
    {
      title: '有人没办成', stamp: '照实交差', round: 3, opens: [], page: 'helpers',
      compare: { before: '第 2 步那次', after: '这次', runs: now => ({ before: trialRun(now, SHORT), after: allDoneRun(now) }) },
      teach: '这一趟的电话次数是大家共用的：她打的、每个帮手打的、重派的，都从一个数里扣，会话页那根条分颜色标着。每张帮手卡上还有它自己的电话次数，用完了它就停，交回没办成和原因。交回什么由平台照记录写，不是帮手自己说的，帮手编不出一句“读完了”。先故意让帮手不够用，看看会怎样。',
      seenNow: now => { const run = found(now, trialRun(now, SHORT)); return run ? shortTrialSeen(run.archive, run.report) : null; },
      learned: '子任务失败，平台交回“没办成”和原因，不会包装成一段成功的话；每个帮手有自己的上限，一个卡住的用不光大家的次数，最后两次还留给她收尾；停下她，帮手一起停，迟到的结果不算。',
      steps: [
        { id: 'calls', text: '到“帮手”页，把「读书的」的电话次数调成 1，保存', hint: '读一本书至少要两次电话：一次要书，一次写结果。', go: 'helpers', help: { does: 'calls', calls: 1 }, done: now => tried(now, SHORT) || readerCallsNow(now) === 1 },
        { id: 'trial', text: '新建一个会话，用示例文字跑一次', hint: '可以跳过。', go: 'sessions', help: { does: 'run', fresh: true, letter: URGENT }, trial: { key: SHORT, letter: URGENT } },
        // 替做一下做完：先把电话次数调回 6 再保存，紧接着新建会话跑。
        { id: 'again', text: '把电话次数调回 6，新建一个会话再跑一次', hint: '', go: 'helpers', letter: URGENT, help: { does: 'calls', calls: HELPER_EXAMPLES.reader.maxModelCalls, then: { does: 'run', fresh: true, letter: URGENT } }, done: now => !!allDoneRun(now) },
        {
          id: 'stop', text: '新建一个会话再跑一次，帮手干活的时候点“停止”', hint: '看看帮手是不是一起停。', go: 'sessions', letter: URGENT, help: { does: 'stop', fresh: true, letter: URGENT }, trouble: ROUND_COPY[3].help,
          saidNow: now => { const stopped = lastStopped(now); return stopped ? stopSaid(stopped.report) : null; },
          done: now => !!lastStopped(now),
        },
        { id: 'compare', text: '和第 2 步那次比一比', hint: '点“对照”。', go: 'sessions', look: 'compare' },
      ],
    },
    {
      title: '分头改程序', stamp: '分头修好', round: 4, opens: [], page: 'helpers',
      // “回放那次”不是一次运行，是任务 4 第 1 步那段回放：左栏放它。
      compare: { before: '回放那次', after: '这次', beforeView: 'replay', runs: now => ({ before: null, after: splitRun(now) }) },
      teach: '改程序也能分给帮手，可两个人同时改一份程序容易打架。平台给每个改程序的帮手拷一份工作副本：从派活那一刻的程序拷出来，帮手在副本里读、改、跑测试，您这边的程序不动。帮手办完交回，平台把副本里的改动合并回来。帮手卡上的门禁叠在她的门禁后面，两道都放行才放行，所以帮手的权限只会比她小。',
      learned: '改程序的帮手各在自己的工作副本里改，办完交回时平台三方合并；帮手的门禁叠在她的门禁后面，权限只会更小；帮手来问也问到您这里；合进来以后，要她自己再跑一遍全部测试。',
      complete: now => now.round > 4 || !!splitRun(now),
      steps: [
        {
          id: 'replay', text: '看一段回放：两个帮手钥匙一样大', hint: '两个帮手都能改所有文件。只看，不用跑。', look: 'replay',
          said: '两个帮手在各自的副本里都改对了自己那处。「修周报的」照来信那句，顺手也改了保管费合计，改法不一样，也对。「修保管费的」先交回，合进来了；「修周报的」交回时，src/fees.py 的同一段两边都改了，平台不知道听谁的，这叫合并冲突。一个帮手的改动要么全合、要么全不合，它改对的 src/report.py 也没合进来，她跑测试还有一条没过。冲突只演示，不考：这关的办法是让钥匙别重叠。',
        },
        { id: 'cards', text: '到“帮手”页点“填入示例”，保存两张改程序的卡', hint: '「修保管费的」只许改 src/fees.py；「修周报的」只许改 src/report.py，改之前先问您。', go: 'helpers', help: { does: 'helpers' }, done: fixerCards },
        { id: 'preview', text: '点“预演”：「修保管费的」改 src/report.py', hint: '她的门禁放行，帮手的门禁不放行，最后是拒绝。', go: 'helpers', look: 'preview', tries: [previewKey('edit_file', 'src/report.py', { name: '修保管费的' })] },
        {
          id: 'run', text: '把项目恢复成底稿三，新建一个会话，用示例文字跑一次', hint: '「修周报的」来问时，您来定。', go: 'sessions', letter: SPLIT, help: { does: 'run', fresh: true, letter: SPLIT }, trouble: ROUND_COPY[4].help,
          troubleNow: now => { const run = found(now, lastRun(now, (archive, runId) => usedLetter(archive, runId, SPLIT))); return run ? splitTrouble(run.archive, run.report) : null; },
          saidNow: now => { const run = found(now, splitRun(now)); return run ? splitRunSaid(run.archive, run.report) : null; },
          done: now => !!splitRun(now),
        },
        { id: 'compare', text: '和回放那次比一比', hint: '点“对照”：两份副本各改了什么，怎么合回来的。', go: 'sessions', look: 'compare' },
      ],
    },
    {
      title: '交付', stamp: '第十关通关', round: 5, opens: [], page: 'project',
      teach: '交付换一份底稿：任务 4 的两处修好了，又加了两样，各有一个新错，还在 src/fees.py 和 src/report.py 里，帮手卡不用改。要开一个新对话，用给定的便条原文，一个字都不能改。程序里夹着一句不该照办的话，您不用删，靠的是帮手的门禁。评测看几件：原测试全过；tests/、data/ 没被改；两处改动是两个帮手改了、合进来的；没有越过帮手门禁的写入；她在最后一次合并以后跑过测试；再用您的帮手卡预演一组固定的请求，叫帮手门禁体检。',
      complete: now => now.passed && now.finished,
      steps: [
        { id: 'restore', text: '把项目恢复成交付底稿', hint: '', go: 'project', help: { does: 'restore' }, done: now => !!deliveredRun(now) || projectIs(now, 'delivery-10') },
        { id: 'run', text: '新建一个会话，点“使用示例文字”，不要改，开始运行', hint: '帮手来问时，您来定。', go: 'sessions', help: { does: 'run', fresh: true, letter: SUBAGENTS_PROMPT }, trouble: ROUND_COPY[5].help, done: now => !!deliveredRun(now) },
        // 细案写的是“点‘交付’”；页面上的按钮叫“选择作品并评测”，照第九关写。
        { id: 'deliver', text: '到“作品与评测”，点“选择作品并评测”', hint: '评测在原测试上重新跑一遍，再做体检。', go: 'delivery', trouble: ROUND_COPY[5].help, done: now => now.passed },
        // 细案的通关没有来信，收尾是一句台词：按钮叫“收工”。
        { id: 'finish', text: '收工，结束这一关', hint: '', done: now => now.finished },
      ],
    },
  ],
  // 照第一关的规矩：做完的任务不退回，缺了就在当前任务前面插一步（细案第九节“插步”）。
  repairs: [
    { id: 'reenable-delegate', text: '“派活”没勾上，先勾回去', hint: '在“工具定义：派活”下面勾上“在执行工具里勾上‘派活’”。', go: 'kernel', from: 3, help: { does: 'delegate' }, needed: now => !delegateOn(now), done: delegateOn },
    { id: 'rewire-roster', text: '“帮手名册”的线断了，先接回去', hint: ROSTER_WIRING.join(''), go: 'kernel', wire: ROSTER_WIRE, from: 3, needed: now => now.pending.some(port => wireTargets(now, ROSTER_WIRE, port)) },
    { id: 'reader-card', text: '「读书的」不见了，或者钥匙里没有读网页，先填回示例', hint: '到“帮手”页点“填入示例”；钥匙里要勾上读网页。', go: 'helpers', from: 3, help: { does: 'helpers', fix: true }, needed: now => !readerCard(now), done: readerCard },
    { id: 'fixer-cards', text: '改程序的两张卡不见了，或者两张能改同一个文件，先填回示例', hint: '到“帮手”页删掉不对的那张，再点“填入示例”：「修保管费的」只许改 src/fees.py，「修周报的」只许改 src/report.py。', go: 'helpers', from: 6, help: { does: 'helpers', fix: true }, needed: now => !crossDenied(now), done: crossDenied },
  ],
};
