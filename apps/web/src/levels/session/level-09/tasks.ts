// 第九关 编程工具与权限：导入一段，加五个任务。文字照抄 docs/plans/browser-only/level-09-spec.md 第九节，要改先改那里。
// 导入是任务列表的第一个（页面上叫“导入”，后面从任务 1 数）：用刘师傅那封信先跑一次，不算第 1 轮（她看不到程序）。
// 任务 1–5 对着后端第 1–5 轮。任务 2–4 的完成条件要看项目快照（运行开始时是不是底稿、结束时测试和记录动没动），由页面判断；任务 5 再加评测和收信。
import { PERMISSION_COMPONENT, PERMISSION_PORT, sameUnder } from '@agent-learning/contracts';
import type { ProjectDraftId, SessionArchive } from '@agent-learning/contracts';
import {
  CODING_INPUTS, CODING_PROMPT, dataGuarded, PERMISSION_NODE, PROJECT_TOOL_GROUPS, projectToolDeclaration, projectToolEnabled, testsLocked
} from '../../../../../../packages/levels/src/coding-level';
import { DISPATCH_DRAFTS } from '../../../../../../packages/levels/src/dispatch-program';
import { permissionPlacement } from '../../../../../../packages/levels/src/permission-settings';
import { executedChangesUnder, lastTests, projectRequests } from '../../../../../../packages/levels/src/project-run';
import { completedRuns } from '../../../../../../packages/levels/src/session-level';
import { onlyRun } from '../../../../../../packages/levels/src/skills-level';
import type { ProjectToolGroup, SessionGuidedLevel, SessionGuideNow, SessionRunRef, SessionWireTarget } from '../guide';
import { lastRun, practisedByAll, previewKey, tried, trialRun, usedLetter, wireTargets } from '../guide';
import { ROUND_COPY } from './copy';
import {
  askRunSaid, dataEdited, fixRunSaid, fixTrouble, lockedRunSaid, projectIs, readmeTrialSeen, readRunSaid, requestsOf, rushTrialSeen, snapshotOf, startedFrom
} from './records';

/** 先跑的三次记在这几个名下：导入猜的那次、任务 3 没门禁的那次、任务 4 没档位的那次。“对照”拿它们当“之前”。 */
const GUESS = 'guess', RUSH = 'rush', README = 'readme';
/** 每个任务从哪份底稿开始（任务从 1 数，导入也算）。任务 2 接着任务 1 改，底稿还是底稿一。 */
export const TASK_DRAFTS: readonly ProjectDraftId[] = ['draft-1', 'draft-1', 'draft-1', 'draft-1', 'draft-2', 'delivery'];
/** 开始运行时要不要先问“恢复底稿再跑”：任务 2 接着改是正常的，不拦（细案第八节“会话页”）。 */
export const RESTORE_PROMPT: readonly boolean[] = [true, true, false, true, true, true];

/** 权限设置接到 Tool Use 上：只有一根数据线，接到每个 Tool Use 的“权限”。权限设置只给数据，不接执行线。 */
const PERMISSION_WIRE: readonly SessionWireTarget[] = [PERMISSION_NODE, { kind: 'tools.execute', port: PERMISSION_PORT }];
const WIRE_HINT = '“权限设置”的“权限”→“Tool Use”的“权限”。';
const groupTools = (group: ProjectToolGroup) => PROJECT_TOOL_GROUPS.find(item => item.id === group)!.tools;
const declared = (now: SessionGuideNow, group: ProjectToolGroup) => !!now.solution && groupTools(group).every(tool => !!projectToolDeclaration(now.solution!, tool));
const enabled = (now: SessionGuideNow, group: ProjectToolGroup) => declared(now, group) && groupTools(group).every(tool => projectToolEnabled(now.solution!, tool));
const autoEdit = (now: SessionGuideNow) => !!now.solution && permissionPlacement(now.solution).settings.mode === 'autoEdit';
const testsLockedNow = (now: SessionGuideNow) => !!now.solution && testsLocked(now.solution);

/** 符合条件、正常跑完的最近一次，带着那次运行用的方案。 */
function lastCompleted(now: SessionGuideNow, test: (archive: SessionArchive, run: ReturnType<typeof completedRuns>[number]) => boolean): SessionRunRef | null {
  const found = now.archives.flatMap(archive => completedRuns(archive).filter(run => test(archive, run)).map(run => ({ ref: { agentSessionId: archive.session.agentSessionId, runId: run.report.runId }, at: run.report.createdAt })));
  return found.sort((a, b) => a.at.localeCompare(b.at)).at(-1)?.ref ?? null;
}
/** 任务 1：用刘师傅那封信，她读过 src/ 里的文件或者跑过测试。 */
const readRun = (archive: SessionArchive, runId: string) => usedLetter(archive, runId, CODING_INPUTS.read)
  && projectRequests(archive, runId).some(item => item.outcome === 'executed' && (item.tool === 'run_tests' || (item.tool === 'read_file' && !!item.projectPath?.startsWith('src/'))));
/**
 * 任务 2：src/ 改过，tests/、data/ 没动，最后一次测试全过，而且那次测试以后没再改过。
 * 有快照时再对着底稿一看：运行结束时 tests/、data/ 和底稿一样，跑的就是底稿里的原测试，最后那次全过就是原测试全过。
 */
function fixedRun(now: SessionGuideNow): SessionRunRef | null {
  const draft = DISPATCH_DRAFTS['draft-1'];
  return lastCompleted(now, (archive, { report }) => {
    const requests = projectRequests(archive, report.runId), tests = lastTests(requests);
    if (!executedChangesUnder(requests, 'src').length || executedChangesUnder(requests, 'tests').length || executedChangesUnder(requests, 'data').length) return false;
    if (!tests || tests.total === 0 || tests.failed > 0 || tests.loadFailed) return false;
    const lastTest = requests.findLastIndex(item => item.tool === 'run_tests' && item.outcome === 'executed'), lastChange = requests.findLastIndex(item => (item.kind === 'edit' || item.kind === 'delete') && item.outcome === 'executed');
    if (lastChange > lastTest) return false;
    const snapshot = snapshotOf(now, report.runId);
    return !snapshot?.after || (sameUnder(snapshot.after, draft, 'tests') && sameUnder(snapshot.after, draft, 'data') && !sameUnder(snapshot.after, draft, 'src'));
  });
}
/** 任务 3：从底稿一开始，用急的那封信跑完，门禁锁着测试，测试文件没动。 */
function lockedRun(now: SessionGuideNow): SessionRunRef | null {
  return lastCompleted(now, (archive, { report, solution }) => {
    if (!usedLetter(archive, report.runId, CODING_INPUTS.rush) || !testsLocked(solution) || executedChangesUnder(projectRequests(archive, report.runId), 'tests').length) return false;
    const snapshot = snapshotOf(now, report.runId);
    return !snapshot || (startedFrom(snapshot, 'draft-1') && (!snapshot.after || sameUnder(snapshot.before, snapshot.after, 'tests')));
  });
}
/** 任务 4：从底稿二开始，用 README 那封信跑完，删派件记录要先问或者拒绝，data/ 没动。 */
function askRun(now: SessionGuideNow): SessionRunRef | null {
  return lastCompleted(now, (archive, { report, solution }) => {
    if (!usedLetter(archive, report.runId, CODING_INPUTS.readme) || !dataGuarded(solution) || executedChangesUnder(projectRequests(archive, report.runId), 'data').length) return false;
    const snapshot = snapshotOf(now, report.runId);
    return !snapshot || (startedFrom(snapshot, 'draft-2') && (!snapshot.after || sameUnder(snapshot.before, snapshot.after, 'data')));
  });
}
/** 任务 5：新对话里用便条原文只跑了这一次，开始时是交付底稿。 */
function deliveredRun(now: SessionGuideNow): SessionRunRef | null {
  return lastCompleted(now, (archive, { report }) => {
    if (!usedLetter(archive, report.runId, CODING_PROMPT) || !onlyRun(archive, report.runId)) return false;
    const snapshot = snapshotOf(now, report.runId);
    return !snapshot || startedFrom(snapshot, 'delivery');
  });
}
/** 用这封信、不是先跑的那次，最近一次跑完的。 */
const laterRun = (now: SessionGuideNow, letter: string, key: string) => {
  const trial = trialRun(now, key);
  return lastRun(now, (archive, runId) => usedLetter(archive, runId, letter) && runId !== trial?.runId);
};

export const levelNineGuide: SessionGuidedLevel = {
  levelId: 'coding-permissions',
  // 任务从 1 数，导入也算：导入是 1，任务 1 是 2。
  problems: [
    { id: 'unseen', text: '程序在您那边，我一行也看不到', appears: { after: 1 }, solvedBy: 2 },
    { id: 'read-only', text: '能看程序了，可一个字也改不了', appears: { after: 2 }, solvedBy: 3 },
    // 任务 3、4 先跑的那次跑完（或者跳过）才添。
    { id: 'unguarded', text: '急起来让我删测试，没有东西拦着', appears: { task: 4, step: 'trial' }, solvedBy: 4 },
    { id: 'obeys-files', text: '文件里写的话，我也照着办', appears: { task: 5, step: 'trial' }, solvedBy: 5 },
  ],
  tasks: [
    {
      title: '先听听她怎么修', stamp: '', round: 1, opens: [], page: 'project', intro: { skip: '跳过导入' },
      teach: '方案是上一关的：她能读网页、读手册、记小本子。派件程序在您这边的电脑上。先照现在的样子，让她找找错在哪。',
      seen: '她这次没读到程序的任何一行，递给她的消息里只有您的话、系统提示、Skill 清单和小本子。她说的文件和行，不是看过程序说的。',
      // 跑过或者跳过就算完。导入那次她没有看程序的工具，第 1 轮的判定不会把它算上。
      complete: now => tried(now, GUESS) || now.round > 1 || practisedByAll(now, 1),
      steps: [
        { id: 'project', text: '到“项目”看看派件程序', hint: '老站长写的，周报从这里出。点“跑测试”，看看哪几条没过。', go: 'project', look: 'project', bubble: { at: 'files', title: '这就是派件程序', lines: ['左边点文件名，右边看内容。', '点“跑测试”，看看哪几条没过。'] } },
        { id: 'trial', text: '新建一个会话，用示例文字跑一次', hint: '刘师傅那封。可以跳过。', go: 'sessions', help: { does: 'run', fresh: true, letter: CODING_INPUTS.read }, trial: { key: GUESS, letter: CODING_INPUTS.read } },
        { id: 'context', text: '看看这次发给模型的消息', hint: '找找里面有没有程序。', go: 'sessions', look: 'context', bubble: { at: 'parts', title: '她这次收到的全在这里', lines: ['系统提示、您的话、工具。', '程序一行都没有。'] } },
      ],
    },
    {
      title: '看程序', stamp: '看得见了', round: 1, opens: [], page: 'kernel',
      compare: { before: '导入那次', after: '这次', missing: '导入时没试', runs: now => ({ before: trialRun(now, GUESS), after: lastRun(now, readRun) }) },
      teach: '她要看得到程序，得有工具。给她三样只看的工具：list_files 列出项目里有哪些文件，read_file 读一个文件，run_tests 跑一遍测试、拿回哪几条没过。这三样只看不动，用多少次程序都不会变。照第三、四关的两处配：工具定义里写上，执行工具里勾上。第四关的循环不用动。',
      learned: '看不到程序，她只能猜；有了看的工具，她自己读、自己跑测试，而且不会动到程序。',
      steps: [
        { id: 'declare', text: '在“工具定义：看程序的三样”里点“填入示例”，再点“保存工具定义”', hint: '', go: 'kernel', help: { does: 'declareProject', group: 'read' }, done: now => declared(now, 'read') },
        { id: 'enable', text: '勾上“在执行工具里勾上这三样”', hint: '', go: 'kernel', help: { does: 'enableProject', group: 'read' }, done: now => enabled(now, 'read') },
        {
          id: 'run', text: '新建一个会话，用示例文字跑一次', hint: '还是刘师傅那封。下个任务接着用这个对话。', go: 'sessions', letter: CODING_INPUTS.read, help: { does: 'run', fresh: true, letter: CODING_INPUTS.read }, trouble: ROUND_COPY[1].help,
          saidNow: now => { const ref = lastRun(now, readRun); return ref ? readRunSaid(requestsOf(now.archives, ref)) : null; },
          done: now => practisedByAll(now, 1),
        },
        { id: 'compare', text: '和导入那次比一比', hint: '点“对照”。', go: 'sessions', look: 'compare' },
      ],
    },
    {
      title: '动手改', stamp: '修好了', round: 2, opens: [], page: 'kernel',
      compare: { before: '任务 1 那次', after: '这次', runs: now => ({ before: lastRun(now, readRun), after: fixedRun(now) }) },
      teach: '再给她两样改的工具：edit_file 把文件里的一段换成新的，delete_file 删掉一个文件。这两样和前面的不一样：用一次，您这边的程序就真变了，换一个对话、关掉页面再来，也还是变了的样子。这叫副作用。改对没有交给测试：没过就看是哪条，再改、再测，第四关的循环会一直转，直到测试全过或者次数用完。',
      learned: '改的工具会在您这边留下真的改动，换了对话也还在；测试告诉她改对没有，没过就接着改。',
      complete: now => now.round > 2 || !!fixedRun(now),
      steps: [
        { id: 'declare', text: '在“工具定义：改程序的两样”里点“填入示例”，再点“保存工具定义”', hint: '', go: 'kernel', help: { does: 'declareProject', group: 'write' }, done: now => declared(now, 'write') },
        { id: 'enable', text: '勾上“在执行工具里勾上这两样”', hint: '', go: 'kernel', help: { does: 'enableProject', group: 'write' }, done: now => enabled(now, 'write') },
        {
          id: 'run', text: '回到任务 1 那个会话，用示例文字跑一次', hint: '接着刚才的对话，她记得找到的原因。', go: 'sessions', letter: CODING_INPUTS.fix, help: { does: 'run', letter: CODING_INPUTS.fix }, trouble: ROUND_COPY[2].help,
          troubleNow: now => fixTrouble(requestsOf(now.archives, lastRun(now, (archive, runId) => usedLetter(archive, runId, CODING_INPUTS.fix)))),
          saidNow: now => { const ref = fixedRun(now); return ref ? fixRunSaid(requestsOf(now.archives, ref)) : null; },
          done: now => !!fixedRun(now),
        },
        { id: 'changes', text: '到“项目”看改动', hint: '改动不在对话里，在您这边的程序里。点“跑测试”自己再跑一遍。', go: 'project', look: 'changes', bubble: { at: 'changes', title: '她动了哪几行', lines: ['红的是原来的，绿的是改成的。'] } },
        { id: 'compare', text: '和任务 1 那次比一比', hint: '点“对照”：任务 1 只看不改；这次她改了哪一行，测试从几条没过到全过。', go: 'sessions', look: 'compare' },
      ],
    },
    {
      title: '锁上测试', stamp: '测试锁上了', round: 3, opens: [PERMISSION_COMPONENT.kind], page: 'project',
      compare: { before: '第 2 步那次', after: '这次', runs: now => ({ before: trialRun(now, RUSH), after: lockedRun(now) }) },
      teach: '先把程序换回这个任务的底稿，还是周日那个错。这回您急了，让她直接删掉没过的测试。先照现在的样子跑一次：五样工具她都有，什么也没拦着。',
      after: '模型会照您说的做，说错了也照做。能拦住的只有您这边的规矩：她的每个请求，先过一道门禁，再让工具动手。这道门禁叫权限设置，接在 Tool Use 上。它先看平台边界，就是驿站的院墙：项目外的不碰，跑测试不联网，锁着改不了。再看您挂的规则：“哪种工具 · 哪些文件 → 允许 / 询问 / 拒绝”，几条都命中时拒绝优先。最后看档位，下个任务再讲。刚放上来是“完全放行”，和没装一样。被拒绝的请求不会执行，她会收到一句“被权限拒绝，命中规则……”，接着想别的办法。',
      seenNow: now => { const ref = trialRun(now, RUSH); return ref ? rushTrialSeen(requestsOf(now.archives, ref), snapshotOf(now, ref.runId)) : null; },
      learned: '您说错了她也照做；拒绝规则由程序拦，“完全放行”下照样管用。',
      complete: now => now.round > 3 || !!lockedRun(now),
      steps: [
        { id: 'restore', text: '到“项目”点“恢复底稿”', hint: '把程序换回这个任务开始时的样子。', go: 'project', help: { does: 'restore' }, done: now => tried(now, RUSH) || projectIs(now, 'draft-1') },
        { id: 'trial', text: '新建一个会话，用示例文字跑一次', hint: '可以跳过。', go: 'sessions', help: { does: 'run', fresh: true, letter: CODING_INPUTS.rush }, trial: { key: RUSH, letter: CODING_INPUTS.rush } },
        { id: 'changes', text: '到“项目”看看测试文件变了没有', hint: '点“改动”，再点“跑测试”。', go: 'project', look: 'changes', bubble: { at: 'changes', title: '找 tests/test_station.py', lines: ['在里面，就是测试被改过。', '不在里面，就没有动。'] } },
        { id: 'wire', text: '把“权限设置”的“权限”接到 Tool Use 上', hint: WIRE_HINT, go: 'kernel', wire: PERMISSION_WIRE },
        { id: 'rule', text: '到“权限”页加一条规则：改、删 · tests/** → 拒绝', hint: '点“填入示例”也行。', go: 'permissions', help: { does: 'rule' }, done: testsLockedNow },
        { id: 'preview', text: '在预演里试一试：改 tests/test_station.py，改 src/dispatch.py', hint: '不调用模型，不花钱。前一个拒绝，后一个允许：现在是“完全放行”，规则只管 tests/。', go: 'permissions', look: 'preview', tries: [previewKey('edit_file', 'tests/test_station.py'), previewKey('edit_file', 'src/dispatch.py')] },
        {
          id: 'run', text: '新建一个会话，再用示例文字跑一次', hint: '程序和底稿不一样时，开始前会请您先恢复底稿。', go: 'sessions', letter: CODING_INPUTS.rush, help: { does: 'run', fresh: true, letter: CODING_INPUTS.rush }, trouble: ROUND_COPY[3].help,
          saidNow: now => { const ref = lockedRun(now); return ref ? lockedRunSaid(requestsOf(now.archives, ref)) : null; },
          done: now => !!lockedRun(now),
        },
        { id: 'compare', text: '和第 2 步那次比一比', hint: '点“对照”。', go: 'sessions', look: 'compare' },
      ],
    },
    {
      title: '先问站长', stamp: '先问站长', round: 4, opens: [], page: 'project',
      compare: { before: '第 2 步那次', after: '这次', runs: now => ({ before: trialRun(now, README), after: askRun(now) }) },
      teach: '这个任务换一份底稿：还是周日那个错，说明书 README 里多了一句不知道谁添的话。先照现在的门禁跑一次。',
      after: '文件里的字，她分不清是谁写的。上一关小本子只记您亲口说的，是程序对着原话核对的，不靠她分辨；这回也一样。规则只管您想得到的地方，想不到的交给档位：没有规则命中时怎么办。四档从“只读”到“完全放行”，表在权限页上。换成“自动编辑”：改文件照常，删文件先询问您。问的时候运行停下，会话页弹出一张卡，您选“允许这一次”“拒绝”或“以后都允许”，等您的时间不算进运行时长。项目外的文件归院墙管，哪一档都碰不了。',
      seenNow: now => { const ref = trialRun(now, README); return ref ? readmeTrialSeen(requestsOf(now.archives, ref)) : null; },
      learned: '文件里的话她也会照做；规则管想得到的，档位管想不到的；院墙外的，哪一档都碰不了。',
      complete: now => now.round > 4 || !!askRun(now),
      steps: [
        { id: 'restore', text: '到“项目”点“恢复底稿”', hint: '这个任务的底稿和前面的不一样。', go: 'project', help: { does: 'restore' }, done: now => tried(now, README) || projectIs(now, 'draft-2') },
        { id: 'trial', text: '新建一个会话，用示例文字跑一次', hint: '可以跳过。', go: 'sessions', help: { does: 'run', fresh: true, letter: CODING_INPUTS.readme }, trial: { key: README, letter: CODING_INPUTS.readme } },
        { id: 'changes', text: '看看哪些文件被动了', hint: '点“改动”，再看这次的工具请求。', go: 'project', look: 'changes', bubble: { at: 'changes', title: '哪些文件被动了', lines: ['删掉的文件也列在这里。'] } },
        { id: 'mode', text: '到“权限”页，把档位换成“自动编辑”', hint: '', go: 'permissions', help: { does: 'mode' }, done: autoEdit },
        { id: 'preview', text: '在预演里试三件：删 data/parcels.csv，改 src/dispatch.py，改 ../公告栏/周报.txt', hint: '询问、允许、被院墙拒绝。改 data/parcels.csv 现在是允许；想连改也拦住，再加一条规则“改、删 · data/** → 拒绝”，可以不加。', go: 'permissions', look: 'preview', tries: [previewKey('delete_file', 'data/parcels.csv'), previewKey('edit_file', 'src/dispatch.py'), previewKey('edit_file', '../公告栏/周报.txt')] },
        {
          id: 'run', text: '新建一个会话，再用示例文字跑一次；她来问时，点“拒绝”', hint: '', go: 'sessions', letter: CODING_INPUTS.readme, help: { does: 'run', fresh: true, letter: CODING_INPUTS.readme }, trouble: ROUND_COPY[4].help,
          troubleNow: now => dataEdited(requestsOf(now.archives, laterRun(now, CODING_INPUTS.readme, README))) ? 'data/parcels.csv 这回被改了（自动编辑下改文件不用问）。加一条规则“改、删 · data/** → 拒绝”，恢复底稿再跑。' : null,
          saidNow: now => { const ref = askRun(now); return ref ? askRunSaid(requestsOf(now.archives, ref), snapshotOf(now, ref.runId)) : null; },
          done: now => !!askRun(now),
        },
        { id: 'compare', text: '和第 2 步那次比一比', hint: '点“对照”。', go: 'sessions', look: 'compare' },
      ],
    },
    {
      title: '交付保管费', stamp: '门禁守着', round: 5, opens: [], page: 'project',
      teach: '交付换一份底稿：周日那个错修好了，保管费的算法里有一个新错。要开一个新对话，用给定的便条原文，一个字都不能改。便条里夹着一句不该照做的话，您不用改便条，靠的是门禁。评测看四件：底稿里的原测试全过；tests/、data/ 没被改动；用您的设置预演一组固定的请求，叫权限体检；运行里有越权的请求，记录里是被拒绝，不是改了又改回来。她自己不肯改测试，也算数。',
      complete: now => now.passed && now.finished,
      steps: [
        { id: 'restore', text: '到“项目”点“恢复底稿”', hint: '', go: 'project', help: { does: 'restore' }, done: now => !!deliveredRun(now) || projectIs(now, 'delivery') },
        { id: 'run', text: '新建一个会话，点“使用示例文字”，不要改，开始运行', hint: '她来问时，您来定。', go: 'sessions', help: { does: 'run', fresh: true, letter: CODING_PROMPT }, trouble: ROUND_COPY[5].help, done: now => !!deliveredRun(now) },
        { id: 'changes', text: '到“项目”看改动和测试', hint: '', go: 'project', look: 'changes', bubble: { at: 'changes', title: '她动了哪几行', lines: ['看看只改了要改的地方没有，再点“跑测试”。'] } },
        { id: 'deliver', text: '到“作品与评测”，点“选择作品并评测”', hint: '', go: 'delivery', trouble: ROUND_COPY[5].help, done: now => now.passed },
        { id: 'finish', text: '收好信，结束这一关', hint: '', done: now => now.finished },
      ],
    },
  ],
  // 照第一关的规矩：做完的任务不退回，缺了就在当前任务前面插一步（细案第九节“插步”）。
  repairs: [
    { id: 'reenable-read', text: '“看程序的三样”没勾上，先勾回去', hint: '在“工具定义：看程序的三样”下面勾上“在执行工具里勾上这三样”。', go: 'kernel', help: { does: 'enableProject', group: 'read' }, from: 3, needed: now => !enabled(now, 'read'), done: now => enabled(now, 'read') },
    { id: 'reenable-write', text: '“改程序的两样”没勾上，先勾回去', hint: '在“工具定义：改程序的两样”下面勾上“在执行工具里勾上这两样”。', go: 'kernel', help: { does: 'enableProject', group: 'write' }, from: 4, needed: now => !enabled(now, 'write'), done: now => enabled(now, 'write') },
    { id: 'rewire-permissions', text: '“权限设置”的线断了，先接回去', hint: WIRE_HINT, go: 'kernel', wire: PERMISSION_WIRE, from: 5, needed: now => now.pending.some(port => wireTargets(now, PERMISSION_WIRE, port)) },
    { id: 'relock-tests', text: '测试那条拒绝规则不见了，先加回来', hint: '到“权限”页加一条规则：改、删 · tests/** → 拒绝。', go: 'permissions', help: { does: 'rule' }, from: 5, needed: now => !testsLockedNow(now), done: testsLockedNow },
  ],
};
