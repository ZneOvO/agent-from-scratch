// @vitest-environment jsdom
// 体验模式的页面级用例：不填 key，打开演示页面，第一关从空画布开始，一路“帮我做这一步”走到通关。
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { REPLAY_INSTANT } from '../../../packages/integrations/src/replay';
import { sessionRoundInput } from '../../../packages/levels/src/session-control';
import { WorkspaceApp } from '../src/WorkspaceApp';
import { DEMO_STORAGE, LEARNER_SELECTED_LEVEL, demoEntry } from '../src/demo/entry';
import { DemoApp, createDemoRuntime } from '../src/demo/start';
import type { DemoRuntime } from '../src/demo/start';
import { initializeCourseDraft } from '../src/levels/course';
import { SAVED_CONNECTIONS_DATABASE } from '../src/local-backend/browser-bridge';
import { diskLibrary } from './demo-fixture';
import { readCarry } from '../src/demo/carry';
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
function open(levelId: string | null = null) {
  runtime = createDemoRuntime({
    path: '/learn/', levelId, library: diskLibrary(), pace: REPLAY_INSTANT,
    storage: { workspace: unique(), drafts: unique(), tutorials: unique(), connections: unique() },
    store: { databaseName: unique(), claim: async () => true },
  });
  return render(<DemoApp runtime={runtime} initializeDraft={initializeCourseDraft} />);
}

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

  // 演示说明一直挂在页面上，顶栏里有"退出演示"，地址是不带 ?demo 的学习页面。
  expect(screen.getByText('这是演示')).toBeTruthy();
  const exits = screen.getAllByRole('link', { name: '退出演示' });
  expect(exits.length).toBe(2);
  for (const link of exits) expect(link.getAttribute('href')).toBe('/learn/');
  expect(screen.queryByRole('link', { name: '看演示' })).toBeNull();
  // 没有弹窗挡在前面，右边是和平时一样的引导。
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(screen.getByRole('complementary', { name: '引导' }).textContent).toContain('接通电话线');

  expect(document.querySelectorAll('.canvas-node')).toHaveLength(0);

  // 当前这一步写在读屏提示里；一步一步点“帮我做这一步”，每次都停下来等人看。
  const now = () => document.querySelector('.guide-announce')?.textContent ?? '', step = (text: string) => waitFor(() => expect(now()).toContain(text), { timeout: 20_000 });
  const help = async () => { const button = await waitFor(() => { const found = screen.getAllByRole('button', { name: '帮我做这一步' })[0]!; expect(found.hasAttribute('disabled')).toBe(false); return found; }, { timeout: 20_000 }); fireEvent.click(button); };
  await step('把 LLM Call 放到画布上'); await help();
  await step('双击 LLM Call，打开设置'); await help();
  // key 那一格锁着，不让填，也不能导入凭据文件。
  await step('粘贴 API key'); const key = screen.getByLabelText('API key') as HTMLInputElement; expect(key.disabled).toBe(true); expect(key.value).toBe('演示用的电话卡，已经填好'); expect(screen.queryByText('导入凭据文件')).toBeNull(); expect(screen.queryByText('已保存连接')).toBeNull(); await help();
  await step('接电话，选一位员工'); await help(); fireEvent.click(await screen.findByRole('button', { name: '跳过' }));
  await step('任务 1 完成'); fireEvent.click(await screen.findByRole('button', { name: '下一个任务：回第一封信' }));
  for (const text of ['放上“本轮用户消息”和“实际输出”', '把信接到电话线上', '把回答接到出口']) { await step(text); await help(); }
  await step('点右上角的“运行”'); await help();
  await waitFor(() => expect(document.body.textContent).toContain('准备一个写好收信人名字和地址的信封'), { timeout: 20_000 });
  // 回放出来的结果照常自动核对，没有“评测”按钮。
  expect(screen.queryByRole('button', { name: '评测本次结果' })).toBeNull();
  await step('任务 2 完成'); expect(requests.filter(item => item.endsWith('/evaluate'))).toHaveLength(1);
  fireEvent.click(document.querySelector('.guide-strip')!); fireEvent.click(screen.getByRole('button', { name: '下一个任务：再来一封' }));
  await step('回这封信'); await help(); await step('看看模型这次收到了什么'); await help(); await step('收好信'); await help();
  await step('任务 3 完成'); expect(requests.filter(item => item.startsWith('POST') && item.endsWith('/api/v1/runs'))).toHaveLength(2); expect(screen.queryByRole('button', { name: '帮我做这一步' })).toBeNull();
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
  expect(screen.getByText('这是演示').parentElement!.textContent).toContain('自己动手接线、建会话、点运行；不想动手，就点“帮我做这一步”。');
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
  expect((await screen.findByRole('dialog', { name: '三本意见簿' })).textContent).toContain('码头线');
  await waitFor(() => expect(document.querySelector('.guide-announce')?.textContent).toContain('新建一个会话，用示例文字跑一次'), { timeout: 20_000 });
}, 120_000);

it('walks level 5 in the demo: example text is prefilled, and after skipping the first run of the next task the replay still answers', async () => {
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
    fireEvent.click(await enabled('保存输入，先不运行'));
    await waitFor(() => expect((screen.getByLabelText('当前任务文本') as HTMLTextAreaElement).value).toBe(''), { timeout: 20_000 });
  }
  // 任务 2：没有“课程”页了，从右边引导进下一个任务；先照旧跑的那次跳过，再点“开始运行”。演示不再直接摆参考接线，一路替做见端到端测试。
  expect(screen.queryByRole('tab', { name: '课程' })).toBeNull();
  fireEvent.click(await enabled('下一个任务：记进登记簿'));
  fireEvent.click(await enabled('跳过这一步'));
  fireEvent.click(screen.getByRole('tab', { name: '会话' }));
  await waitFor(() => expect((screen.getByLabelText('当前任务文本') as HTMLTextAreaElement).value).toBe(sessionRoundInput(2, 'timetable').initial), { timeout: 20_000 });
  fireEvent.click(await enabled('开始运行'));
  // B 会话的回放：读《线路时刻表》，然后给出笔记。
  await waitFor(() => expect(document.body.textContent).toContain('线路笔记'), { timeout: 30_000 });
}, 180_000);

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
