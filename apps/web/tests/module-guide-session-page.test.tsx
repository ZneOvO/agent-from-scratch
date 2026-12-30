// @vitest-environment jsdom
// 会话关的引导带着模块的步骤，整张页面上走一遍（docs/plans/learner-experience/modules-tasks.md 第四、五节）。
// 各关还没换上这两种步骤，这里自备几步：第五关任务 2 先进“工具执行”看看，任务 4 把回信以后的几样收成“答复处理”、进去看看再回来。别的步骤都是第五关原来的。
// 一条自己动手，和模块有关的步骤一步都不点“帮我做这一步”；一条全点。都从第四关的完成页进第五关，不刷新。
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { press } from './demo-walk';
import { MODULES_MET_KEY } from '../src/levels/guide/module-intros';
import { announce, back, bar, card, enter, find, help, lit, onward, open, pick, ringed, shown, step, take, through, wire } from './modules-walk';

vi.mock('../src/levels/session/levels', async original => {
  const actual = await original<typeof import('../src/levels/session/levels')>(), { moduleStep } = await import('../src/levels/session/guide');
  const level = actual.sessionGuidedLevel('session-control')!, own = { ...level, tasks: level.tasks.map(task => ({ ...task, steps: task.steps.flatMap(item =>
    item.id === 'wire-save-tool' ? [{ id: 'visit-tools', text: '双击“工具执行”，进去看看，再回来', hint: '去取资料和放结果，都在里面。', ...moduleStep({ does: 'enter', module: 'tools', back: true }) }, item]
    : item.id === 'wire-take-answer' ? [item, { id: 'collect', text: '把回信以后的几样收成一个模块', hint: '按住 Shift 点亮着的几样，再点“收成模块”。', ...moduleStep({ does: 'collect', module: 'answer' }) }, { id: 'visit-answer', text: '双击“答复处理”，进去看看，再回来', hint: '里面原样都在。', ...moduleStep({ does: 'enter', module: 'answer', back: true }) }]
    : [item]) })) };
  return { ...actual, sessionGuidedLevel: (id: string) => id === 'session-control' ? own : actual.sessionGuidedLevel(id) };
});

const VISIT = '双击“工具执行”，进去看看，再回来', COLLECT = '把回信以后的几样收成一个模块', LOOK = '双击“答复处理”，进去看看，再回来';
const intro = (name: string) => screen.queryByRole('dialog', { name });
const met = async (name: string) => { const dialog = await screen.findByRole('dialog', { name }); fireEvent.click(within(dialog).getByRole('button', { name: '知道了' })); await waitFor(() => expect(intro(name)).toBeNull()); return dialog; };
const tab = (name: string) => fireEvent.click(screen.getByRole('tab', { name: new RegExp(`^${name}`) })), wiring = async () => { tab('接线'); await waitFor(() => expect(find('.session-wiring .canvas-node')).toBeTruthy()); };
const idle = () => waitFor(() => expect(screen.getAllByRole('button', { name: '帮我做这一步' })[0]!.hasAttribute('disabled')).toBe(false));
/** 画布要是会动，这时候也动完了。 */
const quiet = () => act(() => new Promise<void>(resolve => { setTimeout(resolve, 300); }));
/** “卡住了”里还空着的口，点卡的名字。 */
const stuck = (name: string) => { const list = find('.guide-stuck')!; const link = [...list.querySelectorAll<HTMLElement>('button.guide-link')].find(item => item.textContent === name); if (!link) throw Error(`“卡住了”里没有 ${name}：${list.textContent}`); fireEvent.click(link); };
/** 下一个任务，第一步“先在 A 上跑一次”点“帮我做这一步”。 */
const next = async (title: string, first: string) => { await press(`下一个任务：${title}`); await waitFor(() => expect(announce()).not.toContain('这个任务做完了'), { timeout: 20_000 }); await through(first); };
/** 画布得有大小，点名字才跳得过去。 */
const sized = () => { vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1300); vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(800); };
/** 第四关点“帮我做这一步”走完，从完成页进第五关，做完任务 1。模块介绍都当没看过。 */
async function intoFive() {
  open('build-loop'); sized(); localStorage.removeItem(MODULES_MET_KEY); await through('导入 完成'); await onward('导入', '下一个任务：看完再回'); await through('让她说完就记'); await met('数据线和执行线');
  await through('任务 1 完成'); await onward('任务 1', '下一个任务：查完再查'); await through('任务 2 完成'); await onward('任务 2', '下一个任务：顺着查到底'); await help('把 Tool Use 和它后面那张收成一个模块'); await met('工具执行'); await through('收好信'); await help('收好信');
  // 正在存的时候整页都点不动：等目录里第五关点得动了再点。
  const over = await screen.findByRole('dialog', { name: '这一关通关了' }, { timeout: 20_000 }); await waitFor(() => expect(document.querySelectorAll<HTMLButtonElement>('.course-level')[4]!.disabled).toBe(false), { timeout: 20_000 }); fireEvent.click(within(over).getByRole('button', { name: '进入第五关' })); await screen.findByRole('region', { name: '第五关工作区' }, { timeout: 30_000 });
  await waitFor(() => expect(announce()).not.toBe(''), { timeout: 30_000 }); await through();
}

it('自己动手：进“工具执行”看看再回来，“卡住了”跳进模块只跳一次，回信那几样收成“答复处理”，跑一次', async () => {
  await intoFive(); await next('记进登记簿', VISIT);
  // 替他收好带过来的模块，不弹介绍。去接线停在外面，把该进的模块圈出来；进去还不算，出来了才打勾。
  await press('去接线'); await waitFor(() => expect(find('.session-wiring .canvas-node')).toBeTruthy()); expect(intro('工具执行')).toBeNull(); expect(intro('上下文组装')).toBeNull(); expect(bar()).toBe('');
  expect(ringed()).toEqual(['module-tools：双击进去']); enter('tools'); await waitFor(() => expect(bar()).toContain('先回到上一层')); expect(announce()).toContain(VISIT); back(); await step('资料取回来，先记一笔');
  // 接下来里外各接一段：停在外面，亮着外面那一段的两个口，先不圈它。
  await waitFor(() => expect(lit()).toEqual(['call 输出 response', '工具执行 输入 原始响应'])); expect(ringed()).toEqual([]); expect(card('module-tools').textContent).toContain('原始响应'); enter('tools'); expect(ringed()).toEqual([]);
  const id = (kind: string) => shown().find(item => item.startsWith(kind))!, got = id('round-append'), save = await take('session.save'); await idle(); back();
  // “卡住了”里点名字，直接跳进模块；回到外面，翻到别的页再翻回来，停在外面。再点一次名字，照样再跳。
  stuck('保存会话'); await waitFor(() => expect(bar()).toContain('第五关›工具执行')); expect(shown()).toContain(save); back();
  tab('会话'); expect(find('.session-wiring .canvas-node')).toBeNull(); await wiring(); expect(bar()).toBe(''); expect(shown()).toContain('module-tools');
  stuck('保存会话'); await waitFor(() => expect(bar()).toContain('第五关›工具执行'));
  wire(`${got} 输出 next`, `${save} 输入 enter`); wire(`${save} 输出 next`, '输出块 再转一圈'); wire('tool 输出 results', `${save} 输入 results`); wire('输入块 原始响应', `${save} 输入 response`);
  expect(announce()).toContain('资料取回来，先记一笔'); back();
  // 原始响应要从外面穿进去，两头各接一半。里面那半接了，差外面的：点它停在外面。倒过来，外面那半接了，差里面的：点它进到里面。
  stuck('工具执行'); await quiet(); expect(bar()).toBe(''); await idle(); fireEvent.click(find('[aria-label="撤销"]')!); wire('call 输出 response', '工具执行 输入 原始响应');
  stuck('工具执行'); await waitFor(() => expect(bar()).toContain('第五关›工具执行')); wire('输入块 原始响应', `${save} 输入 response`); await step('回信寄出去之前，也记一笔'); back();
  // 这一步都在外面接，不圈模块。
  expect(ringed()).toEqual([]); const branch = id('branch-tools'), answer = await take('session.save'); wire(`${branch} 输出 false`, `${answer} 输入 enter`); wire(`${answer} 输出 next`, 'output 输入 enter'); wire('call 输出 response', `${answer} 输入 response`);
  await step('再在 A 上跑一次，看看登记簿'); await through(); await next('接着上次办', '把登记簿里的对话递给她'); await through();
  // 任务 4：回信那条路接好了，把那几样收成“答复处理”。要点的一起圈，点中一个少一个，选齐了才在“收成模块”上挂牌子。
  await next('客人补一句', '回信记好以后，也看一眼'); await through(COLLECT); await wiring(); fireEvent.click(find('.react-flow__pane')!); await waitFor(() => expect(ringed()).toHaveLength(3));
  const three = ringed().map(item => item.split('：')[0]!); expect(ringed().every(item => item.endsWith('：按住 Shift 点它'))).toBe(true); expect(three).toContain(answer); pick(...three); await waitFor(() => expect(find('.canvas-module-collect')!.parentElement!.textContent).toContain('点这里'));
  fireEvent.click(find('.canvas-module-collect')!); expect(shown()).toContain('module-answer'); const dialog = await met('答复处理'); expect(dialog.querySelectorAll('.intro-inside li').length).toBeGreaterThan(0);
  await step(LOOK); expect(ringed()).toEqual(['module-answer：双击进去']); enter('answer'); expect(shown()).toEqual(expect.arrayContaining(three)); await waitFor(() => expect(bar()).toContain('先回到上一层')); back(); await step('再在 A 上跑一次，再补一句');
  // 没有“拆开”；刚收完撤销了，退回没做，再收一次。
  await idle(); expect(card('module-answer').textContent).not.toContain('拆开'); await press('撤销'); await waitFor(() => expect(shown()).toEqual(expect.arrayContaining(three))); await step(COLLECT); await idle(); pick(...three); fireEvent.click(find('.canvas-module-collect')!); await step('再在 A 上跑一次，再补一句');
  await through(); expect(announce()).toContain('这个任务做完了');
}, 300_000);

it('点“帮我做这一步”：进、收、出都替他做，看得见；带着模块走完第五关的五个任务', async () => {
  const errors = vi.spyOn(console, 'error');
  await intoFive(); await next('记进登记簿', VISIT); await press('帮我做这一步'); await waitFor(() => expect(bar()).toContain('第五关›工具执行')); expect(announce()).toContain(VISIT);
  await press('帮我做这一步'); await step('资料取回来，先记一笔'); expect(bar()).toBe('');
  // 卡自己拿进去放好了，人又出来了，请她接：先进到里面再接，看得见接在哪。
  enter('tools'); const save = await take('session.save'); await idle(); back(); await press('帮我做这一步'); await waitFor(() => expect(bar()).toContain('第五关›工具执行')); expect(shown()).toContain(save); await step('回信寄出去之前，也记一笔'); await through(); await next('接着上次办', '把登记簿里的对话递给她'); await through();
  await next('客人补一句', COLLECT); await help(COLLECT); expect(shown()).toContain('module-answer'); await met('答复处理');
  await step(LOOK); await press('帮我做这一步'); await waitFor(() => expect(bar()).toContain('第五关›答复处理')); await press('帮我做这一步'); await step('再在 A 上跑一次，再补一句'); await through();
  await next('再排一件', '寄出去之前，看看还有没有在排队的事'); await through(); expect(announce()).toContain('这个任务做完了');
  // 替他进出模块，不在画面画到一半的时候插进去。
  expect(errors.mock.calls.map(call => String(call[0])).filter(text => text.includes('flushSync'))).toEqual([]);
}, 300_000);
