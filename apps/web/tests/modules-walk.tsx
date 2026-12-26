// 自己动手走一遍模块的页面测试共用的操作：打开演示、点选、拿组件、接线、进出模块、一路点“帮我做这一步”走到要自己做的那一步。
// 用它的文件写上 // @vitest-environment jsdom；每条用完自己收拾。
import 'fake-indexeddb/auto';
import { act, cleanup, configure, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, expect, vi } from 'vitest';
import { REPLAY_INSTANT } from '../../../packages/integrations/src/replay';
import type { ReplayPace } from '../../../packages/integrations/src/replay';
import { DemoApp, createDemoRuntime } from '../src/demo/start';
import type { DemoRuntime } from '../src/demo/start';
import { initializeCourseDraft } from '../src/levels/course';
import { diskLibrary } from './demo-fixture';
import { browserDoubles, press } from './demo-walk';
import { markStorySeen } from './story-seen';
import { COMPONENTS_MET_KEY, INTRODUCED_KINDS } from '../src/levels/guide/component-intros';
import { INTRODUCED_MODULES, MODULES_MET_KEY } from '../src/levels/guide/module-intros';

// 和别的测试一起跑时机器忙，窗口、按钮不一定 1 秒内就出来。
configure({ asyncUtilTimeout: 20_000 });
let runtime: DemoRuntime | undefined;
export const close = async () => { cleanup(); runtime?.installed.uninstall(); await runtime?.services.store.close(); await runtime?.installed.backend.close(); runtime = undefined; };
/** 收场以前，等页面把手上的都存完，和页面离开时用的是同一套。不等的话，存完那一下会回到已经拆掉的页面上，报 window is not defined。 */
const settled = async () => { for (const flush of runtime?.services.flushers ?? []) await act(flush); };
afterEach(async () => {
  try { await settled(); } finally { await close(); }
  localStorage.clear(); vi.restoreAllMocks(); vi.unstubAllGlobals();
});
const unique = () => `modules-by-hand-${crypto.randomUUID()}`;
let speed: ReplayPace = REPLAY_INSTANT;
let names: { page: Record<'workspace' | 'drafts' | 'tutorials' | 'connections', string>; backend: string };
/** 打开演示。不写哪一关，就是上次看的那一关。 */
function start(levelId: string | null) {
  runtime = createDemoRuntime({ path: '/learn/', levelId, library: diskLibrary(), pace: speed, storage: names.page, store: { databaseName: names.backend, claim: async () => true } });
  render(<DemoApp runtime={runtime} initializeDraft={initializeCourseDraft} />);
}
/** pace 不写就一点不等。第十关“帮手干活的时候点停止”要等得出来，见 demo-subagents-page。 */
export function open(levelId: string, pace: ReplayPace = REPLAY_INSTANT) {
  speed = pace;
  markStorySeen(); browserDoubles(); localStorage.setItem(COMPONENTS_MET_KEY, JSON.stringify(INTRODUCED_KINDS)); localStorage.setItem(MODULES_MET_KEY, JSON.stringify(INTRODUCED_MODULES));
  names = { page: { workspace: unique(), drafts: unique(), tutorials: unique(), connections: unique() }, backend: unique() }; start(levelId);
}
/** 刷新：页面关掉重开，存在浏览器里的照旧。 */
export const refresh = async () => { await close(); start(null); };

/** 眼前这一页。从前一关进来的，前一关的页面还在文档里，只是藏起来了：同名的卡、同名的口两份都有，要看的是没藏的那份。 */
export const page = () => document.querySelector<HTMLElement>('.session-workspace-host:not([hidden])') ?? document.body;
export const find = (selector: string) => page().querySelector<HTMLElement>(selector), all = (selector: string) => [...page().querySelectorAll<HTMLElement>(selector)];
export const announce = () => find('.guide-announce')?.textContent ?? '';
/** 画布上看得到的：组件、模块卡、输入块、输出块。 */
export const shown = () => all('.react-flow__node').map(node => node.dataset.id!);
export const card = (id: string) => { const found = find(`.react-flow__node[data-id="${id}"]`); if (!found) throw Error(`画布上看不到 ${id}：${shown().join('、')}`); return found; };
export const notice = () => find('.canvas-notice')?.textContent ?? '';
export const step = (text: string) => waitFor(() => expect(announce()).toContain(text), { timeout: 12_000 });
const view = () => document.querySelector<HTMLElement>('dialog.session-dialog[open]'), seen = () => screen.queryByRole('button', { name: '看完了' });
/** 点“帮我做这一步”，等它换到下一步、开了窗口、出了气泡。机器忙的时候点了不一定有动静：按钮又能按、过一会儿还没换的，算没点着，返回 false，由外面再点一下。patience 是气泡已经出来时再等多久。 */
async function pressHelp(said: string, patience?: number): Promise<boolean> {
  await waitFor(() => { if (announce() !== said) return; const button = screen.getAllByRole('button', { name: '帮我做这一步' })[0]!; expect(button.hasAttribute('disabled')).toBe(false); fireEvent.click(button); });
  let ready = 0; const done = () => announce() !== said || view() !== null || (patience === undefined && seen() !== null);
  await waitFor(() => { const button = screen.queryAllByRole('button', { name: '帮我做这一步' })[0]; ready = button && !button.hasAttribute('disabled') ? ready || Date.now() : 0; expect(done() || (ready && Date.now() - ready > (patience !== undefined && seen() ? patience : 4000))).toBeTruthy(); }, { timeout: 30_000 });
  return done();
}
export const help = async (...texts: string[]) => { for (const text of texts) { await step(text); const said = announce(); for (let tries = 0; tries < 4 && !await pressHelp(said); tries++); } };
/** 从组件箱拿一张，返回它的编号。 */
export async function take(kind: string) { const before = shown(); fireEvent.click(await waitFor(() => { const found = find(`[data-add="${kind}"]`); expect(found?.hasAttribute('disabled')).toBe(false); return found!; })); return waitFor(() => { const added = shown().filter(id => !before.includes(id)); expect(added).toHaveLength(1); return added[0]!; }); }
/** 点两头接一根线。写口的名字，和读屏念的一样：“call 输出 text”“工具执行 输入 进入”“输入块 进入”。 */
export function wire(from: string, to: string) { for (const name of [from, to]) fireEvent.click(within(page()).getByLabelText(name)); }
/** 选中几样：先点一张，按住 Shift 接着点。 */
export function pick(...ids: string[]) { fireEvent.click(find('.react-flow__pane')!); ids.forEach((id, i) => { if (i === 1) fireEvent.keyDown(document, { key: 'Shift', code: 'ShiftLeft', shiftKey: true }); fireEvent.click(card(id), { shiftKey: i > 0 }); }); fireEvent.keyUp(document, { key: 'Shift', code: 'ShiftLeft' }); }
export const collect = (...ids: string[]) => { pick(...ids); fireEvent.click(screen.getByRole('button', { name: '收成模块' })); };
export const enter = (kind: string) => { fireEvent.doubleClick(card(`module-${kind}`)); expect(find('.canvas-module-bar')).toBeTruthy(); };
export const back = () => { fireEvent.click(find('.canvas-module-back')!); expect(find('.canvas-module-bar')).toBeNull(); };
export const remove = (id: string) => { pick(id); fireEvent.keyDown(card(id), { key: 'Delete', code: 'Delete' }); };

/** 这一步要接的那根，画布上哪些口亮着、圈着哪一块。 */
export const lit = () => all('.canvas-port[data-hinted=true]').map(port => [...port.querySelectorAll('[aria-label]')].map(item => item.getAttribute('aria-label')!).find(name => / (输入|输出) |^输[入出]块 /.test(name))!).sort();
export const ringed = () => all('.react-flow__node').flatMap(node => node.querySelector('.canvas-spot-tag') ? [`${node.dataset.id}：${node.querySelector('.canvas-spot-tag')!.textContent}`] : []);
export const bar = () => find('.canvas-module-bar')?.textContent ?? '';
export const read = async (title: string) => { await waitFor(() => expect(document.querySelector('.coach-bubble h4')?.textContent).toBe(title), { timeout: 20_000 }); await press('看完了'); };
export const onward = async (task: string, name: string) => { await step(`${task} 完成`); const from = task === '导入' ? find('.guide-rail')! : await screen.findByRole('dialog', { name: /完成$/ }); fireEvent.click(await within(from).findByRole('button', { name })); };
/** 一路点“帮我做这一步”，直到这个任务做完，或者到了写着 stop 的那一步。要看的步骤点两下：先翻到那一页，再点“看完了”；打开的窗口看过就关上。 */
export async function through(stop?: string) {
  const over = () => /这个任务做完了|这一关通关了/.test(announce()) || Boolean(stop && announce().includes(stop));
  for (let clicks = 0; clicks < 60 && !over(); clicks++) {
    await pressHelp(announce(), 300);
    const opened = view(); if (opened) { fireEvent.click(within(opened).getByRole('button', { name: '关闭' })); await waitFor(() => expect(view()).toBeNull()); }
  }
  expect(over()).toBe(true);
}
