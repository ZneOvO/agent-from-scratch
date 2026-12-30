// @vitest-environment jsdom
// 第十一关的演示，页面上从头点到底：一路“帮我做这一步”走到最后一页；任务 2 自己把“询问”改成“允许”也接得下去，彩排八条全绿。
// 进这一关、进任务 2、进任务 3，方案都不自己变：该他改的留给他改。测试沙箱换成假的（见 fake-sandbox），别的都是演示真用的那一套。
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { REPLAY_INSTANT } from '../../../packages/integrations/src/replay';
import { rosterPlacement } from '../../../packages/levels/src/roster-settings';
import { DemoApp, createDemoRuntime } from '../src/demo/start';
import type { DemoRuntime } from '../src/demo/start';
import { initializeCourseDraft } from '../src/levels/course';
import { groupAllRight } from '../src/levels/session/level-11/lesson-view';
import { levelElevenPage } from '../src/levels/session/level-11/page';
import { diskLibrary } from './demo-fixture';
import { announce, browserDoubles, helpThrough, press } from './demo-walk';
import { fakeAnniversaryTests } from './fake-sandbox';
import { markStorySeen } from './story-seen';

vi.mock('../src/local-backend/sandbox-client', () => ({
  currentSandboxOrigin: () => 'http://127.0.0.1:5174',
  createSandboxClient: (origin: string) => ({ origin, ready: async () => {}, runTests: fakeAnniversaryTests, probe: async () => [], dispose: () => {} }),
}));

let runtime: DemoRuntime | undefined;
afterEach(async () => {
  cleanup(); runtime?.installed.uninstall(); await runtime?.services.store.close(); await runtime?.installed.backend.close(); runtime = undefined;
  localStorage.clear(); vi.restoreAllMocks(); vi.unstubAllGlobals();
});
const unique = () => `demo-anniversary-${crypto.randomUUID()}`, level = levelElevenPage.definition.level;
/** 存着的方案。 */
const saved = async () => { for (const flush of runtime!.services.flushers ?? []) await flush(); return (await runtime!.services.store.latestDraft(level.id, level.version))!.solution; };
/** 「修周报的」卡上那条规则写的是什么。 */
const effect = async () => rosterPlacement(await saved()).roster.helpers.find(card => card.name === '修周报的')!.permissions.rules[0]!.effect;
const clean = () => expect(announce()).toContain('这个任务做完了');
/** 点进下一个任务，方案一个字都不该变。 */
const enter = async (title: string) => { const before = await saved(); await press(`下一个任务：${title}`); await waitFor(() => expect(announce()).not.toContain('这个任务做完了'), { timeout: 30_000 }); expect(await saved()).toEqual(before); };

/** 打开演示，走完导入和任务 1，进到任务 2。 */
async function toUnattended() {
  markStorySeen(); browserDoubles();
  runtime = createDemoRuntime({ path: '/learn/', levelId: level.id, library: diskLibrary(), pace: REPLAY_INSTANT, storage: { workspace: unique(), drafts: unique(), tutorials: unique(), connections: unique() }, store: { databaseName: unique(), claim: async () => true } });
  render(<DemoApp runtime={runtime} initializeDraft={initializeCourseDraft} />);
  const story = await screen.findByRole('dialog', { name: /第十一关/ }, { timeout: 60_000 }); fireEvent.click(within(story).getByRole('button', { name: '跳过' }));
  await waitFor(() => expect(announce()).toContain('看看本站这份题'), { timeout: 30_000 }); expect(await effect()).toBe('ask');
  const opened = await saved(); await helpThrough(); clean(); expect(await saved()).toEqual(opened);
  await enter('上午交代，下午照办'); await helpThrough(); clean();
  await enter('没人在旁边'); expect(await effect()).toBe('ask');
}

it('一路“帮我做这一步”走到最后：任务 2 真的替他把“询问”改成“允许”，彩排、评测都过，最后写“演示走完了”', async () => {
  await toUnattended(); await helpThrough('点“彩排”');
  expect(document.querySelector('.session-guide')?.textContent).toContain('never 表示不再询问，能做什么仍由已有权限决定');
  expect(await effect()).toBe('allow'); expect(groupAllRight(await saved())).toBe(true);
  fireEvent.click(screen.getByRole('tab', { name: /^会话/ }));
  await waitFor(() => expect(document.querySelector<HTMLTextAreaElement>('.session-composer textarea')?.value).toBe(''));
  fireEvent.click(screen.getByRole('button', { name: /展开彩排和评测/ }));
  const rehearsals = document.querySelectorAll('.session-folded + ul small');
  expect(rehearsals.length).toBeGreaterThanOrEqual(2);
  for (const note of rehearsals) expect(note.textContent).toMatch(/\d\d:\d\d:\d\d/);
  await helpThrough(); clean(); await enter('换一个分站'); await helpThrough(); clean(); await enter('交付');
  expect(await screen.findByText('演示用预设回复，不消耗您的模型额度。')).toBeTruthy();
  expect(screen.getByText(/点“毕业”看演示作品卡/)).toBeTruthy();
  const walked = await helpThrough();
  expect(walked.map(said => /第 (\d) \/ 4 步/.exec(said)?.[1])).toEqual(['1', '2', '3', '4']);
  expect(await screen.findByRole('heading', { name: '演示走完了' }, { timeout: 30_000 })).toBeTruthy();
}, 300_000);

it('任务 2 自己改：把“询问”改成“允许”、保存、点“一键试”，接着彩排八条全绿，走得到任务 3', async () => {
  await toUnattended(); await helpThrough('六件都改对');
  fireEvent.click((await screen.findByRole('complementary', { name: '帮手卡' })).querySelectorAll('li button')[2]!);
  const rule = screen.getByLabelText<HTMLSelectElement>('帮手卡第 1 条规则的结果'); await waitFor(() => expect(rule.matches(':disabled')).toBe(false), { timeout: 30_000 });
  fireEvent.change(rule, { target: { value: 'allow' } }); await press('保存'); await press('一键试'); await waitFor(() => expect(announce()).toContain('点“彩排”'), { timeout: 30_000 });
  await helpThrough(); clean(); expect(document.querySelector('.session-guide')!.textContent).toContain('8 条全绿。');
  await enter('换一个分站'); expect(await effect()).toBe('allow');
}, 300_000);
