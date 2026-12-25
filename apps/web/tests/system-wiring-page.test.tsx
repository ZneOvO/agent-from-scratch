// @vitest-environment jsdom
// 第七到第十关的接线页：清单、长期记忆、权限策略自己拿、自己接，前两样在“上下文组装”里，后一样在“工具执行”里；工具在双击“工具定义”里加；双击清单、长期记忆去各自的页。
// 每条都从上一个任务点“下一个任务”进来，和学习者一样：直接写死“组件给到第几个任务”，页面算错了也看不出来。
import 'fake-indexeddb/auto';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { DraftSchema, SESSION_CURRENT_BUDGET, skillSnapshot, VERSIONS } from '@agent-learning/contracts';
import type { Draft, SolutionSpec } from '@agent-learning/contracts';
import { codingReference, contextReference, EXAMPLE_SKILLS, getSessionLevel, guardSteps, MEMORY_PROMPT, memoryReference, memoryToolReady, projectToolEnabled, readSkillDeclaration, readSkillReady, sessionRoundReference, SKILLS_INPUTS, skillsReference, systemSteps } from '../../../packages/levels/src';
import { delegateToolEnabled } from '../../../packages/levels/src/roster-settings';
import { advanceSubagentsSolution, subagentsReference } from '../../../packages/levels/src/subagents-level';
import { withPermissionToolUse } from '../../../packages/levels/src/coding-level';
import { sessionGuidedLevel } from '../src/levels/session/levels';
import { SessionWorkspace } from '../src/levels/session/SessionWorkspace';
import { getSessionPage } from '../src/levels/session/pages';
import { compileSessionDraft, runnableSolution } from '../src/levels/session/presentation';
import { createBrowserWorkspace } from '../src/WorkspaceApp';
import { gatherModules } from '../src/editor/modules';
import { foldSession } from '../src/editor/session-canvas/fold';
import { levelFourCanvas, passedLevelFour } from '../src/editor/session-canvas/harness/fixture';
import { emptyCanvas } from '../src/editor/sharedcanvas';
import { sessionMemory, sessionPage, sessionWire } from '../../../tests/fixtures/level05/page';
import { COMPONENTS_MET_KEY, INTRODUCED_KINDS } from '../src/levels/guide/component-intros';
import { ComponentIntroPage, teachingIntroPorts } from '../src/levels/guide/ComponentIntro';
import { budgetChoice } from '../src/workspace/output-budget-migration';
import { ProjectStore } from '../src/workspace/project-store';
import { DISPATCH_DRAFTS } from '../../../packages/levels/src/dispatch-program';
import { markStorySeen } from './story-seen';

const closes: (() => Promise<void>)[] = [];
beforeEach(() => {
  markStorySeen(); localStorage.setItem(COMPONENTS_MET_KEY, JSON.stringify(INTRODUCED_KINDS));
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} }); vi.stubGlobal('DOMMatrixReadOnly', class { m22 = 1; });
  HTMLDialogElement.prototype.showModal = function () { this.open = true; }; HTMLDialogElement.prototype.close = function () { this.open = false; };
});
afterEach(async () => { cleanup(); localStorage.clear(); for (const close of closes.splice(0)) await close(); vi.unstubAllGlobals(); });
const six = () => contextReference(sessionRoundReference(passedLevelFour(), 5), 5), seven = () => skillsReference(six(), 3), eight = () => memoryReference(seven(), 4);
/** 打开第七到第十关，从上一个任务点“下一个任务”进到第几个任务（从 1 数，导入也算），停在接线页。solution 是上一个任务做完时的方案。 */
async function open(levelId: 'skills-resources' | 'long-term-memory' | 'coding-permissions' | 'subagents', solution: SolutionSpec, task: number, prepare?: (projects: ProjectStore, workspaceId: string) => Promise<unknown>) {
  const definition = getSessionPage(levelId)!, level = getSessionLevel(levelId)!.level, tasks = sessionGuidedLevel(levelId)!.tasks, before = tasks.slice(0, task - 1);
  const page = await sessionPage({ wire: sessionWire(), levelId, solution, skills: async () => skillSnapshot(EXAMPLE_SKILLS.map(item => item.skill)), memory: sessionMemory() }), browser = createBrowserWorkspace({ databaseName: crypto.randomUUID() }); closes.push(async () => { await page.close(); await browser.store.close(); });
  await page.control.create('糖糖', definition.definition.topics[0]!.id);
  const raw = budgetChoice(DraftSchema.parse({ storageVersion: VERSIONS.storage, draftId: 'wiring', levelId, levelVersion: level.version, solution, revision: 0, baseSnapshotId: null, teachingStateRef: null, updatedAt: new Date().toISOString(), editorState: { view: 'form', selectedNodeId: null, collapsedNodeIds: [], positions: {}, autoHistoryEnabled: false, fieldValues: { sessionRound: before.at(-1)?.round ?? 1, sessionAdvanced: before.findLast(item => item.opens.length)?.round ?? 0, sessionBudget: definition.definition.modelCalls.default, budgetPolicy: SESSION_CURRENT_BUDGET, canvasV2: JSON.parse(JSON.stringify(levelFourCanvas())), sessionCanvas: JSON.parse(JSON.stringify({ ...emptyCanvas().editorState, groups: gatherModules(foldSession(solution), []) })), sessionGuide: task > 1 ? { task: task - 1, looked: [], skipped: [], did: true, finished: false } : { task: 1, looked: [], skipped: [], finished: false } } } }), `w/${levelId}/wiring`);
  const saved = await page.workspace.saveDraft(raw, 0); if (saved.status !== 'saved') throw Error('draft');
  const projectStore = new ProjectStore(crypto.randomUUID()); await prepare?.(projectStore, page.control.getSnapshot().workspaceId);
  const preflight = vi.fn(async (current: Draft) => { const result = compileSessionDraft(definition.definition, current); return { result, configuration: result.ok ? await page.configure(runnableSolution(definition.definition, current), { budgetPolicy: SESSION_CURRENT_BUDGET }) : null }; });
  render(<SessionWorkspace page={definition} level={level} services={{ ...browser, store: page.workspace, sessions: page.backend.sessions, projectStore }} initialDraft={saved.draft} controller={page.control} onCompletion={vi.fn()} onNavigation={vi.fn()} preflight={preflight} />);
  if (task > 1) { const next = await screen.findByRole('button', { name: `下一个任务：${tasks[task - 1]!.title}` }); await waitFor(() => expect((next as HTMLButtonElement).disabled).toBe(false)); fireEvent.click(next); }
  if (task > 1 && tasks[task - 1]!.steps[0]!.trial) { const skip = await screen.findByRole('button', { name: '跳过这一步' }); await waitFor(() => expect((skip as HTMLButtonElement).disabled).toBe(false)); fireEvent.click(skip); }
  fireEvent.click(screen.getByRole('tab', { name: /^接线/ })); await waitFor(() => expect(document.querySelector('.session-wiring .canvas-node')).toBeTruthy());
  const now = async () => (await (await page.workspace.db).get('drafts', 'wiring'))!.solution as SolutionSpec, ids = () => [...document.querySelectorAll<HTMLElement>('.canvas-node[data-node-id]')].map(node => node.dataset.nodeId!);
  const add = async (kind: string) => { const before = ids(); await act(async () => { fireEvent.click(document.querySelector(`[data-add="${kind}"]`)!); }); return ids().find(id => !before.includes(id))!; };
  const connect = async (from: string, to: string) => { const [a, out] = from.split('.'), [b, into] = to.split('.'); await act(async () => { fireEvent.click(screen.getByLabelText(`${a} 输出 ${out}`)); }); await act(async () => { fireEvent.click(screen.getByLabelText(`${b} 输入 ${into}`)); }); };
  const inspect = async (id: string) => { await act(async () => { fireEvent.doubleClick(document.querySelector(`.canvas-node[data-node-id="${id}"] .canvas-card`) ?? document.querySelector(`.canvas-node[data-node-id="${id}"]`)!); }); };
  const tools = async () => { await inspect((await now()).agents[0]!.flow.nodes.find(node => node.kind === 'tools.define')!.id); return within(screen.getByRole('dialog', { name: '工具定义' })); };
  const steps = () => [...document.querySelectorAll('.guide-steps > li')].map(item => `${item.getAttribute('data-state')} ${item.querySelector('strong')!.textContent}`);
  /** 双击模块卡，进到里面；不写是回到上一层。 */
  const enter = async (module?: string) => { await act(async () => { if (module) fireEvent.doubleClick(document.querySelector(`.react-flow__node[data-id="module-${module}"]`)!); else fireEvent.click(screen.getByRole('button', { name: '回到上一层' })); }); };
  return { now, ids, add, connect, inspect, tools, steps, enter };
}

it('第七关任务 1：进到“上下文组装”里拿一张清单，接在系统提示和消息组装中间，步骤打勾；回到上一层，它收在模块里', async () => {
  const { now, ids, add, connect, steps, enter } = await open('skills-resources', six(), 2);
  await waitFor(() => expect(document.querySelector('[data-add]')).toBeTruthy()); expect([...document.querySelectorAll('[data-add]')].map(item => item.getAttribute('data-add'))).toEqual(['skills.list']);
  await enter('context'); const mine = await add('skills.list');
  await connect('system.text', `${mine}.system`); await connect(`${mine}.system`, 'compose.system');
  await waitFor(async () => expect(systemSteps((await now()).agents[0]!.flow).list).toBe(true)); expect(steps()).toContain('done 把目录递给她，和系统提示放在一起');
  await enter(); expect(ids()).not.toContain(mine); expect(document.querySelector('.canvas-module-card[data-module=context] .canvas-folder-title')!.textContent).toBe('上下文组装6 样'); expect(document.querySelector('.canvas-join')).toBeNull();
});
it('第七关任务 2：双击“工具定义”自己写 read_skill，写好就加进来，步骤打勾；双击“Skill 清单”去 Skill 页', async () => {
  const { now, inspect, tools, steps, enter } = await open('skills-resources', skillsReference(six(), 1), 3);
  const dialog = await tools(); expect(dialog.getByText(/可以照着写/)).toBeTruthy();
  fireEvent.change(dialog.getByRole('textbox', { name: '名称' }), { target: { value: 'read_skill' } }); fireEvent.change(dialog.getByRole('textbox', { name: '用途' }), { target: { value: '读一份 Skill 的正文' } });
  await act(async () => { fireEvent.click(dialog.getByRole('button', { name: '加进来' })); });
  await waitFor(async () => expect(readSkillReady(await now())).toBe(true)); expect(readSkillDeclaration(await now())!.function.description).toBe('读一份 Skill 的正文'); expect(steps().find(text => text.includes('read_skill'))).toMatch(/^done/);
  fireEvent.click(dialog.getByRole('button', { name: /关闭/ })); expect(screen.queryByRole('dialog', { name: /工具定义|Skill 清单/ })).toBeNull();
  await enter('context'); await inspect((await now()).agents[0]!.flow.nodes.find(node => node.kind === 'skills.list')!.id); expect(screen.queryByRole('dialog', { name: /工具定义|Skill 清单/ })).toBeNull(); expect(screen.getByRole('tab', { name: /^Skill/ }).getAttribute('aria-selected')).toBe('true');
});
it('第八关：任务 2 点一下加进 remember；任务 3 才拿得到“长期记忆”，插在清单后面；双击“长期记忆”去记忆页', async () => {
  const two = await open('long-term-memory', seven(), 2); expect(document.querySelector('[data-add]')).toBeNull(); const offered = await two.tools();
  await act(async () => { fireEvent.click(offered.getByRole('button', { name: '加进来' })); });
  await waitFor(async () => expect(memoryToolReady(await two.now(), 'remember')).toBe(true)); cleanup();
  const { now, add, connect, inspect, enter } = await open('long-term-memory', memoryReference(seven(), 2), 3), list = (await now()).agents[0]!.flow.nodes.find(node => node.kind === 'skills.list')!.id;
  await waitFor(() => expect([...document.querySelectorAll('[data-add]')].map(item => item.getAttribute('data-add'))).toEqual(['memory.notes']));
  await enter('context'); const mine = await add('memory.notes'); await connect(`${list}.system`, `${mine}.system`); await connect(`${mine}.system`, 'compose.system');
  await waitFor(async () => expect(systemSteps((await now()).agents[0]!.flow)).toEqual({ list: true, notes: true }));
  await inspect(mine); expect(screen.getByRole('tab', { name: /^记忆/ }).getAttribute('aria-selected')).toBe('true');
});
it('第八关任务 4、第九关任务 1 和 2、第十关任务 1：没有新组件的任务，“工具定义”里照样加得进来', async () => {
  const change = await open('long-term-memory', memoryReference(seven(), 3), 4), notes = await change.tools(); await act(async () => { fireEvent.click(notes.getByRole('button', { name: '都加进来' })); });
  await waitFor(async () => { const now = await change.now(); expect([memoryToolReady(now, 'revise'), memoryToolReady(now, 'forget')]).toEqual([true, true]); }); cleanup();
  const nine = withPermissionToolUse(eight());
  for (const [task, from, tool] of [[2, nine, 'read_file'], [3, codingReference(nine, 1), 'edit_file']] as const) {
    const page = await open('coding-permissions', from, task), dialog = await page.tools(); await act(async () => { fireEvent.click(dialog.getByRole('button', { name: '都加进来' })); });
    await waitFor(async () => expect(projectToolEnabled(await page.now(), tool)).toBe(true)); cleanup();
  }
  const ten = await open('subagents', advanceSubagentsSolution(codingReference(nine, 5), 1), 2), delegate = await ten.tools(); await act(async () => { fireEvent.click(delegate.getByRole('button', { name: '加进来' })); });
  await waitFor(async () => expect(delegateToolEnabled(await ten.now())).toBe(true));
}, 60_000);
it('第九关任务 3：从组件箱拿“权限策略”，接到 Tool Use 的“权限”，步骤打勾；双击去权限页。第十关带过去的那张也叫“权限策略”，那根线不能动', async () => {
  const two = codingReference(withPermissionToolUse(eight()), 2), { now, add, connect, inspect, steps, enter } = await open('coding-permissions', two, 4);
  await waitFor(() => expect([...document.querySelectorAll('[data-add]')].map(item => item.getAttribute('data-add'))).toEqual(['tools.permissions']));
  await enter('tools'); const mine = await add('tools.permissions'), title = () => document.querySelector(`.canvas-node[data-node-id="${mine}"]`)!.textContent; expect(title()).toContain('权限策略'); expect(title()).not.toContain('tools.permissions');
  expect(screen.getByLabelText(`${mine} 输出 permissions`)).toBeTruthy(); await connect(`${mine}.permissions`, 'tool.permissions');
  await waitFor(async () => expect(guardSteps((await now()).agents[0]!.flow).guard).toBe(true)); expect(steps()).toContain('done 让她的每个请求，动手前先查一遍权限');
  await inspect(mine); expect(screen.getByRole('tab', { name: /^权限/ }).getAttribute('aria-selected')).toBe('true'); const done = codingReference(await now(), 5); cleanup();
  const ten = await open('subagents', advanceSubagentsSolution(done, 1), 2); await ten.enter('tools'); expect(document.querySelector(`.canvas-node[data-node-id="${mine}"]`)!.textContent).toContain('权限策略'); expect(document.querySelector('[data-add]')).toBeNull(); expect(guardSteps((await ten.now()).agents[0]!.flow).guard).toBe(true);
}, 30_000);
it('Tool Use 的“权限”第九关才露出来：组件介绍也是，前几关不提', () => {
  const into = (level: number) => teachingIntroPorts('tools.execute', level).inputs.map(port => port.name); expect([into(3), into(5), into(8)]).toEqual([['toolRequests'], ['toolRequests'], ['toolRequests']]); expect(into(9)).toEqual(['toolRequests', 'permissions']);
  render(<ComponentIntroPage kind="tools.permissions" ports={teachingIntroPorts('tools.permissions', 9)} />); expect(document.body.textContent).toContain('给什么权限：规则和档位'); cleanup();
  render(<ComponentIntroPage kind="tools.execute" ports={teachingIntroPorts('tools.execute', 8)} />); expect(document.body.textContent).not.toContain('权限');
});
it('“示例文字”填这一步认的那封：第七关导入是糖糖那封；第八关自己在记忆页改过主意，任务 5 是李阿姨那封', async () => {
  const sample = async () => { fireEvent.click(screen.getByRole('tab', { name: /^会话/ })); fireEvent.click(await screen.findByRole('button', { name: '示例文字：当前任务' })); return (screen.getByRole('textbox', { name: '当前任务文本' }) as HTMLTextAreaElement).value; };
  await open('skills-resources', six(), 1); expect(await sample()).toBe(SKILLS_INPUTS.notice); cleanup();
  await open('long-term-memory', memoryReference(seven(), 4), 5); expect(await sample()).toBe(MEMORY_PROMPT);
}, 30_000);
it('第九关任务 4：先跑的那次她把派件记录删了，预演的下拉框里照样选得到它，帮手页也一样', async () => {
  const { 'data/parcels.csv': _gone, ...left } = DISPATCH_DRAFTS['draft-2'], options = (name: string) => [...(screen.getByLabelText(name) as HTMLSelectElement).options].map(item => item.value);
  await open('coding-permissions', codingReference(withPermissionToolUse(eight()), 3), 5, (projects, workspaceId) => projects.load(workspaceId, left));
  fireEvent.click(screen.getByRole('tab', { name: /^权限/ })); expect(options('文件')).toEqual(expect.arrayContaining(['data/parcels.csv', 'src/dispatch.py', '../公告栏/周报.txt'])); expect(new Set(options('文件')).size).toBe(options('文件').length); cleanup();
  await open('subagents', subagentsReference(codingReference(withPermissionToolUse(eight()), 5), 3), 5, (projects, workspaceId) => projects.load(workspaceId, left)); fireEvent.click(screen.getByRole('tab', { name: /^帮手/ })); expect(options('预演哪个文件')).toContain('data/parcels.csv');
}, 30_000);
