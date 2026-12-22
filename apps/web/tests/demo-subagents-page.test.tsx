// @vitest-environment jsdom
// 第十关的演示，页面上点：从地址直接进（没做第九关），一路“帮我做这一步”走完导入和任务 1–3。第九关只看打开时的第一步。
// 任务 3 最后一步“帮手干活的时候点停止”只按一下：替做开始运行，看到帮手在干活就替您点“停止”，帮手一起停。
// 任务 4、5 要在 Pyodide 里跑测试，jsdom 里没有，那两段见 demo-subagents.test.ts 和端到端测试。
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { ReplayPace } from '../../../packages/integrations/src/replay';
import { DemoApp, createDemoRuntime } from '../src/demo/start';
import type { DemoRuntime } from '../src/demo/start';
import { initializeCourseDraft } from '../src/levels/course';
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
const unique = () => `demo-subagents-${crypto.randomUUID()}`;
/** 每次电话先等一小会儿：帮手真的有一段“在干活”的时候，“停止”才赶得上。 */
const PACE: ReplayPace = { firstDelayMs: 150, chunkDelayMs: 0, chunkCharacters: 100_000 };

const announce = () => document.querySelector('.guide-announce')?.textContent ?? '';
const enabled = (name: string) => waitFor(() => { const found = screen.getAllByRole('button', { name })[0]!; expect(found.hasAttribute('disabled')).toBe(false); return found; }, { timeout: 30_000 });
/** 一路点“帮我做这一步”，直到这个任务做完，或者读屏提示到了写着 stop 的那一步。每点一次都等这一步做完；打开的窗口看过就关上。 */
async function helpThrough(stop?: string) {
  for (let clicks = 0; clicks < 30; clicks++) {
    const said = announce();
    if (said.includes('这个任务做完了') || (stop && said.includes(stop))) return;
    fireEvent.click(await enabled('帮我做这一步'));
    await waitFor(() => expect(announce(), `点了“帮我做这一步”，这一步没做完：${said}`).not.toBe(said), { timeout: 30_000 });
    const view = document.querySelector<HTMLElement>('dialog.session-dialog[open]');
    if (view) fireEvent.click(within(view).getByRole('button', { name: '关闭' }));
  }
  throw new Error('一个任务点了 30 次“帮我做这一步”还没做完');
}

it('第九关演示一打开就停在“项目”页：第一步“到‘项目’看看”自己打勾，不用切出去再回来', async () => {
  browserDoubles();
  runtime = createDemoRuntime({
    path: '/learn/', levelId: 'coding-permissions', library: diskLibrary(), pace: PACE,
    storage: { workspace: unique(), drafts: unique(), tutorials: unique(), connections: unique() },
    store: { databaseName: unique(), claim: async () => true },
  });
  render(<DemoApp runtime={runtime} initializeDraft={initializeCourseDraft} />);
  const story = await screen.findByRole('dialog', { name: /第九关/ }, { timeout: 60_000 }); fireEvent.click(within(story).getByRole('button', { name: '跳过' }));
  expect(screen.getByRole('tab', { name: '项目' }).getAttribute('aria-selected')).toBe('true');
  await waitFor(() => expect(announce()).toContain('新建一个会话，用示例文字跑一次'), { timeout: 15_000 });
}, 90_000);

it('第十关演示：导入和任务 1–3 一路“帮我做这一步”；调回电话次数和再跑是一下，“停止”也只按一下', async () => {
  browserDoubles();
  runtime = createDemoRuntime({
    path: '/learn/', levelId: 'subagents', library: diskLibrary(), pace: PACE,
    storage: { workspace: unique(), drafts: unique(), tutorials: unique(), connections: unique() },
    store: { databaseName: unique(), claim: async () => true },
  });
  render(<DemoApp runtime={runtime} initializeDraft={initializeCourseDraft} />);
  const story = await screen.findByRole('dialog', { name: /第十关/ }, { timeout: 60_000 }); fireEvent.click(within(story).getByRole('button', { name: '跳过' }));
  await screen.findByRole('region', { name: '第十关工作区' }, { timeout: 60_000 });
  await waitFor(() => expect(announce()).toContain('打开一本意见簿看看'), { timeout: 30_000 });
  // 导入：她一个人读，读到第三本工作台满了。
  await helpThrough();
  fireEvent.click(await enabled('下一个任务：招一个帮手')); await helpThrough();
  fireEvent.click(await enabled('下一个任务：一起派出去')); await helpThrough();
  // 任务 3：电话次数调成 1 先跑；“调回 6 再跑”一下做完；停到“停止”那一步。
  fireEvent.click(await enabled('下一个任务：有人没办成')); await helpThrough('点“停止”');
  // 按一下：开始运行，帮手一开始干活就替您点了“停止”。帮手都被停下，这一步打勾。
  const said = announce();
  fireEvent.click(await enabled('帮我做这一步'));
  await waitFor(() => expect(announce()).not.toBe(said), { timeout: 30_000 });
  expect(document.body.textContent).toContain('被停下');
  await helpThrough(); expect(announce()).toContain('这个任务做完了');
  // 停下的那趟收尾（存档、放开占用）做完再关后端。
  await waitFor(() => expect(screen.queryByRole('button', { name: '停止当前工作区任务' })).toBeNull(), { timeout: 30_000 });
  for (const flush of runtime.services.flushers ?? []) await flush();
}, 180_000);
