// @vitest-environment jsdom
// 体验模式的页面级用例：不填 key，打开演示页面，第一关从空画布开始，一路“帮我做这一步”走到通关。
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { REPLAY_FALLBACK_TEXT, REPLAY_INSTANT } from '../../../packages/integrations/src/replay';
import type { ReplayPace } from '../../../packages/integrations/src/replay';
import { COMPOSE_FORMAT } from '../../../packages/levels/src/compose-messages';
import { CANVAS_LEVEL_IDS, getCanvasTaskSet } from '../../../packages/levels/src/canvas-tasks';
import { STATION_CABINET } from '../../../packages/levels/src/station-cabinet';
import { sessionRoundInput } from '../../../packages/levels/src/session-control';
import { WorkspaceApp } from '../src/WorkspaceApp';
import { unsetConnection } from '../src/credentials/connection-controller';
import { modelBinding } from '../src/credentials/connection-metadata';
import { demoReferenceDraft } from '../src/demo/director';
import { MAILING_ANSWER } from '../src/demo/script';
import { DEMO_STORAGE, LEARNER_SELECTED_LEVEL, demoEntry } from '../src/demo/entry';
import { DemoApp, createDemoRuntime } from '../src/demo/start';
import type { DemoRuntime } from '../src/demo/start';
import { guidedLevel } from '../src/levels/canvas';
import { initializeCourseDraft } from '../src/levels/course';
import { SAVED_CONNECTIONS_DATABASE } from '../src/local-backend/browser-bridge';
import { diskLibrary } from './demo-fixture';
import { readCarry } from '../src/demo/carry';
import { COMPONENTS_MET_KEY, INTRODUCED_KINDS } from '../src/levels/guide/component-intros';
import { markStorySeen } from './story-seen';

let runtime: DemoRuntime | undefined;
afterEach(async () => {
  cleanup(); runtime?.installed.uninstall(); await runtime?.services.store.close(); await runtime?.installed.backend.close(); runtime = undefined;
  localStorage.clear(); vi.restoreAllMocks(); vi.unstubAllGlobals();
});
function browserDoubles() {
  markStorySeen();
  vi.spyOn(HTMLElement.prototype, 'getClientRects').mockReturnValue([new DOMRect(0, 0, 800, 600)] as unknown as DOMRectList);
  vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }));
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  vi.stubGlobal('DOMMatrixReadOnly', class { m22 = 1; });
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
}
const unique = () => `demo-page-${crypto.randomUUID()}`;
function demoRuntime(levelId: string | null, pace: ReplayPace = REPLAY_INSTANT) {
  return createDemoRuntime({
    path: '/learn/', levelId, library: diskLibrary(), pace,
    storage: { workspace: unique(), drafts: unique(), tutorials: unique(), connections: unique() },
    store: { databaseName: unique(), claim: async () => true },
  });
}
function open(levelId: string | null = null) {
  runtime = demoRuntime(levelId);
  return render(<DemoApp runtime={runtime} initializeDraft={initializeCourseDraft} />);
}

/** 顶上一直挂着的那条说明。 */
const notice = () => screen.getByText('这是演示').parentElement!.textContent;

it('opens the demo without a key on an empty canvas, and the helper walks level 1 to the end', async () => {
  browserDoubles();
  localStorage.setItem(LEARNER_SELECTED_LEVEL, 'compose-messages');
  localStorage.removeItem(DEMO_STORAGE.staff);
  const requests: string[] = [];
  open();
  expect(screen.getByRole('status').textContent).toContain('正在打开演示');
  await screen.findByRole('region', { name: '连接模型工作台' }, { timeout: 60_000 });
  const original = globalThis.fetch;
  const api = vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => { requests.push(`${init?.method ?? 'GET'} ${String(input)}`); return original(input, init); });

  // 退出演示直接回到闯关页，带走的方案在那里接收。
  expect(notice()).toContain('回复是预设好的，不调用真实模型。自己加的要求可能不起作用，换了题目也可能接不上。想试自己的问题，请退出演示，用自己的 key。'); expect(notice()).toContain('成绩不算数。'); expect(notice()).not.toContain('按字数模拟');
  const exits = screen.getAllByRole('link', { name: '退出演示' });
  expect(exits.length).toBe(2);
  for (const link of exits) expect(link.getAttribute('href')).toBe('/learn/?learn');
  expect(screen.queryByRole('link', { name: '看演示' })).toBeNull();
  // 没有弹窗挡在前面，右边是和平时一样的引导。
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(screen.getByRole('complementary', { name: '引导' }).textContent).toContain('接通电话线');

  expect(document.querySelectorAll('.canvas-node')).toHaveLength(0);

  // 当前这一步写在读屏提示里；一步一步点“帮我做这一步”，每次都停下来等人看。
  const now = () => document.querySelector('.guide-announce')?.textContent ?? '', step = (text: string) => waitFor(() => expect(now()).toContain(text), { timeout: 20_000 });
  const help = () => press('帮我做这一步');
  await step('把 LLM Call 放到画布上'); await help();
  await step('双击 LLM Call，打开设置');
  const guide = document.querySelector('.guide-rail')!;
  expect(guide.querySelector('.guide-steps > li[aria-current="step"]')?.textContent).toContain('演示不用自己的 key');
  expect(guide.textContent).not.toContain('填好模型连接');
  await help();
  // key 那一格锁着，不让填，也不能导入凭据文件。
  await step('点“保存并连接”');
  expect(document.querySelector('.guide-strip')?.textContent).toContain('演示里已填好');
  const key = screen.getByLabelText('API key') as HTMLInputElement; expect(document.querySelector('.connection-message')?.textContent).not.toContain('填好 key'); expect(key.disabled).toBe(true); expect(key.value).toBe('演示用的电话卡，已经填好'); expect(screen.queryByText('导入凭据文件')).toBeNull(); expect(screen.queryByText('已保存连接')).toBeNull(); await help();
  // 存好就打一次招呼，回话是预设的。先打通，电话才响。
  await waitFor(() => expect(document.querySelector('.guide-rail')?.textContent).toContain('听得到，线路很清楚。您请说。'), { timeout: 20_000 }); expect(document.querySelector('.guide-rail')?.textContent).toContain('演示不调用真模型，这句回复是预设好的。');
  await step('接电话，选一位员工'); await help(); fireEvent.click(await screen.findByRole('button', { name: '跳过' }));
  // 完成页上点一下就进下一个任务。
  const onward = async (name: string) => fireEvent.click(await within(await screen.findByRole('dialog', { name: /完成$/ })).findByRole('button', { name }));
  await step('任务 1 完成'); await onward('下一个任务：回第一封信');
  for (const text of ['放上“本轮用户消息”和“实际输出”', '把信接到电话线上', '把回答接到出口']) { await step(text); await help(); }
  await step('点右上角的“运行”'); await help();
  await waitFor(() => expect(document.body.textContent).toContain('准备一个信封，正面写清收信人的名字和地址'), { timeout: 20_000 });
  // 回放出来的结果照常自动核对，没有“评测”按钮。
  expect(screen.queryByRole('button', { name: '评测本次结果' })).toBeNull();
  await step('任务 2 完成'); expect(requests.filter(item => item.endsWith('/evaluate'))).toHaveLength(1);
  await onward('下一个任务：再来一封');
  await step('回这封信'); await help(); await step('看看模型这次收到了什么'); await help(); fireEvent.click(await screen.findByRole('button', { name: '看完了' })); await step('收好信'); await help();
  await step('任务 3 完成'); noOwnLetter(); expect(requests.filter(item => item.startsWith('POST') && item.endsWith('/api/v1/runs'))).toHaveLength(2); expect(screen.queryByRole('button', { name: '帮我做这一步' })).toBeNull();
  // 搭好的另外记了一份，等退出时问要不要带走。里面没有占位 key。
  await waitFor(() => expect(readCarry()?.levels['connect-model']).toMatchObject({ task: 3, finished: true })); expect(localStorage.getItem(DEMO_STORAGE.carry)).not.toContain('demo-');
  fireEvent.click(screen.getAllByRole('link', { name: '退出演示' })[0]!); expect((await screen.findByRole('dialog', { name: '把演示里搭好的带走吗？' })).textContent).toContain('3 个组件、2 根线');
  api.mockRestore();

  // 演示只动自己的那份记录：学习者上次停在哪一关没有被改。
  expect(localStorage.getItem(LEARNER_SELECTED_LEVEL)).toBe('compose-messages');
  expect(localStorage.getItem(DEMO_STORAGE.selectedLevel)).toBe('connect-model');
  // 学习者自己的几个库一个都没有被打开过。
  const opened = (await indexedDB.databases()).map(item => item.name);
  for (const name of ['agent-learning-workspace-v2', 'agent-learning-workbench-v2', 'agent-learning-tutorial-progress-v1', SAVED_CONNECTIONS_DATABASE]) expect(opened).not.toContain(name);
}, 120_000);

it('opens the level named in the address, including level 5 without doing level 4 first', async () => {
  browserDoubles();
  open('session-control');
  await screen.findByRole('region', { name: '第五关工作区' }, { timeout: 60_000 });
  // 第五关起是同一条说明。
  expect(notice()).toContain('换了题目也可能接不上。'); expect(notice()).toContain('不想动手，就点“帮我做这一步”。');
  expect(screen.queryByRole('dialog')).toBeNull();
}, 120_000);

it('opens level 10 from the address without doing level 9: after the opening, the first help opens the three books', async () => {
  browserDoubles();
  open('subagents');
  // 第十关的开场没记成看过：先跳过。
  const story = await screen.findByRole('dialog', { name: /第十关/ }, { timeout: 60_000 }); fireEvent.click(within(story).getByRole('button', { name: '跳过' }));
  await screen.findByRole('region', { name: '第十关工作区' }, { timeout: 60_000 });
  await waitFor(() => expect(document.querySelector('.guide-announce')?.textContent).toContain('打开一本意见簿看看'), { timeout: 20_000 });
  const help = await waitFor(() => { const found = screen.getByRole('button', { name: '帮我做这一步' }); expect(found.hasAttribute('disabled')).toBe(false); return found; }, { timeout: 20_000 });
  fireEvent.click(help);
  // 看完关上，这一步才打勾。
  const books = await screen.findByRole('dialog', { name: '三本意见簿' }); expect(books.textContent).toContain('码头线'); expect(document.querySelector('.guide-announce')?.textContent).toContain('打开一本意见簿看看'); fireEvent.click(within(books).getByRole('button', { name: '关闭' }));
  await waitFor(() => expect(document.querySelector('.guide-announce')?.textContent).toContain('新建一个会话，用示例文字跑一次'), { timeout: 20_000 });
}, 120_000);

it('第五关演示：两边都存好了还要真的切回 A 才算做完；进任务 2 停在 A，存着的那条直接跑，不出两条', async () => {
  browserDoubles();
  open('session-control');
  await screen.findByRole('region', { name: '第五关工作区' }, { timeout: 60_000 });
  const enabled = (name: string | RegExp) => waitFor(() => { const button = screen.getByRole('button', { name }); expect(button.hasAttribute('disabled')).toBe(false); return button; }, { timeout: 20_000 });
  // 第 1 轮：建 A、B 两个会话，各存一条输入，不运行。输入框里已经填好示例文字。
  fireEvent.click(screen.getByRole('tab', { name: '会话' }));
  for (const [name, topic] of [['A', 'mailing'], ['B', 'timetable']] as const) {
    fireEvent.click(await enabled('新建会话'));
    fireEvent.change(await screen.findByLabelText('会话名称'), { target: { value: name } });
    fireEvent.change(screen.getByLabelText('主题'), { target: { value: topic } });
    fireEvent.click(await enabled('确定'));
    await waitFor(() => expect(screen.getByRole('button', { name: new RegExp(`^${name}`), pressed: true })).toBeTruthy(), { timeout: 20_000 });
    await waitFor(() => expect((screen.getByLabelText('当前任务文本') as HTMLTextAreaElement).value).toBe(sessionRoundInput(1, topic).initial));
    // 任务 1 只存不跑，页面上没有“开始运行”。
    expect(screen.queryByRole('button', { name: '开始运行' })).toBeNull();
    fireEvent.click(await enabled('先存着，不运行'));
    await waitFor(() => expect((screen.getByLabelText('当前任务文本') as HTMLTextAreaElement).value).toBe(''), { timeout: 20_000 });
  }
  // 任务 2：没有“课程”页了，从右边引导进下一个任务；先照旧跑的那次不能跳过，点“开始运行”。演示不再直接摆参考接线，一路替做见端到端测试。
  expect(screen.queryByRole('tab', { name: '课程' })).toBeNull();
  await waitFor(() => expect(document.querySelector('.guide-announce')!.textContent).toContain('第 4 / 4 步')); expect(screen.queryByRole('dialog', { name: '任务 1 完成' })).toBeNull();
  expect([...document.querySelectorAll('.session-names li small')].map(node => node.textContent).sort()).toEqual(['A · 寄信', 'B · 线路']);
  fireEvent.click(screen.getByRole('button', { name: /^A/ }));
  // 切过去又回到 B，也还算做过。进下一个任务时，页面自己翻回 A。
  await screen.findByRole('dialog', { name: '任务 1 完成' }, { timeout: 20_000 }); fireEvent.click(screen.getByRole('button', { name: /^B/ })); await waitFor(() => expect(screen.getByRole('button', { name: /^B/, pressed: true })).toBeTruthy());
  // 方案还在核对时，这个按钮是灰的，等它能点了再点。
  const onward = await within(await screen.findByRole('dialog', { name: '任务 1 完成' })).findByRole('button', { name: '下一个任务：记进登记簿' }); await waitFor(() => expect(onward.hasAttribute('disabled')).toBe(false), { timeout: 20_000 });
  fireEvent.click(onward);
  expect(screen.queryByRole('button', { name: '跳过这一步' })).toBeNull(); fireEvent.click(screen.getByRole('tab', { name: '会话' }));
  await waitFor(() => expect((screen.getByLabelText('当前任务文本') as HTMLTextAreaElement).value).toBe(sessionRoundInput(2, 'mailing').initial), { timeout: 20_000 }); expect(screen.getByRole('button', { name: /^A/, pressed: true })).toBeTruthy();
  expect(document.querySelectorAll('.session-waiting-row')).toHaveLength(1);
  fireEvent.click(await enabled('开始运行'));
  // A 会话的回放：读《寄信须知》，然后给出笔记。跑的就是存着的那条。
  await waitFor(() => expect(document.querySelector('.session-status')!.textContent).toContain('运行完成'), { timeout: 30_000 }); // 机器忙的时候，顶栏先写完，对话晚一步才画出来：等到再读。
  await waitFor(() => expect(document.querySelector('.chat-hers')?.textContent).toContain('寄信笔记'), { timeout: 20_000 });
  expect(document.querySelector('.chat-unsaved')?.textContent).toContain('再跑一次或刷新页面后，您也看不到了。');
  await waitFor(() => expect(document.querySelectorAll('.session-waiting-row')).toHaveLength(0)); await waitFor(() => expect(document.querySelectorAll('.chat-mine')).toHaveLength(1));
}, 180_000);

/** 进到收着的模块里、回到外面。 */
const enterModule = () => fireEvent.click(document.querySelector('.canvas-module-enter')!), leaveModule = () => fireEvent.click(document.querySelector('.canvas-module-back')!);
/** 组件上标着“需检查”的有几个。 */
const flagged = () => document.querySelectorAll('.component-status[data-diagnostic="true"]').length;
/** 像人一样一个字一个字地打：框是只读的、锁着的，就打不进去。 */
function typeInto(field: HTMLTextAreaElement, text: string) { for (const letter of text) if (!field.readOnly && !field.disabled) fireEvent.change(field, { target: { value: field.value + letter } }); }
/** 发了几次核对。 */
function watchChecks() {
  let checks = 0; const original = globalThis.fetch;
  vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => { if (String(input).endsWith('/evaluate')) checks++; return original(input, init); });
  return () => checks;
}
const enabledButton = (name: string) => waitFor(() => { const found = screen.getAllByRole('button', { name })[0]!; expect(found.hasAttribute('disabled')).toBe(false); return found; }, { timeout: 20_000 });
/** 等按钮能按了，当场就按。先等到、再另外按的话，中间页面还会动一下：后台正好在存，按钮又灰了，这一下就白按了。 */
const press = (name: string) => waitFor(() => { const found = screen.getAllByRole('button', { name })[0]!; expect(found.hasAttribute('disabled')).toBe(false); fireEvent.click(found); }, { timeout: 20_000 });
/** 等自动核对有机会发生：它在运行结束、记录读回来以后才发。 */
const settle = () => new Promise(resolve => setTimeout(resolve, 600));

/** 通关以后的样子：该收的模块收着，最后一个任务里进去看过、又出来了。 */
const passedDraft = (workspaceId: string, levelId: Parameters<typeof demoReferenceDraft>[1]) => { const draft = demoReferenceDraft(workspaceId, levelId, undefined, true); return { ...draft, tool: { ...draft.tool, confirmed: true }, teachingState: { guide: { task: guidedLevel(levelId)!.tasks.length, finished: true, seen: ['entered:context', 'left:context'] } } }; };
/** 等这张卡看得见。收在“上下文组装”里的，先进去。 */
const reach = async (nodeId: string) => { await waitFor(() => expect(document.querySelector(`.canvas-module-enter, [data-node-id="${nodeId}"]`)).toBeTruthy(), { timeout: 60_000 }); await enabledButton('运行'); if (!document.querySelector(`[data-node-id="${nodeId}"]`)) enterModule(); };
/** 演示里只有预设的回复，通关以后也不说“写自己的信”（experience-interview.md 第十节第 14 条）。 */
function noOwnLetter() { for (const words of ['还想聊两句', '写一封自己的信', '写自己的信']) expect(document.body.textContent).not.toContain(words); }

it.each(CANVAS_LEVEL_IDS)('%s 演示里通关以后也不能写自己的信：没有那句话，也没有按钮', async levelId => {
  browserDoubles(); runtime = demoRuntime(levelId);
  const { workspaceId } = await runtime.prepare(), draft = passedDraft(workspaceId, levelId);
  await runtime.services.canvasStore!.save(workspaceId, levelId, draft);
  render(<DemoApp runtime={runtime} initializeDraft={initializeCourseDraft} />);
  const input = draft.graph.nodes.find(node => node.kind === 'input.current')!.id;
  await reach(input); noOwnLetter();
  fireEvent.click(document.querySelector(`[data-node-id="${input}"] .canvas-node-inspect`)!); await screen.findByText('客人写的，不能改'); noOwnLetter();
}, 120_000);

it.each(CANVAS_LEVEL_IDS)('%s 通关以后能写自己的信：打得进字，能运行，不核对；能换回客人的信', async levelId => {
  browserDoubles();
  runtime = demoRuntime(levelId);
  const { workspaceId } = await runtime.prepare(), store = runtime.services.canvasStore!, guest = getCanvasTaskSet(levelId)!.cases[0]!.caseId;
  // 第三关的出口只放取回的资料，信里要有网址，她才有东西可取。别的关出口是她的回信。
  const fetches = levelId === 'call-tools', letter = fetches ? `帮我取一下：${STATION_CABINET.mailing.url}` : '怎么让奶奶笑？', answer = fetches ? '工具取回的资料' : REPLAY_FALLBACK_TEXT;
  const draft = passedDraft(workspaceId, levelId);
  if (levelId === 'compose-messages') draft.history = [{ role: 'user', content: '小满寄到码头镇' }, { role: 'assistant', content: '知道了' }];
  await store.save(workspaceId, levelId, draft);
  // 只在正式模式里能写。借演示的后端当现成的后端，页面按正式模式来渲染。
  localStorage.setItem(LEARNER_SELECTED_LEVEL, levelId); render(<WorkspaceApp services={{ ...runtime.services, demo: demoEntry(false, '/learn/') }} initializeDraft={initializeCourseDraft} />);
  const input = draft.graph.nodes.find(node => node.kind === 'input.current')!.id, inspect = () => document.querySelector(`[data-node-id="${input}"] .canvas-node-inspect`);
  await reach(input); expect(inspect()).toBeTruthy();
  const checks = watchChecks(), saved = async () => { await store.flush(); return (await store.load(workspaceId, levelId))!; };
  const write = async () => { if (!screen.queryByRole('button', { name: '写自己的信' })) fireEvent.click(inspect()!); fireEvent.click(await screen.findByRole('button', { name: '写自己的信' })); return waitFor(() => { const found = document.querySelector<HTMLTextAreaElement>('.task-settings-dialog[open] textarea[aria-label="您的信"]'); expect(found).toBeTruthy(); return found!; }); };
  const dialog = () => document.querySelector<HTMLElement>('.task-settings-dialog')!, close = () => fireEvent.click(within(dialog()).getByRole('button', { name: '关闭' }));

  // 打开时是空的，还没写就关掉，客人的信还在。
  let field = await write(); expect(field.value).toBe(''); expect(dialog().textContent).toContain('每运行一次都会花钱。');
  close(); expect((await saved()).caseId).toBe(guest);
  field = await write(); typeInto(field, letter);
  await waitFor(() => expect(field.value).toBe(letter)); expect(await saved()).toMatchObject({ caseId: null, currentInput: letter }); expect(dialog().textContent!.includes('信里写上资料的网址')).toBe(fetches);
  // 全删掉就等于没写。
  fireEvent.change(field, { target: { value: '' } }); expect((await saved()).caseId).toBe(guest); typeInto(field, letter); close();

  const results = () => document.querySelector('.letter-results')?.textContent;
  await press('运行');
  await waitFor(() => expect(results()).toContain(`您的信：${letter}`), { timeout: 20_000 });
  await waitFor(() => expect(results()).toContain(answer), { timeout: 20_000 });
  await settle();
  expect(checks()).toBe(0); expect(flagged()).toBe(0); expect(document.body.textContent).not.toContain('没有送到');
  if (levelId === 'compose-messages') {
    expect(document.body.textContent).not.toContain('换了客人也没弄混');
    expect(document.querySelector('.workbench-status')?.textContent).toContain('不核对');
    await press('看模型收到了什么');
    await waitFor(() => expect(document.querySelector('.detail-conversation')?.textContent).toContain(letter));
    expect(document.querySelector('.detail-conversation')?.textContent).not.toContain('小满寄到码头镇');
    expect((await saved()).history).toEqual(draft.history);
    closeDetails();
  }

  // 换回客人的信，再运行照常核对。
  await write(); fireEvent.click(screen.getByRole('button', { name: '换回客人的信' })); expect((await saved()).caseId).toBe(guest); close();
  await press('运行'); await waitFor(() => expect(checks()).toBe(1), { timeout: 20_000 }); await settle();
  // 第四关的回信画成资料卡，顺着查了几份就是几张；别的关没有。
  expect([...document.querySelectorAll('.letter-results .answer-cards h4')].map(item => item.textContent)).toEqual(levelId === 'build-loop' ? ['搬家转寄办法', '转寄单填写说明', '转寄续办办法'] : []);
}, 120_000);

it('结果栏开着点“运行”，模型还没回：只说“正在等回信”，不拿客人的信当回信；回了才显示', async () => {
  browserDoubles(); const pace = { ...REPLAY_INSTANT }; runtime = demoRuntime('connect-model', pace);
  const { workspaceId } = await runtime.prepare(), draft = demoReferenceDraft(workspaceId, 'connect-model'), letter = getCanvasTaskSet('connect-model')!.cases[0]!.input.task.currentInput as string;
  await runtime.services.canvasStore!.save(workspaceId, 'connect-model', { ...draft, teachingState: { guide: { task: guidedLevel('connect-model')!.tasks.length, finished: true } } });
  render(<DemoApp runtime={runtime} initializeDraft={initializeCourseDraft} />);
  await screen.findByRole('region', { name: '连接模型工作台' }, { timeout: 60_000 });
  const results = () => document.querySelector<HTMLElement>('.letter-results')!, reply = () => results().querySelector('.letter-answer');
  // 先正常跑一次，留下一次回信；再扣住模型跑一次，旧的回信和刚交出来的信都不能冒充新的回信。
  await press('运行'); await waitFor(() => expect(reply()).toBeTruthy(), { timeout: 20_000 }); expect(reply()!.textContent).not.toContain(letter);
  await settle(); pace.firstDelayMs = 2500; await press('运行'); await waitFor(() => expect(results().textContent).toContain('正在等回信'), { timeout: 20_000 });
  for (let at = 0; at < 20; at++) { await new Promise(resolve => setTimeout(resolve, 100)); expect(results().textContent).toContain('正在等回信'); expect(results().textContent).not.toContain(letter); expect(reply()).toBeNull(); }
  await waitFor(() => expect(reply()).toBeTruthy(), { timeout: 20_000 }); expect(reply()!.textContent).toContain('模型的回复'); expect(reply()!.textContent).not.toContain(letter);
}, 120_000);

it.each([
  ['compose-messages', ['点“运行”，听听她怎么介绍自己', '换下一封，再点“运行”', '点“运行”，看她怎么答这一封'], '看看她这次收到了什么'],
  ['call-tools', ['把工牌上登记单的格式要求删掉', '点“运行”，听听她怎么答'], '看看她这次收到了什么'],
  ['build-loop', ['点“运行”，听听她怎么答'], '找另一份资料写在哪'],
] as const)('%s 的导入先照现在的样子跑：不核对，哪个组件都不标“需检查”', async (levelId, steps, after) => {
  browserDoubles(); open(levelId);
  const step = (text: string) => waitFor(() => expect(document.querySelector('.guide-announce')?.textContent).toContain(text), { timeout: 60_000 });
  await step(steps[0]);
  const checks = watchChecks(), seen: number[] = [];
  for (const text of steps) { await step(text); await press('帮我做这一步'); await settle(); seen.push(flagged()); }
  await step(after); await waitFor(() => expect(document.querySelector('.workbench-status')?.textContent).toContain('跑完了，这一次不核对')); await settle();
  expect([...seen, flagged()]).toEqual([...steps, after].map(() => 0)); expect(checks()).toBe(0);
  // 通关以前没有“写自己的信”，来信改不了。信收在“上下文组装”里，先进去；第三关刚替他改过工牌，人已经在里面。
  if (document.querySelector('.canvas-module-card')) enterModule();
  fireEvent.click(document.querySelector('.canvas-node[data-node-id="current"] .canvas-node-inspect')!); await screen.findByText('客人写的，不能改');
  expect(screen.queryByRole('button', { name: '写自己的信' })).toBeNull();
}, 120_000);

/** 一路点“帮我做这一步”用的几下。`help` 等到引导走到这一步再点；`read` 点掉“看这里”的气泡；`onward` 从完成页（导入在引导里）进下一个任务。 */
function walker() {
  const step = (text: string) => waitFor(() => expect(document.querySelector('.guide-announce')?.textContent).toContain(text), { timeout: 60_000 });
  return {
    step,
    help: async (...texts: string[]) => { for (const text of texts) { await step(text); await press('帮我做这一步'); } },
    read: async (title: string) => { await waitFor(() => expect(document.querySelector('.coach-bubble h4')?.textContent).toBe(title), { timeout: 20_000 }); await press('看完了'); },
    onward: async (task: string, name: string) => { await step(`${task} 完成`); const from = task === '导入' ? document.querySelector<HTMLElement>('.guide-rail')! : await screen.findByRole('dialog', { name: /完成$/ }); fireEvent.click(await within(from).findByRole('button', { name })); },
  };
}
/** 第三关最后一个任务的两根执行线：先弹“数据线和执行线”，关掉才露出执行端口，两根一步一根。 */
const EXECUTION = ['接执行线：LLM Call 做完，轮到 Tool Use', '再接一根：Tool Use 做完，轮到实际输出'];
const controlPort = () => document.querySelector('[aria-label$=" 输入 enter"]');
async function chainTwo({ step, help }: Pick<ReturnType<typeof walker>, 'step' | 'help'>) {
  await step(EXECUTION[0]!); expect(controlPort()).toBeNull(); expect(document.body.textContent).not.toContain('显示执行端口');
  fireEvent.click(within(await screen.findByRole('dialog', { name: '数据线和执行线' })).getByRole('button', { name: '知道了' })); await waitFor(() => expect(controlPort()).toBeTruthy()); expect(document.body.textContent).not.toContain('显示执行端口');
  await help(...EXECUTION); await step('点“运行”');
}
/** 头一次收成一个模块，弹它的介绍，看完关掉。 */
const metModule = async (name: string) => { fireEvent.click(within(await screen.findByRole('dialog', { name }, { timeout: 20_000 })).getByRole('button', { name: '知道了' })); await waitFor(() => expect(screen.queryByRole('dialog', { name })).toBeNull()); };
/** 第二关最后一个任务开头：收成“上下文组装”，进去看看，再出来。 */
const collectContext = async ({ help }: Pick<ReturnType<typeof walker>, 'help'>) => { const visit = '双击“上下文组装”，进去看看，再回来'; await help('把备消息的四样收成一个模块'); await metModule('上下文组装'); await help(visit); await waitFor(() => expect(document.querySelector('.canvas-module-bar')).toBeTruthy()); await help(visit); };
const closeDetails = () => fireEvent.click(screen.getByRole('button', { name: '关闭组件详情' }));
const badgeText = () => { fireEvent.click(document.querySelector('.canvas-node[data-node-id^="system"] .canvas-node-inspect')!); return waitFor(() => { const found = document.querySelector<HTMLTextAreaElement>('textarea[aria-label="系统提示"]'); expect(found).toBeTruthy(); return found!; }); };

it('第二关演示从头走到通关：换信看得出换好了，“消息列表”进了工牌任务才出现，格式接在原来的话后面', async () => {
  browserDoubles(); localStorage.setItem(COMPONENTS_MET_KEY, JSON.stringify(INTRODUCED_KINDS.filter(kind => kind !== 'system.prompt' && kind !== 'messages.build')));
  open('compose-messages'); const { step, help, read, onward } = walker(), port = () => { expect(document.querySelector('[aria-label$=" 输入 text"]')).toBeTruthy(); return document.querySelector('[aria-label="call 输入 messages"]'); };
  await step('点“运行”，听听她怎么介绍自己'); expect(port()).toBeNull(); await help('点“运行”，听听她怎么介绍自己');
  // 换信：按钮收掉，写“已换好”，步骤改说去点“运行”；引导和结果里都是新来的那封。
  await help('换下一封，再点“运行”'); await step('点“运行”，看她怎么答这一封'); const letter = guidedLevel('compose-messages')!.tasks[0]!.steps[1]!.trial!.letter!.text;
  expect(screen.queryByRole('button', { name: '换下一封' })).toBeNull(); expect(document.querySelector('.guide-swapped')?.textContent).toContain('已换好'); expect(screen.getByRole('region', { name: '新来的信' }).textContent).toContain(letter);
  await help('点“运行”，看她怎么答这一封', '看看她这次收到了什么'); await read('只有这一封信'); expect(port()).toBeNull(); await onward('导入', '下一个任务：工牌');
  // 介绍还开着，端口没出现；看完“消息组装”那一页才露出来。
  const intro = await screen.findByRole('dialog', { name: '系统提示' }); expect(port()).toBeNull(); fireEvent.click(within(intro).getByRole('button', { name: '下一个' })); fireEvent.click(within(await screen.findByRole('dialog', { name: '消息组装' })).getByRole('button', { name: '知道了' })); await waitFor(() => expect(port()).toBeTruthy());
  await help('放上“系统提示”和“消息组装”', '在工牌上写她的名字', '把工牌接到组装上', '把信接到组装上', '删掉上一关那根直通的线', '把叠好的消息交给电话线', '再点“运行”，和导入那次比一比', '看看她这次收到了什么'); await read('这回是两条消息'); await onward('任务 1', '放进聊天记录，去下一个任务');
  await help('放上“历史消息”', '把聊天记录接到组装上', '再点“运行”，和导入那次比一比', '看看她这次收到了什么'); await read('这回有四条'); await onward('任务 2', '放进聊天记录，去下一个任务');
  await help('先点“运行”，看她自己写的登记单'); await read('她自己编的格式'); fireEvent.click(within(await screen.findByRole('dialog', { name: /JSON/ })).getByRole('button', { name: '知道了' }));
  // 写格式：没有替他填的按钮；学习者先在工牌上加了一句自己的，代做也只接在后面。
  await step('把登记单的格式写进工牌'); expect(screen.queryByRole('button', { name: '填进工牌' })).toBeNull(); let field = await badgeText(); const mine = `${field.value}\n说话客气一点，别用感叹号。`; fireEvent.change(field, { target: { value: mine } });
  await waitFor(() => expect(document.querySelector('.coach-bubble')?.textContent).toContain('接在原来的话后面')); await help('把登记单的格式写进工牌'); await step('再点“运行”，和第一次比一比'); field = await badgeText(); expect(field.value).toBe(`${mine}\n${COMPOSE_FORMAT}`);
  await help('再点“运行”，和第一次比一比'); await onward('任务 3', '下一个任务：换一位客人');
  await collectContext({ help }); await help('点“运行”，回这封信', '收好信'); await waitFor(() => expect(document.querySelector('.guide-rail')?.textContent).toContain('这一关通关了'), { timeout: 20_000 });
}, 180_000);

it('第三关演示从头走到通关：去掉登记单的格式，学习者在工牌上写的别的话还在', async () => {
  browserDoubles(); open('call-tools'); const { step, help, read, onward } = walker();
  await step('把工牌上登记单的格式要求删掉'); expect(screen.queryByRole('button', { name: '改好工牌' })).toBeNull(); enterModule(); let field = await badgeText(); expect(field.value).toContain('JSON'); fireEvent.change(field, { target: { value: `${field.value}\n说话客气一点，别用感叹号。` } });
  await waitFor(() => expect(document.querySelector('.coach-bubble')?.textContent).toContain('您自己加过别的规矩，就留着')); await help('把工牌上登记单的格式要求删掉'); await step('点“运行”，听听她怎么答'); field = await badgeText(); expect(field.value).not.toContain('JSON'); expect(field.value).toContain('说话客气一点，别用感叹号。');
  await help('点“运行”，听听她怎么答', '看看她这次收到了什么'); await read('没有《寄信须知》的原文'); await onward('导入', '下一个任务：给她工具目录');
  await help('放上“工具定义”', '填好工具目录，点“确认工具定义”', '把工具目录交给电话线', '让她能说要用工具'); await onward('任务 1', '下一个任务：她说要用工具');
  await help('再点“运行”，和导入那次比一比', '看看她要用哪个工具'); await read('她提出的工具请求'); await onward('任务 2', '下一个任务：让工具去取');
  await help('放上“Tool Use”', '把工具请求交给 Tool Use', '删掉回答连到出口的线', '把取回的资料放到出口', '点“运行”，和导入那次比一比');
  // 对照的两边：没查资料时她说的话，和查到的原文。原文直接看得到，不用一层层点开。
  await waitFor(() => expect(document.querySelector('.letter-results .fetched-page')).toBeTruthy(), { timeout: 20_000 }); const [told, found] = [...document.querySelectorAll('.letter-results .before-after-side')];
  expect(told!.querySelector('small')!.textContent).toBe('没查资料时'); expect(told!.querySelector('.fetched-page')).toBeNull(); expect(found!.querySelector('small')!.textContent).toBe('查到的原文'); expect(found!.querySelector('h4')!.textContent).toBe('寄信须知'); expect(found!.textContent).toContain('一封平信最重 20 克'); expect(found!.textContent).not.toContain('tool_call_id');
  await help('看看取回了什么'); await read('取回来的原文'); await onward('任务 3', '下一个任务：先后由您定'); await chainTwo({ step, help });
  await help('点“运行”', '收好信'); await waitFor(() => expect(document.querySelector('.guide-rail')?.textContent).toContain('这一关通关了'), { timeout: 20_000 });
}, 180_000);

it('第三关自己动手：“工具定义”“工具请求”讲到才露出来；确认工具定义以后窗口自己关上，那一步打勾', async () => {
  browserDoubles(); localStorage.setItem(COMPONENTS_MET_KEY, JSON.stringify(INTRODUCED_KINDS.filter(kind => kind !== 'tools.define' && kind !== 'tools.execute')));
  open('call-tools'); const { step, help, read, onward } = walker(), node = (id: string) => document.querySelector<HTMLElement>(`.canvas-node[data-node-id^="${id}"]`)!;
  const ports = () => { expect(document.querySelector('[aria-label="call 输入 messages"]')).toBeTruthy(); return [document.querySelector('[aria-label="call 输入 tools"]'), document.querySelector('[aria-label="call 输出 toolRequests"]')].map(Boolean); };
  await help('把工牌上登记单的格式要求删掉', '点“运行”，听听她怎么答', '看看她这次收到了什么'); expect(ports()).toEqual([false, false]); await read('没有《寄信须知》的原文'); await onward('导入', '下一个任务：给她工具目录');

  // 介绍看完才露出“工具定义”；“工具请求”等到她说要用工具。
  const intro = await screen.findByRole('dialog', { name: '工具定义' }); expect(ports()).toEqual([false, false]); fireEvent.click(within(intro).getByRole('button', { name: '知道了' })); await waitFor(() => expect(ports()).toEqual([true, false]));
  await help('放上“工具定义”'); await step('填好工具目录，点“确认工具定义”');
  expect(document.querySelector('.guide-rail')?.textContent).toContain('具体网址由模型填');
  fireEvent.click(node('tools-define').querySelector('.canvas-node-inspect')!);
  expect(await screen.findByText(/url：字符串，尚未要求模型填写/)).toBeTruthy();
  fireEvent.click(await screen.findByRole('button', { name: /^编辑工具定义/ }));
  const form = document.querySelector<HTMLElement>('.task-settings-dialog')!; for (const later of ['需要模型支持', '确认不会调用模型']) expect(form.textContent).not.toContain(later);
  // 灰字和旁边气泡举的是同一个例子。
  expect((within(form).getByLabelText('网址参数说明') as HTMLTextAreaElement).placeholder).toBe('例如：从客人的信里取完整的网址。');
  fireEvent.change(within(form).getByLabelText('工具用途'), { target: { value: '读取一个公开网页，返回网页的标题和正文。' } }); fireEvent.change(within(form).getByLabelText('网址参数的类型'), { target: { value: 'string' } });
  const required = within(form).getByRole('checkbox') as HTMLInputElement; if (!required.checked) fireEvent.click(required); fireEvent.change(within(form).getByLabelText('网址参数说明'), { target: { value: '要读取的完整网页地址，从用户的问题里取。' } });
  fireEvent.click(await within(form).findByRole('button', { name: '确认工具定义' })); await waitFor(() => expect(document.querySelector('.task-settings-dialog')).toBeNull()); await waitFor(() => expect(document.querySelector('.component-details')).toBeNull());
  await step('把工具目录交给电话线'); await help('把工具目录交给电话线', '让她能说要用工具'); expect(ports()).toEqual([true, false]); await onward('任务 1', '下一个任务：她说要用工具'); await waitFor(() => expect(ports()).toEqual([true, true]));
}, 180_000);

it('从第一关一路做到第四关：每一关带的都是自己搭的画布，工牌上的话、名字、分组都在，“帮我做这一步”和预设的回复照样认得', async () => {
  browserDoubles(); localStorage.removeItem(DEMO_STORAGE.staff); open('connect-model'); const { step, help, read, onward } = walker(), rail = () => document.querySelector('.guide-rail')?.textContent ?? '';
  const count = (nodes: number) => waitFor(() => expect(document.querySelectorAll('.canvas-node[data-node-id]')).toHaveLength(nodes), { timeout: 60_000 });
  /** 收好信，从完成页进下一关。 */
  const finish = async (level: string) => { await help('收好信'); await waitFor(() => expect(rail()).toContain('这一关通关了'), { timeout: 20_000 }); noOwnLetter(); fireEvent.click(await within(await screen.findByRole('dialog', { name: '这一关通关了' })).findByRole('button', { name: `进入${level}` })); };
  // 第一关：自己选人、改名叫小紫，名字要一直带着。
  await help('把 LLM Call 放到画布上', '双击 LLM Call，打开设置', '点“保存并连接”'); const hiring = await screen.findByRole('dialog', { name: '电话响了，有人来应聘' }, { timeout: 20_000 });
  fireEvent.click(within(hiring).getAllByRole('radio')[1]!); fireEvent.change(within(hiring).getByLabelText('叫什么？'), { target: { value: '小紫' } }); fireEvent.click(within(hiring).getByRole('button', { name: '就是她了' })); fireEvent.click(await screen.findByRole('button', { name: '跳过' }));
  await onward('任务 1', '下一个任务：回第一封信'); await help('放上“本轮用户消息”和“实际输出”', '把信接到电话线上', '把回答接到出口', '点右上角的“运行”'); await onward('任务 2', '下一个任务：再来一封');
  await help('回这封信', '看看模型这次收到了什么'); await press('看完了'); await finish('第二关');

  // 第二关：工牌自己写，比照抄的多一句。画布是第一关那三样。
  await step('点“运行”，听听她怎么介绍自己'); await count(3); await help('点“运行”，听听她怎么介绍自己', '换下一封，再点“运行”', '点“运行”，看她怎么答这一封', '看看她这次收到了什么'); await read('只有这一封信'); await onward('导入', '下一个任务：工牌');
  await help('放上“系统提示”和“消息组装”'); await step('在工牌上写她的名字'); const own = '你叫小紫，在 AI 驿站上夜班，说话客气一点。'; fireEvent.change(await badgeText(), { target: { value: own } }); closeDetails();
  await help('把工牌接到组装上', '把信接到组装上', '删掉上一关那根直通的线', '把叠好的消息交给电话线', '再点“运行”，和导入那次比一比', '看看她这次收到了什么'); await read('这回是两条消息'); await onward('任务 1', '放进聊天记录，去下一个任务');
  await help('放上“历史消息”', '把聊天记录接到组装上', '再点“运行”，和导入那次比一比', '看看她这次收到了什么'); await read('这回有四条'); await onward('任务 2', '放进聊天记录，去下一个任务');
  await help('先点“运行”，看她自己写的登记单'); await read('她自己编的格式'); fireEvent.click(within(await screen.findByRole('dialog', { name: /JSON/ })).getByRole('button', { name: '知道了' }));
  await help('把登记单的格式写进工牌', '再点“运行”，和第一次比一比'); await onward('任务 3', '下一个任务：换一位客人'); await collectContext({ help }); await help('点“运行”，回这封信'); await finish('第三关');

  // 第三关：六样都在，备消息的四样还收着。进到里面，工牌还是自己写的那一句，后面接着登记单的格式。去掉格式以后，那一句一个字不少。
  await step('把工牌上登记单的格式要求删掉'); await count(2); enterModule(); await count(4); let field = await badgeText(); expect(field.value).toBe(`${own}\n${COMPOSE_FORMAT}`); closeDetails();
  await help('把工牌上登记单的格式要求删掉'); await step('点“运行”，听听她怎么答'); field = await badgeText(); expect(field.value).toContain(own); expect(field.value).not.toContain('JSON'); const badge = field.value; closeDetails();
  await help('点“运行”，听听她怎么答'); await waitFor(() => expect(document.querySelector('.letter-results')?.textContent).toContain('100 克'), { timeout: 20_000 }); await help('看看她这次收到了什么'); await read('没有《寄信须知》的原文'); await onward('导入', '下一个任务：给她工具目录');
  await help('放上“工具定义”', '填好工具目录，点“确认工具定义”', '把工具目录交给电话线', '让她能说要用工具'); await onward('任务 1', '下一个任务：她说要用工具');
  await help('再点“运行”，和导入那次比一比', '看看她要用哪个工具'); await read('她提出的工具请求'); await onward('任务 2', '下一个任务：让工具去取');
  await help('放上“Tool Use”', '把工具请求交给 Tool Use', '删掉回答连到出口的线', '把取回的资料放到出口', '点“运行”，和导入那次比一比', '看看取回了什么'); fireEvent.click(await waitFor(() => { const more = document.querySelector<HTMLElement>('.component-details .fetched-page-more'); expect(more).toBeTruthy(); return more!; })); expect(document.querySelector('mark')).toBeNull();
  await read('取回来的原文'); await onward('任务 3', '下一个任务：先后由您定'); await chainTwo({ step, help });
  await help('点“运行”'); await finish('第四关');

  // 第四关：八样，备消息的四样还收着，里面的工牌也还是自己写的。
  await step('点“运行”，听听她怎么答'); await waitFor(() => expect(document.querySelector('.canvas-module-card')?.textContent).toContain('上下文组装'), { timeout: 60_000 }); await count(4); enterModule(); await count(4);
  field = await badgeText(); expect(field.value).toBe(badge); closeDetails(); leaveModule();
  await help('点“运行”，听听她怎么答', '找另一份资料写在哪');
  // 就在开着的运行结果里看：替他点开“看全文”，写着另一份资料名字和网址的那一段标亮；引导底下摘出来的也是这一段。画布上不挂“双击这里”。
  const pages = () => document.querySelector<HTMLElement>('.letter-results .fetched-page')!; expect(document.querySelector('.component-details')).toBeNull(); expect(document.querySelector('.canvas-spot-tag')).toBeNull();
  // 机器忙的时候，刚才那一下可能只来得及打开结果栏：原文还折着，就再按一次。
  await waitFor(() => { const folded = () => pages().querySelector('.fetched-page-more[aria-expanded="false"]'); if (folded()) fireEvent.click(screen.getByRole('button', { name: '帮我做这一步' })); expect(folded()).toBeNull(); }, { timeout: 20_000, interval: 300 });
  const marked = await waitFor(() => { const found = pages().querySelector('mark')?.textContent; expect(found ?? '').toContain('《转寄单填写说明》'); expect(found).toContain('https://'); return found!; }, { timeout: 20_000 });
  await read('找另一份资料写在哪'); await waitFor(() => expect(document.querySelector('mark')).toBeNull(), { timeout: 20_000 }); fireEvent.click(screen.getByRole('button', { name: '收起结果' })); await waitFor(() => expect(document.querySelector('.guide-note blockquote')?.textContent).toBe(marked)); await help('看看她被叫了几次'); await read('她只被叫了一次'); await onward('导入', '下一个任务：看完再回');
  // 每加一张“更新”就插进原有的执行线。学过两种线了，不重复弹。
  expect(controlPort()).toBeTruthy();
  await help('放上收件夹和第一张“更新”', '让第一张“更新”收到她的原话');
  await step('让她说完就记'); expect(screen.queryByRole('dialog', { name: '数据线和执行线' })).toBeNull(); expect(document.querySelector('.guide-rail')?.textContent).toContain('直达 Tool Use 的执行线会自动换掉');
  await help('让她说完就记', '记完请求，再去取资料', '在 Tool Use 旁再放一张', '让第二张“更新”收到资料', '取到资料就记下来', '记完资料，先照旧送到出口', '点“运行”，试试这条直线');
  await step('看看记下了什么'); await waitFor(() => expect(document.querySelector('.round-log')?.textContent).toContain('模型调用了 1 次'), { timeout: 20_000 });
  expect(document.querySelector('.before-after')).toBeNull(); await read('记下了，她读过了吗？');
  await help('放上“是否有工具请求”', '让判断看她有没有工具请求', '记完她的话，先判断', '有请求才去取资料', '删掉资料直通出口的线', '把她的回信放到出口', '无请求才送出回信');
  await help('放上“循环历史”', '先放进原来的消息', '让循环历史把消息递给她', '每次备好消息就叫她', '把刚才记下的内容接在后面', '记完资料，转回去再读', '点“运行”，看她的回信');
  // 和第三关没查资料那次并排比，下面照抄《寄信须知》里那一句。
  await waitFor(() => { const words = document.querySelector('.before-after')?.textContent; expect(words).toContain('第三关没查那次'); expect(words).toContain('100 克'); expect(words).toContain(MAILING_ANSWER); }, { timeout: 20_000 }); expect(document.querySelector('.compare-source')?.textContent).toContain('一封平信最重 20 克。');
  await help('看看她第二次看到了什么'); await read('后面多了两条'); await onward('任务 1', '下一个任务：查完再查');
  await help('点“运行”，这回信里只有一个网址', '看看第二次请求的网址是哪来的'); await read('第二次请求的网址'); await onward('任务 2', '下一个任务：顺着查到底');
  await help('把 Tool Use 和它后面那张收成一个模块'); await metModule('工具执行'); await help('点“运行”，和导入那次比一比', '收好信'); await waitFor(() => expect(rail()).toContain('这一关通关了'), { timeout: 20_000 }); noOwnLetter();
  // 第四关后面接着的是会话关：完成页上的按钮真的走得进去。
  fireEvent.click(await within(await screen.findByRole('dialog', { name: '这一关通关了' })).findByRole('button', { name: '进入第五关' })); expect(await screen.findByRole('region', { name: '第五关工作区' }, { timeout: 60_000 })).toBeTruthy();
}, 300_000);

it('第四关导入：结果关掉了照提示点“结果”能回来；自己去双击实际输出，直接到“本轮详情”，在那里点“看全文”也标亮、也能做完', async () => {
  browserDoubles(); open('build-loop'); const { step, help, read } = walker(), bubble = () => document.querySelector('.coach-bubble h4')?.textContent ?? null;
  await help('点“运行”，听听她怎么答'); await step('找另一份资料写在哪'); await waitFor(() => expect(bubble()).toBe('找另一份资料写在哪')); await waitFor(() => expect(document.querySelector('[data-coached]')?.textContent).toMatch(/^看全文/));
  fireEvent.click(screen.getByRole('button', { name: '收起结果' })); await waitFor(() => expect(bubble()).toBeNull()); expect(document.querySelector('li[aria-current=step]')?.textContent).toContain('结果关掉了，就点画布底下的“结果”');
  fireEvent.click(document.querySelector('[data-action="toggle-results"]')!); await waitFor(() => expect(bubble()).toBe('找另一份资料写在哪'));
  fireEvent.doubleClick(document.querySelector('.canvas-node[data-node-id="output"] header')!); const page = () => document.querySelector<HTMLElement>('.component-details .detail-body:not([hidden]) .fetched-page');
  await waitFor(() => expect(page()).toBeTruthy(), { timeout: 20_000 }); await waitFor(() => expect(bubble()).toBe('找另一份资料写在哪')); fireEvent.click(within(page()!).getByRole('button', { name: /^看全文/ }));
  await waitFor(() => expect(document.querySelector('[data-coached]')?.tagName).toBe('MARK')); expect(page()!.querySelector('mark')?.textContent).toContain('《转寄单填写说明》'); await read('找另一份资料写在哪'); await step('看看她被叫了几次');
}, 120_000);

it('客人的信真的没通过时照样标“需检查”，说的是“这次没通过”，不说“改好才能运行”', async () => {
  browserDoubles(); runtime = demoRuntime('compose-messages');
  const { workspaceId } = await runtime.prepare(), draft = passedDraft(workspaceId, 'compose-messages');
  // 工牌上的格式要求没了，她写出来的就不是 JSON。
  draft.graph.nodes.find(node => node.kind === 'system.prompt')!.config.text = '你在 AI 驿站接待客人。';
  await runtime.services.canvasStore!.save(workspaceId, 'compose-messages', { ...draft, history: [] });
  render(<DemoApp runtime={runtime} initializeDraft={initializeCourseDraft} />);
  await screen.findByRole('region', { name: '组装消息工作台' }, { timeout: 60_000 }); await press('运行');
  await waitFor(() => expect(flagged()).toBe(1), { timeout: 20_000 });
  fireEvent.click(document.querySelector('[data-node-id="output"] .canvas-node-inspect')!);
  const issues = (await screen.findByRole('alert', { name: '这个组件要处理的问题' })).textContent;
  expect(issues).toContain('这次没通过，这个组件有 1 处要改'); expect(issues).toContain('JSON'); expect(issues).not.toContain('改好才能运行');
}, 120_000);

it('shows the way into the demo on the normal page: a link in the level bar and one in the course list', async () => {
  browserDoubles();
  // 借演示的后端当一个现成的课程后端，页面本身按"正常学习"来渲染。
  runtime = createDemoRuntime({ path: '/learn/', library: diskLibrary(), pace: REPLAY_INSTANT, storage: { workspace: unique(), drafts: unique(), tutorials: unique(), connections: unique() }, store: { databaseName: unique(), claim: async () => true } });
  await runtime.prepare();
  render(<WorkspaceApp services={{ ...runtime.services, demo: demoEntry(false, '/learn/') }} initializeDraft={initializeCourseDraft} />);
  await screen.findByRole('region', { name: '连接模型工作台' }, { timeout: 60_000 });
  expect(screen.queryByText('这是演示')).toBeNull();
  expect(screen.queryByRole('link', { name: '退出演示' })).toBeNull();
  // 每一关顶栏的"看演示"直接打开这一关的演示。
  expect(screen.getByRole('link', { name: '看演示' }).getAttribute('href')).toBe('/learn/?demo=connect-model');
  const fromList = document.querySelector('.course-demo');
  expect(fromList?.textContent).toBe('没有 API key？先看演示');
  expect(fromList?.getAttribute('href')).toBe('/learn/?demo');
  expect(localStorage.getItem(DEMO_STORAGE.selectedLevel)).toBeNull();
}, 120_000);

it('从演示带回来的后一关，服务空着：打开时接着用前一关选的那家', async () => {
  browserDoubles();
  runtime = demoRuntime('compose-messages');
  const { workspaceId } = await runtime.prepare(), store = runtime.services.canvasStore!, kimi = { id: 'model', provider: 'Kimi', endpoint: 'https://api.moonshot.cn/v1', model: 'kimi-model', options: {} };
  const choose = (levelId: 'connect-model' | 'compose-messages', connection: typeof kimi) => { const draft = demoReferenceDraft(workspaceId, levelId); return { ...draft, connection, graph: { ...draft.graph, bindings: draft.graph.bindings.map(binding => binding.kind === 'model' ? modelBinding(binding.bindingId, connection) : binding) }, connectionSelections: { model: { connection, preference: { savedConnectionId: null, autoRestore: false } } } }; };
  await store.save(workspaceId, 'connect-model', choose('connect-model', kimi)); await store.save(workspaceId, 'compose-messages', choose('compose-messages', unsetConnection()));
  render(<DemoApp runtime={runtime} initializeDraft={initializeCourseDraft} />);
  await waitFor(async () => { await store.flush(); expect((await store.load(workspaceId, 'compose-messages'))!.graph.bindings[0]).toMatchObject({ endpoint: 'https://api.moonshot.cn/v1', model: 'kimi-model' }); }, { timeout: 30_000 });
});
