// @vitest-environment jsdom
// 第八轮走查第 14 条，整张页面上看（docs/plans/learner-experience/walk-8-fixes.md）：第三关任务 4 两根执行线接好，提一句“整理”。
// 从头自己动手走到那一步、点“整理”收掉的，在 levels-02-04-by-hand.test.tsx。这里看别的几种情形：前面的任务点“帮我做这一步”，执行线自己接。
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { expect, it } from 'vitest';
import { ARRANGE_USED, coachSeen } from '../src/ui/coach-tour';
import { press } from './demo-walk';
import { announce, back, enter, find, onward, open, page, shown, step, through, wire } from './modules-walk';

const free = () => waitFor(() => expect(find('.teaching-canvas')!.closest('[inert]')).toBeNull());
const bubble = () => document.querySelector('.coach-bubble h4')?.textContent ?? null;
/** 气泡每一帧找一次要指的按钮：等过好几帧还没有，才算不提。 */
const quiet = async () => { await new Promise(resolve => setTimeout(resolve, 200)); expect(bubble()).toBeNull(); };
const runButton = () => screen.getAllByRole<HTMLButtonElement>('button', { name: '运行' })[0]!;
/** 走到任务 4，自己接上两根执行线。 */
async function wired() {
  await through('导入 完成'); await onward('导入', '下一个任务：给她工具目录'); await through('任务 1 完成'); await onward('任务 1', '下一个任务：她说要用工具'); await through('任务 2 完成'); await onward('任务 2', '下一个任务：让工具去取'); await through('任务 3 完成'); await onward('任务 3', '下一个任务：先后由您定');
  fireEvent.click(await within(await screen.findByRole('dialog', { name: '数据线和执行线' })).findByRole('button', { name: '知道了' })); await free(); const use = shown().find(id => id.startsWith('tools-execute'))!;
  await waitFor(() => expect(within(page()).queryByLabelText('call 输出 next')).toBeTruthy()); wire('call 输出 next', `${use} 输入 enter`); await step('再接一根'); await quiet(); wire(`${use} 输出 next`, 'output 输入 enter'); await step('点“运行”');
}

it('没点过“整理”：接好两根就提；进到模块里先收着，回来还在；点“知道了”收掉，撤一根再接上也不提第二回', async () => {
  open('call-tools'); await wired(); await waitFor(() => expect(bubble()).toBe('线绕在一起了？')); await free();
  enter('context'); await waitFor(() => expect(bubble()).toBeNull()); back(); await waitFor(() => expect(bubble()).toBe('线绕在一起了？')); expect(runButton().disabled).toBe(false);
  await press('知道了'); await waitFor(() => expect(bubble()).toBeNull()); expect(coachSeen(ARRANGE_USED, false)).toBe(false); expect(announce()).toContain('点“运行”');
  await press('撤销'); await step('再接一根'); await press('重做'); await step('点“运行”'); await quiet();
}, 120_000);
it('以前点过“整理”：一回也不提，照样往下走', async () => {
  open('call-tools'); await step('把工牌上登记单的格式要求删掉'); await free(); await press('整理布局'); expect(coachSeen(ARRANGE_USED, false)).toBe(true);
  await wired(); await quiet(); await through('收好信'); await quiet();
}, 120_000);
