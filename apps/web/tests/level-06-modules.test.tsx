// @vitest-environment jsdom
// 第六关的引导换成模块的说法，整张页面上自己动手走一遍（docs/plans/learner-experience/modules-tasks.md 第五节“第六关”）。
// 接线、收模块、进模块、点“压缩”以外的步骤点“帮我做这一步”。回复是演示里预设好的，别的和学习者看到的一样。
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { expect, it } from 'vitest';
import { press } from './demo-walk';
import { announce, back, bar, card, collect, enter, find, lit, notice, open, page, ringed, shown, step, take, through, wire } from './modules-walk';

const CHECK = '每次叫她之前，先看一眼用量', OVER = '超过了，先压缩，再接着转', COLLECT = '把这一串收成一个模块';
/** 引导眼下这一步写的：步骤、提示、“卡住了”。 */
const now = () => page().querySelector('.guide-steps > li[data-state="now"]')?.textContent ?? '';
const trouble = () => find('.guide-steps > li[data-state="now"] details p')?.textContent ?? '';
const wiring = async () => { fireEvent.click(screen.getByRole('tab', { name: /^接线/ })); await waitFor(() => expect(find('.session-wiring .canvas-node')).toBeTruthy()); };
/** 下一个任务，走到这一步，翻到接线页。 */
const task = async (title: string, first: string) => { await press(`下一个任务：${title}`); await waitFor(() => expect(announce()).not.toContain('这个任务做完了'), { timeout: 20_000 }); await through(first); await wiring(); };
/** 任务 2：自己拿三张，接成一串。返回划分历史、写摘要的 LLM Call、应用摘要。 */
async function chain() {
  const split = await take('context.split'), writer = await take('llm.call'), update = await take('context.update');
  wire(`${split} 输出 next`, `${writer} 输入 enter`); wire(`${writer} 输出 next`, `${update} 输入 enter`); wire(`${split} 输出 old`, `${writer} 输入 messages`); wire(`${split} 输出 recent`, `${update} 输入 recent`); wire(`${writer} 输出 text`, `${update} 输入 summary`);
  await step(COLLECT); return [split, writer, update] as const;
}

/** 会话页上能点就点。 */
const tap = (name: string) => waitFor(() => { const button = within(page()).getByRole('button', { name }); expect(button.hasAttribute('disabled')).toBe(false); fireEvent.click(button); });
const shrink = async () => { await tap('压缩'); await waitFor(() => expect(find('.chat-line')?.textContent).toContain('压缩了一次')); };

it('从第五关的完成页进来，不刷新：选错 LLM Call 说得清；收了不催接外面；任务 4 先进模块再接外面，两头分开说；五个任务走到通关', async () => {
  open('session-control'); await waitFor(() => expect(announce()).not.toBe(''), { timeout: 30_000 }); await through();
  const deliver = async (title: string) => { await press(`下一个任务：${title}`); await waitFor(() => expect(announce()).not.toContain('这个任务做完了'), { timeout: 20_000 }); await through('选择作品并评测'); await press('帮我做这一步'); fireEvent.click(await within(await screen.findByRole('dialog', { name: '选择作品并评测' }, { timeout: 20_000 })).findByRole('button', { name: '开始评测' })); await waitFor(() => expect(announce()).not.toContain('选择作品并评测'), { timeout: 20_000 }); await through(); };
  for (const title of ['记进登记簿', '接着上次办', '客人补一句', '再排一件']) { await press(`下一个任务：${title}`); await waitFor(() => expect(announce()).not.toContain('这个任务做完了'), { timeout: 20_000 }); await through(); }
  await deliver('交付小测'); fireEvent.click(await within(await screen.findByRole('dialog', { name: '这一关通关了' })).findByRole('button', { name: '进入第六关' })); fireEvent.click(within(await screen.findByRole('dialog', { name: /暴雨夜/ }, { timeout: 30_000 })).getByRole('button', { name: '跳过' }));
  await waitFor(() => expect(announce()).toContain('任务 1 ·'), { timeout: 20_000 }); await through();

  // 任务 2：三个模块从第五关带来，一进来就收着。那一串接好，轮到收模块。
  await task('写成摘要', '把旧内容写成摘要'); for (const kind of ['context', 'tools', 'answer']) expect(shown()).toContain(`module-${kind}`);
  const [split, writer, update] = await chain(); expect(now()).toContain('划分、写摘要、换上去，是同一件事。它叫“上下文压缩”。'); expect(trouble()).toContain('叫她的那张 LLM Call 留在外面');
  // 两张 LLM Call：圈的是写摘要的那张。选成叫她的那张，说清错的是哪张。
  fireEvent.click(find('.react-flow__pane')!); await waitFor(() => expect(ringed().map(item => item.split('：')[0]).sort()).toEqual([split, writer, update].sort()));
  collect(split, 'call', update); expect(notice()).toContain('有一张“LLM Call”选错了'); expect(shown()).toContain(split); expect(announce()).toContain(COLLECT);
  collect(split, writer, update); await step('点“压缩”，看前后差多少');
  // 外面一根都没接：不算错，不催，也不圈它；单独点“压缩”就能用。
  expect(card('module-compaction').textContent).not.toContain('还没'); expect(ringed()).toEqual([]);
  await press('去会话'); await shrink(); await step('用新的示例文字接着干'); await through(); expect(announce()).toContain('这个任务做完了');
  await press('下一个任务：取舍'); await waitFor(() => expect(announce()).not.toContain('这个任务做完了')); await through();

  // 任务 4 第 1 步：检查用量在里面，外面圈着该进的模块；不亮口（只有第五关任务 2 亮一回）。
  await task('自动压缩', CHECK); expect(now()).toContain('进到“上下文压缩”里改。没超过，照常叫她。'); expect(trouble()).toMatch(/^里面：.*叫她的那张在外面。外面：.*一张就够。$/); expect(ringed()).toEqual(['module-compaction：双击进去']); expect(lit()).toEqual([]);
  enter('compaction'); const check = await take('context.check'); wire('输入块 进入', `${check} 输入 enter`);
  // 故意接错：没超过，接到里面写摘要的那张。步骤不打勾；改到输出块上，还差外面。
  wire(`${check} 输出 under`, `${writer} 输入 enter`); expect(announce()).toContain(CHECK); wire(`${check} 输出 under`, '输出块 没超过'); wire(`${split} 输出 next`, `${writer} 输入 enter`); expect(announce()).toContain(CHECK); expect(bar()).toContain('外面还没接'); expect(now()).toContain('上下文压缩：“进入”，外面还没接');
  await waitFor(() => expect(now()).toContain('“没超过”这一路在里面接好了。'));
  back(); await waitFor(() => expect(now()).toContain('回到外面，每次叫她之前，先经过“上下文压缩”。')); expect(now()).not.toContain('进到“上下文压缩”里改。'); wire('history 输出 next', '上下文压缩 输入 进入'); wire('上下文压缩 输出 没超过', 'call 输入 enter'); await step(OVER);
  // 第 2 步：里外两头分开说。只接了里面，不打勾；外面接上才算。
  expect(now()).toContain('里面接好，外面也要接上。'); expect(trouble()).toMatch(/^里面：.*“压缩完”。外面：循环历史接到“进入”，“没超过”去叫她，“压缩完”再转一圈/); expect(ringed()).toEqual(['module-compaction：双击进去']);
  enter('compaction'); wire(`${check} 输出 over`, `${split} 输入 enter`); wire(`${update} 输出 next`, '输出块 压缩完'); expect(announce()).toContain(OVER); expect(now()).toContain('上下文压缩：“压缩完”，外面还没接');
  // 模块卡上写着“外面还没接”：回到外面，不再圈着它叫人进去（第七轮走查第 13 条）。
  back(); expect(card('module-compaction').textContent).toContain('外面还没接'); expect(ringed()).toEqual([]); wire('上下文压缩 输出 压缩完', 'history 输入 repeat'); await step('用示例文字让她把十三份重读一遍'); expect(trouble()).toContain('就到“上下文压缩”里双击“检查用量”调低一些'); await through(); expect(announce()).toContain('这个任务做完了');
  await deliver('交付公告'); expect(find('.guide-finished')?.textContent).toContain('这一关通关了');
}, 400_000);

it('收了又撤销，这一步退回没做，压缩过、接着干过也进不了下一个任务；再收一次就做完', async () => {
  open('context-management'); await waitFor(() => expect(announce()).not.toBe(''), { timeout: 30_000 }); await through();
  await task('写成摘要', '把旧内容写成摘要'); const three = await chain();
  // 收成了，又点“撤销”：模块没了，轮到的还是收这一步。
  collect(...three); await step('点“压缩”，看前后差多少'); await waitFor(() => expect(find('.guide-help')!.hasAttribute('disabled')).toBe(false)); fireEvent.click(find('[aria-label="撤销"]')!); await step(COLLECT); expect(shown()).not.toContain('module-compaction');
  fireEvent.click(screen.getByRole('tab', { name: /^会话/ })); await shrink(); await tap('示例文字：当前任务'); await tap('开始运行'); await waitFor(() => expect(find('.session-guide .guide-steps')!.querySelectorAll('li[data-state="done"]')).toHaveLength(4)); expect(announce()).toContain(COLLECT); expect(screen.queryByRole('button', { name: '下一个任务：取舍' })).toBeNull();
  await wiring(); collect(...three); await waitFor(() => expect(announce()).toContain('这个任务做完了')); expect(screen.getAllByRole('button', { name: '下一个任务：取舍' }).length).toBeGreaterThan(0);
  // 做完了又撤销：先叫他再收一次，别的勾都在，没有“下一个任务”；收好，照常进任务 3，任务 4 有模块可进。
  await waitFor(() => expect(find('[aria-label="撤销"]')!.hasAttribute('disabled')).toBe(false)); fireEvent.click(find('[aria-label="撤销"]')!); await step(COLLECT); expect(shown()).not.toContain('module-compaction');
  expect([...find('.session-guide .guide-steps')!.children].map(item => (item as HTMLElement).dataset.state)).toEqual(['done', 'done', 'now', 'done', 'done']); expect(screen.queryByRole('button', { name: '下一个任务：取舍' })).toBeNull();
  collect(...three); await waitFor(() => expect(announce()).toContain('这个任务做完了')); await press('下一个任务：取舍'); await waitFor(() => expect(announce()).not.toContain('这个任务做完了'), { timeout: 20_000 });
}, 200_000);
