// @vitest-environment jsdom
// 第十关的演示，页面上从头点到通关：从地址直接进（没做第九关），一路“帮我做这一步”，写帮手卡、加“派发子代理”、预演、对照都由它替做，评测自己点。
// 任务 3 最后一步“帮手干活的时候点停止”只按一下：替做开始运行，看到帮手在干活就替您点“停止”，帮手一起停。
// 测试沙箱换成假的（见 fake-sandbox），别的都是演示真用的那一套。真的 Pyodide 那一段见端到端测试。第九关只看打开时的第一步。
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { ReplayPace } from '../../../packages/integrations/src/replay';
import { DemoApp, createDemoRuntime } from '../src/demo/start';
import type { DemoRuntime } from '../src/demo/start';
import { initializeCourseDraft } from '../src/levels/course';
import { diskLibrary } from './demo-fixture';
import { announce, browserDoubles, helpThrough, press } from './demo-walk';
import { fakeYearEndTests } from './fake-sandbox';
import { markStorySeen } from './story-seen';

vi.mock('../src/local-backend/sandbox-client', () => ({
  currentSandboxOrigin: () => 'http://127.0.0.1:5174',
  createSandboxClient: (origin: string) => ({ origin, ready: async () => {}, runTests: fakeYearEndTests, probe: async () => [], dispose: () => {} }),
}));

let runtime: DemoRuntime | undefined;
afterEach(async () => {
  cleanup(); runtime?.installed.uninstall(); await runtime?.services.store.close(); await runtime?.installed.backend.close(); runtime = undefined;
  localStorage.clear(); vi.restoreAllMocks(); vi.unstubAllGlobals();
});
const unique = () => `demo-subagents-${crypto.randomUUID()}`;
/** 每次叫模型先等一小会儿：帮手真的有一段“在干活”的时候，“停止”才赶得上。 */
const PACE: ReplayPace = { firstDelayMs: 150, chunkDelayMs: 0, chunkCharacters: 100_000 };

it('第九关演示一打开就停在“项目”页：第一步“到‘项目’看看”就在眼前，按一下就算看完，不用切出去再回来', async () => {
  markStorySeen(); browserDoubles();
  runtime = createDemoRuntime({
    path: '/learn/', levelId: 'coding-permissions', library: diskLibrary(), pace: PACE,
    storage: { workspace: unique(), drafts: unique(), tutorials: unique(), connections: unique() },
    store: { databaseName: unique(), claim: async () => true },
  });
  render(<DemoApp runtime={runtime} initializeDraft={initializeCourseDraft} />);
  const story = await screen.findByRole('dialog', { name: /第九关/ }, { timeout: 60_000 }); fireEvent.click(within(story).getByRole('button', { name: '跳过' }));
  expect(screen.getByRole('tab', { name: '项目' }).getAttribute('aria-selected')).toBe('true');
  await waitFor(() => expect(announce()).toContain('到“项目”看看派件程序'), { timeout: 15_000 });
  await press('帮我做这一步'); await waitFor(() => expect(announce()).toContain('新建一个会话，用示例文字跑一次'), { timeout: 15_000 });
}, 90_000);

const next = async (title: string) => { await press(`下一个任务：${title}`); await waitFor(() => expect(announce()).not.toContain('这个任务做完了'), { timeout: 30_000 }); };
const clean = () => { expect(announce()).toContain('这个任务做完了'); expect(document.body.textContent).not.toContain('{"'); };

it('第十关演示：一路“帮我做这一步”走到通关；每一步只出现一次，“停止”也只按一下；派活的说明里看得到帮手', async () => {
  markStorySeen(); browserDoubles();
  runtime = createDemoRuntime({
    path: '/learn/', levelId: 'subagents', library: diskLibrary(), pace: PACE,
    storage: { workspace: unique(), drafts: unique(), tutorials: unique(), connections: unique() },
    store: { databaseName: unique(), claim: async () => true },
  });
  render(<DemoApp runtime={runtime} initializeDraft={initializeCourseDraft} />);
  const story = await screen.findByRole('dialog', { name: /第十关/ }, { timeout: 60_000 }); fireEvent.click(within(story).getByRole('button', { name: '跳过' }));
  await screen.findByRole('region', { name: '第十关工作区' }, { timeout: 60_000 });
  await waitFor(() => expect(announce()).toContain('打开一本意见簿看看'), { timeout: 30_000 });
  // 导入：她一个人读，读到第三本上下文满了。
  const walked = [await helpThrough()]; clean();
  for (const title of ['招一个帮手', '一起派出去']) { await next(title); walked.push(await helpThrough()); clean(); }
  // 任务 3：最多叫几次模型调成 1 先跑，调回 6 存好是一步，再跑是下一步；停到“停止”那一步。
  await next('有人没办成'); const third = await helpThrough('点“停止”');
  // 按一下：开始运行，帮手一开始干活就替您点了“停止”。帮手都被停下，这一步打勾。
  const said = announce();
  await press('帮我做这一步');
  await waitFor(() => expect(announce()).not.toBe(said), { timeout: 30_000 });
  expect(document.body.textContent).toContain('被停下');
  walked.push([...third, said, ...await helpThrough()]); clean();
  // 停下的那趟收尾（存档、放开占用）做完，才进下一个任务。
  await waitFor(() => expect(screen.queryByRole('button', { name: '停止当前工作区任务' })).toBeNull(), { timeout: 30_000 });
  await next('分头改程序'); walked.push(await helpThrough()); clean();
  // 每一步只在眼前出现一次：没有哪一步打了勾又退回来。
  expect(walked.map(steps => steps.length)).toEqual([3, 4, 4, 6, 5]); for (const steps of walked) expect(new Set(steps).size).toBe(steps.length);
  await next('交付'); await helpThrough('选择作品并评测'); await press('帮我做这一步');
  fireEvent.click(await within(await screen.findByRole('dialog', { name: '选择作品并评测' }, { timeout: 30_000 })).findByRole('button', { name: '开始评测' }));
  await waitFor(() => expect(announce()).not.toContain('选择作品并评测'), { timeout: 30_000 });
  await waitFor(() => expect(document.body.textContent).toContain('即使帮手没提出越权请求，也要通过体检。'));
  await helpThrough(); expect(document.querySelector('.session-guide')!.textContent).toContain('这一关通关了');
  for (const flush of runtime.services.flushers ?? []) await flush();
}, 240_000);
