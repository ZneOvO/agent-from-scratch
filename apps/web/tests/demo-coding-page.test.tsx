// @vitest-environment jsdom
// 第九关的演示，页面上从头点到通关：一路“帮我做这一步”，加工具、拿权限策略、接线、写规则、换档位、预演都由它替做，评测自己点。
// 测试沙箱换成假的（见 fake-sandbox），别的都是演示真用的那一套。真的 Pyodide 那一段见端到端测试。
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { REPLAY_INSTANT } from '../../../packages/integrations/src/replay';
import { DemoApp, createDemoRuntime } from '../src/demo/start';
import type { DemoRuntime } from '../src/demo/start';
import { initializeCourseDraft } from '../src/levels/course';
import { diskLibrary } from './demo-fixture';
import { announce, browserDoubles, helpThrough, press } from './demo-walk';
import { fakeDispatchTests } from './fake-sandbox';
import { markStorySeen } from './story-seen';

vi.mock('../src/local-backend/sandbox-client', () => ({
  currentSandboxOrigin: () => 'http://127.0.0.1:5174',
  createSandboxClient: (origin: string) => ({ origin, ready: async () => {}, runTests: fakeDispatchTests, probe: async () => [], dispose: () => {} }),
}));

let runtime: DemoRuntime | undefined;
afterEach(async () => {
  cleanup(); runtime?.installed.uninstall(); await runtime?.services.store.close(); await runtime?.installed.backend.close(); runtime = undefined;
  localStorage.clear(); vi.restoreAllMocks(); vi.unstubAllGlobals();
});
const unique = () => `demo-coding-page-${crypto.randomUUID()}`;
const next = async (title: string) => { await press(`下一个任务：${title}`); await waitFor(() => expect(announce()).not.toContain('这个任务做完了'), { timeout: 30_000 }); };
const clean = () => { expect(announce()).toContain('这个任务做完了'); expect(document.body.textContent).not.toContain('{"'); };

it('第九关演示：一路“帮我做这一步”走到通关；先跑的那次以后不往回跳，规则加好才替您预演', async () => {
  markStorySeen(); browserDoubles();
  runtime = createDemoRuntime({ path: '/learn/', levelId: 'coding-permissions', library: diskLibrary(), pace: REPLAY_INSTANT, storage: { workspace: unique(), drafts: unique(), tutorials: unique(), connections: unique() }, store: { databaseName: unique(), claim: async () => true } });
  render(<DemoApp runtime={runtime} initializeDraft={initializeCourseDraft} />);
  fireEvent.click(within(await screen.findByRole('dialog', { name: /第九关/ }, { timeout: 60_000 })).getByRole('button', { name: '跳过' }));
  await waitFor(() => expect(announce()).not.toBe(''), { timeout: 30_000 });
  const walked = [await helpThrough()]; clean();
  for (const title of ['看程序', '动手改', '锁上测试', '先问站长']) { await next(title); walked.push(await helpThrough()); clean(); }
  // 每一步只在眼前出现一次：没有哪一步打了勾又退回来。
  expect(walked.map(steps => steps.length)).toEqual([2, 3, 4, 6, 5]); for (const steps of walked) expect(new Set(steps).size).toBe(steps.length);
  // 她来问了两次：替您允许改程序，拒绝改派件记录。
  expect(document.querySelector('.session-guide')!.textContent).toContain('她来问了 2 次：改 src/dispatch.py，您选了“允许这一次”；改 data/parcels.csv，您选了“拒绝”。派件记录没动。');
  // 交付以前替您加一条规则、换档位：测试那条还在，多了派件记录那条。
  await next('交付保管费'); await helpThrough('点“示例文字”'); fireEvent.click(screen.getByRole('tab', { name: /^权限/ }));
  expect([1, 2].map(at => screen.getByLabelText<HTMLInputElement>(`第 ${at} 条规则的文件`).value)).toEqual(['tests/**', 'data/**']); expect(screen.getByRole<HTMLInputElement>('radio', { name: '自动编辑' }).checked).toBe(true);
  await helpThrough('选择作品并评测'); await press('帮我做这一步');
  fireEvent.click(await within(await screen.findByRole('dialog', { name: '选择作品并评测' }, { timeout: 30_000 })).findByRole('button', { name: '开始评测' }));
  await waitFor(() => expect(announce()).not.toContain('选择作品并评测'), { timeout: 30_000 });
  await helpThrough(); expect(document.querySelector('.session-guide')!.textContent).toContain('这一关通关了');
  for (const flush of runtime.services.flushers ?? []) await flush();
}, 240_000);
