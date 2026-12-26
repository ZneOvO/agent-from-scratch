// “真实产品怎么看？”：任务标题右边的按钮、弹窗、随手查里打开的同一个弹窗。两套引导都看。
// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { demoGraph } from '../src/demo/graphs';
import { guidedLevel } from '../src/levels/canvas';
import { GuideRail } from '../src/levels/canvas/GuideRail';
import type { GuideRailProps } from '../src/levels/canvas/GuideRail';
import { guideView } from '../src/levels/canvas/guide';
import type { GuideSituation } from '../src/levels/canvas/guide';
import { REAL_PRODUCTS, realProductsAt } from '../src/levels/guide/real-products';
import type { RealProducts } from '../src/levels/guide/real-products';
import { sessionTaskCount } from '../src/levels/session/guide';
import { sessionGuidedLevel, sessionGuidedLevels } from '../src/levels/session/levels';
import { sessionLookup } from '../src/levels/session/lookup';
import { getSessionPage } from '../src/levels/session/pages';
import { SessionGuideRail } from '../src/levels/session/SessionGuideRail';
import type { SessionGuideRailProps } from '../src/levels/session/SessionGuideRail';

beforeEach(() => { localStorage.clear(); HTMLDialogElement.prototype.showModal = function () { this.open = true; }; HTMLDialogElement.prototype.close = function () { this.open = false; }; });
afterEach(cleanup);

const OPEN = '真实产品怎么看？', button = () => screen.queryByRole('button', { name: OPEN }), dialog = () => document.querySelector<HTMLDialogElement>('dialog[open]');
const situation: GuideSituation = { graph: demoGraph('call-tools'), connected: true, hired: true, inspected: null, passed: false, finished: false, system: '', staff: '', history: 0, tried: [], tool: true, groups: [] };
/** 画布关的引导，停在第 number 个任务（导入也算一个）。 */
const canvas = (levelId: string, number: number, change: Partial<GuideRailProps> = {}) => {
  const level = guidedLevel(levelId)!, acts = { act: vi.fn(), onward: vi.fn(), showCard: vi.fn(), fix: vi.fn(), replayOpening: vi.fn(), onHidden: vi.fn() };
  render(<GuideRail level={level} view={guideView(level, { task: number, finished: false }, situation)} trouble={null} model={null} service="DeepSeek" reaction={null} running={false} panel={null} nextLevel="进入下一关" {...acts} {...change} />); return acts;
};
/** 会话关的引导，停在第 number 个任务。 */
const session = (levelId: string, number: number, change: Partial<SessionGuideRailProps> = {}) => {
  const level = sessionGuidedLevel(levelId)!, task = level.tasks[number - 1]!, acts = { go: vi.fn(), compare: vi.fn(), finish: vi.fn(), next: vi.fn(), replayOpening: vi.fn() };
  const view = { task, number, name: `任务 ${number}`, total: sessionTaskCount(level), teach: task.teach, seen: null, steps: task.steps.map(step => ({ step, done: false, hint: step.hint, said: null, trouble: null })), at: 0, complete: false, problems: [] };
  render(<SessionGuideRail level={level} view={view} model={null} reaction={null} lookup={[]} page="sessions" blocked={null} busy={false} {...acts} {...change} />); return acts;
};
const same = (about: RealProducts) => {
  const open = dialog()!; expect(within(open).getByRole('heading', { level: 2 }).textContent).toBe(`真实产品怎么看：${about.title}`); expect(open.textContent).toContain(about.lead);
  expect([...open.querySelectorAll('li h3')].map(item => item.textContent)).toEqual(about.sources.map(source => source.product));
  for (const [index, source] of about.sources.entries()) {
    const card = open.querySelectorAll('li')[index]!, link = within(card).getByRole('link'); expect(card.textContent).toContain(source.words);
    expect([link.getAttribute('href'), link.getAttribute('target'), link.getAttribute('rel')]).toEqual([source.href, '_blank', 'noopener noreferrer']); expect(link.textContent).toBe(`看原文（${source.language}）↗`);
    // 摘了原话就放原话，没摘的写依据在哪一节。
    expect(card.querySelector('blockquote')?.textContent ?? null).toBe(source.quote ? `“${source.quote}”` : null); expect(card.textContent!.includes(`依据在原文这一节：${source.section}`)).toBe(!source.quote);
  }
  expect(open.textContent).toContain('2026-12-26 核对过。产品常更新，以原文为准。');
};

it('按钮只在挂着的那几个任务上，在标题右边；导入和别的任务没有', () => {
  const at: string[] = [], levels = [...['connect-model', 'compose-messages', 'call-tools', 'build-loop'].map(id => ({ id, tasks: guidedLevel(id)!.tasks as readonly { intro?: unknown }[], show: canvas })), ...sessionGuidedLevels().map(level => ({ id: level.levelId, tasks: level.tasks as readonly { intro?: unknown }[], show: session }))];
  for (const { id, tasks, show } of levels) for (let number = 1; number <= tasks.length; number++) {
    show(id, number); if (button()) { at.push(`${id} ${number - (tasks[0]!.intro ? 1 : 0)}`); expect(button()!.previousElementSibling?.tagName).toBe('H3'); expect(tasks[number - 1]!.intro).toBeUndefined(); } cleanup();
  }
  expect(at).toEqual(REAL_PRODUCTS.map(about => `${about.levelId} ${about.task}`));
});
it.each([['画布关', () => canvas('compose-messages', 3), realProductsAt('compose-messages', 2)!], ['会话关', () => session('subagents', 2), realProductsAt('subagents', 1)!]] as const)('%s：点开是弹窗，关得上；不打勾，步骤一步没动，别的按钮也没被点到', (_, show, about) => {
  const acts = show(), steps = () => [...document.querySelectorAll('.guide-steps > li')].map(item => item.getAttribute('data-state')), before = steps();
  expect(dialog()).toBeNull(); fireEvent.click(button()!); same(about); expect(steps()).toEqual(before);
  fireEvent.click(within(dialog()!).getByRole('button', { name: '关闭' })); expect(dialog()).toBeNull();
  fireEvent.click(button()!); fireEvent(dialog()!, new Event('cancel', { cancelable: true })); expect(dialog()).toBeNull();
  expect(steps()).toEqual(before); for (const [name, act] of Object.entries(acts)) if (name !== 'onHidden') expect(act, name).not.toHaveBeenCalled();
});
it('做完的任务翻回去看，按钮还在，也打得开', () => {
  canvas('call-tools', 5); expect(button()).toBeNull(); fireEvent.click(screen.getByTitle('回头看“她说要用工具”')); fireEvent.click(button()!); same(realProductsAt('call-tools', 2)!); cleanup();
  session('coding-permissions', 6); expect(button()).toBeNull(); fireEvent.click(screen.getByTitle('回头看“锁上测试”')); fireEvent.click(button()!); same(realProductsAt('coding-permissions', 3)!);
  // 连着翻两个都有按钮的任务，打开的是后一个的。
  fireEvent.click(within(dialog()!).getByRole('button', { name: '关闭' })); fireEvent.click(screen.getByTitle('回头看“先问站长”')); expect(dialog()).toBeNull(); fireEvent.click(button()!); same(realProductsAt('coding-permissions', 4)!);
});
it('详情开着、引导收成一条时：展开的引导里点开弹窗，关掉弹窗引导还展开着', () => {
  canvas('build-loop', 3, { panel: <aside /> }); expect(button()).toBeNull(); fireEvent.click(document.querySelector('.guide-strip')!);
  fireEvent.pointerDown(button()!); fireEvent.click(button()!); same(realProductsAt('build-loop', 2)!); fireEvent.keyDown(dialog()!, { key: 'Escape' }); expect(document.querySelector('.guide-over')).toBeTruthy();
  fireEvent.click(within(dialog()!).getByRole('button', { name: '关闭' })); expect(dialog()).toBeNull(); expect(document.querySelector('.guide-over')).toBeTruthy();
});
it.each([['context-management', '真实产品怎么压缩', 4], ['coding-permissions', '真实产品怎么管权限', 3], ['subagents', '真实产品为什么派子代理？', 1], ['integrated', '真实产品怎么换一班接着干', 1], ['integrated', '真实产品没人看着怎么跑', 2]] as const)('%s 的随手查“%s”打开的是同一个弹窗，不翻页；关掉还在目录', (levelId, title, task) => {
  session(levelId, 1, { lookup: sessionLookup('DeepSeek', getSessionPage(levelId)!) }); fireEvent.click(screen.getByRole('button', { name: '随手查' }));
  const row = screen.getByRole('button', { name: title }); fireEvent.pointerDown(row); fireEvent.click(row); same(realProductsAt(levelId, task)!);
  fireEvent.click(within(dialog()!).getByRole('button', { name: '关闭' })); expect(dialog()).toBeNull(); expect(document.querySelector('.guide-lookup-panel')?.getAttribute('data-page')).toBe('list');
});
