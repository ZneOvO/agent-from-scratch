// @vitest-environment jsdom
// 第八轮走查第 2 条，和第六关的几处小毛病，在整张页面上做一遍（docs/plans/learner-experience/walk-8-fixes.md 第二节）。
// 回复是演示里预设好的，别的和学习者看到的一样。
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { expect, it } from 'vitest';
import { announce, find, help, open, page, step, through } from './modules-walk';
import { press } from './demo-walk';

const tab = (name: RegExp) => fireEvent.click(screen.getByRole('tab', { name }));
const panel = () => within(page()).getByRole('region', { name: '上下文' });
const compact = () => within(panel()).getByRole('button', { name: '压缩' }) as HTMLButtonElement;
const alerts = () => screen.queryAllByRole('alert').map(item => item.textContent).join('\n');
/** 引导眼下这一步写的。 */
const now = () => find('.guide-steps > li[data-state="now"]')?.textContent ?? '';
const box = () => within(page()).getByLabelText('当前任务文本') as HTMLTextAreaElement;
/** 右边一行写的数，例如“工具结果”那一行的。 */
const share = (part: string) => panel().querySelector(`details[data-part="${part}"] summary`)!.children[2]!.textContent!.replace('约 ', '');

it('同一份资料，引导里、右边“现在”、前一次调用是一个数；字已经填在框里，就叫他直接点“开始运行”', async () => {
  open('context-management'); await waitFor(() => expect(announce()).toContain('任务 1 ·'), { timeout: 30_000 });
  // 还没有会话，框也没有：照旧叫他用示例文字。
  expect(now()).toContain('用示例文字让她读第一份资料'); expect(now()).not.toContain('字已经填好了');
  await help('新建一个会话'); await step('看看这一份占了多少');
  // 引导里说的、右边“现在”那一页、前一次调用，是同一份资料，三处一个数。
  const first = /这一份约占 ([\d,]+)，窗口一共 12,000。/.exec(now())?.[1]; expect(first).toBeTruthy(); expect(share('toolResult')).toBe(first);
  fireEvent.click(within(panel()).getByRole('button', { name: '上一次' })); expect(share('toolResult')).toBe(first);
  await help('看看这一份占了多少'); await step('用新的示例文字再跑一次'); tab(/^会话/); await waitFor(() => expect(box().value).not.toBe('')); expect(now()).toContain('字已经填好了，直接点“开始运行”。');
  // 自己改过，就不说填好了。
  const sample = box().value; fireEvent.change(box(), { target: { value: '自己写的' } }); expect(now()).not.toContain('字已经填好了'); fireEvent.change(box(), { target: { value: sample } }); expect(now()).toContain('字已经填好了');
}, 60_000);

it('压缩没接好、接好了还没压缩、压缩过了：红字、按钮、灰字说的一致', async () => {
  open('context-management'); await waitFor(() => expect(announce()).toContain('任务 1 ·'), { timeout: 30_000 });
  await through(); await press('下一个任务：写成摘要'); await waitFor(() => expect(announce()).not.toContain('这个任务做完了')); await through('把旧内容写成摘要'); tab(/^会话/);

  // 1. 没接好：红字不叫他现在就压缩，按钮是灰的，灰字说先去接。点“接线页”就过去。
  await waitFor(() => expect(panel().textContent).toContain('超出窗口')); expect(panel().textContent).toContain('还会超出教学窗口停下来。压缩还没接好，先去接。'); expect(panel().textContent).not.toContain('先压缩。');
  expect(compact().disabled).toBe(true); expect(panel().textContent).toContain('先把压缩接好，在接线页。');
  fireEvent.click(within(panel()).getByRole('button', { name: '接线页' })); await waitFor(() => expect(find('.session-wiring .canvas-node')).toBeTruthy()); tab(/^会话/);

  // 2. 接好了，还没收成模块、也没压缩：红字叫他压缩，按钮亮着，灰字没了。
  await help('把旧内容写成摘要'); await step('把这一串收成一个模块'); tab(/^会话/); await waitFor(() => expect(compact().disabled).toBe(false));
  expect(panel().textContent).toContain('还会超出教学窗口停下来。先压缩。'); expect(panel().textContent).not.toContain('接线页'); expect(alerts()).not.toContain('压缩还没接好');

  // 3. 压缩过了：红字收掉。两个数说清只算对话，和上面的总数差的就是系统提示和工具定义。
  await help('把这一串收成一个模块'); await step('点“压缩”'); tab(/^会话/); await waitFor(() => expect(compact().disabled).toBe(false)); await act(async () => { fireEvent.click(compact()); }); await waitFor(() => expect(panel().textContent).toContain('已压缩：约'), { timeout: 20_000 });
  const text = panel().textContent!; expect(text).not.toContain('放不下了：'); expect(text).toContain('这两个数只算对话，系统提示和工具定义不在里面。');
  const number = (value: string) => Number(value.replaceAll(',', '')); expect(number(/约 ([\d,]+) \/ 12,000/.exec(text)![1]!)).toBe(number(/→ 约 ([\d,]+) token/.exec(text)![1]!) + number(share('system')) + number(share('tools')));
}, 120_000);
