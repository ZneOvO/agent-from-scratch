// @vitest-environment jsdom
// 第十关的页面：登记、引导的文字和打勾、“派发子代理”怎么加进来、员工反应、冲突回放、引导照记录写的话、对照多出来的几块、作品。
// 打勾和插步用真的方案（第九关通过的方案按第十关走到第几轮）；分头改程序那一趟用真的本地后端和真的项目存储，
// 只有模型是假线路（按工牌认出是谁在叫模型），测试沙箱换成按底稿三里那两处错答的假沙箱。
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DELEGATE_DESCRIPTION, DELEGATE_TOOL, skillSnapshot } from '@agent-learning/contracts';
import type { HelperRun, Message, PermissionAnswer, ProjectFiles, Roster, RunReport, SandboxTestResult, SessionArchive, SolutionSpec } from '@agent-learning/contracts';
import { codingReference } from '../../../packages/levels/src/coding-level';
import { contextReference } from '../../../packages/levels/src/context-management';
import { DISPATCH_DRAFTS, DRAFT_THREE_FEES_LINE } from '../../../packages/levels/src/dispatch-program';
import { EXAMPLE_SKILLS } from '../../../packages/levels/src/example-skills';
import { memoryReference } from '../../../packages/levels/src/memory-level';
import { delegateToolEnabled, HELPER_EXAMPLES, rosterPlacement, withRosterSettings } from '../../../packages/levels/src/roster-settings';
import { skillsReference } from '../../../packages/levels/src/skills-level';
import { advanceSubagentsSolution, SUBAGENTS_INPUTS, SUBAGENTS_PROMPT, subagentsDefinition, subagentsReference } from '../../../packages/levels/src/subagents-level';
import { PermissionPrompts } from '../src/local-backend/permission-prompt';
import { createSessionProject } from '../src/local-backend/session-project';
import { ProjectStore } from '../src/workspace/project-store';
import { sessionBrowser, sessionMemory, sessionPage, sessionSolution, sessionWire } from '../../../tests/fixtures/level05/page';
import type { SessionPage, WireStep } from '../../../tests/fixtures/level05/page';
import { REACTION_KEYS, SCENE_KEYS, reactionFor, sceneFor } from '../src/story/lines';
import { employeeFor } from '../src/story/employees';
import { sessionGuideView } from '../src/levels/session/guide';
import type { SessionGuideNow } from '../src/levels/session/guide';
import { readerCalls, withReaderCalls } from '../src/levels/session/help';
import { sessionGuidedLevel } from '../src/levels/session/levels';
import { ToolOffers } from '../src/levels/session/ToolOffers';
import { sessionTexts } from '../src/levels/session/page';
import { getSessionPage } from '../src/levels/session/pages';
import { ConflictReplayView } from '../src/levels/session/level-10/ConflictReplay';
import { HandsCompareDialog } from '../src/levels/session/level-10/HandsCompare';
import { reaction } from '../src/levels/session/level-10/progress';
import { levelTenPage } from '../src/levels/session/level-10/page';
import { toolLabel } from '../src/levels/session/level-10/helper-runs';
import { ContextView } from '../src/context/ContextView';
import { HelperRunDetail } from '../src/levels/session/level-10/HelperRuns';
import { HelpersPanel } from '../src/levels/session/level-10/HelpersPanel';
import { NO_EDITS } from '../src/levels/session/level-10/helper-edits';
import { sessionContextCalls } from '../src/levels/session/presentation';
import { helpersKeptSaid, hireRunSaid, introSeen, shortTrialSeen, splitTrouble, stopSaid, togetherRunSaid, togetherTrouble } from '../src/levels/session/level-10/records';
import { conflictReplay } from '../src/levels/session/level-10/replay';
import { delegateDeclaration, readSubagentsWorks, SubagentsCompareExtra, SubagentsWorkView, withDelegateOn } from '../src/levels/session/level-10/SubagentsLesson';
import { levelTenGuide, RESTORE_PROMPT, TASK_DRAFTS } from '../src/levels/session/level-10/tasks';
import { YearEndBooks } from '../src/levels/session/level-10/YearEndBooks';

const pages: SessionPage[] = [];
afterEach(async () => { cleanup(); for (const page of pages.splice(0).reverse()) await page.close(); });
/** 第九关通过的方案。 */
const passed = (): SolutionSpec => codingReference(memoryReference(skillsReference(contextReference(sessionSolution(5), 5), 3), 4), 5);
const solution = (round: number) => subagentsReference(passed(), round);
const FEES = HELPER_EXAMPLES.fees.name, REPORT = HELPER_EXAMPLES.report.name, READER = HELPER_EXAMPLES.reader.name;
const DRAFT_3 = DISPATCH_DRAFTS['draft-3'];
const withRoster = (value: SolutionSpec, change: (roster: Roster) => void) => { const roster = structuredClone(rosterPlacement(value).roster); change(roster); return withRosterSettings(value, roster); };

/** 不跑模型的引导状态：方案是哪份，就照它算要接的端口。 */
function nowOf(value: SolutionSpec, round: number, extra: Partial<SessionGuideNow> = {}): SessionGuideNow {
  return { definition: subagentsDefinition, round, archive: null, archives: [], solution: value, looked: [], trials: {}, passed: false, finished: false, ...extra };
}
const view = (task: number, now: SessionGuideNow) => sessionGuideView(levelTenGuide, { task, looked: now.looked, finished: now.finished }, now);
const ticks = (task: number, now: SessionGuideNow) => Object.fromEntries(view(task, now).steps.map(item => [item.step.id, item.done]));

/** 拼一个帮手的记录：时间是这一趟开始以后的毫秒。 */
const helperRun = (agentId: string, over: Partial<HelperRun> = {}): HelperRun => ({
  agentId, parentAgentId: 'main', parentActivationId: 'activation-1', toolCallId: `call-${agentId}`, responseCallId: 'reply-1', helper: READER, task: '读《码头线意见簿》', memories: [],
  status: 'done', reason: null, queuedAt: 0, startedAt: 0, endedAt: 4000, usedModelCalls: 2, usedToolCalls: 1, maxModelCalls: 6, maxInputTokens: 8000, windowTokens: 20000, done: [], result: null, addedRules: [], ...over,
});
const runReport = (runId: string, over: Partial<RunReport> = {}): RunReport => ({
  runId, reportId: `report-${runId}`, preparedRunId: `prepared-${runId}`, status: 'completed', createdAt: '2026-12-19T10:00:00.000Z', startedAt: '2026-12-19T10:00:00.000Z', endedAt: '2026-12-19T10:00:10.000Z',
  outputs: {}, agentStates: {}, budget: { modelCalls: 0, toolCalls: 0, inputTokens: 0, outputTokens: 0 } as unknown as RunReport['budget'], calls: [], diagnostics: [], usage: null, lastSeq: 0, ...over,
});
/** 只有运行报告的会话：停下、员工的反应只看报告。 */
const archiveWith = (reports: RunReport[]) => ({ session: { agentSessionId: 'session-1', topic: 'year-end', name: '年底的活' }, reports, inputs: [], history: { groups: [], messages: [] }, evidence: [] }) as unknown as SessionArchive;

describe('第十关的页面', () => {
  it('登记好了：第 10 关、五轮；导入加五个任务，每个任务都写了底稿、开始前要不要先问、帮手页给哪几张卡', () => {
    expect(getSessionPage('subagents')).toBe(levelTenPage);
    expect(sessionGuidedLevel('subagents')).toBe(levelTenGuide);
    expect(levelTenPage.number).toBe(10); expect(Object.keys(levelTenPage.rounds)).toEqual(['1', '2', '3', '4', '5']);
    expect(levelTenGuide.tasks).toHaveLength(6);
    expect(TASK_DRAFTS).toEqual(['draft-3', 'draft-3', 'draft-3', 'draft-3', 'draft-3', 'delivery-10']);
    expect(RESTORE_PROMPT).toEqual([false, false, false, false, true, true]);
    expect(levelTenPage.project).toMatchObject({ drafts: TASK_DRAFTS, restorePrompt: RESTORE_PROMPT, permissionsFromRound: 1 });
    expect(levelTenPage.helpers!.fromRound).toBe(1);
    expect(levelTenPage.helpers!.examples.map(cards => cards.map(card => card.name))).toEqual([[READER], [READER], [READER], [READER], [READER, FEES, REPORT], [READER, FEES, REPORT]]);
    // 「读书的」自己写，写好的样子放在旁边；改程序的两张点一下加进来。
    expect(levelTenPage.helpers!.sample).toEqual(HELPER_EXAMPLES.reader);
    // 不用接线：组件箱里没有新的，“派发子代理”在工具定义里加。
    expect(levelTenPage.canvas!.shelf(1)).toEqual({}); expect(levelTenPage.canvas!.tools!.map(offer => [offer.id, offer.how, offer.from])).toEqual([['delegate', 'add', 1]]);
    expect(Object.keys(levelTenPage.views!)).toEqual(['books', 'replay']);
    expect(levelTenPage.lookup).toHaveLength(13);
    expect(levelTenPage.lookup!.find(item => item.title === '什么时候不用派？')!.text).toBe('帮手自己也要叫模型、也花 token；它没写进结果的，她看不到，您点帮手的名字能看。一两步就能做完的，她自己做更快。要翻一大堆、最后只要几句的，才值得派。');
    // 任务 1 的“对照”自己一个窗口，别的任务还用原来的。
    expect(levelTenGuide.tasks.map(task => task.compare?.window ?? null)).toEqual([null, 'hands', null, null, null, null]); expect(levelTenPage.compareWindows!.hands).toBe(HandsCompareDialog);
    expect(levelTenPage.rewards).toEqual(['帮手：委托与并行']);
  });

  it('引导的文字照细案：问题清单、盖章、导入三步、回放看完那句、收工；任务 4 的对照左栏放回放', () => {
    expect(levelTenGuide.problems!.map(item => [item.text, item.appears, item.solvedBy])).toEqual([
      ['三本书全堆在我手里，放不下，要的那几行也埋在里头', { after: 1 }, 2], ['帮手一个一个去，我干等着', { after: 2 }, 3], ['帮手要是没办成，我拿什么交差', { after: 3 }, 4], ['两个帮手改同一份程序，会撞到一起', { task: 5, step: 'replay' }, 5],
    ]);
    expect(levelTenGuide.tasks.map(task => task.stamp)).toEqual(['', '招到帮手', '分头去读', '照实交差', '分头修好', '一起办完']);
    expect(levelTenGuide.tasks[0]!.steps.map(step => [step.text, step.hint])).toEqual([
      ['打开一本意见簿看看', '一本约 6,600 token，她的上下文最多 20,000。'], ['新建一个会话，用示例文字跑一次', ''], ['看看这次发给模型的消息', ''],
    ]);
    expect(levelTenGuide.tasks[0]!.steps[1]!.trial).toEqual({ key: 'alone', letter: SUBAGENTS_INPUTS.books });
    expect(levelTenGuide.tasks[4]!.steps[0]!.said).toBe('两个帮手改了同一段，平台不知道听谁的，后交回的那个一处也没合进来。这叫合并冲突。\n办法是让两个帮手能改的文件别重叠。');
    expect(levelTenGuide.tasks[4]!.compare).toMatchObject({ before: '回放那次', after: '这次', beforeView: 'replay' });
    expect(levelTenGuide.finish).toBe('收工');
    expect(levelTenGuide.tasks[5]!.steps.at(-1)).toMatchObject({ id: 'finish', text: '收工，结束这一关' });
    // 看的那几步：意见簿和回放是页面给的窗口，步骤上有按钮。导入加五个任务一共 25 步。
    expect(levelTenGuide.tasks.map(task => task.steps.length)).toEqual([3, 4, 4, 6, 5, 3]);
    const sights = levelTenGuide.tasks.flatMap(task => task.steps.flatMap(step => step.look ? [step.look] : []));
    expect(sights).toEqual(['books', 'context', 'compare', 'timeline', 'compare', 'compare', 'replay', 'preview', 'compare']);
  });

  it('任务 3：改回不限、存好了当场打勾，接着叫他去会话；“对照”右边写明是改回不限那次，不叫“这次”；没有这张卡不算改回来', () => {
    const task = levelTenGuide.tasks[3]!, ids = task.steps.map(step => step.id); expect(ids).toEqual(['calls', 'trial', 'restore', 'again', 'stop', 'compare']);
    const calls = (value: number | null) => withReaderCalls(solution(3), value), shown = (value: number | null, trials: SessionGuideNow['trials']) => { const guide = view(4, nowOf(calls(value), 3, { trials })); return [guide.steps[guide.at]!.step.id, guide.steps.filter(item => item.done).map(item => item.step.id)]; };
    // 还没改过：后面那步不能先打上勾。
    expect(shown(null, {})).toEqual(['calls', []]); expect(shown(1, {})).toEqual(['trial', ['calls']]);
    const ran = { 'short-calls': { runId: 'run-9', text: '' } };
    expect(shown(1, ran)).toEqual(['restore', ['calls', 'trial']]); expect(shown(null, ran)).toEqual(['again', ['calls', 'trial', 'restore']]);
    expect(shown(6, ran)).toEqual(['restore', ['calls', 'trial']]);
    // 一张卡都没有：和不限是两回事。
    const none = withRoster(solution(3), roster => { roster.helpers = []; }); expect([readerCalls(none), readerCalls(solution(3)), readerCalls(calls(1))]).toEqual([null, { limit: null }, { limit: 1 }]);
    expect(ticks(4, nowOf(none, 3, { trials: ran })).restore).toBe(false);
    expect(task.steps.slice(2, 4).map(step => [step.text, step.go])).toEqual([['到“帮手”页，把「读书的」改回不限，保存', 'helpers'], ['新建一个会话，用示例文字再跑一次', 'sessions']]);
    expect(task.compare).toMatchObject({ before: '第 2 步那次', after: '改回不限那次' });
    expect(task.steps.find(step => step.id === 'compare')?.text).toContain('对照第 2 步和第 4 步');
    // 讲解、学到了、随手查、轮次说明里，都不再说每个帮手一定有自己的上限。
    expect(task.teach).toContain('帮手卡上可以写最多叫它几次，平时不用写；写了，用完它就停，交回“没办成”和原因。这句话由平台照记录写，帮手编不出一句“读完了”。\n先故意让帮手不够用，看看会怎样。');
    expect(task.learned).toBe('帮手没办成，平台照实交回原因。想管住一个帮手，就给它写上最多几次。停下她，帮手一起停。');
    expect(levelTenPage.lookup!.find(item => item.title === '总次数怎么算？')!.text).toContain('帮手自己平时不限次数');
    expect(JSON.stringify([levelTenGuide, levelTenPage.rounds, levelTenPage.lookup])).not.toMatch(/6 次，|自己的上限/);
  });

  it('台词都登记了：每个任务开始、收尾那句和三句随时说的都在，开场有两个选项，收尾就是通关那句', () => {
    const keys = ['intro-start', 'overflow', 'intro-done', 'hire-start', 'hire-done', 'together-start', 'together-done', 'failed-start', 'failed-done', 'split-start', 'split-done', 'delivery-start', 'passed', 'helper-asking', 'helper-failed', 'conflict'].map(key => `level-10/${key}`);
    expect(REACTION_KEYS).toEqual(expect.arrayContaining(keys));
    const employee = employeeFor({ id: 'whale', name: '' });
    expect(reactionFor('level-10/helper-asking', employee)?.text).toBe('帮手想改文件，您来定。');
    expect(reactionFor('level-10/conflict', employee)?.text).toBe('两个帮手改到一块去了，我没敢合。');
    expect(SCENE_KEYS).toEqual(expect.arrayContaining(['level-10/opening', 'level-10/closing']));
    expect(sceneFor('level-10/opening', employee).steps.find(step => step.kind === 'choose')).toEqual({ kind: 'choose', options: [{ text: '三本很多吗？', reply: '一本就有九千多字。' }, { text: '你一个人行吗？', reply: '我想试试。可我就一张工作台。' }] });
    expect(sceneFor('level-10/closing', employee)).toMatchObject({ done: '收工', steps: [{ kind: 'say', text: '年底的活忙完了。周年庆那天，大家一起上。' }] });
  });

  it('工具在页面上叫“派发子代理”，编号还是 delegate；引导第一次说到帮手，就说清它是子代理；引用的那句，说明里真有', () => {
    expect([DELEGATE_TOOL, toolLabel(DELEGATE_TOOL), levelTenPage.canvas!.tools![0]!.title]).toEqual(['delegate', '派发子代理', '派发子代理：delegate']);
    const steps = [...levelTenGuide.tasks.flatMap(task => task.steps), ...levelTenGuide.repairs!];
    expect(steps.filter(step => step.id === 'delegate' || step.id === 'reenable-delegate').map(step => step.text)).toEqual(['在“工具定义”里，把“派发子代理”加进来', '把“派发子代理”加回来']);
    // 说到这个工具都用新名字。说她做的事，还可以说“派发子代理”。
    expect(JSON.stringify([levelTenGuide, levelTenPage.rounds, levelTenPage.lookup])).not.toContain("“派活”");
    expect(levelTenGuide.tasks[1]!.teach).toMatch(/^帮手就是子代理/);
    // “卡住了”叫人去说明里看的那句，说明里要真有。
    const oneByOne = runReport('run-1', { helpers: [helperRun('h1', { responseCallId: 'reply-1' }), helperRun('h2', { responseCallId: 'reply-2' })] });
    for (const text of [togetherTrouble(archiveWith([oneByOne]), oneByOne)!, levelTenPage.rounds[2]!.help!]) expect(DELEGATE_DESCRIPTION).toContain(/那句“([^”]+)”/.exec(text)![1]!);
  });

  it('任务 1–4 的设置步骤照方案打勾：卡、“派发子代理”、同时几个、最多叫它几次、两张改程序的卡', () => {
    // 刚进任务 1：没有卡，也没加“派发子代理”。
    const fresh = advanceSubagentsSolution(passed(), 1);
    expect(ticks(2, nowOf(fresh, 1))).toMatchObject({ card: false, delegate: false, run: false });
    expect(ticks(2, nowOf(solution(1), 1))).toMatchObject({ card: true, delegate: true, run: false });
    expect(ticks(3, nowOf(solution(1), 2)).concurrency).toBe(false);
    expect(ticks(3, nowOf(solution(2), 2)).concurrency).toBe(true);
    const short = withRoster(solution(3), roster => { roster.helpers.find(card => card.name === READER)!.maxModelCalls = 1; });
    expect(ticks(4, nowOf(solution(3), 3)).calls).toBe(false);
    expect(ticks(4, nowOf(short, 3)).calls).toBe(true);
    expect(ticks(5, nowOf(solution(3), 4)).cards).toBe(false);
    expect(ticks(5, nowOf(solution(4), 4)).cards).toBe(true);
  });

  it('插步：任务 2 起“派发子代理”没了、「读书的」不见了就插一步；交付时两张改程序的卡能改同一个文件也插', () => {
    const repair = (task: number, value: SolutionSpec, round: number) => view(task, nowOf(value, round)).steps[0]!.step.id;
    expect(repair(3, withDelegateOn(solution(2), false), 2)).toBe('reenable-delegate');
    expect(repair(3, withRoster(solution(2), roster => { roster.helpers = []; }), 2)).toBe('reader-card');
    expect(repair(3, solution(2), 2)).toBe('concurrency');
    // 「修周报的」也能改 src/fees.py：两张卡改得到同一个文件。
    const overlapping = withRoster(solution(5), roster => { roster.helpers.find(card => card.name === REPORT)!.permissions.rules.push({ kinds: ['edit'], path: 'src/fees.py', effect: 'allow' }); });
    expect(repair(6, overlapping, 5)).toBe('fixer-cards');
    expect(repair(6, solution(5), 5)).toBe('run');
    // 做完的任务不退回：任务 1 里不插。
    expect(repair(2, withDelegateOn(solution(1), false), 1)).toBe('card');
  });

  it('双击“工具定义”加“派发子代理”：点一下就加进来，执行工具同时认得；说明后面接着帮手名单，只能看；用途能改，能去掉', () => {
    let current = withRosterSettings(advanceSubagentsSolution(passed(), 1), { helpers: [], concurrency: 1 }); const change = vi.fn((next: (value: SolutionSpec) => SolutionSpec) => { current = next(current); });
    const offers = levelTenPage.canvas!.tools!, shown = render(<ToolOffers offers={offers} solution={current} change={change} />), again = () => shown.rerender(<ToolOffers offers={offers} solution={current} change={change} />);
    expect(screen.queryByRole('note')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '加进来' })); again();
    expect([delegateDeclaration(current)?.function.description, delegateToolEnabled(current)]).toEqual([DELEGATE_DESCRIPTION, true]);
    // 还没写卡就说没有；写了卡，名单跟着变，方案里存的还是她写的那句。
    const list = () => screen.getByRole('note', { name: '发给模型时，后面自动接上' });
    expect(list().textContent).toContain('还没有帮手。先到“帮手”页写一张帮手卡。');
    current = withRosterSettings(current, { helpers: [HELPER_EXAMPLES.reader], concurrency: 1 }); again();
    expect(list().textContent).toContain(`- ${READER}：${HELPER_EXAMPLES.reader.when}`); expect(list().querySelector('textarea, input')).toBeNull();
    fireEvent.change(screen.getByRole('textbox', { name: '用途' }), { target: { value: '要读一整本书时，派一个帮手去' } }); shown.unmount();
    expect(delegateDeclaration(current)?.function.description).toBe('要读一整本书时，派一个帮手去'); expect(delegateToolEnabled(current)).toBe(true);
    render(<ToolOffers offers={offers} solution={current} change={change} />); fireEvent.click(screen.getByRole('button', { name: '去掉' }));
    expect([delegateDeclaration(current), delegateToolEnabled(current)]).toEqual([null, false]); expect(rosterPlacement(current).roster.helpers.map(card => card.name)).toEqual([READER]);
  });

  it('冲突回放：「修保管费的」合进来了，「修周报的」在 src/fees.py 上冲突、src/report.py 也没合，测试还有 test_report_busiest 没过', async () => {
    const replay = await conflictReplay();
    expect(replay.letter).toBe(`${SUBAGENTS_INPUTS.split}修周报的顺手看看保管费合计。`);
    const [fees, report] = replay.helpers;
    expect([fees.helper, fees.copy.merge, fees.copy.changes.map(item => item.path)]).toEqual([FEES, 'merged', ['src/fees.py']]);
    expect([report.helper, report.copy.merge, report.copy.changes.map(item => item.path).sort()]).toEqual([REPORT, 'conflict', ['src/fees.py', 'src/report.py']]);
    expect(report.copy.conflicts.map(item => item.path)).toEqual(['src/fees.py']);
    // 一个帮手的改动要么全合、要么全不合：src/report.py 还是底稿三的样子。
    expect(replay.files['src/report.py']).toBe(DRAFT_3['src/report.py']);
    expect(replay.files['src/fees.py']).toBe(DRAFT_3['src/fees.py']!.replace(DRAFT_THREE_FEES_LINE, '    return total'));
    expect(replay.tests).toEqual({ total: 8, failed: [{ test: 'test_report_busiest', file: 'src/report.py', why: '周报的“最忙”写反了' }] });
    // 每次放出来都一样。
    expect(await conflictReplay()).toEqual(replay);

    render(<ConflictReplayView now={nowOf(solution(4), 4)} />);
    await screen.findByText(/她跑测试：一共 8 条/);
    const text = document.body.textContent!;
    expect(text).toContain('还有 1 条没过：test_report_busiest（src/report.py，周报的“最忙”写反了）');
    expect(text).toContain('合并冲突，它的改动一处也没合');
    expect(screen.getByRole('article', { name: `「${FEES}」的副本` }).textContent).toContain('已合并');
    expect(screen.getByRole('article', { name: `「${REPORT}」的副本` }).textContent).toContain('冲突，一处也没合');
  });

  it('三本意见簿：一次看一本，写着网址和字数', () => {
    render(<YearEndBooks />);
    expect(screen.getAllByRole('tab').map(item => item.textContent)).toEqual(['《码头线意见簿》', '《山脚线意见簿》', '《河湾线意见簿》']);
    expect(screen.getByRole('tabpanel').textContent).toContain('https://yizhan.example/year-end/matou-book');
    fireEvent.click(screen.getByRole('tab', { name: '《河湾线意见簿》' }));
    expect(screen.getByRole('tabpanel', { name: '《河湾线意见簿》' }).textContent).toContain('https://yizhan.example/year-end/hewan-book');
  });

  it('照记录写的话只留一句最要紧的：几张单子叠在一起、用了多久；停下时几张在办、几张在排队', () => {
    const together = runReport('run-2', { helpers: [
      helperRun('h1', { startedAt: 0, endedAt: 4000 }), helperRun('h2', { startedAt: 100, endedAt: 5000, task: '读《山脚线意见簿》' }), helperRun('h3', { startedAt: 200, endedAt: 6000, task: '读《河湾线意见簿》' }),
    ] });
    const before = runReport('run-1', { endedAt: '2026-12-19T10:00:20.000Z' });
    expect(togetherRunSaid(together, before)).toBe('3 张单子的时间叠在一起。一共用了 10 秒，任务 1 那次 20 秒。');
    // 任务 1 那次等站长点头等了 8 秒：不算。
    expect(togetherRunSaid(together, { ...before, budget: { elapsedMs: 12_000 } } as RunReport)).toBe('3 张单子的时间叠在一起。一共用了 10 秒，任务 1 那次 12 秒。');
    const stopped = runReport('run-3', { status: 'cancelled', helpers: [helperRun('h1', { status: 'stopped', endedAt: 2000 }), helperRun('h2', { status: 'stopped', startedAt: null, endedAt: null })] });
    expect(stopSaid(stopped)).toBe('停下时 1 张单子在办、1 张在排队，都标着“被停下”，没有结果交给她。');
    // 任务 3 点“停止”那一步照这次停下打勾。任务 1、2 停过的不算：那时用的还是没催的那封信。
    const letter = (runId: string, text: string) => ({ consumedByRunId: runId, text }), session = (inputs: object[], ...reports: RunReport[]) => ({ ...archiveWith(reports), inputs }) as unknown as SessionArchive, late = { ...stopped, runId: 'run-5', createdAt: '2026-12-19T10:09:00.000Z' }, short = runReport('run-4', { createdAt: '2026-12-19T10:05:00.000Z' });
    expect(ticks(4, nowOf(solution(3), 3, { archives: [session([letter('run-3', SUBAGENTS_INPUTS.books)], stopped)] })).stop).toBe(false);
    expect(ticks(4, nowOf(solution(3), 3, { archives: [session([letter('run-3', SUBAGENTS_INPUTS.books), letter('run-4', SUBAGENTS_INPUTS.urgent)], stopped, short)] })).stop).toBe(false);
    expect(ticks(4, nowOf(solution(3), 3, { archives: [session([letter('run-4', SUBAGENTS_INPUTS.urgent), letter('run-5', '换句话再催一次')], short, late)] })).stop).toBe(true);
    const now = nowOf(solution(3), 3, { archives: [session([letter('run-3', SUBAGENTS_INPUTS.urgent)], stopped)] });
    expect(ticks(4, now).stop).toBe(true);
    expect(view(4, now).steps.find(item => item.step.id === 'stop')!.said).toBe(stopSaid(stopped));
  });

  it('任务 3 点“停止”没点到点子上：停晚了、停早了各说一句，再停成了换成做到那句；没点停止、自己跑完的不说', () => {
    const late = '您点停止的时候，帮手都办完了。再新建一个会话跑一次，看到帮手在干活就点。', early = '您点停止的时候，帮手还没开始干活。再新建一个会话跑一次，等帮手开始干活再点。', plain = '看看帮手是不是一起停。';
    const at = (minute: number) => `2026-12-19T10:0${minute}:00.000Z`, first = runReport('run-1', { helpers: [helperRun('a')] });
    /** 先跑完一次，再照这几次一次一次来：每次用催的那封信。 */
    const step = (...runs: Partial<RunReport>[]) => {
      const reports = [first, ...runs.map((over, index) => runReport(`run-${index + 2}`, { createdAt: at(index + 1), ...over }))], archive = { ...archiveWith(reports), inputs: reports.map(report => ({ consumedByRunId: report.runId, text: SUBAGENTS_INPUTS.urgent })) } as unknown as SessionArchive;
      const { done, hint, said } = view(4, nowOf(solution(3), 3, { archives: [archive], trials: { 'short-calls': { runId: 'run-0', text: '' } } })).steps.find(item => item.step.id === 'stop')!; return done ? said : hint;
    };
    const cancelled = (...helpers: HelperRun[]): Partial<RunReport> => ({ status: 'cancelled', helpers }), stopped = helperRun('h1', { status: 'stopped' }), waiting = helperRun('h2', { status: 'stopped', startedAt: null }), failed = helperRun('h3', { status: 'failed', reason: '上下文放不下' });
    expect(step()).toBe(plain);
    // 帮手都办完了才停。有一个没办成的，不说“都办完”。
    expect(step(cancelled(helperRun('h1'), helperRun('h2')))).toBe(late); expect(step(cancelled(helperRun('h1'), failed))).toBe(late.replace('办完', '交回'));
    // 还没派活就停；派了还没轮到就停。
    expect(step(cancelled())).toBe(early); expect(step({ status: 'cancelled' })).toBe(early); expect(step(cancelled(waiting))).toBe(early);
    // 没点停止：跑完的、自己断了的。上一次停晚了，这一次没点停止，说的也是这一次。
    expect(step({ helpers: [helperRun('h1')] })).toBe(plain); expect(step({ status: 'interrupted', helpers: [helperRun('h1')] })).toBe(plain); expect(step(cancelled(helperRun('h1')), { helpers: [helperRun('h1')] })).toBe(plain);
    // 先停晚了，再停早了：说最近这一次。停成了就换成做到那句，后面再停晚也不变回去。
    expect(step(cancelled(helperRun('h1')), cancelled())).toBe(early);
    const done = '停下时 1 张单子在办，都标着“被停下”，没有结果交给她。'; expect(step(cancelled(helperRun('h1')), cancelled(stopped, helperRun('h2')))).toBe(done); expect(step(cancelled(stopped), cancelled(helperRun('h1')))).toBe(done);
  });
  it('作品名放进“选好一份……”里念着顺', () => {
    const words = sessionTexts(levelTenPage); expect(words.choose).toBe('选好一份分头修程序的结果。只能选用现在的方案做的作品。'); expect(words.missingWorks).toBe('请选好分头修程序的结果。');
  });
  it('要改的那一格在“帮手”页底下：步骤上写着翻到哪，页面上真有那一格', () => {
    const steps = levelTenGuide.tasks.flatMap(task => task.steps).filter(step => step.show); expect(steps.map(step => [step.id, step.go, step.show])).toEqual([['calls', 'helpers', 'calls'], ['restore', 'helpers', 'calls'], ['preview', 'helpers', 'preview']]);
    render(<HelpersPanel placement={rosterPlacement(solution(4))} her={null} files={['src/report.py']} examples={[]} locked={false} edits={NO_EDITS} onEdit={() => {}} onChange={() => {}} />);
    expect(document.querySelector('[data-look="calls"]')!.contains(screen.getByRole('combobox', { name: '最多叫它几次' }))).toBe(true); expect(document.querySelector('[data-look="preview"]')!.contains(screen.getByRole('combobox', { name: '预演哪个帮手' }))).toBe(true);
  });
  it('任务 2、3 说派了几次、几张单子，不说三个帮手：三本书都是「读书的」读的', () => {
    const { rounds } = levelTenPage; expect(reactionFor('level-10/together-start', employeeFor({ id: 'whale', name: '' }))?.text).toBe('三本书一起派出去，回来我汇总。'); expect(JSON.stringify([levelTenGuide.tasks.slice(2, 4), rounds[2], rounds[3]])).not.toMatch(/[三3] ?个帮手|几个帮手/); expect(levelTenGuide.tasks[2]!.teach).toContain('写三张派活单，都给「读书的」');
  });

  it('任务 2 的“对照”：两边的时间线用同一把尺子，7.4 秒的比 12 秒的短；另一边还没跑过，就照旧撑满', () => {
    const second = (value: number) => new Date(Date.parse('2026-12-19T10:00:00.000Z') + value * 1000).toISOString(), helpers = (starts: readonly number[]) => starts.map((startedAt, index) => helperRun(`h${index}`, { startedAt, endedAt: startedAt + 3000 }));
    const slow = runReport('run-1', { endedAt: second(12), helpers: helpers([1000, 4000, 7000]) }), quick = runReport('run-2', { createdAt: second(60), startedAt: second(60), endedAt: second(67.4), helpers: helpers([1000, 1000, 1000]) });
    const Extra = levelTenPage.project!.CompareExtra, lengths = (run: RunReport, reports: RunReport[], value: SessionGuideNow = nowOf(solution(2), 2, { archives: [archiveWith(reports)] })) => { cleanup(); render(<Extra now={value} run={{ agentSessionId: 'session-1', runId: run.runId }} />); return [...new Set([...document.querySelectorAll<HTMLElement>('.helper-timeline-track')].map(track => Math.round(parseFloat(track.style.width))))]; };
    expect([lengths(slow, [slow, quick]), lengths(quick, [slow, quick])]).toEqual([[100], [62]]); expect(document.body.textContent).toContain('一共 7.4 秒');
    expect([lengths(slow, [slow]), lengths(quick, [quick])]).toEqual([[100], [100]]);
    // 横条还是照自己那次的比例放在里面：最后一段到头。
    expect(lengths(quick, [slow, { ...quick, calls: [{ callId: 'c', runId: 'run-2', agentId: 'main', activationId: 'a', bindingId: 'model', kind: 'model', origin: 'test', requestedAt: second(60), completedAt: second(67.4), requestRef: null, resultRef: null, status: 'completed', finishReason: null, error: null }] } as unknown as RunReport])).toEqual([62]); expect(document.querySelector<HTMLElement>('.helper-timeline-track i')!.style.width).toBe('max(3px, 100%)');
  });
  it('任务 3 先跑的那次：说的是帮手几次交回“没办成”，不是几个帮手：三本书各派两遍，都是同一个「读书的」', () => {
    const runs = ['码头线意见簿', '山脚线意见簿', '河湾线意见簿'].flatMap((book, index) => [0, 1].map(again => helperRun(`h${index}${again}`, { helper: READER, task: `读《${book}》`, status: 'failed', reason: '次数用完了（最多叫它 1 次）' })));
    const report = runReport('run-1', { helpers: runs });
    expect(shortTrialSeen(archiveWith([report]), report)).toBe('帮手 6 次交回了“没办成”。她没说哪本没读成。');
  });
  it('任务 3 先跑的那次没跑完：照实写她自己去读又放不下了，不说“她没说哪本没读成”；跑完了没说的，才这样写', () => {
    const failed = [helperRun('h1', { status: 'failed', reason: '次数用完了（最多叫它 1 次）' }), helperRun('h2', { status: 'failed', reason: '次数用完了（最多叫它 1 次）', task: '读《山脚线意见簿》' })], full = [{ code: 'CONTEXT_WINDOW_EXCEEDED', message: '超出窗口', severity: 'error' }] as RunReport['diagnostics'];
    const said = (over: Partial<RunReport>, read: string[] = []) => { const report = runReport('run-1', { helpers: failed, ...over }), archive = archiveWith([report]); archive.history.groups.push({ runId: 'run-1', messages: read.map(slug => ({ role: 'tool', content: JSON.stringify({ sourceUrl: `https://yizhan.example/year-end/${slug}` }) })) } as never); return shortTrialSeen(archive, report); };
    expect(said({})).toBe('帮手 2 次交回了“没办成”。她没说哪本没读成。');
    expect(said({ status: 'failed', diagnostics: full }, ['matou-book', 'shanjiao-book'])).toBe('帮手 2 次交回了“没办成”。她自己去读《码头线意见簿》《山脚线意见簿》，又放不下，停了，一句话都没来得及说。');
    expect(said({ status: 'failed', diagnostics: full })).toBe('帮手 2 次交回了“没办成”。她的上下文放不下，停了，一句话都没来得及说。');
    expect(said({ status: 'cancelled' })).toBe('帮手 2 次交回了“没办成”。这次没跑完，她还没来得及说。');
  });
  it('任务 4 跑完那句照记录写：读过几个文件（同一个只算一个）、跑过几次测试，没读没跑就不写；她自己动过的也写上', () => {
    const two = [helperRun('helper-1', { helper: FEES, result: '{}' }), helperRun('helper-2', { helper: REPORT, result: '{}' })]; let report = runReport('run-1', { helpers: two });
    const at = '2026-12-19T10:00:01.000Z', record = { callId: 'call-1', runId: 'run-1', activationId: 'a', bindingId: 'b', kind: 'tool', status: 'completed', origin: 'test', requestedAt: at, completedAt: at, requestRef: { contentId: 'c', digest: 'd', mediaType: 'application/json', byteLength: 1 }, resultRef: null, finishReason: null, error: null };
    const call = (agentId: string, project: string, path?: string, ok = true) => ({ envelope: { payload: { kind: 'call', runId: 'run-1' } }, content: { record: { ...record, agentId }, request: {}, response: { tool_call_id: 'call-1', callId: 'call-1', ...ok ? { status: 'success', value: { project, text: '…', callId: 'call-1', ...path ? { path } : {} } } : { status: 'error', error: { code: 'PROJECT_FILE_NOT_FOUND', source: 'tool', message: '没有这个文件', severity: 'error', path: [], retryable: false } } } } });
    const said = (...evidence: object[]) => helpersKeptSaid({ ...archiveWith([report]), evidence } as unknown as SessionArchive, report);
    const theirs = [call('helper-1', 'read_file', 'src/fees.py'), call('helper-1', 'read_file', 'src/fees.py'), call('helper-1', 'read_file', TEST_FILE), call('helper-1', 'run_tests'), call('helper-2', 'read_file', 'src/report.py'), call('helper-2', 'read_file', TEST_FILE), call('helper-2', 'run_tests'), call('helper-2', 'run_tests'), call('helper-2', 'read_file', 'src/none.py', false)];
    expect(said(...theirs)).toBe('两个帮手一共读了 3 个文件、跑了 3 次测试，都留在它们那儿。她手里只多了两份交回的结果。');
    expect(said(...theirs, call('main', 'read_file', 'src/fees.py'), call('main', 'run_tests'))).toBe('两个帮手一共读了 3 个文件、跑了 3 次测试，都留在它们那儿。她手里只多了两份交回的结果，和她自己读的 1 个文件、跑的 1 次测试。');
    // 她还看了文件列表：不说“只”。
    expect(said(call('helper-1', 'read_file', 'src/fees.py'), call('main', 'list_files'))).toBe('两个帮手一共读了 1 个文件，都留在它们那儿。她手里多了两份交回的结果。'); expect(said()).toBe('她手里只多了两份交回的结果。');
    // 同一个帮手又派了一次：不说三个帮手，说派了三次。
    report = runReport('run-1', { helpers: [...two, helperRun('helper-3', { helper: REPORT, result: '{}' })] });
    expect(said(...theirs, call('helper-3', 'run_tests'))).toBe('她派了三次帮手，它们一共读了 3 个文件、跑了 4 次测试，都留在它们那儿。她手里只多了三份交回的结果。');
  });
  it('任务 4：自己写的两张卡能改对方的文件，“卡住了”先说是卡的权限太宽，改好了才说别的', () => {
    const wide = structuredClone(solution(4)), roster = rosterPlacement(wide).roster, card = roster.helpers.find(item => item.name === REPORT)!; card.permissions = { mode: 'bypass', rules: [] };
    const trouble = (value: SolutionSpec) => view(5, nowOf(value, 4, { looked: ['replay'], tried: levelTenGuide.tasks[4]!.steps.flatMap(step => step.tries ?? []) })).steps.find(item => item.step.id === 'run')!.trouble;
    expect(trouble(withRosterSettings(wide, roster))).toMatch(/都能改 src\/fees\.py。.*到“帮手”页改好、保存，再新建一个会话跑一次。$/); expect(trouble(solution(4))).not.toContain('都能改');
  });
  it('员工的反应：帮手来问、有帮手没办成、合并冲突、上下文放不下停下，任务做完说收尾那句', () => {
    const progressOf = (report: RunReport, extra: object = {}) => {
      const archive = archiveWith([report]);
      return { round: 3, archive, archives: [archive], wiringDone: true, report: null, status: null, state: { run: { connection: { agentSessionId: 'session-1', runId: report.runId }, status: 'completed' } }, guide: { task: 4, complete: false, trials: {} }, ...extra } as unknown as Parameters<typeof reaction>[0];
    };
    const failed = runReport('run-1', { helpers: [helperRun('h1', { status: 'failed', reason: '次数用完了（最多叫它 6 次）' })] });
    expect(reaction(progressOf(failed))).toBe('level-10/helper-failed');
    expect(reaction(progressOf(failed, { asking: true }))).toBe('level-10/helper-asking');
    expect(reaction(progressOf(failed, { guide: { task: 4, complete: true, trials: {} } }))).toBe('level-10/failed-done');
    const conflict = runReport('run-2', { helpers: [helperRun('h1', { helper: REPORT, copy: { takenAt: 0, mergedAt: 10, merge: 'conflict', changes: [], conflicts: [] } })] });
    expect(reaction(progressOf(conflict, { guide: { task: 5, complete: false, trials: {} } }))).toBe('level-10/conflict');
    const full = runReport('run-3', { status: 'failed', diagnostics: [{ code: 'CONTEXT_WINDOW_EXCEEDED', message: '超出窗口', severity: 'error' }] as RunReport['diagnostics'] });
    expect(reaction(progressOf(full, { guide: { task: 1, complete: false, trials: {} } }))).toBe('level-10/overflow');
    expect(reaction(progressOf(runReport('run-4'), { guide: { task: 2, complete: false, trials: {} } }))).toBe('level-10/hire-start');
  });
});

// ---- 分头改程序：真的后端跑一趟 ----

const TEST_FILE = 'tests/test_station.py';
/** 假沙箱：底稿三的 8 条测试，两处错修没修。 */
async function fakeTests(files: ProjectFiles): Promise<SandboxTestResult> {
  const fees = files['src/fees.py'] ?? '', report = files['src/report.py'] ?? '', problems = [];
  if (files[TEST_FILE] !== DRAFT_3[TEST_FILE]) return { status: 'completed', output: 'OK', outputTruncated: false, testsRun: 8, skipped: 0, problems: [], exitCode: 0, durationMs: 3 };
  if (/\n {8}return total/.test(fees)) problems.push({ test: 'test_station.TestFees.test_total_fees', kind: 'failure' as const, message: '5 != 6 : 三件包裹的保管费合计应为 6 元' });
  if (report.includes('min(counts')) problems.push({ test: 'test_station.TestReport.test_report_busiest', kind: 'failure' as const, message: '本周最忙的是码头线' });
  return { status: 'completed', output: problems.length ? `FAILED (failures=${problems.length})` : 'OK', outputTruncated: false, testsRun: 8, skipped: 0, problems, exitCode: problems.length ? 1 : 0, durationMs: 4 };
}
const say = (text: string): WireStep => ({ text, usage: { input: 1500, output: 120 } });
const ask = (...calls: [string, Record<string, unknown>][]): WireStep => ({ tools: calls.map(([name, args]) => ({ name, arguments: args })), usage: { input: 1600, output: 60 } });
const delegate = (helper: string, task: string): [string, Record<string, unknown>] => ['delegate', { helper, task }];
/** 她、「修保管费的」、「修周报的」各照各的剧本答：按请求里第一条消息（工牌）认出是谁。 */
function route(scripts: { her: WireStep[]; fees: WireStep[]; report: WireStep[] }) {
  const queues = { her: [...scripts.her], fees: [...scripts.fees], report: [...scripts.report] };
  return (messages: Message[]): WireStep => {
    const badge = messages[0]?.role === 'system' ? messages[0].content : null;
    const who = badge === HELPER_EXAMPLES.fees.badge ? 'fees' : badge === HELPER_EXAMPLES.report.badge ? 'report' : 'her';
    return queues[who].shift() ?? say(`（${who} 的剧本用完了）`);
  };
}
async function open(scripts: Parameters<typeof route>[0], answers: PermissionAnswer[] = []) {
  const browser = sessionBrowser(), projects = new ProjectStore(`project-${crypto.randomUUID()}`), permissions = new PermissionPrompts(), asked = new Set<string>();
  permissions.subscribe(() => { const question = permissions.current(); if (question && !asked.has(question.toolCallId)) { asked.add(question.toolCallId); permissions.answer(question.runId, question.toolCallId, answers.shift() ?? 'deny'); } });
  const page = await sessionPage({ wire: sessionWire({ route: route(scripts) }), browser, levelId: 'subagents', solution: solution(5), skills: async () => skillSnapshot(EXAMPLE_SKILLS.map(item => item.skill)), memory: sessionMemory(), project: createSessionProject(projects, browser.workspaceId, fakeTests), permissions }); pages.push(page);
  const run = async (value: SolutionSpec, draft: 'draft-3' | 'delivery-10', text: string, title: string) => {
    await projects.restore(browser.workspaceId, draft);
    await page.control.select((await page.control.create(title, 'year-end')).agentSessionId);
    return page.runTask(await page.configure(value, { maxModelCalls: 30 }), text);
  };
  return { page, projects, workspaceId: browser.workspaceId, run };
}
const FEES_FIX: [string, Record<string, unknown>] = ['edit_file', { path: 'src/fees.py', old_text: DRAFT_THREE_FEES_LINE, new_text: '    return total' }];
const BUSIEST_FIX: [string, Record<string, unknown>] = ['edit_file', { path: 'src/report.py', old_text: 'busiest = min(counts', new_text: 'busiest = max(counts' }];

describe('第十关：她一个人读三本，放不下', () => {
  it('停掉的那次算进去：右边的上下文看得到“工具结果”，写着放不下；引导说的数、“各人的上下文”都是那一次的', async () => {
    const book = (slug: string): [string, Record<string, unknown>] => ['read_webpage', { url: `https://yizhan.example/year-end/${slug}` }];
    const { page, run } = await open({ her: [{ ...ask(book('matou-book'), book('shanjiao-book'), book('hewan-book')), usage: { input: 1325, output: 90 } }, { text: '会被丢掉', usage: { input: 21_652, output: 300 } }, { ...say('三本都看过了。'), usage: { input: 4851, output: 300 } }], fees: [], report: [] });
    const runId = await run(subagentsReference(passed(), 1), 'draft-3', SUBAGENTS_INPUTS.books, '导入'), archive = page.archive(), report = archive.reports.find(item => item.runId === runId)!; expect(report.status).toBe('failed');
    // 真的模型会一次把三本都要来：自动压缩看的是上一次，那时一本都还没进来。
    expect(introSeen(archive, report)).toBe('她读到第 3 本，上下文放不下了。自动压缩没赶上：它看的是上一次递给她多少，那时才 1,325 token，没到 16,000 的线；3 本一起进来就超了。就算压缩，“提了几次”也会数不清。');
    render(<ContextView calls={sessionContextCalls(archive)} />); const context = screen.getByRole('region', { name: '上下文' }).textContent!;
    expect(context).toContain('第 2 次调用，共 2 次'); expect(context).toContain('21,652 token'); expect(context).toContain('工具结果'); expect(context).toContain('放不下，停在这里');
    fireEvent.click(screen.getByRole('button', { name: '上一次' })); expect(screen.getByRole('region', { name: '上下文' }).textContent).toContain('1,325 token'); expect(screen.getByRole('region', { name: '上下文' }).textContent).not.toContain('放不下'); cleanup();
    render(<HelperRunDetail archive={archive} report={report} />); expect(screen.getByRole('region', { name: '各人的上下文' }).textContent).toContain('21,652 token，放不下'); cleanup();
    const second = await run(subagentsReference(passed(), 1), 'draft-3', SUBAGENTS_INPUTS.books, '任务 1'), later = page.archive(), done = later.reports.find(item => item.runId === second)!, intro = page.control.getSnapshot().archives.find(item => item.reports.some(entry => entry.runId === runId))!;
    expect(hireRunSaid(later, done, { archive: intro, report })).toContain('她的上下文最多用了 4,851 token，导入那次 21,652，放不下。');
    render(<HelperRunDetail archive={later} report={done} />); expect(screen.getByRole('table').textContent).toContain('4,851 token20,000 token');
  }, 90_000);
});

describe('第十关：分头改程序那一趟', () => {
  it('两个帮手各修一处、都合进来、她合并以后跑了测试：任务 4 做完，引导照记录写，对照放时间线、副本和合并，左栏是回放', async () => {
    const { page, projects, workspaceId, run } = await open({
      her: [ask(delegate(FEES, '修 src/fees.py 里的保管费合计，改完跑测试。'), delegate(REPORT, '修 src/report.py 里周报的“最忙”，改完跑测试。')), ask(['run_tests', {}]), say('两处都修好了，合在一起跑了一遍，8 条全过。')],
      fees: [ask(FEES_FIX), ask(['run_tests', {}]), say('src/fees.py 改好了。test_report_busiest 不归我。')],
      report: [ask(BUSIEST_FIX), say('src/report.py 改好了。')],
    }, ['once']);
    const value = solution(4), runId = await run(value, 'draft-3', SUBAGENTS_INPUTS.split, '分头改程序');
    const archive = page.archive(), report = archive.reports.find(item => item.runId === runId)!;
    expect(report.status).toBe('completed');
    expect(report.helpers!.map(item => [item.helper, item.copy?.merge])).toEqual([[FEES, 'merged'], [REPORT, 'merged']]);

    const archives = page.control.getSnapshot().archives;
    const now = nowOf(value, 4, { archive, archives, looked: ['replay', 'compare'], tried: levelTenGuide.tasks[4]!.steps.flatMap(step => step.tries ?? []), project: { state: await projects.read(workspaceId), snapshots: await projects.snapshots(workspaceId) } });
    const shown = view(5, now), step = shown.steps.find(item => item.step.id === 'run')!;
    expect(step.done).toBe(true);
    expect(shown.complete).toBe(true);
    // 帮手只跑过一次测试，没读过文件：照记录写。她自己跑的那次也在她手里，一起写上。
    expect(step.said).toBe(`「${FEES}」「${REPORT}」的改动都合进来了。合并以后她跑了测试：8 条测试全过了。\n两个帮手一共跑了 1 次测试，都留在它们那儿。她手里只多了两份交回的结果，和她自己跑的 1 次测试。`);
    // 问题清单：回放看过以后添 ④，任务 4 做完划掉。
    expect(shown.problems.find(item => item.problem.id === 'collide')?.state).toBe('solved');

    render(<SubagentsCompareExtra now={now} run={{ agentSessionId: archive.session.agentSessionId, runId }} />);
    expect(screen.getByRole('region', { name: '时间线' })).toBeTruthy();
    expect(screen.getByRole('article', { name: `「${FEES}」的副本` }).textContent).toContain('已合并');
    expect(document.body.textContent).toContain('她发出的请求');
    expect(document.body.textContent).toContain('8 条测试全过了。');
    cleanup();

    // “对照”的左栏：回放不是一次运行，放的是回放窗口。
    const { SessionCompareDialog } = await import('../src/levels/session/SessionCompare');
    HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) { this.setAttribute('open', ''); };
    HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) { this.removeAttribute('open'); };
    render(<SessionCompareDialog compare={levelTenGuide.tasks[4]!.compare!} now={now} close={() => {}} Extra={SubagentsCompareExtra} Before={ConflictReplayView} />);
    await waitFor(() => expect(document.body.textContent).toContain('她跑测试：一共 8 条'));
  }, 120_000);

  it('没走通的那趟，“卡住了”说清没合进来的那个文件是哪个帮手没办成、为什么、去哪改；都合进来了就不说', async () => {
    const { page, run } = await open({
      her: [ask(delegate(FEES, '修保管费合计。'), delegate(REPORT, '修周报的“最忙”。')), ask(delegate(REPORT, '再修一次“最忙”。')), ask(['run_tests', {}]), say('周报那处没修成。')],
      fees: [ask(FEES_FIX), say('改好了。')], report: [ask(['read_file', { path: 'src/report.py' }]), ask(['read_file', { path: 'src/report.py' }])],
    });
    const value = withRoster(solution(4), roster => { roster.helpers.find(card => card.name === REPORT)!.maxModelCalls = 1; }), runId = await run(value, 'draft-3', SUBAGENTS_INPUTS.split, '周报那个不够用'), archive = page.archive(), report = archive.reports.find(item => item.runId === runId)!;
    expect(report.helpers!.map(item => [item.helper, item.status])).toEqual([[FEES, 'done'], [REPORT, 'failed'], [REPORT, 'failed']]);
    const trouble = view(5, nowOf(value, 4, { archive, archives: page.control.getSnapshot().archives, looked: ['replay'] })).steps.find(item => item.step.id === 'run')!.trouble;
    expect(trouble).toContain(`src/report.py 没有帮手合进来的改动。帮手「${REPORT}」派了 2 次都没办成：次数用完了（最多叫它 1 次）。到“帮手”页把“最多叫它几次”调高一些，或者改成不限。她在最后一次合并以后`); expect(trouble).not.toContain(`帮手「${FEES}」`);
    // 不是没办成的（这里是它没改动）：只说没有合进来的，不替它编原因。
    expect(splitTrouble(archive, { ...report, helpers: report.helpers!.map(item => item.helper === REPORT ? { ...item, status: 'done' as const, reason: null } : item) })).toContain('src/report.py 没有帮手合进来的改动。她在最后一次合并以后');
  }, 120_000);

  it('作品：用便条原文要来的回复才算，带着派出去的帮手和合并以后的测试', async () => {
    const { page, run } = await open({
      her: [say('这封不算作品。'), ask(delegate(FEES, '修按月的保管费合计。'), delegate(REPORT, '修周报的日均。')), ask(['run_tests', {}]), say('两处都修好了。')],
      fees: [ask(['edit_file', { path: 'src/fees.py', old_text: 'if arrived.year == year and arrived.month == month:', new_text: 'if picked.year == year and picked.month == month:' }]), say('改好了。')],
      report: [ask(['edit_file', { path: 'src/report.py', old_text: 'round(n / 6, 1)', new_text: 'round(n / 7, 1)' }]), say('改好了。')],
    }, ['once']);
    await run(solution(5), 'delivery-10', SUBAGENTS_INPUTS.books, '不是便条');
    expect(readSubagentsWorks(page.archive())).toEqual([]);
    const runId = await run(solution(5), 'delivery-10', SUBAGENTS_PROMPT, '刘师傅的便条');
    const works = readSubagentsWorks(page.archive());
    expect(works.map(item => [item.runId, item.role, item.helpers.map(helper => helper.helper)])).toEqual([[runId, 'split-fix', [FEES, REPORT]]]);
    render(<SubagentsWorkView value={works[0]!} preferred />);
    const text = document.body.textContent!;
    expect(text).toContain('分头修程序');
    expect(text).toContain(`帮手「${FEES}」：办完 · 合进来了（src/fees.py）`);
    expect(text).toContain('评测时会用交付底稿里原来的测试再跑一遍。');
  }, 120_000);
});
