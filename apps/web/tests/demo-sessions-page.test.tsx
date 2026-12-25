// @vitest-environment jsdom
// 第五到第八关的演示，页面上从头点到通关：一路“帮我做这一步”，看着哪几步打勾，评测自己点。
// 第九到第十一关的测试要在 Pyodide 里跑，jsdom 里没有：第九关见 demo-coding-page（测试沙箱换成假的），后两关见 demo-subagents-page、demo-*.test.ts 和端到端测试。
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { REPLAY_INSTANT } from '../../../packages/integrations/src/replay';
import { DemoApp, createDemoRuntime } from '../src/demo/start';
import type { DemoRuntime } from '../src/demo/start';
import { initializeCourseDraft } from '../src/levels/course';
import { diskLibrary } from './demo-fixture';
import { announce, browserDoubles, helpThrough, press } from './demo-walk';
import { markStorySeen } from './story-seen';
import { INTRODUCED_MODULES, MODULES_MET_KEY } from '../src/levels/guide/module-intros';

let runtime: DemoRuntime | undefined;
afterEach(async () => {
  cleanup(); runtime?.installed.uninstall(); await runtime?.services.store.close(); await runtime?.installed.backend.close(); runtime = undefined;
  localStorage.clear(); vi.restoreAllMocks(); vi.unstubAllGlobals();
});
const unique = () => `demo-sessions-${crypto.randomUUID()}`;
async function open(levelId: string, story: RegExp | null) {
  // 收成模块会弹一页介绍，这里只看步骤，先记成看过。
  markStorySeen(); browserDoubles(); localStorage.setItem(MODULES_MET_KEY, JSON.stringify(INTRODUCED_MODULES));
  runtime = createDemoRuntime({ path: '/learn/', levelId, library: diskLibrary(), pace: REPLAY_INSTANT, storage: { workspace: unique(), drafts: unique(), tutorials: unique(), connections: unique() }, store: { databaseName: unique(), claim: async () => true } });
  render(<DemoApp runtime={runtime} initializeDraft={initializeCourseDraft} />);
  if (story) fireEvent.click(within(await screen.findByRole('dialog', { name: story }, { timeout: 60_000 })).getByRole('button', { name: '跳过' }));
  await waitFor(() => expect(announce()).not.toBe(''), { timeout: 30_000 });
}
/** 按钮一能点就点：上一次运行刚收尾，“做完了”还没来得及记下，也不能记到新任务头上。 */
const next = async (title: string) => { await press(`下一个任务：${title}`); await waitFor(() => expect(announce()).not.toContain('这个任务做完了'), { timeout: 30_000 }); };
/** 替做只打开选作品的窗口，评测还是自己点；收好信才算通关。 */
async function deliver() {
  await helpThrough('选择作品并评测'); await press('帮我做这一步');
  fireEvent.click(await within(await screen.findByRole('dialog', { name: '选择作品并评测' }, { timeout: 30_000 })).findByRole('button', { name: '开始评测' }));
  await waitFor(() => expect(announce()).not.toContain('选择作品并评测'), { timeout: 30_000 });
  await helpThrough(); expect(document.querySelector('.session-guide')!.textContent).toContain('这一关通关了');
}
/** 通关以前每个任务都做完，盖章和“学到了什么”才出来；页面上哪里都没有露出 JSON。 */
const clean = () => { expect(announce()).toContain('这个任务做完了'); expect(document.body.textContent).not.toContain('{"'); };

it.each([
  ['第五关', 'session-control', null, ['记进登记簿', '接着上次办', '客人补一句', '再排一件', '交付小测']],
  ['第六关', 'context-management', /暴雨夜/, ['写成摘要', '取舍', '自动压缩', '交付公告']],
  ['第七关', 'skills-resources', /第七关/, ['只念目录', '要正文', '交问答']],
  ['第八关', 'long-term-memory', /第八关/, ['记下来', '先念一遍', '改主意', '交付回信']],
] as const)('%s演示：一路“帮我做这一步”走到通关，每个任务都打满勾', async (_name, levelId, story, titles) => {
  await open(levelId, story); await helpThrough(); clean();
  for (const title of titles.slice(0, -1)) { await next(title); await helpThrough(); clean(); }
  await next(titles.at(-1)!); await deliver();
  for (const flush of runtime!.services.flushers ?? []) await flush();
}, 180_000);
