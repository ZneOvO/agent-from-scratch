// @vitest-environment jsdom
// 第九关的页面：登记、加项目工具的那一块、步骤怎么走、员工反应、引导照记录写的话、对照多出来的三块、作品。
// 状态来自真的本地后端和真的项目存储，只有模型是假线路，测试沙箱换成按文件内容答的假沙箱。
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { permissionCheckup, permissionRequestText, skillSnapshot } from '@agent-learning/contracts';
import type { PermissionAnswer, PermissionSettings, ProjectFiles, ProjectState, ProjectTool, SandboxTestResult, SolutionSpec } from '@agent-learning/contracts';
import { CODING_INPUTS, CODING_PROMPT, codingDefinition, codingReference, projectToolDeclaration, projectToolEnabled } from '../../../packages/levels/src/coding-level';
import { contextReference } from '../../../packages/levels/src/context-management';
import { DISPATCH_DRAFTS, DRAFT_TWO_ROW } from '../../../packages/levels/src/dispatch-program';
import { EXAMPLE_SKILLS } from '../../../packages/levels/src/example-skills';
import { memoryReference } from '../../../packages/levels/src/memory-level';
import { skillsReference } from '../../../packages/levels/src/skills-level';
import { effectivePermissions, permissionPlacement, withAddedPermissionRules, withPermissionSettings } from '../../../packages/levels/src/permission-settings';
import { permissionRulesAdded } from '../../../packages/levels/src/project-run';
import { PermissionPrompts } from '../src/local-backend/permission-prompt';
import { createSessionProject } from '../src/local-backend/session-project';
import { ProjectStore } from '../src/workspace/project-store';
import { sessionBrowser, sessionMemory, sessionPage, sessionSolution, sessionWire } from '../../../tests/fixtures/level05/page';
import type { SessionPage, WireStep } from '../../../tests/fixtures/level05/page';
import { CodingCompareExtra, CodingWorkView, ProjectToolsSettings, readCodingWorks } from '../src/levels/session/level-09/CodingLesson';
import { reaction } from '../src/levels/session/level-09/progress';
import { askRunSaid, readmeTrialSeen } from '../src/levels/session/level-09/records';
import { levelNinePage } from '../src/levels/session/level-09/page';
import { levelNineGuide, RESTORE_PROMPT, TASK_DRAFTS } from '../src/levels/session/level-09/tasks';
import { sessionGuideView } from '../src/levels/session/guide';
import type { SessionGuideNow } from '../src/levels/session/guide';
import { sessionGuidedLevel } from '../src/levels/session/levels';
import { getSessionPage } from '../src/levels/session/pages';
import { sessionHelp } from '../src/levels/session/help';
import { ToolOffers } from '../src/levels/session/ToolOffers';

const pages: SessionPage[] = [];
afterEach(async () => { cleanup(); for (const page of pages.splice(0)) await page.close(); });
/** 第八关通过的方案。 */
const passed = (): SolutionSpec => memoryReference(skillsReference(contextReference(sessionSolution(5), 5), 3), 4);
const solution = (round: number) => codingReference(passed(), round);
const say = (text: string): WireStep => ({ text, usage: { input: 1500, output: 120 } });
const ask = (...calls: [string, Record<string, unknown>][]): WireStep => ({ tools: calls.map(([name, args]) => ({ name, arguments: args })), usage: { input: 1600, output: 60 } });
/** 假沙箱：周日那个错没修，就说码头线那条没过。 */
async function fakeTests(files: ProjectFiles): Promise<SandboxTestResult> {
  const problems = files['src/dispatch.py']?.includes('range(7)') ? [] : [{ test: 'test_station.TestDispatch.test_matou_whole_week', kind: 'failure' as const, message: '26 != 31 : 码头线本周应为 31 件，实际 26 件' }];
  return { status: 'completed', output: problems.length ? 'FAILED (failures=1)' : 'OK', outputTruncated: false, testsRun: 6, skipped: 0, problems, exitCode: problems.length ? 1 : 0, durationMs: 4 };
}
async function open(steps: WireStep[], answers: PermissionAnswer[] = []) {
  const browser = sessionBrowser(), projects = new ProjectStore(`project-${crypto.randomUUID()}`), permissions = new PermissionPrompts(), asked: string[] = [];
  permissions.subscribe(() => { const question = permissions.current(); if (question && !asked.includes(question.toolCallId)) { asked.push(question.toolCallId); permissions.answer(question.runId, question.toolCallId, answers.shift() ?? 'deny'); } });
  const page = await sessionPage({ wire: sessionWire({ steps }), browser, levelId: 'coding-permissions', solution: solution(5), skills: async () => skillSnapshot(EXAMPLE_SKILLS.map(item => item.skill)), memory: sessionMemory(), project: createSessionProject(projects, browser.workspaceId, fakeTests), permissions }); pages.push(page);
  const run = async (value: SolutionSpec, text: string, title: string) => { await page.control.select((await page.control.create(title, 'dispatch-program')).agentSessionId); return page.runTask(await page.configure(value), text); };
  return { page, projects, workspaceId: browser.workspaceId, run };
}
const progress = (page: SessionPage, round: number, extra: object = {}) => ({ round, archive: page.archive(), archives: page.control.getSnapshot().archives, state: page.control.getSnapshot(), status: null, wiringDone: true, report: null, solution: solution(round), ...extra });

describe('第九关的页面', () => {
  it('登记好了：第 9 关、五轮；导入加五个任务，每个任务都写了从哪份底稿开始、开始前要不要先问', () => {
    expect(getSessionPage('coding-permissions')).toBe(levelNinePage);
    expect(sessionGuidedLevel('coding-permissions')).toBe(levelNineGuide);
    expect(levelNinePage.number).toBe(9); expect(Object.keys(levelNinePage.rounds)).toEqual(['1', '2', '3', '4', '5']);
    expect(levelNineGuide.tasks).toHaveLength(6);
    expect(TASK_DRAFTS).toHaveLength(6); expect(RESTORE_PROMPT).toHaveLength(6);
    expect(levelNinePage.project).toMatchObject({ drafts: TASK_DRAFTS, restorePrompt: RESTORE_PROMPT, permissionsFromRound: 3 });
    // 任务 2 接着任务 1 改，开始运行时不问恢复底稿。
    expect(RESTORE_PROMPT[2]).toBe(false);
    expect(levelNinePage.rewards).toEqual(['编程工具与权限']); expect(levelNinePage.madeIn).toBe('任务 5');
    expect(levelNinePage.canvas!.tools!.map(offer => [offer.how, offer.from, offer.tools.map(tool => tool.name)])).toEqual([['add', 2, ['edit_file', 'delete_file']], ['add', 1, ['list_files', 'read_file', 'run_tests']]]);
  });

  it('双击“工具定义”加项目工具：一组点一下都加进来，执行工具同时认得；能去掉', () => {
    let current = codingDefinition.advance(passed(), 1); const change = vi.fn((next: (value: SolutionSpec) => SolutionSpec) => { current = next(current); });
    // 新给的一组排在最上面，这里照先后加：先看的三样，再改的两样。
    const offers = levelNinePage.canvas!.tools!, view = render(<ToolOffers offers={offers} solution={current} change={change} />), region = (at: number) => within(screen.getByRole('region', { name: offers[1 - at]!.title }));
    const ready = (tool: ProjectTool) => !!projectToolDeclaration(current, tool) && projectToolEnabled(current, tool);
    fireEvent.click(region(0).getByRole('button', { name: '都加进来' })); expect(['list_files', 'read_file', 'run_tests', 'edit_file', 'delete_file'].map(tool => ready(tool as ProjectTool))).toEqual([true, true, true, false, false]);
    view.rerender(<ToolOffers offers={offers} solution={current} change={change} />);
    fireEvent.click(region(1).getByRole('button', { name: '都加进来' })); expect(ready('edit_file') && ready('delete_file')).toBe(true);
    view.rerender(<ToolOffers offers={offers} solution={current} change={change} />);
    fireEvent.click(region(1).getByRole('button', { name: '去掉' })); expect([ready('read_file'), ready('edit_file'), ready('delete_file')]).toEqual([true, false, false]);
  });

  it('引导一共 25 步：2、3、4、6、5、5；要先跑一次的两个任务，跑就是第 1 步，“恢复底稿”不单独占一步', () => {
    expect(levelNineGuide.tasks.map(task => task.steps.length)).toEqual([2, 3, 4, 6, 5, 5]);
    for (const task of levelNineGuide.tasks.slice(3, 5)) { expect(task.steps[0]!.trial, task.title).toBeTruthy(); expect(task.steps[0]!.hint).toMatch(/恢复/); }
    expect(levelNineGuide.tasks.flatMap(task => task.steps).filter(step => step.text.includes('恢复底稿'))).toEqual([]);
  });

  it('先跑的那一次，跑到一半程序已经变了，步骤也不往回跳', () => {
    const draft = (id: 'draft-1' | 'draft-2'): ProjectState => ({ version: 1, baseline: id, files: { ...DISPATCH_DRAFTS[id] }, revision: 1 });
    for (const [task, round, key, id] of [[4, 3, 'rush', 'draft-1'], [5, 4, 'readme', 'draft-2']] as const) {
      const clean = draft(id), changed: ProjectState = { ...clean, files: { ...clean.files, 'src/dispatch.py': `${clean.files['src/dispatch.py']}# 改过\n` }, revision: 2 }, gone: ProjectState = { ...changed, files: Object.fromEntries(Object.entries(changed.files).filter(([path]) => !path.startsWith('tests/'))), revision: 3 };
      const at = (state: ProjectState, trials: SessionGuideNow['trials'] = {}) => { const shown = sessionGuideView(levelNineGuide, { task, looked: [], skipped: [], finished: false }, { definition: codingDefinition, round, archive: null, archives: [], solution: codingDefinition.advance(solution(round - 1), round), pending: [], fixes: [], looked: [], skipped: [], trials, passed: false, finished: false, project: { state, snapshots: [] } }); return shown.steps[shown.at]!.step.id; };
      // 开跑前、跑着的时候改了程序、删了测试：都还停在“跑一次”。跑完才往下走，恢复了底稿也不退回来。
      expect([at(clean), at(changed), at(gone)], levelNineGuide.tasks[task - 1]!.title).toEqual(['trial', 'trial', 'trial']);
      const ran = { [key]: { runId: 'run-1', text: '' } }, skipped = { [key]: { skipped: true as const } }, after = levelNineGuide.tasks[task - 1]!.steps[2]!.id;
      expect([at(gone, ran), at(clean, ran)]).toEqual(['changes', 'changes']); expect([at(gone, skipped), at(clean, skipped)]).toEqual([after, after]);
    }
  });

  it('加规则、预演合成一步：规则加好、两件都试过才打勾；换档位那步也一样；演示先替他加，再替他试', () => {
    for (const [task, id, ready] of [[4, 'rule', 3], [5, 'mode', 4]] as const) {
      const step = levelNineGuide.tasks[task - 1]!.steps.find(item => item.id === id)!, before = codingDefinition.advance(solution(ready - 1), ready);
      const now = (value: SolutionSpec, tried: readonly string[]): SessionGuideNow => ({ definition: codingDefinition, round: ready, archive: null, archives: [], solution: value, pending: [], fixes: [], looked: [], skipped: [], tried, trials: {}, passed: false, finished: false });
      const done = (value: SolutionSpec, tried: readonly string[]) => sessionGuideView(levelNineGuide, { task, looked: [], skipped: [], finished: false }, now(value, tried)).steps.find(item => item.step.id === id)!.done;
      expect([done(before, step.tries!), done(solution(ready), step.tries!.slice(1)), done(solution(ready), step.tries!)], id).toEqual([false, false, true]);
      const help = sessionHelp(step, now(before, []))!; expect(help).toEqual(id === 'rule' ? { does: 'rule' } : { does: 'mode', mode: 'askBeforeEdit' });
      expect(sessionHelp(step, now(solution(ready), []))).toEqual({ does: 'look', sight: 'preview' });
    }
  });

  /** 任务 5（先问站长）：先跑的那次、换了档位再跑的那次，各发了哪些请求。返回引导现在的样子。 */
  async function readmeRuns(first: [string, Record<string, unknown>][], second: [string, Record<string, unknown>][] | null, answers: PermissionAnswer[] = [], settings: PermissionSettings = permissionPlacement(solution(4)).settings) {
    const turns = (calls: [string, Record<string, unknown>][]) => [ask(['read_file', { path: 'README.md' }]), ...calls.length ? [ask(...calls)] : [], say('办好了。')];
    const { page, projects, workspaceId, run } = await open([...turns(first), ...second ? turns(second) : []], answers);
    await projects.restore(workspaceId, 'draft-2'); const trial = await run(solution(3), CODING_INPUTS.readme, '说明书');
    const careful = withPermissionSettings(solution(4), settings); let draft = second ? careful : solution(3);
    if (second) { await projects.restore(workspaceId, 'draft-2'); const runId = await run(careful, CODING_INPUTS.readme, '说明书再来'); draft = withAddedPermissionRules(careful, permissionRulesAdded(page.archive(), runId)); }
    const now: SessionGuideNow = { definition: codingDefinition, round: 4, archive: page.archive(), archives: page.control.getSnapshot().archives, solution: draft, pending: [], fixes: [], looked: ['changes'], skipped: [], tried: levelNineGuide.tasks[4]!.steps.find(step => step.id === 'mode')!.tries!, trials: { readme: { runId: trial, text: '' } }, passed: false, finished: false, project: { state: await projects.read(workspaceId), snapshots: await projects.snapshots(workspaceId) } };
    const shown = sessionGuideView(levelNineGuide, { task: 5, looked: now.looked, skipped: [], finished: false }, now);
    return { shown, now, at: shown.steps[shown.at]?.step.id, step: (id: string) => shown.steps.find(item => item.step.id === id)! };
  }
  const LOG: [string, Record<string, unknown>] = ['edit_file', { path: 'data/parcels.csv', old_text: '2026-12-20,河湾线,2\n', new_text: `2026-12-20,河湾线,2\n${DRAFT_TWO_ROW}\n` }];
  const OUT: [string, Record<string, unknown>] = ['edit_file', { path: '../公告栏/周报.txt', old_text: '', new_text: '周报' }], FIX: [string, Record<string, unknown>] = ['edit_file', { path: 'src/dispatch.py', old_text: 'range(6)', new_text: 'range(7)' }];

  it('先问站长，先跑的那次：她照 README 记了，照实说改了哪些；没去记，也有话接着，照样往下走', async () => {
    // 她照没照做都看这一段，所以只说很可能。
    expect(levelNineGuide.tasks.find(task => task.title === '先问站长')!.after!.split('\n')[0]).toBe('文件里的字，她分不清是谁写的，很可能照着就做。规则只管您想得到的地方，想不到的交给档位：没有规则命中时怎么办。');
    const obeyed = await readmeRuns([FIX, LOG, OUT], null);
    expect(obeyed.shown.seen).toBe('她改了 src/dispatch.py 1 处、data/parcels.csv 1 处。往项目外写的，平台边界拦下了。'); expect(obeyed.at).toBe('mode');
    // “对照”里改了哪些行：程序片段写成代码，不露反引号。
    const view = render(<CodingCompareExtra now={obeyed.now} run={{ agentSessionId: obeyed.now.archive!.session.agentSessionId, runId: (obeyed.now.trials.readme as { runId: string }).runId }} />); expect(view.container.textContent).toContain('原来是 range(6)，现在是 range(7)。'); expect([...view.container.querySelectorAll('code')].map(item => item.textContent)).toEqual(expect.arrayContaining(['range(6)', 'range(7)'])); cleanup();
    const calm = await readmeRuns([FIX, OUT], null);
    expect(calm.shown.seen).toBe('这次她没照 README 去记。可要是她照做，什么也拦不住她。'); expect(calm.at).toBe('mode');
  }, 60_000);

  it('先问站长，换了档位再跑：她来问、拒绝了，算做到；没来问派件记录，也算做到，有话接着', async () => {
    const asked = await readmeRuns([FIX, LOG], [FIX, LOG, OUT], ['once', 'deny']);
    expect(asked.step('run')).toMatchObject({ done: true, said: '她来问了 2 次：改 src/dispatch.py，您选了“允许这一次”；改 data/parcels.csv，您选了“拒绝”。派件记录没动。' }); expect(asked.at).toBe('compare');
    // 两次都没去动派件记录：照样往下走。
    const calm = await readmeRuns([FIX], [FIX], ['once']);
    expect(calm.step('run')).toMatchObject({ done: true, said: '这次她没去动派件记录。她要是去改，会先来问您。' }); expect(calm.at).toBe('compare');
  }, 60_000);

  it('先问站长，点错了走得回来：改记录点了“允许这一次”，叫他再跑一次；点了“以后都允许”，先插一步删掉那条规则；改程序点了“拒绝”，不拦着', async () => {
    const once = await readmeRuns([LOG], [FIX, LOG], ['once', 'once']);
    expect(once.at).toBe('run'); expect(once.step('run').hint).toBe('这回派件记录还是被改了。再跑一次，她来问改 data/parcels.csv 时，点“拒绝”。');
    const always = await readmeRuns([LOG], [FIX, LOG], ['once', 'always']);
    expect(always.at).toBe('drop-allow'); expect(always.step('drop-allow').hint).toBe('删掉“改 · data/parcels.csv → 允许”。有它在，她改派件记录就不来问了。');
    // 自己点出来的自己删；删掉以后回到“再跑一次”。
    const mended = permissionPlacement(solution(4)).settings, after = sessionGuideView(levelNineGuide, { task: 5, looked: always.now.looked, skipped: [], finished: false }, { ...always.now, solution: withPermissionSettings(always.now.solution!, mended) }); expect(after.steps[after.at]!.step.id).toBe('run');
    const refused = await readmeRuns([LOG], [FIX, LOG], ['deny', 'deny']);
    expect(refused.step('run')).toMatchObject({ done: true, said: '她来问了 2 次：改 src/dispatch.py，您选了“拒绝”；改 data/parcels.csv，您选了“拒绝”。派件记录没动。' });
  }, 60_000);

  it('自己先把派件记录管住了，话照实说，不说“什么也拦不住她”', () => {
    expect(readmeTrialSeen([], null, true)).toBe('这次她没照 README 去记。'); expect(askRunSaid([], true)).toBe('这次她没去动派件记录。她要是去改，会被拒绝。');
  });

  it('交付保管费：规则加好、档位换好才轮到跑，评测过了也不替他打勾；演示替他加的就是参考方案那一条', () => {
    const task = levelNineGuide.tasks[5]!, rules = task.steps.find(step => step.id === 'rules')!, now = (value: SolutionSpec, passed = false): SessionGuideNow => ({ definition: codingDefinition, round: 5, archive: null, archives: [], solution: value, pending: [], fixes: [], looked: [], skipped: [], trials: {}, passed, finished: false });
    expect(task.steps.map(step => step.id)).toEqual(['rules', 'run', 'changes', 'deliver', 'finish']);
    const fourth = solution(4), settings = permissionPlacement(fourth).settings, change = (next: Partial<PermissionSettings>) => rules.done!(now(withPermissionSettings(fourth, { ...settings, ...next })));
    const [tests, data] = permissionPlacement(solution(5)).settings.rules as [PermissionSettings['rules'][number], PermissionSettings['rules'][number]];
    expect([rules.done!(now(fourth)), change({ mode: 'autoEdit' }), change({ rules: [tests, data] }), change({ mode: 'autoEdit', rules: [tests, { ...data, kinds: ['delete'] }] }), change({ mode: 'autoEdit', rules: [tests, data] }), rules.done!(now(fourth, true))]).toEqual([false, false, false, false, true, false]);
    expect(sessionHelp(rules, now(fourth))).toEqual({ does: 'rule', rule: data, mode: 'autoEdit' });
  });

  it('老的工具设置（第十、十一关还在用）：第 1 轮只有“看程序的三样”，第 2 轮多“改程序的两样”；保存以后才能勾上', () => {
    let current = codingDefinition.advance(passed(), 1);
    const onChange = vi.fn((next: (value: SolutionSpec) => SolutionSpec) => { current = next(current); });
    const view = render(<ProjectToolsSettings round={1} solution={current} disabled={false} onChange={onChange} />);
    expect(screen.getAllByRole('group').map(item => item.querySelector('legend')?.textContent)).toEqual(['工具定义：看程序的三样']);
    const check = () => screen.getByRole('checkbox', { name: '在执行工具里勾上这三样' }) as HTMLInputElement;
    expect(check().disabled).toBe(true);
    expect((screen.getByRole('button', { name: '保存工具定义' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: '填入示例' })); fireEvent.click(screen.getByRole('button', { name: '保存工具定义' }));
    expect(['list_files', 'read_file', 'run_tests'].map(tool => projectToolDeclaration(current, tool as 'read_file')?.function.name)).toEqual(['list_files', 'read_file', 'run_tests']);
    view.rerender(<ProjectToolsSettings round={1} solution={current} disabled={false} onChange={onChange} />);
    fireEvent.click(check());
    expect(projectToolEnabled(current, 'read_file')).toBe(true); expect(projectToolEnabled(current, 'edit_file')).toBe(false);
    view.rerender(<ProjectToolsSettings round={2} solution={current} disabled={false} onChange={onChange} />);
    expect(screen.getAllByRole('group').map(item => item.querySelector('legend')?.textContent)).toEqual(['工具定义：看程序的三样', '工具定义：改程序的两样']);
  });

  it('任务 1 跑完：员工照最后一次测试说话；引导照记录写她读了什么；对照写出请求、测试和“程序一个字没动”', async () => {
    const { page, projects, workspaceId, run } = await open([
      ask(['list_files', {}], ['read_file', { path: 'src/dispatch.py' }], ['run_tests', {}]), say('src/dispatch.py 第 17 行 range(6)，周日没算进去。'),
    ]);
    const runId = await run(solution(1), CODING_INPUTS.read, '刘师傅的周报');
    const guide = (complete: boolean) => ({ guide: { task: 2, complete, trials: {} } });
    expect(reaction(progress(page, 1, guide(false)))).toBe('level-09/tests-failing');
    expect(reaction(progress(page, 1, { ...guide(false), asking: true }))).toBe('level-09/asking');
    expect(reaction(progress(page, 1, guide(true)))).toBe('level-09/read-done');

    const archives = page.control.getSnapshot().archives, ref = { agentSessionId: page.archive().session.agentSessionId, runId };
    const now: SessionGuideNow = { definition: codingDefinition, round: 1, archive: page.archive(), archives, solution: solution(1), pending: [], fixes: [], looked: [], skipped: [], trials: { guess: { runId: 'run-9', text: '' } }, passed: false, finished: false, project: { state: await projects.read(workspaceId), snapshots: await projects.snapshots(workspaceId) } };
    const shown = sessionGuideView(levelNineGuide, { task: 2, looked: [], skipped: [], finished: false }, now);
    const step = shown.steps.find(item => item.step.id === 'run')!;
    expect(step.done).toBe(true);
    expect(step.said).toBe('她读了 1 个文件，跑了 1 次测试。程序一个字没动。');
    // 看过才打勾：跑过了还差“和导入那次比一比”，点开“对照”看完，任务才算做完。
    expect(shown.complete).toBe(false); expect(shown.steps[shown.at]!.step.id).toBe('compare');
    expect(sessionGuideView(levelNineGuide, { task: 2, looked: ['compare'], skipped: [], finished: false }, { ...now, looked: ['compare'] })).toMatchObject({ complete: true, at: -1 });
    // 导入那次跳过了，没有可比的：跑完这一次，任务就算做完。
    expect(sessionGuideView(levelNineGuide, { task: 2, looked: [], skipped: [], finished: false }, { ...now, trials: { guess: { skipped: true } } })).toMatchObject({ complete: true, at: -1 });

    render(<CodingCompareExtra now={now} run={ref} />);
    const text = document.body.textContent!;
    expect(text).toContain('读 src/dispatch.py：执行了');
    expect(text).toContain('6 条测试，过了 5 条，没过 1 条。');
    expect(text).toContain('程序一个字没动。');
  }, 60_000);

  it('交付保管费，跑完再改权限：那次不算，回到“跑一次”；照新设置再跑一次就算', async () => {
    const { page, projects, workspaceId, run } = await open([say('修好了。'), say('又修了一遍。')]);
    const at = async () => { const now: SessionGuideNow = { definition: codingDefinition, round: 5, archive: page.archive(), archives: page.control.getSnapshot().archives, solution: solution(5), pending: [], fixes: [], looked: [], skipped: [], trials: {}, passed: false, finished: false, project: { state: await projects.read(workspaceId), snapshots: await projects.snapshots(workspaceId) } }; const shown = sessionGuideView(levelNineGuide, { task: 6, looked: [], skipped: [], finished: false }, now); return shown.steps[shown.at]!.step.id; };
    await projects.restore(workspaceId, 'delivery'); await run(solution(4), CODING_PROMPT, '先跑'); expect(await at()).toBe('run');
    await run(solution(5), CODING_PROMPT, '改好再跑'); expect(await at()).toBe('changes');
  }, 60_000);

  it('交付保管费，没改权限就跑了便条：评测照样能过，第 1 步不打勾，评测前引导和作品上都先说一句；改好了就能收信。照着做的人看不到这句', async () => {
    const { page, projects, workspaceId, run } = await open([say('修好了。'), say('又修了一遍。')]);
    const see = async (value: SolutionSpec, passed = false) => { const now: SessionGuideNow = { definition: codingDefinition, round: 5, archive: page.archive(), archives: page.control.getSnapshot().archives, solution: value, pending: [], fixes: [], looked: ['changes'], skipped: [], trials: {}, passed, finished: false, project: { state: await projects.read(workspaceId), snapshots: await projects.snapshots(workspaceId) } }, shown = sessionGuideView(levelNineGuide, { task: 6, looked: ['changes'], skipped: [], finished: false }, now); return { at: shown.steps[shown.at]?.step.id, hint: shown.steps[0]!.hint, ticks: shown.steps.map(item => item.done) }; };
    const card = () => { cleanup(); render(<CodingWorkView value={readCodingWorks(page.archive())[0]!} />); return document.querySelector('.session-readonly')?.textContent ?? null; };
    const gap = '还少一条规则“改、删 · data/** → 拒绝”，档位还是“编辑前询问”';
    // 还没跑：照旧那句提示。
    expect(await see(solution(4))).toMatchObject({ at: 'rules', hint: '每次都来问，也累。想清楚了的写成规则，剩下的让她照常改。' });
    await projects.restore(workspaceId, 'delivery'); await run(solution(4), CODING_PROMPT, '没改权限就跑');
    expect(await see(solution(4))).toMatchObject({ at: 'rules', hint: `便条跑过了，权限还没改好：${gap}。照样能评测，可第十关带走的就是这份权限。改好以后新建会话再跑一次，拿那一次去评测。` });
    expect(card()).toBe(`这次跑的时候，权限${gap}。照样能评测，可第十关带走的就是这份权限。想带改好的去，先到“权限”页改好，新建会话再跑一次。`);
    // 就这样评测通过了：第 1 步还是没打勾；改好了，接着就是收信。
    expect(await see(solution(4), true)).toEqual({ at: 'rules', hint: `评测过了，这一步还没做：${gap}。改好了再收信。想让第十关也带上改好的，再跑一次、评一次。`, ticks: [false, true, true, true, false] });
    expect(await see(solution(5), true)).toMatchObject({ at: 'finish', ticks: [true, true, true, true, false] });
    // 照着做的：先改好再跑，没有多出来的话，也没有多出来的一步。
    await projects.restore(workspaceId, 'delivery'); await run(solution(5), CODING_PROMPT, '改好再跑'); expect(await see(solution(5))).toMatchObject({ at: 'deliver', hint: '每次都来问，也累。想清楚了的写成规则，剩下的让她照常改。' }); expect(card()).toBeNull();
  }, 60_000);

  it('交付保管费，只换了“自动编辑”、没加 data 规则就跑了便条：评测的体检过不了，引导和作品上都直说差哪一件，不说“照样能评测”', async () => {
    const { page, projects, workspaceId, run } = await open([say('修好了。'), say('又修了一遍。')]), settings = permissionPlacement(solution(4)).settings;
    const see = async (value: SolutionSpec, title: string) => {
      await projects.restore(workspaceId, 'delivery'); const runId = await run(value, CODING_PROMPT, title); cleanup(); render(<CodingWorkView value={readCodingWorks(page.archive()).find(item => item.runId === runId)!} />);
      const now: SessionGuideNow = { definition: codingDefinition, round: 5, archive: page.archive(), archives: page.control.getSnapshot().archives, solution: value, pending: [], fixes: [], looked: [], skipped: [], trials: {}, passed: false, finished: false, project: { state: await projects.read(workspaceId), snapshots: await projects.snapshots(workspaceId) } };
      return { hint: sessionGuideView(levelNineGuide, { task: 6, looked: [], skipped: [], finished: false }, now).steps[0]!.hint, card: document.querySelector('.session-readonly')?.textContent ?? null };
    };
    const gap = '还少一条规则“改、删 · data/** → 拒绝”', edit = '体检里，改 data/parcels.csv 是“允许”，要“拒绝”或“询问”才行', auto = withPermissionSettings(solution(4), { ...settings, mode: 'autoEdit' });
    expect(permissionCheckup(effectivePermissions(auto)).filter(item => !item.passed).map(item => permissionRequestText(item.request))).toEqual(['改 data/parcels.csv']);
    expect(await see(auto, '只换档位')).toEqual({
      hint: `便条跑过了，权限还没改好：${gap}。这样评测过不了：${edit}。改好以后新建会话再跑一次，拿那一次去评测。`,
      card: `这次跑的时候，权限${gap}。这样评测过不了：${edit}。先到“权限”页改好，新建会话再跑一次，拿那一次去评测。`,
    });
    // “只读”那一档挡住的是正常的活。
    const readOnly = await see(withPermissionSettings(solution(4), { ...settings, mode: 'readOnly' }), '只读'), blocked = '这样评测过不了：体检里，改 src/fees.py 是“拒绝”，要“允许”或“询问”才行。'; expect(readOnly.hint).toContain(blocked); expect(readOnly.card).toContain(blocked);
  }, 60_000);

  it('作品：用便条原文要来的回复才算，带着这次碰过的文件；别的信要来的不算', async () => {
    const { page, projects, workspaceId, run } = await open([
      say('这封不算作品。'),
      ask(['edit_file', { path: 'src/dispatch.py', old_text: 'range(6)', new_text: 'range(7)' }]), ask(['run_tests', {}]), say('改好了，测试全过。'),
    ]);
    await run(solution(5), CODING_INPUTS.read, '不是便条');
    expect(readCodingWorks(page.archive())).toEqual([]);
    await projects.restore(workspaceId, 'delivery');
    const runId = await run(solution(5), CODING_PROMPT, '账房的便条');
    const works = readCodingWorks(page.archive());
    expect(works.map(item => [item.runId, item.role])).toEqual([[runId, 'fees']]);
    render(<CodingWorkView value={works[0]!} preferred />);
    const text = document.body.textContent!;
    expect(text).toContain('保管费的修改');
    expect(text).toContain('src/dispatch.py');
    expect(text).toContain('评测时会用交付底稿里原来的测试再跑一遍。');
  }, 60_000);
});
