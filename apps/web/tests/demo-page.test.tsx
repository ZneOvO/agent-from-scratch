// @vitest-environment jsdom
// 体验模式的页面级用例：不填 key，打开演示页面，看到第一关的参考方案并点"运行"看回放。
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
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

it('opens the demo without a key, shows the reference solution of level 1 and replays a run', async () => {
  browserDoubles();
  localStorage.setItem(LEARNER_SELECTED_LEVEL, 'compose-messages');
  const requests: string[] = [];
  open();
  expect(screen.getByRole('status').textContent).toContain('正在准备演示');
  await screen.findByRole('region', { name: '连接模型工作台' }, { timeout: 60_000 });
  const original = globalThis.fetch;
  const api = vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => { requests.push(`${init?.method ?? 'GET'} ${String(input)}`); return original(input, init); });

  // 演示说明一直挂在页面上，顶栏里有"退出演示"，地址是不带 ?demo 的学习页面。
  expect(screen.getByText('这是演示')).toBeTruthy();
  const exits = screen.getAllByRole('link', { name: '退出演示' });
  expect(exits.length).toBe(2);
  for (const link of exits) expect(link.getAttribute('href')).toBe('/learn/');
  expect(screen.queryByRole('link', { name: '看演示' })).toBeNull();
  // 入场教学已经算读过，不会挡在前面；成绩标明是测试环境。
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(document.body.textContent).toContain('测试');

  // 不用填 key：准备阶段的占位连接已经沿用过来，"运行"可以直接点。
  const run = await waitFor(() => { const button = screen.getByRole('button', { name: '运行' }); expect(button.hasAttribute('disabled')).toBe(false); return button; }, { timeout: 20_000 });
  fireEvent.click(run);
  await waitFor(() => expect(requests.some(item => item.startsWith('POST') && item.endsWith('/api/v1/runs'))).toBe(true), { timeout: 20_000 });
  await waitFor(() => expect(document.body.textContent).toContain('准备一个写好收信人名字和地址的信封'), { timeout: 20_000 });
  // 回放出来的结果照常评测：点"评测"，判定通过，但只记成测试成绩。
  const evaluate = await waitFor(() => { const button = screen.getByRole('button', { name: '评测本次结果' }); expect(button.hasAttribute('disabled')).toBe(false); return button; }, { timeout: 20_000 });
  fireEvent.click(evaluate);
  await waitFor(() => expect(requests.some(item => item.startsWith('POST') && item.endsWith('/evaluate'))).toBe(true), { timeout: 20_000 });
  await waitFor(() => expect(document.querySelector('.workbench-accepted')?.textContent).toContain('本题通过'), { timeout: 20_000 });
  await waitFor(() => expect(document.querySelector('.workbench-progress')?.textContent).toContain('本关完成（测试）'), { timeout: 20_000 });
  api.mockRestore();

  // 演示只动自己的那份记录：学习者上次停在哪一关没有被改。
  expect(localStorage.getItem(LEARNER_SELECTED_LEVEL)).toBe('compose-messages');
  expect(localStorage.getItem(DEMO_STORAGE.selectedLevel)).toBe('connect-model');
  // 学习者自己的几个库一个都没有被打开过。
  const opened = (await indexedDB.databases()).map(item => item.name);
  for (const name of ['agent-learning-workspace-v2', 'agent-learning-workbench-v2', 'agent-learning-tutorial-progress-v1', SAVED_CONNECTIONS_DATABASE]) expect(opened).not.toContain(name);
}, 120_000);

it('opens the level named in the address, including level 5 which is unlocked by the prepared runs', async () => {
  browserDoubles();
  open('session-control');
  await screen.findByRole('region', { name: '第五关工作区' }, { timeout: 60_000 });
  expect(screen.getByText('这是演示').parentElement!.textContent).toContain('每一轮的接线已经替你接好');
  expect(screen.queryByRole('dialog')).toBeNull();
}, 120_000);

it('walks level 5 in the demo: example text is prefilled, and entering round 2 comes with the reference wiring', async () => {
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
  // 进入第 2 轮：演示里新组件已经接好线，不用自己连，预检直接通过。
  fireEvent.click(screen.getByRole('tab', { name: '课程' }));
  fireEvent.click(await enabled('进入第 2 轮'));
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
