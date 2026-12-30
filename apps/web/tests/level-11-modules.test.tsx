// @vitest-environment jsdom
// 第十一关换上新画布（docs/plans/learner-experience/level-11-canvas-spec.md 第一节）：从第十关的完成页不刷新进来，外面十一样，四个模块都收着，位置照第十关；
// 接错了一根，引导叫他接回去，彩排不开始、标红说得清，替做接得回去；“写死检查”在工具条最右边，点开就查，关上打勾；去掉的工具、帮手卡也加得回来。
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, expect, it, vi } from 'vitest';
import type { CanvasEditorState } from '@agent-learning/contracts';
import { bringIntoView } from '../src/ui/Coach';
import { press } from './demo-walk';
import { fakeYearEndTests } from './fake-sandbox';
import { all, announce, back, bar, card, enter, find, open, page, refresh, shown, step, wire } from './modules-walk';
import { passInto, savedDraft, wiring } from './level-onward';

vi.mock('../src/local-backend/sandbox-client', () => ({
  currentSandboxOrigin: () => 'http://127.0.0.1:5174',
  createSandboxClient: (origin: string) => ({ origin, ready: async () => {}, runTests: fakeYearEndTests, probe: async () => [], dispose: () => {} }),
}));

// 每条从一个空的浏览器开始：savedDraft 照关找草稿，不能翻到前一条留下的。
beforeEach(() => { vi.stubGlobal('indexedDB', new IDBFactory()); });

vi.mock('../src/ui/Coach', async original => ({ ...await original<typeof import('../src/ui/Coach')>(), bringIntoView: vi.fn() }));
const scrolled = () => vi.mocked(bringIntoView).mock.calls.map(([target]) => (target as HTMLElement).dataset.look);

const tab = (name: RegExp) => screen.getByRole('tab', { name }), dialog = () => document.querySelector<HTMLElement>('dialog.session-dialog[open]');
const now = () => find('.guide-steps > li[data-state="now"]')?.textContent ?? '';
const canvas = (levelId: string) => savedDraft(levelId).then(draft => draft.editorState.fieldValues.sessionCanvas as unknown as CanvasEditorState);
/** 刚打开时先把草稿理一遍，存完了再动手。 */
const free = () => waitFor(() => expect(within(page()).getAllByRole('button', { name: '帮我做这一步' })[0]!.hasAttribute('disabled')).toBe(false));
/** 直接打开第十一关的演示，开场点掉。 */
const begin = async () => { open('integrated'); await screen.findByRole('region', { name: '第十一关工作区' }, { timeout: 60_000 }); fireEvent.click(within(await screen.findByRole('dialog', { name: /驿站周年庆/ })).getByRole('button', { name: '跳过' })); await waitFor(() => expect(announce()).not.toBe(''), { timeout: 30_000 }); await free(); };
/** 换成做到第几个任务的进度，再刷新。 */
async function jump(task: number, round: number, looked: readonly string[]) {
  await waitFor(async () => expect(await savedDraft('integrated')).toBeTruthy());
  await savedDraft('integrated', draft => { Object.assign(draft.editorState.fieldValues, { sessionRound: round, sessionAdvanced: round, sessionGuide: { task, looked: [...looked], finished: false } }); });
  await refresh(); await screen.findByRole('region', { name: '第十一关工作区' }, { timeout: 60_000 }); await waitFor(() => expect(announce()).not.toBe(''), { timeout: 30_000 });
}

it('从第十关进来：外面十一样，四个模块都收着，里面几样都在，没有只接了一头的；位置照第十关；组件箱里写不用接线', async () => {
  let before: CanvasEditorState | undefined;
  open('subagents', { firstDelayMs: 150, chunkDelayMs: 0, chunkCharacters: 100_000 }); await waitFor(() => expect(announce()).not.toBe(''), { timeout: 60_000 });
  await passInto('第十一关', async () => { await wiring(); for (let times = 0; times < 5; times++) fireEvent.keyDown(card('call'), { key: 'ArrowDown' }); before = await waitFor(async () => { const saved = await canvas('subagents'); expect(`translate(${saved.positions.call?.x}px,${saved.positions.call?.y}px)`).toBe(card('call').style.transform); return saved; }); });
  await wiring(); expect(find('[data-add]')).toBeNull(); expect(find('.canvas-shelf')?.textContent ?? page().textContent).toContain('这个任务不用接线。'); expect(all('.react-flow__node')).toHaveLength(11);
  const after = await canvas('integrated'); for (const [id, at] of Object.entries(before!.positions)) expect(after.positions[id], id).toEqual(at);
  const inside = { context: 7, tools: 6, answer: 4, compaction: 4 };
  for (const [module, count] of Object.entries(inside)) { enter(module); expect(bar()).toContain('第十一关›'); expect(bar()).not.toMatch(/还没接|没用上/); expect(shown().filter(id => !id.startsWith('module-'))).toHaveLength(count); back(); expect(all('.react-flow__node')).toHaveLength(11); }
}, 400_000);

it('接错一根：引导叫他接回去，“卡住了”说得清；点“彩排”不开始，翻到接线页标红；替做接回去，就能彩排', async () => {
  await begin(); await wiring(); wire('history 输出 next', 'call 输入 enter');

  await step('把“检查用量”接回去'); expect(now()).toContain('在外面：循环历史的“继续”接到了 LLM Call 的“进入”，该接到“上下文压缩”的“进入”。'); expect(now()).toContain('接错了地方：上下文压缩');
  fireEvent.click(tab(/^会话/)); await press('彩排'); await waitFor(() => expect(tab(/^接线/).getAttribute('aria-selected')).toBe('true'));
  expect(document.querySelector('.ui-toast')?.textContent).toBe('接线还跑不起来。标着“需检查”的卡，双击看是哪里不对。'); await waitFor(() => expect(card('module-compaction').textContent).toContain('需检查'));
  // 没开始：不留空对话，也没有判定。
  fireEvent.click(tab(/^会话/)); expect(page().textContent).toContain('还没有对话'); expect(page().textContent).not.toContain('展开彩排和评测'); expect(page().querySelector('.anniversary-verdict')?.textContent).toContain('还没彩排过。');
  await free(); await press('帮我做这一步'); await step('看看本站这份题'); await wiring(); expect(card('module-compaction').textContent).not.toMatch(/需检查|还没接/);
}, 120_000);

it('接错几根各处都说得清：替做一步一步接回去，接回去的和带进来的一样', async () => {
  await begin(); const before = (await savedDraft('integrated')).solution.agents[0]!.flow.edges; await wiring();
  enter('answer'); wire('session-save-answer 输出 next', 'session-next 输入 enter'); await step('把“读取补充”接回去'); await free(); await press('帮我做这一步'); await step('看看本站这份题');
  const sorted = (edges: typeof before) => edges.map(edge => `${edge.from} ${edge.exit} ${edge.to}`).sort(); await waitFor(async () => expect(sorted((await savedDraft('integrated')).solution.agents[0]!.flow.edges)).toEqual(sorted(before)));
}, 120_000);

it('“记一条”“派发子代理”去掉了、两张改程序的卡没了：任务 1 起先叫他加回来，双击“工具定义”点一下就行，替做也会', async () => {
  await begin(); await jump(2, 1, []); await step('任务 1 ·'); await wiring(); const tools = () => shown().find(id => find(`.react-flow__node[data-id="${id}"] header strong`)?.textContent === '工具定义')!;
  const drop = async (offer: string) => { fireEvent.doubleClick(card(tools())); fireEvent.click(within(dialog()!.querySelector<HTMLElement>(`[data-offer="${offer}"]`)!).getByRole('button', { name: '去掉' })); fireEvent.click(within(dialog()!).getByRole('button', { name: '关闭' })); };
  await drop('remember'); await step('把 remember 加回来'); fireEvent.doubleClick(card(tools())); fireEvent.click(within(dialog()!.querySelector<HTMLElement>('[data-offer="remember"]')!).getByRole('button', { name: '加进来' })); fireEvent.click(within(dialog()!).getByRole('button', { name: '关闭' })); await waitFor(() => expect(announce()).not.toContain('加回来'));
  for (const [offer, said] of [['remember', '把 remember 加回来'], ['delegate', '把“派发子代理”加回来']] as const) { await wiring(); await free(); await drop(offer); await step(said); await free(); await press('帮我做这一步'); await waitFor(() => expect(announce()).not.toContain('加回来')); }
  await savedDraft('integrated', draft => { for (const node of draft.solution.agents[0]!.flow.nodes) if (Array.isArray(node.config.helpers)) node.config.helpers = node.config.helpers.slice(0, 1); }); await refresh(); await step('改程序的两张卡不见了'); await free(); await press('帮我做这一步'); await waitFor(() => expect(announce()).not.toContain('两张卡不见了'));
}, 120_000);

it('“写死检查”在工具条最右边，点开就查，不用再点；关上打勾；替做也一样', async () => {
  await begin(); await jump(4, 3, ['replay']); await step('点“写死检查”'); await wiring(); await free();
  const button = screen.getByRole('button', { name: '写死检查' }); expect(button.closest('.canvas-toolbar')?.lastElementChild).toBe(button);
  fireEvent.click(button); await waitFor(() => expect(dialog()?.textContent).toContain('没找到只在一份题里成立的话。')); expect(within(dialog()!).queryByRole('button', { name: '写死检查' })).toBeNull();
  expect(dialog()!.querySelector('.station-symbol[data-tone="warning"]')).toBeNull(); expect(announce()).toContain('写死检查');
  fireEvent.click(within(dialog()!).getByRole('button', { name: '关闭' })); await step('选老街站');
  // 替做：翻到接线页，窗口替他点开，关上打勾。
  await jump(4, 3, ['replay']); fireEvent.click(tab(/^会话/)); await free(); await press('帮我做这一步'); await waitFor(() => expect(dialog()?.textContent).toContain('没找到只在一份题里成立的话。')); expect(tab(/^接线/).getAttribute('aria-selected')).toBe('true'); expect(announce()).toContain('写死检查');
  fireEvent.click(within(dialog()!).getByRole('button', { name: '关闭' })); await step('选老街站');
}, 120_000);

it('任务 2：预演、“没人在旁边那组”都在帮手页底下，轮到哪一步就滚到哪；别的步骤不滚', async () => {
  await begin(); vi.mocked(bringIntoView).mockClear(); await jump(3, 2, []); await step('试「修周报的」改 src/report.py'); fireEvent.click(tab(/^帮手/)); await waitFor(() => expect(scrolled()).toEqual(['preview']));
  fireEvent.change(screen.getByLabelText('预演哪个帮手'), { target: { value: '修周报的' } }); fireEvent.click(screen.getByLabelText('没人在旁边')); await step('六件都改对'); await waitFor(() => expect(scrolled()).toEqual(['preview', 'group']));
  // 点“一键试”，六行结果出来，再滚到看得全。
  fireEvent.click(screen.getByRole('button', { name: '一键试' })); await waitFor(() => expect(scrolled()).toEqual(['preview', 'group', 'group'])); vi.mocked(bringIntoView).mockClear();
  // 走开再回来，再滚一次。
  fireEvent.click(tab(/^权限/)); fireEvent.click(tab(/^帮手/)); await waitFor(() => expect(scrolled()).toEqual(['group']));
}, 120_000);
