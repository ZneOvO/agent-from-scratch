// @vitest-environment jsdom
// 第五关的接线页：前四关那张画布，组件自己拿。真的第五关后端，假的模型。细案 session-canvas-spec.md 第二节、第四节。
import 'fake-indexeddb/auto';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { DraftSchema, SESSION_CURRENT_BUDGET, VERSIONS } from '@agent-learning/contracts';
import type { Draft, CanvasModule, JsonObject, SolutionSpec } from '@agent-learning/contracts';
import { advanceSessionSolution, sessionControlLevel, sessionReached, sessionRoundReference } from '../../../packages/levels/src';
import { SessionWorkspace } from '../src/levels/session/SessionWorkspace';
import { levelFivePage } from '../src/levels/session/level-05/page';
import { compileSessionDraft, runnableSolution } from '../src/levels/session/presentation';
import { createBrowserWorkspace } from '../src/WorkspaceApp';
import { foldSession, openSessionCanvas } from '../src/editor/session-canvas';
import { gatherModules } from '../src/editor/modules';
import { levelFourCanvas, passedLevelFour } from '../src/editor/session-canvas/harness/fixture';
import { gate, sessionPage, sessionWire } from '../../../tests/fixtures/level05/page';
import type { SessionPage } from '../../../tests/fixtures/level05/page';
import { COMPONENTS_MET_KEY, INTRODUCED_KINDS } from '../src/levels/guide/component-intros';
import { budgetChoice } from '../src/workspace/output-budget-migration';
import { markStorySeen } from './story-seen';

const closes: (() => Promise<void>)[] = [];
beforeEach(() => {
  markStorySeen(); localStorage.setItem(COMPONENTS_MET_KEY, JSON.stringify(INTRODUCED_KINDS));
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} }); vi.stubGlobal('DOMMatrixReadOnly', class { m22 = 1; });
  HTMLDialogElement.prototype.showModal = function () { this.open = true; }; HTMLDialogElement.prototype.close = function () { this.open = false; };
});
afterEach(async () => { cleanup(); localStorage.clear(); for (const close of closes.splice(0)) await close(); vi.unstubAllGlobals(); });
/** 把页面画出来，是一个窗口。 */
function show(page: SessionPage, draft: Draft) {
  const browser = createBrowserWorkspace({ databaseName: crypto.randomUUID() }); closes.push(async () => { await page.close(); await browser.store.close(); });
  /** 和页面一样检查，只是连接是现成的。 */
  const preflight = vi.fn(async (current: Draft) => { const result = compileSessionDraft(levelFivePage.definition, current); return { result, configuration: result.ok ? await page.configure(runnableSolution(levelFivePage.definition, current), { budgetPolicy: SESSION_CURRENT_BUDGET }) : null }; });
  return render(<SessionWorkspace page={levelFivePage} level={sessionControlLevel} services={{ ...browser, store: page.workspace, sessions: page.backend.sessions }} initialDraft={draft} controller={page.control} onCompletion={vi.fn()} onNavigation={vi.fn()} preflight={preflight} />);
}
/** 打开第几轮的第五关。fields 是草稿里另外记着的；没给 canvas 就带着第四关那张画布。 */
async function open(solution: SolutionSpec, round: number, fields: JsonObject = {}, wire = sessionWire()) {
  const page = await sessionPage({ wire, solution });
  // 两位客人的登记簿都在，不然引导先叫人把它们建回来。最后选中 A。
  await page.control.create('B', 'timetable'); await page.control.create('A', 'mailing');
  const raw = budgetChoice(DraftSchema.parse({ storageVersion: VERSIONS.storage, draftId: 'wiring', levelId: 'session-control', levelVersion: sessionControlLevel.version, solution, revision: 0, baseSnapshotId: null, teachingStateRef: null, updatedAt: new Date().toISOString(), editorState: { view: 'form', selectedNodeId: null, collapsedNodeIds: [], positions: {}, autoHistoryEnabled: false, fieldValues: { sessionRound: round, sessionBudget: 6, budgetPolicy: SESSION_CURRENT_BUDGET, canvasV2: JSON.parse(JSON.stringify(levelFourCanvas())), ...fields } } }), 'w/session-control/wiring');
  const saved = await page.workspace.saveDraft(raw, 0); if (saved.status !== 'saved') throw Error('draft');
  show(page, saved.draft);
  const read = async () => (await (await page.workspace.db).get('drafts', 'wiring'))!, tab = (name: string) => fireEvent.click(screen.getByRole('tab', { name: new RegExp(`^${name}`) }));
  tab('接线'); await waitFor(() => expect(document.querySelector('.session-wiring .canvas-node')).toBeTruthy());
  const ids = () => [...document.querySelectorAll<HTMLElement>('.canvas-node[data-node-id]')].map(node => node.dataset.nodeId!), status = () => document.querySelector('.canvas-notice')!.textContent;
  const add = async (kind: string) => { const before = ids(); await act(async () => { fireEvent.click(document.querySelector(`[data-add="${kind}"]`)!); }); return ids().find(id => !before.includes(id))!; };
  const connect = async (from: string, to: string) => { const [a, out] = from.split('.'), [b, into] = to.split('.'); await act(async () => { fireEvent.click(screen.getByLabelText(`${a} 输出 ${out}`)); }); await act(async () => { fireEvent.click(screen.getByLabelText(`${b} 输入 ${into}`)); }); };
  /** 引导里每一步打勾没有。 */
  const steps = () => [...document.querySelectorAll('.guide-steps > li')].map(item => `${item.getAttribute('data-state')} ${item.querySelector('strong')!.textContent}`);
  return { page, read, tab, ids, status, add, connect, steps };
}
const at = (round: 1 | 2 | 3 | 4 | 5) => sessionRoundReference(passedLevelFour(), round), ran = (...keys: string[]) => ({ trials: Object.fromEntries(keys.map(key => [key, { runId: 'before', text: '' }])) });

it('整页照细案摆：三个标签页在顶栏，画布铺满；老接线页的清单、检查方案、撤销配置都没有；运行设置是弹窗', async () => {
  await open(at(1), 1);
  expect([...document.querySelectorAll('.session-bar-tabs [role=tab]')].map(tab => tab.textContent)).toEqual(['接线', '会话', '作品与评测']); expect(document.querySelector('.session-body.on-canvas')).toBeTruthy(); expect(within(document.querySelector<HTMLElement>('.workbench-heading')!).getByText(/^任务 1/)).toBeTruthy();
  for (const name of ['检查方案', '评测作品', '撤销上次组件配置', '去会话 ']) expect(screen.queryByRole('button', { name })).toBeNull();
  for (const text of ['需要修改', '怎么接线', '这一轮要接的线', '更换已有连接', '正在查看']) expect(document.querySelector('.session-center')!.textContent, text).not.toContain(text);
  expect(screen.getByText('这个任务不用接线。')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: '运行设置' })); const dialog = screen.getByRole('dialog', { name: '运行设置' }); expect(within(dialog).getByText('改了它，两份卷子要重做。')).toBeTruthy();
  expect([...within(dialog).getByLabelText('模型调用次数').querySelectorAll('option')].map(option => option.value)).toEqual(['2', '3', '4', '5', '6', '7', '8']);
});
it('开头要先照旧跑一次的：跑之前组件箱说一声；跑过，新组件才多出来，旧线一根没拆', async () => {
  const { read } = await open(advanceSessionSolution(at(1), 2), 2, { sessionAdvanced: 1, sessionGuide: { task: 2, looked: [], finished: false } });
  expect(screen.getByText('先照现在的样子跑一次。跑完，这里会多出新组件。')).toBeTruthy(); expect(document.querySelector('[data-add]')).toBeNull();
  expect(screen.queryByRole('button', { name: '跳过这一步' })).toBeNull(); fireEvent.click(screen.getByRole('tab', { name: /^会话/ })); fireEvent.change(await screen.findByLabelText('当前任务文本'), { target: { value: '整理一份' } }); await waitFor(() => expect(screen.getByRole<HTMLButtonElement>('button', { name: '开始运行' }).disabled).toBe(false)); await act(async () => { fireEvent.click(screen.getByRole('button', { name: '开始运行' })); });
  await waitFor(() => expect(document.querySelector('.session-status')!.textContent).toContain('运行完成'), { timeout: 8000 }); fireEvent.click(screen.getByRole('tab', { name: /^接线/ }));
  await waitFor(() => expect([...document.querySelectorAll('[data-add]')].map(item => item.getAttribute('data-add')).sort()).toEqual(['round.append', 'session.save']));
  expect((await read()).solution).toEqual(at(1)); expect(screen.queryByText(/先照现在的样子跑一次。跑完/)).toBeNull();
});
it('自己拿、自己接：接出效果就打勾，方案和画布的样子一起存；带来的删不掉；删了自己的能撤销', async () => {
  const { read, add, connect, steps, status, ids } = await open(at(1), 2, { sessionAdvanced: 2, ...ran('save') });
  const mine = await add('session.save'); await connect('got.next', `${mine}.enter`); await connect('call.response', `${mine}.response`); await connect(`${mine}.next`, 'history.repeat'); expect(steps()[1]).toBe('now 资料取回来，先记一笔，再转下一圈');
  await connect('tool.results', `${mine}.results`); expect(steps().slice(1, 3)).toEqual(['done 资料取回来，先记一笔，再转下一圈', 'now 回信寄出去之前，也记一笔']);
  const second = await add('session.save'); await connect('predicate.false', `${second}.enter`); await connect('call.response', `${second}.response`); await connect(`${second}.next`, 'output.enter'); expect(steps()[2]).toBe('done 回信寄出去之前，也记一笔');
  await waitFor(async () => expect(sessionReached((await read()).solution as SolutionSpec)).toBe(2)); expect(Object.keys(((await read()).editorState.fieldValues.sessionCanvas as { positions: object }).positions)).toEqual(expect.arrayContaining([mine, second]));
  await act(async () => { fireEvent.click(document.querySelector('[data-node-id="call"] .canvas-node-delete')!); }); expect(status()).toBe('这是前面几关搭好的，这一关不用删。'); expect(ids()).toContain('call');
  await act(async () => { fireEvent.click(document.querySelector(`[data-node-id="${second}"] .canvas-node-delete`)!); }); expect(ids()).not.toContain(second); expect(steps()[2]).toBe('now 回信寄出去之前，也记一笔');
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: '撤销' })); }); expect(ids()).toContain(second); expect(steps()[2]).toBe('done 回信寄出去之前，也记一笔');
});
it('卡住了：一句话、还空着的口、没拿的；再点才亮，亮的一对接完换下一对；切走再回来，撤销还在', async () => {
  const { add, connect, tab, ids } = await open(at(1), 2, { sessionAdvanced: 2, ...ran('save') });
  const panel = () => document.querySelector('.guide-stuck')!, lit = () => [...document.querySelectorAll('.canvas-port[data-hinted=true] [data-port]')].map(port => port.getAttribute('data-port')).sort();
  expect(panel().textContent).toBe('组件箱里还有没拿的：保存会话。'); expect(lit()).toEqual([]);
  const mine = await add('session.save'); expect(panel().textContent).toContain('还空着的口：保存会话：进入、原始响应、继续'); expect(lit()).toEqual([]);
  fireEvent.click(within(panel() as HTMLElement).getByRole('button', { name: '把该接的口亮出来' })); expect(lit()).toEqual(['got:output:next', `${mine}:input:enter`].sort());
  await connect('got.next', `${mine}.enter`); expect(lit()).toEqual(['call:output:response', `${mine}:input:response`]);
  tab('会话'); expect(document.querySelector('.session-wiring')).toBeNull(); tab('接线'); await waitFor(() => expect(ids()).toContain(mine));
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: '撤销' })); }); await act(async () => { fireEvent.click(screen.getByRole('button', { name: '撤销' })); }); expect(ids()).not.toContain(mine);
});
it('没接完也能点运行：翻到接线页，只标出不对的那张，双击说得清；浮一句话，不当成出错；拿出来没接的不碍事', async () => {
  const wrong = structuredClone(at(2)); wrong.agents[0]!.flow.edges.find(edge => edge.from === 'session-save-tool')!.to = 'history/init'; wrong.agents[0]!.flow.nodes.push({ id: 'session-save-idle', kind: 'session.save', version: '1.0.0', config: {}, inputs: {} });
  const { page, tab, read, connect } = await open(wrong, 2, { sessionAdvanced: 2, ...ran('save') }); expect(document.querySelector('[data-diagnostic=true]')).toBeNull();
  tab('会话'); fireEvent.change(await screen.findByLabelText('当前任务文本'), { target: { value: '整理一份笔记' } });
  const run = screen.getByRole('button', { name: '开始运行' }) as HTMLButtonElement; expect(run.disabled).toBe(false); await act(async () => { fireEvent.click(run); });
  await waitFor(() => expect(document.querySelector('.canvas-node[data-diagnostic=true]')).toBeTruthy()); expect([...document.querySelectorAll<HTMLElement>('.canvas-node[data-diagnostic=true]')].map(node => node.dataset.nodeId)).toEqual(['session-save-tool']);
  expect(document.querySelector('.session-toast')!.textContent).toContain('接线还跑不起来'); expect(document.querySelector('.session-workspace > section.notice')).toBeNull(); expect(page.archive().reports).toEqual([]);
  fireEvent.doubleClick(document.querySelector('.react-flow__node[data-id="session-save-tool"]')!); const dialog = await screen.findByRole('dialog', { name: '保存会话' }); expect(dialog.textContent).toContain('接循环历史的“再次执行”'); expect(dialog.textContent).toContain('什么时候轮到它'); fireEvent.click(within(dialog).getByRole('button', { name: '关闭' }));
  await connect('session-save-tool.next', 'history.repeat'); expect([...document.querySelectorAll<HTMLElement>('.canvas-node[data-diagnostic=true]')].map(node => `${node.dataset.nodeId} ${document.querySelector('.canvas-notice')!.textContent}`)).toEqual([]); await waitFor(async () => expect(sessionReached((await read()).solution as SolutionSpec)).toBe(2));
  tab('会话'); await act(async () => { fireEvent.click(screen.getByRole('button', { name: '开始运行' })); }); await waitFor(() => expect(page.archive().reports).toHaveLength(1), { timeout: 8000 });
  // 跑起来停在会话页。
  expect(screen.getByRole('tab', { name: '会话' }).getAttribute('aria-selected')).toBe('true');
}, 20_000);
it('模块外面的线接错了：点运行停在外面，标在模块卡和那个口上，点“需检查”说清接到哪，不把人带进去；接对了就不标', async () => {
  const canvas = openSessionCanvas(at(5), { fieldValues: { canvasV2: JSON.parse(JSON.stringify(levelFourCanvas())) } }), groups = gatherModules(foldSession(at(5)), []);
  const { page, tab } = await open(at(5), 5, { sessionAdvanced: 5, sessionCanvas: JSON.parse(JSON.stringify({ ...canvas, groups })), ...ran('queue') });
  const join = async (...names: string[]) => { for (const name of names) await act(async () => { fireEvent.click(screen.getByLabelText(name)); }); }, face = () => document.querySelector<HTMLElement>('.canvas-module-card[data-module="answer"]')!, start = async () => { tab('会话'); fireEvent.change(await screen.findByLabelText('当前任务文本'), { target: { value: '整理一份笔记' } }); // 刚接的线存好了，按钮才点得动。
    const run = screen.getByRole('button', { name: '开始运行' }); await waitFor(() => expect(run.hasAttribute('disabled')).toBe(false)); await act(async () => { fireEvent.click(run); }); };
  await join('答复处理 输出 办完', 'call 输入 enter'); await start(); await waitFor(() => expect(face()?.dataset.diagnostic).toBe('true'), { timeout: 8000 });
  expect(document.querySelector('.session-toast')!.textContent).toBe('接线还跑不起来。标着“需检查”的卡，双击看是哪里不对。'); expect(page.archive().reports).toEqual([]);
  expect(document.querySelector('.canvas-module-bar')).toBeNull(); expect([...document.querySelectorAll('.canvas-port[data-fault]')].map(port => port.textContent)).toEqual(['办完']); expect(face().textContent).toContain('“办完”接错了'); expect(document.querySelectorAll('.canvas-node[data-diagnostic=true]')).toHaveLength(1);
  const failing = face().querySelector('.canvas-module-failing')!; expect(failing.getAttribute('aria-label')).toBe('答复处理 需检查，点一下看哪里不对'); fireEvent.click(failing); const dialog = await screen.findByRole('dialog', { name: '答复处理' }); expect(within(dialog).getByRole('alert').textContent).toContain('到外面，把它接到实际输出的“进入”。'); expect(document.querySelector('.canvas-module-bar')).toBeNull(); fireEvent.click(within(dialog).getByRole('button', { name: '关闭' }));
  // 双击进去，原因也看得见：写在左上角，离“回到上一层”不远。
  await enter('answer'); expect(document.querySelector('.canvas-module-bar')).toBeTruthy(); expect(document.querySelector('.canvas-module-fault')!.textContent).toContain('到外面，把它接到实际输出的“进入”。'); await act(async () => { fireEvent.click(document.querySelector('.canvas-module-back')!); });
  await join('答复处理 输出 办完', 'output 输入 enter'); await waitFor(() => expect(face().dataset.diagnostic).toBe('false')); expect(document.querySelector('.canvas-port[data-fault]')).toBeNull(); expect(face().textContent).toContain('双击进去看');
}, 20_000);
it('该在外面的拿在了模块里：“卡住了”先叫他拿到外面，这时候不给“把该接的口亮出来”；拿出来了才给。两张保存会话，说清各在哪', async () => {
  const one = structuredClone(at(2)), flow = one.agents[0]!.flow; flow.nodes = flow.nodes.filter(node => node.id !== 'session-save-answer'); flow.edges = flow.edges.filter(edge => edge.from !== 'session-save-answer').map(edge => edge.to === 'session-save-answer' ? { ...edge, to: 'output' } : edge);
  flow.nodes.push({ id: 'mine', kind: 'session.save', version: '1.0.0', config: {}, inputs: {} });
  const canvas = openSessionCanvas(one, { fieldValues: { canvasV2: JSON.parse(JSON.stringify(levelFourCanvas())) } }), groups = gatherModules(foldSession(one), []).map(group => group.module === 'tools' ? { ...group, nodeIds: [...group.nodeIds, 'mine'] } : group);
  const { steps } = await open(one, 2, { sessionAdvanced: 2, sessionCanvas: JSON.parse(JSON.stringify({ ...canvas, groups })), ...ran('save') }), stuck = () => document.querySelector('.guide-stuck')!, light = () => [...stuck().querySelectorAll('button')].some(item => item.textContent === '把该接的口亮出来');
  expect(steps().find(item => item.startsWith('now'))).toContain('寄出去'); expect(stuck().textContent).toContain('“工具执行”里的保存会话（前面还空着）：先拿到外面，再接进入、原始响应、继续'); expect(light()).toBe(false);
  fireEvent.doubleClick(document.querySelector('.react-flow__node[data-id="module-tools"]')!); await act(async () => { fireEvent.click(document.querySelector('.react-flow__node[data-id="mine"] .canvas-join')!); });
  await waitFor(() => expect(light()).toBe(true)); expect(stuck().textContent).toContain('外面的保存会话：进入、原始响应、继续');
}, 20_000);
it('前面任务要用的卡删了，插一步“接回去”；老接线页留下的草稿、看不懂的画布记录，都打得开', async () => {
  const gone = structuredClone(at(3)), flow = gone.agents[0]!.flow; flow.nodes = flow.nodes.filter(node => node.id !== 'session-save-answer'); flow.edges = flow.edges.filter(edge => edge.from !== 'session-save-answer').map(edge => edge.to === 'session-save-answer' ? { ...edge, to: 'output' } : edge);
  const first = await open(gone, 4, { sessionAdvanced: 4, ...ran('supplement') }); expect(first.steps()[0]).toBe('now 把“保存会话”接回去'); cleanup();
  // 第 2 步做完那几天的草稿：新组件替他放好了，线都没接；画布的样子没有，或者坏了。
  const halfway = structuredClone(at(1)); halfway.agents[0]!.flow.nodes.push(...['session-save-tool', 'session-save-answer'].map(id => ({ id, kind: 'session.save', version: '1.0.0', config: {}, inputs: {} })));
  const old = await open(halfway, 2, { sessionWiring: { version: 1 }, sessionCanvas: { broken: true }, canvasV2: null, ...ran('save') }); expect(old.ids()).toEqual(expect.arrayContaining(['session-save-tool', 'session-save-answer', 'history'])); expect(document.querySelector('.guide-stuck')!.textContent).toContain('保存会话 1');
  await old.connect('got.next', 'session-save-tool.enter'); await waitFor(async () => expect((await old.read()).solution.agents[0]!.flow.edges).toContainEqual({ from: 'got', exit: 'next', to: 'session-save-tool' }));
});
/** 草稿里存着的画布的样子：收着哪几个模块，进去看过没有，哪几根线只接了一头。 */
const kept = (draft: Draft) => ((draft.editorState.fieldValues.sessionCanvas as { groups?: CanvasModule[] } | undefined)?.groups ?? []).map(group => `${group.name} ${group.opened ? '看过' : '没看过'}${group.segments?.map(half => ` ${half.from.nodeId}.${half.from.port} → ${half.to.nodeId}.${half.to.port}`).join('') ?? ''}`);
/** 双击模块卡，进到里面。 */
const enter = (module: string, page: ParentNode = document) => act(async () => { fireEvent.doubleClick(page.querySelector(`.react-flow__node[data-id="module-${module}"]`)!); });
it('运行中进模块、出来、整理都不写草稿；跑完补存一次，存的是最后的样子', async () => {
  const hold = gate(), { page, read, tab } = await open(at(2), 2, { sessionAdvanced: 2, ...ran('save') }, sessionWire({ beforeModel: () => hold.wait }));
  tab('会话'); fireEvent.change(await screen.findByLabelText('当前任务文本'), { target: { value: '整理一份笔记' } }); await act(async () => { fireEvent.click(screen.getByRole('button', { name: '开始运行' })); });
  await waitFor(() => expect(page.control.getSnapshot()).toMatchObject({ canEdit: false, run: { status: 'running' } }));
  const before = await read(), writes = vi.spyOn(page.workspace, 'saveDraft'); tab('接线');
  const press = async (name: string) => { const button = await screen.findByText(name, { selector: 'button, button *' }); await act(async () => { fireEvent.click(button); }); };
  await waitFor(() => expect(document.querySelector('.canvas-module-card')).toBeTruthy()); await enter('context'); await press('回到上一层'); await press('整理'); window.dispatchEvent(new Event('beforeunload'));
  // 比停手再存的 0.4 秒长。
  await act(() => new Promise(resolve => setTimeout(resolve, 600))); expect(writes).not.toHaveBeenCalled(); expect(await read()).toEqual(before);
  await act(async () => { hold.release(); await page.settle(); }); await waitFor(async () => expect(kept(await read())).toEqual(['上下文组装 看过']));
  await act(() => new Promise(resolve => setTimeout(resolve, 600))); expect(writes).toHaveBeenCalledTimes(1); expect((await read()).solution).toEqual(before.solution); expect(screen.queryByRole('alert')).toBeNull();
}, 20_000);
it('两个窗口开着同一份：那边接了半截线，这边的旧画布盖不过去，会说没保存上', async () => {
  const canvas = openSessionCanvas(at(2), { fieldValues: { canvasV2: JSON.parse(JSON.stringify(levelFourCanvas())) } }), tools = { id: 'module-tools', name: '工具执行', module: 'tools' as const, collapsed: true, nodeIds: ['tool', 'got'] };
  const first = await open(at(2), 2, { sessionAdvanced: 2, sessionCanvas: JSON.parse(JSON.stringify({ ...canvas, groups: [...canvas.groups ?? [], tools] })), ...ran('save') }), here = within(document.body.firstElementChild as HTMLElement);
  const other = await sessionPage({ wire: sessionWire(), browser: first.page.browser, solution: first.page.solution }), there = within(show(other, await first.read()).container);
  fireEvent.click(there.getByRole('tab', { name: /^接线/ })); await there.findByLabelText('工具执行 输入 原始响应');
  await act(async () => { fireEvent.click(there.getByLabelText('call 输出 response')); }); await act(async () => { fireEvent.click(there.getByLabelText('工具执行 输入 原始响应')); });
  const half = ['上下文组装 没看过', '工具执行 没看过 call.response → module-tools.response']; await waitFor(async () => expect(kept(await first.read())).toEqual(half));
  const theirs = await first.read(); await enter('context', document.body.firstElementChild!);
  await here.findByText('方案没保存上。', { selector: '[role=alert]' }); expect(await first.read()).toEqual(theirs);
  // 这边没存上的那份也留着，没有丢。
  expect((await first.page.workspace.listConflicts()).map(item => kept(item.local))).toEqual([['上下文组装 看过', '工具执行 没看过']]);
}, 20_000);
