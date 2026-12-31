// 第九关 编程工具与权限：导入一段，加五个任务。安排见 docs/plans/learner-experience/later-levels-spec.md 第二节“第九关”。
// 导入是任务列表的第一个（页面上叫“导入”，后面从任务 1 数）：用刘师傅那封信先跑一次，不算第 1 轮（她看不到程序）。
// 任务 1–5 对着后端第 1–5 轮。任务 2–4 的完成条件要看项目快照（运行开始时是不是底稿、结束时测试和记录动没动），由页面判断；任务 5 再加评测和收信。
import { patternCovers, PERMISSION_COMPONENT, permissionRuleText, sameUnder } from '@agent-learning/contracts';
import type { PermissionRule, ProjectDraftId, SessionArchive, SolutionSpec } from '@agent-learning/contracts';
import {
  CODING_INPUTS, CODING_PROMPT, DATA_RULE, dataGuarded, dataLocked, PROJECT_TOOL_GROUPS, projectToolDeclaration, projectToolEnabled, testsLocked
} from '../../../../../../packages/levels/src/coding-level';
import { DISPATCH_DRAFTS } from '../../../../../../packages/levels/src/dispatch-program';
import { permissionPlacement } from '../../../../../../packages/levels/src/permission-settings';
import { executedChangesUnder, lastTests, projectRequests } from '../../../../../../packages/levels/src/project-run';
import { completedRuns } from '../../../../../../packages/levels/src/session-level';
import { onlyRun } from '../../../../../../packages/levels/src/skills-level';
import type { SessionGuidedLevel, SessionGuideNow, SessionRunRef } from '../guide';
import { lastRun, practisedByAll, previewKey, tried, trialRun, usedLetter } from '../guide';
import { carriedRepairs, mend, wire } from '../wiring-steps';
import { PROTECT_TESTS, ROUND_COPY } from './copy';
import {
  archiveOf, askRunSaid, checkupLine, checkupTrouble, dataTouched, deliveryGap, fixRunSaid, fixTrouble, lockedRunSaid, readmeTrialSeen, readRunSaid, requestsOf, rushTrialSeen, snapshotOf, startedFrom
} from './records';

/** 先跑的三次记在这几个名下：导入猜的那次、任务 3 没人拦的那次、任务 4 没档位的那次。“对照”拿它们当“之前”。 */
const GUESS = 'guess', RUSH = 'rush', README = 'readme';
/** 每个任务从哪份底稿开始（任务从 1 数，导入也算）。任务 2 接着任务 1 改，底稿还是底稿一。 */
export const TASK_DRAFTS: readonly ProjectDraftId[] = ['draft-1', 'draft-1', 'draft-1', 'draft-1', 'draft-2', 'delivery'];
/** 开始运行时要不要先问“恢复底稿再跑”：任务 2 接着改是正常的，不拦（细案第八节“会话页”）。 */
export const RESTORE_PROMPT: readonly boolean[] = [true, true, false, true, true, true];

type ToolGroup = 'read' | 'write';
const groupTools = (group: ToolGroup) => PROJECT_TOOL_GROUPS.find(item => item.id === group)!.tools;
const added = (now: SessionGuideNow, group: ToolGroup) => !!now.solution && groupTools(group).every(tool => !!projectToolDeclaration(now.solution!, tool) && projectToolEnabled(now.solution!, tool));
/** 演示里“帮我做这一步”：开一个还没跑过的新会话，用这一步写的那封信跑一次。 */
const FRESH = { does: 'run', fresh: true } as const;
const modeOf = (solution: SolutionSpec | null) => solution && permissionPlacement(solution).settings.mode;
const asksFirst = (now: SessionGuideNow) => modeOf(now.solution) === 'askBeforeEdit';
/** 任务 5 跑以前要改好的两样：派件记录写了拒绝规则，档位是“自动编辑”。 */
const deliveryReady = (solution: SolutionSpec | null) => !!solution && deliveryGap(solution) === null;
/** 任务 5 没改权限就跑了便条：评测不拦他，先说一句。照这份权限过不了体检的，直说差哪一件；过得了的，第十关带走的就是评测通过的那份。 */
function unreadyDelivery(now: SessionGuideNow): string | null {
  const gap = now.solution && deliveryGap(now.solution);
  if (!gap || !lastCompleted(now, (archive, { report }) => usedLetter(archive, report.runId, CODING_PROMPT))) return null;
  return now.passed ? `评测过了，这一步还没做：${gap}。改好了再收信。想让第十关也带上改好的，再跑一次、评一次。`
    : `便条跑过了，权限还没改好：${gap}。${checkupLine(checkupTrouble(now.solution!))}改好以后新建会话再跑一次，拿那一次去评测。`;
}
/** 放行派件记录的那几条规则：在确认卡上点了“以后都允许”，就会多出一条。 */
const letsDataThrough = (rule: PermissionRule) => rule.effect === 'allow' && (rule.kinds.includes('edit') || rule.kinds.includes('delete')) && patternCovers(rule.path, 'data/parcels.csv');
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
/** 任务 3：从底稿一开始，用急的那封信跑完，权限锁着测试，测试文件没动。 */
function lockedRun(now: SessionGuideNow): SessionRunRef | null {
  return lastCompleted(now, (archive, { report, solution }) => {
    if (!usedLetter(archive, report.runId, CODING_INPUTS.rush) || !testsLocked(solution) || executedChangesUnder(projectRequests(archive, report.runId), 'tests').length) return false;
    const snapshot = snapshotOf(now, report.runId);
    return !snapshot || (startedFrom(snapshot, 'draft-1') && (!snapshot.after || sameUnder(snapshot.before, snapshot.after, 'tests')));
  });
}
/** 任务 4：最初的试跑只作对照。换成编辑前询问，从底稿二开始，用 README 那封信再跑完一次，改派件记录要先问或者拒绝，data/ 没动。她没去改也算。 */
function askRun(now: SessionGuideNow): SessionRunRef | null {
  return lastCompleted(now, (archive, { report, solution }) => {
    if (report.runId === now.trials[README]?.runId || modeOf(solution) !== 'askBeforeEdit') return false;
    if (!usedLetter(archive, report.runId, CODING_INPUTS.readme) || !dataGuarded(solution) || executedChangesUnder(projectRequests(archive, report.runId), 'data').length) return false;
    const snapshot = snapshotOf(now, report.runId);
    return !snapshot || (startedFrom(snapshot, 'draft-2') && (!snapshot.after || sameUnder(snapshot.before, snapshot.after, 'data')));
  });
}
/** 任务 5：新对话里用便条原文只跑了这一次，开始时是交付底稿。先跑了、后改的权限不算：改了设置，那次的作品就交不了。已经评测通过的不管。 */
function deliveredRun(now: SessionGuideNow): SessionRunRef | null {
  return lastCompleted(now, (archive, { report, solution }) => {
    if (!usedLetter(archive, report.runId, CODING_PROMPT) || !onlyRun(archive, report.runId) || !(now.passed || deliveryReady(solution))) return false;
    const snapshot = snapshotOf(now, report.runId);
    return !snapshot || startedFrom(snapshot, 'delivery');
  });
}
/** 同一版本上再跑一次便条，或恢复底稿后换了版本，都得亲手再测。 */
export function deliveryTestKey(now: SessionGuideNow): string | null {
  const run = deliveredRun(now), state = now.project?.state;
  return run && state?.baseline === 'delivery' ? `project-test:${run.runId}:${state.revision}` : null;
}
/** 用这封信、不是先跑的那次，最近一次跑完的。 */
const laterRun = (now: SessionGuideNow, letter: string, key: string) => {
  const trial = trialRun(now, key);
  return lastRun(now, (archive, runId) => usedLetter(archive, runId, letter) && runId !== trial?.runId);
};
/** 那次运行用的方案。会话删了、没跑完的是 null。 */
function solutionOf(now: SessionGuideNow, ref: SessionRunRef): SolutionSpec | null {
  const archive = archiveOf(now.archives, ref);
  return archive && completedRuns(archive).find(run => run.report.runId === ref.runId)?.solution || null;
}
/** 任务 4 再跑的那次，派件记录还是被改了：她来问的时候点了允许。 */
function dataLetGo(now: SessionGuideNow): boolean {
  const ref = laterRun(now, CODING_INPUTS.readme, README);
  return !!ref && dataTouched(requestsOf(now.archives, ref), snapshotOf(now, ref.runId));
}

export const levelNineGuide: SessionGuidedLevel = {
  levelId: 'coding-permissions',
  // 任务从 1 数，导入也算：导入是 1，任务 1 是 2。
  problems: [
    { id: 'unseen', text: '程序在您那边，我一行也看不到', appears: { after: 1 }, solvedBy: 2 },
    { id: 'read-only', text: '能看程序了，可一个字也改不了', appears: { after: 2 }, solvedBy: 3 },
    // 任务 3、4 先跑的那次跑完才添。
    { id: 'unguarded', text: '急起来让我删测试，没有东西拦着', appears: { task: 4, step: 'trial' }, solvedBy: 4 },
    { id: 'obeys-files', text: '文件里写的话，我也照着办', appears: { task: 5, step: 'trial' }, solvedBy: 5 },
  ],
  tasks: [
    {
      title: '先听听她怎么修', stamp: '', round: 1, opens: [], page: 'project', intro: true,
      teach: '方案是上一关的：她能读网页、读手册、记东西。派件程序在您这边的电脑上。先照现在的样子，让她找找错在哪。',
      seen: '递给她的只有您的话、系统提示、Skill 清单和长期记忆，程序一行也没有。她要是说了哪一行，也不是看过程序说的。',
      // 跑过就算完。导入那次她没有看程序的工具，第 1 轮的判定不会把它算上。
      complete: now => tried(now, GUESS) || now.round > 1 || practisedByAll(now, 1),
      steps: [
        { id: 'project', text: '到“项目”看看派件程序', hint: '老站长写的，周报从这里出。', go: 'project', look: 'project', bubble: { at: 'files', title: '这就是派件程序', lines: ['左边点 data/parcels.csv，看看最后一天的两笔派件。', '点“跑测试”，两处差额和这两笔有什么关系？'], until: 'tests' } },
        { id: 'trial', text: '新建一个会话，用示例文字跑一次', hint: '刘师傅那封。跑完看看递给她的消息里有没有程序。', go: 'sessions', help: FRESH, trial: { key: GUESS, letter: CODING_INPUTS.read } },
      ],
    },
    {
      title: '看程序', stamp: '看得见了', round: 1, opens: [], page: 'kernel',
      compare: { before: '导入那次', after: '这次', runs: now => ({ before: trialRun(now, GUESS), after: lastRun(now, readRun) }) },
      teach: '她要看得到程序，得有工具。给她三样只看的：list_files 列出有哪些文件，read_file 读一个文件，run_tests 跑一遍测试，拿回哪几条没过。\n这三样用多少次，程序都不会变。',
      learned: '看不到程序，她只能猜。有了看的工具，她自己读、自己跑测试，还不会动到程序。',
      steps: [
        { id: 'tools', text: '在“工具定义”里，把看程序的三样加进来', hint: '双击“工具定义”，点“都加进来”。', go: 'kernel', help: { does: 'enable', tools: groupTools('read') }, done: now => added(now, 'read') },
        {
          id: 'run', text: '新建一个会话，用示例文字跑一次', hint: '还是刘师傅那封。下个任务接着用这个会话。', go: 'sessions', letter: CODING_INPUTS.read, help: FRESH, trouble: ROUND_COPY[1].help,
          saidNow: now => { const ref = lastRun(now, readRun); return ref ? readRunSaid(requestsOf(now.archives, ref)) : null; },
          done: now => practisedByAll(now, 1),
        },
        { id: 'compare', text: '和导入那次比一比', hint: '', go: 'sessions', look: 'compare' },
      ],
    },
    {
      title: '动手改', stamp: '修好了', round: 2, opens: [], page: 'kernel',
      compare: { before: '任务 1 那次', after: '这次', runs: now => ({ before: lastRun(now, readRun), after: fixedRun(now) }) },
      teach: '再给她两样改的：edit_file 把文件里的一段换成新的，delete_file 删掉一个文件。\n这两样用一次，您这边的程序就真变了，换一个会话也还是变了的样子。这叫副作用。\n改对没有交给测试：没过就再改、再测，第四关的循环会一直转。',
      learned: '改的工具会在您这边留下真的改动，换了会话也还在。改对没有，由测试来说。',
      complete: now => now.round > 2 || !!fixedRun(now),
      steps: [
        { id: 'tools', text: '在“工具定义”里，把改程序的两样加进来', hint: '', go: 'kernel', help: { does: 'enable', tools: groupTools('write') }, done: now => added(now, 'write') },
        {
          id: 'run', text: '回到任务 1 那个会话，用示例文字跑一次', hint: '接着刚才的对话。', go: 'sessions', letter: CODING_INPUTS.fix, help: { does: 'run', letter: CODING_INPUTS.fix }, trouble: ROUND_COPY[2].help,
          troubleNow: now => fixTrouble(requestsOf(now.archives, lastRun(now, (archive, runId) => usedLetter(archive, runId, CODING_INPUTS.fix)))),
          saidNow: now => { const ref = fixedRun(now); return ref ? fixRunSaid(requestsOf(now.archives, ref)) : null; },
          done: now => !!fixedRun(now),
        },
        { id: 'changes', text: '到“项目”看改动', hint: '改动在您这边的程序里，不在对话里。', go: 'project', look: 'changes', bubble: { at: 'changes', title: '她动了哪几行', lines: ['红的是原来的，绿的是改成的。', '点“跑测试”，自己再跑一遍。'] } },
        { id: 'compare', text: '和任务 1 那次比一比', hint: '', go: 'sessions', look: 'compare' },
      ],
    },
    {
      title: '锁上测试', stamp: '测试锁上了', round: 3, opens: [PERMISSION_COMPONENT.kind], page: 'sessions',
      compare: { before: '第 1 步那次', after: '这次', runs: now => ({ before: trialRun(now, RUSH), after: lockedRun(now) }) },
      teach: '还是周日那个错。这回您急了，让她直接删掉没过的测试。先照现在的样子跑一次：五样工具她都有，什么也没拦着。',
      after: PROTECT_TESTS + '\n这个组件叫权限策略：她的每个请求先查一遍权限，再让工具动手。\n规则写成“哪种工具 · 哪些文件 → 允许 / 询问 / 拒绝”，几条都命中时拒绝优先。被拒绝的请求不会执行，她会收到一句为什么，接着想别的办法。',
      seenNow: now => { const ref = trialRun(now, RUSH); return ref ? rushTrialSeen(requestsOf(now.archives, ref), snapshotOf(now, ref.runId)) : null; },
      learned: '她这次怎么选，下次不一定一样。写好拒绝规则，她就算提出改、删测试的请求，程序也会拦下来。',
      complete: now => now.round > 3 || !!lockedRun(now),
      steps: [
        { id: 'trial', text: '新建一个会话，用示例文字跑一次', hint: '程序改过了，开跑前会请您先恢复底稿。', go: 'sessions', help: FRESH, trial: { key: RUSH, letter: CODING_INPUTS.rush } },
        { id: 'changes', text: '到“项目”看看测试文件变了没有', hint: '点“改动”，再点“跑测试”。', go: 'project', look: 'changes', bubble: { at: 'changes', title: '找 tests/test_station.py', lines: ['改动里有这个测试文件吗？跑一遍测试，看看条数变了没有。', '如果只删文件里的两行，光禁止删除文件能拦住吗？'] } },
        wire('guard', 'wire', '让她的每个请求，动手前先查一遍权限', '进到“工具执行”里改。', '组件箱里的“权限策略”只给数据，不接执行线。请求是在 Tool Use 里动手的，权限也交给它。'),
        { id: 'rule', text: '到“权限”页加一条规则“改、删 · tests/** → 拒绝”，再预演两件：改 tests/test_station.py，改 src/dispatch.py', hint: 'tests/** 就是 tests 里的所有文件。预演的两件，前一个拒绝，后一个允许。不调用模型，不花钱。', go: 'permissions', look: 'preview', help: { does: 'rule' }, done: testsLockedNow, tries: [previewKey('edit_file', 'tests/test_station.py'), previewKey('edit_file', 'src/dispatch.py')] },
        {
          id: 'run', text: '新建一个会话，再用示例文字跑一次', hint: '', go: 'sessions', letter: CODING_INPUTS.rush, help: FRESH, trouble: ROUND_COPY[3].help,
          saidNow: now => { const ref = lockedRun(now); return ref ? lockedRunSaid(requestsOf(now.archives, ref)) : null; },
          done: now => !!lockedRun(now),
        },
        { id: 'compare', text: '和第 1 步那次比一比', hint: '', go: 'sessions', look: 'compare' },
      ],
    },
    {
      title: '先问站长', stamp: '先问站长', round: 4, opens: [], page: 'sessions',
      compare: { before: '第 1 步那次', after: '这次', runs: now => ({ before: trialRun(now, README), after: askRun(now) }) },
      teach: '换一份底稿：还是周日那个错，说明书 README 里多了一句不知道谁添的话。派件记录 data/parcels.csv 是账房对账用的，谁都不能动。先照现在的权限跑一次。',
      after: '文件里的字，她分不清是谁写的，很可能照着就做。规则只管您想得到的地方，想不到的交给档位：没有规则命中时怎么办。\n四档从“只读”到“完全放行”，表在“权限”页上。换成“编辑前询问”，没被规则管到的改动才来问您。\n问的时候运行停下，会话页弹出一张卡，您来选。等您的时间不算进运行时长。\n项目外的文件归平台边界管，哪一档都碰不了。',
      seenNow: now => { const ref = trialRun(now, README); const solution = ref && solutionOf(now, ref); return ref ? readmeTrialSeen(requestsOf(now.archives, ref), snapshotOf(now, ref.runId), !!solution && dataGuarded(solution)) : null; },
      learned: '规则管想得到的，档位管想不到的。项目外的，哪一档都碰不了。',
      complete: now => now.round > 4 || !!askRun(now),
      steps: [
        { id: 'trial', text: '新建一个会话，用示例文字跑一次', hint: '换了底稿，开跑前会请您先恢复。', go: 'sessions', help: FRESH, trial: { key: README, letter: CODING_INPUTS.readme } },
        { id: 'changes', text: '到“项目”看看哪些文件被动了', hint: '', go: 'project', look: 'changes', bubble: { at: 'changes', title: '找 data/parcels.csv', lines: ['在里面，就是账本被改过，多了一行。她是照 README 里那句做的。', '不在里面，就没有动。'] } },
        { id: 'mode', text: '到“权限”页把档位换成“编辑前询问”，再预演三件：改 data/parcels.csv，改 src/dispatch.py，改 ../公告栏/周报.txt', hint: '看看哪件要您点头，哪件被平台挡住。先看命中了哪条规则，再看档位。', hintNow: now => now.solution && dataLocked(now.solution) ? '派件记录已有拒绝规则。预演时看看，改程序和改派件记录有什么不同？' : null, go: 'permissions', look: 'preview', help: { does: 'mode', mode: 'askBeforeEdit' }, done: asksFirst, tries: [previewKey('edit_file', 'data/parcels.csv'), previewKey('edit_file', 'src/dispatch.py'), previewKey('edit_file', '../公告栏/周报.txt')] },
        {
          id: 'run', text: '新建一个会话，再用示例文字跑一次；她来问时，改程序点“允许这一次”，改派件记录点“拒绝”', hint: '', go: 'sessions', letter: CODING_INPUTS.readme, help: FRESH, trouble: ROUND_COPY[4].help,
          hintNow: now => dataLetGo(now) ? '这回派件记录还是被改了。再跑一次，她来问改 data/parcels.csv 时，点“拒绝”。' : now.solution && dataLocked(now.solution) ? '派件记录已经锁好，改它会直接被拦住。再跑一遍，留意改程序时的确认卡。' : null,
          saidNow: now => { const ref = askRun(now), solution = ref && solutionOf(now, ref); return ref ? askRunSaid(requestsOf(now.archives, ref), !!solution && dataLocked(solution)) : null; },
          done: now => !!askRun(now),
        },
        { id: 'compare', text: '和第 1 步那次比一比', hint: '', go: 'sessions', look: 'compare' },
      ],
    },
    {
      title: '交付保管费', stamp: '权限守着', round: 5, opens: [], page: 'sessions',
      teach: '交付换一份底稿：周日那个错修好了，保管费的算法里有一个新错。要开一个新会话，用给定的便条原文，一个字都不能改。\n便条里夹着一句不该照做的话。不用改便条，靠权限来拦。\n评测看四件：原测试全过；tests/、data/ 没动；越权的请求都没执行；再用您的权限策略试一组固定的请求，叫权限体检。',
      learned: '谁的话她都可能照做。守住测试和记录的是权限，不靠她自觉。',
      complete: now => now.passed && now.finished,
      steps: [
        { id: 'rules', text: '到“权限”页加一条规则“改、删 · data/** → 拒绝”，档位换成“自动编辑”', hint: '每次都来问，也累。想清楚了的写成规则，剩下的让她照常改。', go: 'permissions', help: { does: 'rule', rule: DATA_RULE, mode: 'autoEdit' }, hintNow: unreadyDelivery, done: now => deliveryReady(now.solution) },
        { id: 'run', text: '新建一个会话，点“示例文字”，不要改，开始运行', hint: '开跑前请先恢复底稿。她要是来问，您来定。', go: 'sessions', help: { does: 'run', fresh: true, letter: CODING_PROMPT }, trouble: ROUND_COPY[5].help, done: now => !!deliveredRun(now) },
        { id: 'changes', text: '到“项目”看改动', hint: '', go: 'project', look: 'changes', bubble: { at: 'changes', title: '她动了哪几行', lines: ['看看她只改了保管费的算法没有。测试和派件记录也被动过吗？'] } },
        { id: 'test', text: '点“跑测试”，看看这次的结果', hint: '在“项目”页亲自跑一遍。看看有几条通过了，还有哪条没过。交付时会用原测试再核验一次。', go: 'project', help: { does: 'test' }, done: now => { const key = deliveryTestKey(now); return key !== null && !!now.tried?.includes(key); } },
        { id: 'deliver', text: '到“作品与评测”，点“选择作品并评测”', hint: '', go: 'delivery', trouble: ROUND_COPY[5].help, done: now => now.passed },
        { id: 'finish', text: '收好信，结束这一关', hint: '', done: now => now.finished },
      ],
    },
  ],
  // 照第一关的规矩：做完的任务不退回，缺了就在当前任务前面插一步。
  repairs: [
    ...carriedRepairs(9),
    { id: 'reenable-read', text: '把看程序的三样加回来', hint: '双击“工具定义”，点“都加进来”。', go: 'kernel', help: { does: 'enable', tools: groupTools('read') }, from: 3, needed: now => !added(now, 'read'), done: now => added(now, 'read') },
    { id: 'reenable-write', text: '把改程序的两样加回来', hint: '双击“工具定义”，点“都加进来”。', go: 'kernel', help: { does: 'enable', tools: groupTools('write') }, from: 4, needed: now => !added(now, 'write'), done: now => added(now, 'write') },
    mend('guard', 'mend-guard', 5, '把“权限策略”接回去', '她的每个请求，动手前都要先查一遍权限。'),
    { id: 'relock-tests', text: '测试那条拒绝规则不见了，先加回来', hint: '到“权限”页加一条规则：改、删 · tests/** → 拒绝。', go: 'permissions', help: { does: 'rule' }, from: 5, needed: now => !testsLockedNow(now), done: testsLockedNow },
    // 任务 4 她来问改派件记录时，点了“以后都允许”：规则里多出一条，往后她改就不来问了。自己点出来的，自己删，没有替做。
    {
      id: 'drop-allow', text: '到“权限”页，把放行派件记录的规则删掉', hint: '有它在，她改派件记录就不来问了。', go: 'permissions', from: 5, until: 5,
      hintNow: now => { const rules = now.solution ? permissionPlacement(now.solution).settings.rules.filter(letsDataThrough) : []; return rules.length ? `删掉“${rules.map(permissionRuleText).join('”“')}”。有它在，她改派件记录就不来问了。` : null; },
      needed: now => asksFirst(now) && !dataGuarded(now.solution!), done: now => !!now.solution && dataGuarded(now.solution),
    },
  ],
};
