// @vitest-environment jsdom
// 第九关的页面：登记、加项目工具的那一块、步骤怎么走、员工反应、引导照记录写的话、对照多出来的三块、作品。
// 状态来自真的本地后端和真的项目存储，只有模型是假线路，测试沙箱换成按文件内容答的假沙箱。
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { skillSnapshot } from '@agent-learning/contracts';
import type { ProjectFiles, ProjectState, ProjectTool, SandboxTestResult, SolutionSpec } from '@agent-learning/contracts';
import { CODING_INPUTS, CODING_PROMPT, codingDefinition, codingReference, projectToolDeclaration, projectToolEnabled } from '../../../packages/levels/src/coding-level';
import { contextReference } from '../../../packages/levels/src/context-management';
import { DISPATCH_DRAFTS } from '../../../packages/levels/src/dispatch-program';
import { EXAMPLE_SKILLS } from '../../../packages/levels/src/example-skills';
import { memoryReference } from '../../../packages/levels/src/memory-level';
import { skillsReference } from '../../../packages/levels/src/skills-level';
import { PermissionPrompts } from '../src/local-backend/permission-prompt';
import { createSessionProject } from '../src/local-backend/session-project';
import { ProjectStore } from '../src/workspace/project-store';
import { sessionBrowser, sessionMemory, sessionPage, sessionSolution, sessionWire } from '../../../tests/fixtures/level05/page';
import type { SessionPage, WireStep } from '../../../tests/fixtures/level05/page';
import { CodingCompareExtra, CodingWorkView, ProjectToolsSettings, readCodingWorks } from '../src/levels/session/level-09/CodingLesson';
import { reaction } from '../src/levels/session/level-09/progress';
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
async function open(steps: WireStep[]) {
  const browser = sessionBrowser(), projects = new ProjectStore(`project-${crypto.randomUUID()}`);
  const page = await sessionPage({ wire: sessionWire({ steps }), browser, levelId: 'coding-permissions', solution: solution(5), skills: async () => skillSnapshot(EXAMPLE_SKILLS.map(item => item.skill)), memory: sessionMemory(), project: createSessionProject(projects, browser.workspaceId, fakeTests), permissions: new PermissionPrompts() }); pages.push(page);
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
    expect(levelNinePage.canvas!.tools!.map(offer => [offer.how, offer.from, offer.tools.map(tool => tool.name)])).toEqual([['add', 1, ['list_files', 'read_file', 'run_tests']], ['add', 2, ['edit_file', 'delete_file']]]);
  });

  it('双击“工具定义”加项目工具：一组点一下都加进来，执行工具同时认得；能去掉', () => {
    let current = codingDefinition.advance(passed(), 1); const change = vi.fn((next: (value: SolutionSpec) => SolutionSpec) => { current = next(current); });
    const offers = levelNinePage.canvas!.tools!, view = render(<ToolOffers offers={offers} solution={current} change={change} />), region = (at: number) => within(screen.getByRole('region', { name: offers[at]!.title }));
    const ready = (tool: ProjectTool) => !!projectToolDeclaration(current, tool) && projectToolEnabled(current, tool);
    fireEvent.click(region(0).getByRole('button', { name: '都加进来' })); expect(['list_files', 'read_file', 'run_tests', 'edit_file', 'delete_file'].map(tool => ready(tool as ProjectTool))).toEqual([true, true, true, false, false]);
    view.rerender(<ToolOffers offers={offers} solution={current} change={change} />);
    fireEvent.click(region(1).getByRole('button', { name: '都加进来' })); expect(ready('edit_file') && ready('delete_file')).toBe(true);
    view.rerender(<ToolOffers offers={offers} solution={current} change={change} />);
    fireEvent.click(region(1).getByRole('button', { name: '去掉' })); expect([ready('read_file'), ready('edit_file'), ready('delete_file')]).toEqual([true, false, false]);
  });

  it('引导一共 24 步：2、3、4、6、5、4；要先跑一次的两个任务，跑就是第 1 步，“恢复底稿”不单独占一步', () => {
    expect(levelNineGuide.tasks.map(task => task.steps.length)).toEqual([2, 3, 4, 6, 5, 4]);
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
      for (const trial of [{ runId: 'run-1', text: '' }, { skipped: true as const }]) expect([at(gone, { [key]: trial }), at(clean, { [key]: trial })]).toEqual(['changes', 'changes']);
    }
  });

  it('加规则、预演合成一步：规则加好、两件都试过才打勾；换档位那步也一样；演示先替他加，再替他试', () => {
    for (const [task, id, ready] of [[4, 'rule', 3], [5, 'mode', 4]] as const) {
      const step = levelNineGuide.tasks[task - 1]!.steps.find(item => item.id === id)!, before = codingDefinition.advance(solution(ready - 1), ready);
      const now = (value: SolutionSpec, tried: readonly string[]): SessionGuideNow => ({ definition: codingDefinition, round: ready, archive: null, archives: [], solution: value, pending: [], fixes: [], looked: [], skipped: [], tried, trials: {}, passed: false, finished: false });
      const done = (value: SolutionSpec, tried: readonly string[]) => sessionGuideView(levelNineGuide, { task, looked: [], skipped: [], finished: false }, now(value, tried)).steps.find(item => item.step.id === id)!.done;
      expect([done(before, step.tries!), done(solution(ready), step.tries!.slice(1)), done(solution(ready), step.tries!)], id).toEqual([false, false, true]);
      expect(sessionHelp(step, now(before, []))).toEqual({ does: id }); expect(sessionHelp(step, now(solution(ready), []))).toEqual({ does: 'look', sight: 'preview' });
    }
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
    const now: SessionGuideNow = { definition: codingDefinition, round: 1, archive: page.archive(), archives, solution: solution(1), pending: [], fixes: [], looked: [], skipped: [], trials: { guess: { skipped: true } }, passed: false, finished: false, project: { state: await projects.read(workspaceId), snapshots: await projects.snapshots(workspaceId) } };
    const shown = sessionGuideView(levelNineGuide, { task: 2, looked: [], skipped: [], finished: false }, now);
    const step = shown.steps.find(item => item.step.id === 'run')!;
    expect(step.done).toBe(true);
    expect(step.said).toBe('她这次读了 1 个文件：src/dispatch.py；跑了 1 次测试，最后一次 6 条测试，过了 5 条，没过 1 条。程序一个字没动：这三样只能看。');
    // 看过才打勾：跑过了还差“和导入那次比一比”，点开“对照”看完，任务才算做完。
    expect(shown.complete).toBe(false); expect(shown.steps[shown.at]!.step.id).toBe('compare');
    expect(sessionGuideView(levelNineGuide, { task: 2, looked: ['compare'], skipped: [], finished: false }, { ...now, looked: ['compare'] })).toMatchObject({ complete: true, at: -1 });

    render(<CodingCompareExtra now={now} run={ref} />);
    const text = document.body.textContent!;
    expect(text).toContain('读 src/dispatch.py：执行了');
    expect(text).toContain('6 条测试，过了 5 条，没过 1 条。');
    expect(text).toContain('程序一个字没动。');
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
