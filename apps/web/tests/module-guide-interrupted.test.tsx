// @vitest-environment jsdom
// “进去看看，再回来”做到一半被打断：人还在模块里就刷新、就换关，再开都在外面，这一步得算做完；浏览器存不进东西，画布不能一遍遍重开。
// 这两步在第二关最后才有，走过去太远，这里自备，放在第三关、第五关的头一个任务最前面。两关都从自己的演示打开：第三关先收成“上下文组装”，第五关打开时模块已经收着。
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { press } from './demo-walk';
import { announce, back, bar, collect, enter, find, open, refresh, ringed, shown, step } from './modules-walk';

/** 真的第三关一打开就收好了。这里要他自己收，所以前三关的画布不替他收。 */
vi.mock('../src/editor/modules', async original => {
  const actual = await original<typeof import('../src/editor/modules')>();
  return { ...actual, gatherModules: (graph: Parameters<typeof actual.gatherModules>[0], groups: Parameters<typeof actual.gatherModules>[1]) => graph.nodes.some(node => node.kind === 'round.append') ? actual.gatherModules(graph, groups) : [...groups] };
});
vi.mock('../src/levels/canvas', async original => {
  const actual = await original<typeof import('../src/levels/canvas')>(), { moduleStep } = await import('../src/levels/canvas/guide');
  const level = actual.guidedLevel('call-tools')!, own = { ...level, tasks: level.tasks.map((task, at) => at ? task : { ...task, steps: [{ id: 'collect', text: '把备消息的四样收成一个模块', hint: '', ...moduleStep({ does: 'collect', module: 'context' }) }, { id: 'visit', text: '双击“上下文组装”，进去看看，再回来', hint: '', ...moduleStep({ does: 'enter', module: 'context', back: true }) }, ...task.steps] }) };
  return { ...actual, guidedLevel: (id: string) => id === 'call-tools' ? own : actual.guidedLevel(id) };
});
vi.mock('../src/levels/session/levels', async original => {
  const actual = await original<typeof import('../src/levels/session/levels')>(), { moduleStep } = await import('../src/levels/session/guide');
  const level = actual.sessionGuidedLevel('session-control')!, own = { ...level, tasks: level.tasks.map((task, at) => at ? task : { ...task, steps: [{ id: 'visit', text: '双击“工具执行”，进去看看，再回来', hint: '', ...moduleStep({ does: 'enter', module: 'tools', back: true }) }, ...task.steps] }) };
  return { ...actual, sessionGuidedLevel: (id: string) => id === 'session-control' ? own : actual.sessionGuidedLevel(id) };
});

const COLLECT = '把备消息的四样收成一个模块', VISIT = '双击“上下文组装”，进去看看，再回来', TOOLS = '双击“工具执行”，进去看看，再回来';
const entry = (number: number) => document.querySelectorAll<HTMLButtonElement>('.course-level')[number - 1]!;
/** 从目录去那一关。正在存的时候点了没有动静，过一会儿再点。 */
const go = (number: number) => waitFor(() => { const there = entry(number); if (there.getAttribute('aria-current') !== 'step' && !there.disabled) fireEvent.click(there); expect(there.getAttribute('aria-current')).toBe('step'); });
/** 手上的都存好了：目录又点得动，“帮我做这一步”又能按。 */
const idle = () => waitFor(() => { expect(entry(3).disabled).toBe(false); expect(screen.getAllByRole('button', { name: '帮我做这一步' })[0]!.hasAttribute('disabled')).toBe(false); });
/** 画布在外面，模块收着；这一步算做完了，也没退回“收成模块”。先等画布出来：刚打开的一瞬间，念的还不是这一关的步骤。 */
const past = async (module: string) => { await waitFor(() => expect(shown()).toContain(`module-${module}`)); await waitFor(() => expect(announce()).not.toBe('')); await idle(); expect(bar()).toBe(''); await waitFor(() => { expect(announce()).not.toContain('收成一个模块'); expect(announce()).not.toContain('进去看看，再回来'); }, { timeout: 3000 }); };
const context = () => shown().filter(id => id !== 'call' && id !== 'output');

it('第三关：没进去过就刷新，还在这一步；进去了没出来就刷新，回到外面，这一步算做完，“帮我做这一步”接着往下做', async () => {
  open('call-tools'); await step(COLLECT); collect(...context()); await step(VISIT); await idle();
  await refresh(); await step(VISIT); await idle(); expect(ringed()).toEqual(['module-context：双击进去']);
  enter('context'); await waitFor(() => expect(bar()).toContain('先回到上一层')); await idle();
  await refresh(); await past('context');
  const said = announce(); await idle(); await press('帮我做这一步'); await waitFor(() => expect(announce()).not.toBe(said));
}, 120_000);

it('第三关：进去了没出来就换到第二关，再回来，在外面，这一步算做完', async () => {
  open('call-tools'); await step(COLLECT); collect(...context()); await step(VISIT); enter('context'); await waitFor(() => expect(bar()).toContain('先回到上一层')); await idle();
  await go(2); await waitFor(() => { expect(shown()).toContain('call'); expect(shown()).not.toContain('module-context'); expect(announce()).not.toBe(''); }); await go(3); await past('context');
}, 120_000);

it('第五关：进去了没出来就刷新，回到外面，这一步算做完', async () => {
  const wiring = async () => { await waitFor(() => expect(announce()).not.toBe(''), { timeout: 30_000 }); fireEvent.click(screen.getAllByRole('tab', { name: /^接线/ })[0]!); await waitFor(() => expect(find('.session-wiring .canvas-node')).toBeTruthy()); await idle(); };
  open('session-control'); await wiring(); await step(TOOLS); expect(shown()).toContain('module-tools');
  enter('tools'); await waitFor(() => expect(bar()).toContain('先回到上一层')); await idle();
  await refresh(); await wiring(); await past('tools');
}, 120_000);

/** 数一数画布重开了几回：重开一回，就换一张新的。 */
function reopened() {
  const canvases = new Set<Element>(), look = () => { const now = find('.teaching-canvas'); if (now) canvases.add(now); }; look();
  const watch = new MutationObserver(look); watch.observe(document.body, { childList: true, subtree: true });
  return { times: () => canvases.size - 1, stop: () => watch.disconnect() };
}
/** 从这时候起，浏览器存不进东西。only 给了，就只有带着这几个字的存不进。 */
const full = (only = '') => { const put = IDBObjectStore.prototype.put; return vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function (this: IDBObjectStore, value: unknown, ...rest) { if (JSON.stringify(value).includes(only)) throw new DOMException('fixture disk failure', 'QuotaExceededError'); return put.call(this, value, ...rest); }); };
const quiet = (time = 1500) => new Promise(resolve => setTimeout(resolve, time));

it('浏览器存不进东西：进去了却记不下来，画布只重开那一回，不会一遍遍重开', async () => {
  open('call-tools'); await step(COLLECT); collect(...context()); await step(VISIT); await idle(); const seen = reopened(), put = full('entered:context');
  enter('context'); await waitFor(() => expect(seen.times()).toBe(1)); await quiet();
  expect(seen.times()).toBe(1); expect(shown()).toContain('module-context'); expect(announce()).toContain(VISIT);
  put.mockRestore(); await idle(); enter('context'); await waitFor(() => expect(bar()).toContain('先回到上一层')); back(); await past('context'); seen.stop();
}, 120_000);

it('浏览器存不进东西：进去了没出来，再打开时存不进，画布也只重开那一回；存得进了，再进去一回就算', async () => {
  open('call-tools'); await step(COLLECT); collect(...context()); await step(VISIT); enter('context'); await waitFor(() => expect(bar()).toContain('先回到上一层')); await idle();
  await go(2); await idle(); const put = full(); await go(3); await waitFor(() => expect(shown()).toContain('module-context')); const seen = reopened(); await quiet(2500);
  expect(seen.times()).toBeLessThanOrEqual(1); expect(announce()).toContain(VISIT); expect(bar()).toBe('');
  put.mockRestore(); await idle(); enter('context'); await waitFor(() => expect(bar()).toContain('先回到上一层')); back(); await past('context'); seen.stop();
}, 120_000);
