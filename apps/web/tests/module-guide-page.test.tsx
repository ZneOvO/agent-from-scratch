// @vitest-environment jsdom
// 画布关的引导带着模块的步骤，整张页面上走一遍（docs/plans/learner-experience/modules-tasks.md 第四、五节）。
// 各关还没换上这两种步骤，这里自备几步：第二关末尾收成“上下文组装”、进去看看再回来，第三关进到里面改工牌，第四关收成“工具执行”。别的步骤都是各关原来的。
// 一条全自己动手，一步都不点“帮我做这一步”；一条全点。两条都从前一关的完成页进后一关，不刷新。
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { press } from './demo-walk';
import { MODULES_MET_KEY } from '../src/levels/guide/module-intros';
import { announce, back, bar, card, collect, enter, find, help, onward, open, pick, read, refresh, ringed, shown, step, through } from './modules-walk';

vi.mock('../src/levels/canvas', async original => {
  const actual = await original<typeof import('../src/levels/canvas')>(), { moduleStep } = await import('../src/levels/canvas/guide');
  type Level = NonNullable<ReturnType<typeof actual.guidedLevel>>; type Steps = Level['tasks'][number]['steps'];
  const change = (id: string, steps: (task: string, steps: Steps) => Steps): [string, Level] => { const level = actual.guidedLevel(id)!; return [id, { ...level, tasks: level.tasks.map(task => ({ ...task, steps: steps(task.title, task.steps) })) }]; };
  const levels = new Map([
    change('compose-messages', (task, steps) => task !== '换一位客人' ? steps : [
      { id: 'collect', text: '把备消息的四样收成一个模块', hint: '按住 Shift 点亮着的四样，再点“收成模块”。', ...moduleStep({ does: 'collect', module: 'context' }) },
      { id: 'visit', text: '双击“上下文组装”，进去看看，再回来', hint: '里面原样都在。', ...moduleStep({ does: 'enter', module: 'context', back: true }) }, ...steps]),
    change('call-tools', (task, steps) => task !== '先听听她怎么答' ? steps : steps.filter(item => item.id !== 'group' && item.id !== 'peek').map(item => item.id === 'clear-format' ? { ...item, text: '进到“上下文组装”里，把工牌上登记单的格式要求删掉' } : item)),
    change('build-loop', (task, steps) => task !== '顺着查到底' ? steps : [{ id: 'collect', text: '把 Tool Use 和它后面那张收成一个模块', hint: '这两样是一件事。', ...moduleStep({ does: 'collect', module: 'tools' }) }, ...steps]),
  ]);
  return { ...actual, guidedLevel: (id: string) => levels.get(id) ?? actual.guidedLevel(id) };
});

const STEPS = ['把备消息的四样收成一个模块', '双击“上下文组装”，进去看看，再回来', '进到“上下文组装”里，把工牌上登记单的格式要求删掉', '把 Tool Use 和它后面那张收成一个模块'] as const;
const intro = (name: string) => screen.queryByRole('dialog', { name });
const met = async (name: string) => { const dialog = await screen.findByRole('dialog', { name }); fireEvent.click(within(dialog).getByRole('button', { name: '知道了' })); await waitFor(() => expect(intro(name)).toBeNull()); return dialog; };
/** 目录里那一关点得动了没有：正在存的时候，整页都点不动，点了没有动静。 */
const opened = (number: number) => waitFor(() => { const entry = document.querySelectorAll<HTMLButtonElement>('.course-level')[number - 1]!; expect(entry.disabled).toBe(false); return entry; }, { timeout: 20_000 });
const passOn = async (level: string, number: number) => { const dialog = await screen.findByRole('dialog', { name: '这一关通关了' }, { timeout: 20_000 }); await opened(number); fireEvent.click(within(dialog).getByRole('button', { name: `进入${level}` })); };
/** 改了组件要存一下，那一会儿画布点不动。 */
const free = () => waitFor(() => expect(find('.teaching-canvas')!.closest('[inert]')).toBeNull());
/** 打开以后把“模块介绍看过了”忘掉：这里就要看它弹。 */
const begin = (levelId: string) => { open(levelId); localStorage.removeItem(MODULES_MET_KEY); };
/** 第二关做到最后一个任务。前面几步和模块没关系，点“帮我做这一步”。 */
async function throughTwo() {
  await through('导入 完成'); await onward('导入', '下一个任务：工牌'); await through('任务 1 完成'); await onward('任务 1', '放进聊天记录，去下一个任务');
  await through('任务 2 完成'); await onward('任务 2', '放进聊天记录，去下一个任务'); await through('把登记单的格式写进工牌'); await met('JSON 是什么'); await through('任务 3 完成'); await onward('任务 3', '下一个任务：换一位客人');
}

it('自己动手：第二关收成“上下文组装”、进去看看再回来，进第三关还收着，照着圈进去改工牌，跑一次', async () => {
  begin('compose-messages'); await throughTwo(); await step(STEPS[0]);
  // 要点的几样一起圈，点中一个少一个；选齐了才在“收成模块”上挂牌子。
  const four = shown().filter(id => id !== 'call' && id !== 'output'); expect(four).toHaveLength(4); fireEvent.click(find('.react-flow__pane')!); await waitFor(() => expect(ringed()).toEqual(four.map(id => `${id}：按住 Shift 点它`)));
  pick(...four.slice(0, 3)); await waitFor(() => expect(ringed()).toHaveLength(1)); expect(find('.canvas-module-collect')?.textContent ?? '').not.toContain('点这里');
  pick(...four); await waitFor(() => expect(find('.canvas-module-collect')!.parentElement!.textContent).toContain('点这里')); expect(announce()).toContain(STEPS[0]);
  fireEvent.click(find('.canvas-module-collect')!); expect(shown().sort()).toEqual(['call', 'module-context', 'output']);
  // 收成了：打勾，弹一次介绍。
  const dialog = await met('上下文组装'); expect(dialog.textContent).toContain('没有输入。要用的几样，里面都有。'); expect(dialog.querySelectorAll('.intro-inside li')).toHaveLength(4);
  // 进去还不算，圈着叫他出来；出来了才打勾。
  await step(STEPS[1]); expect(ringed()).toEqual(['module-context：双击进去']); enter('context'); await waitFor(() => expect(bar()).toContain('先回到上一层')); expect(announce()).toContain(STEPS[1]);
  back(); await step('点“运行”，回这封信'); expect(ringed()).toEqual([]);
  // 拆开以后不催他再收，也不倒回去；撤销回来，介绍不再弹。
  fireEvent.click([...card('module-context').querySelectorAll('button')].find(button => button.textContent === '拆开')!); await waitFor(() => expect(shown()).toHaveLength(6)); expect(announce()).toContain('点“运行”，回这封信');
  await press('撤销'); await waitFor(() => expect(shown()).toContain('module-context')); expect(intro('上下文组装')).toBeNull();
  await press('运行'); await step('收好信，结束这一关'); await press('收好信'); await passOn('第三关', 3);
  // 不刷新直接进来：带过来的模块不算刚收成的，不弹介绍；要改的工牌在里面，先圈出模块，进去再圈工牌。
  await step(STEPS[2]); expect(shown()).toContain('module-context'); expect(intro('上下文组装')).toBeNull(); expect(ringed()).toEqual(['module-context：双击进去']);
  enter('context'); await waitFor(() => expect(ringed()).toHaveLength(1)); expect(ringed()[0]).toMatch(/^system/); expect(announce()).toContain(STEPS[2]);
  fireEvent.click(find('.react-flow__node[data-id^="system"] .canvas-node-inspect')!); const field = await waitFor(() => { const found = find('textarea[aria-label="系统提示"]'); expect(found).toBeTruthy(); return found!; });
  fireEvent.change(field, { target: { value: '你叫小艾，在 AI 驿站接待客人。' } }); fireEvent.click(screen.getByRole('button', { name: '关闭组件详情' }));
  await step('点“运行”，听听她怎么答'); await waitFor(() => expect(find('.component-details')).toBeNull()); await free(); back(); await press('运行'); await step('看看她这次收到了什么');
  // 刷新以后还在这一步，模块还收着。
  await refresh(); await step('看看她这次收到了什么'); expect(shown()).toContain('module-context');
}, 300_000);

it('点“帮我做这一步”：收、进、出都替他做，看得见；带着模块走完第三、四关，在第四关收成“工具执行”', async () => {
  begin('compose-messages'); await throughTwo(); await help(STEPS[0]); expect(shown().sort()).toEqual(['call', 'module-context', 'output']); await met('上下文组装');
  // 进去看看再回来，要点两下：先进去，看得见里面，再出来。
  await step(STEPS[1]); await press('帮我做这一步'); await waitFor(() => expect(bar()).toContain('第二关›上下文组装')); expect(announce()).toContain(STEPS[1]);
  await press('帮我做这一步'); await step('点“运行”，回这封信'); expect(find('.canvas-module-bar')).toBeNull();
  await help('点“运行”，回这封信', '收好信，结束这一关'); await passOn('第三关', 3);
  // 要改的在里面：先进去再写。
  await step(STEPS[2]); await press('帮我做这一步'); await step('点“运行”，听听她怎么答'); expect(bar()).toContain('第三关›上下文组装');
  await help('点“运行”，听听她怎么答', '看看她这次收到了什么'); await read('没有《寄信须知》的原文');
  // 第三关余下的步骤都是原来的，“上下文组装”一路收着。
  await onward('导入', '下一个任务：给她工具目录'); await through('任务 1 完成'); await onward('任务 1', '下一个任务：她说要用工具'); await through('任务 2 完成'); await onward('任务 2', '下一个任务：让工具去取'); await through('任务 3 完成'); await onward('任务 3', '下一个任务：先后由您定');
  await step('接执行线：LLM Call 做完，轮到 Tool Use'); await met('数据线和执行线'); await through('收好信'); await help('收好信'); expect(shown()).toContain('module-context'); await passOn('第四关', 4);
  // 第四关原来的步骤也替得动：“把原来的消息交给循环历史”要接的口在“上下文组装”里，里面早接好了，接外面那半截就通。
  await step('点“运行”，听听她怎么答'); expect(shown()).toContain('module-context'); await through('导入 完成'); await onward('导入', '下一个任务：看完再回');
  await through('任务 1 完成'); await onward('任务 1', '下一个任务：查完再查'); await through('任务 2 完成'); await onward('任务 2', '下一个任务：顺着查到底');
  await help(STEPS[3]); await met('工具执行'); expect(shown()).toEqual(expect.arrayContaining(['module-context', 'module-tools'])); expect(card('module-tools').textContent).toContain('2 样');
  await through('收好信'); await help('收好信'); expect(await screen.findByRole('dialog', { name: '这一关通关了' })).toBeTruthy();
}, 300_000);

it('在模块里点过“在画布上找到它”，回到外面换关再回来，停在外面：跳过一次就忘掉', async () => {
  begin('call-tools'); vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1300); vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(800);
  await step(STEPS[2]); collect(...shown().filter(id => id !== 'call' && id !== 'output')); await met('上下文组装'); enter('context');
  fireEvent.click(find('.react-flow__node[data-id^="system"] .canvas-node-inspect')!); await press('在画布上找到它'); fireEvent.click(screen.getByRole('button', { name: '关闭组件详情' })); await waitFor(() => expect(find('.component-details')).toBeNull()); expect(bar()).toContain('第三关›上下文组装'); back();
  // 从目录去第二关，再回来。
  for (const number of [2, 3]) { fireEvent.click(await opened(number)); await waitFor(() => expect(document.querySelectorAll('.course-level')[number - 1]!.getAttribute('aria-current')).toBe('step')); }
  await waitFor(() => expect(shown()).toContain('module-context')); await step(STEPS[2]); await new Promise(resolve => setTimeout(resolve, 300)); expect(bar()).toBe('');
}, 120_000);
