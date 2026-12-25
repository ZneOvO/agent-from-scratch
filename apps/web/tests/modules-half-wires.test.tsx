// @vitest-environment jsdom
// 只接了一头的线，整张页面上：接上就刷新、就换关，都还在；看以前跑的那次方案，不跟着过去。
// 从第五关的演示进去，要接的线自己点着端口接，没有塞接好的方案；和模块没关系的步骤才点“帮我做这一步”。
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { expect, it } from 'vitest';
import { press } from './demo-walk';
import { announce, back, bar, card, enter, find, open, refresh, take, through, wire } from './modules-walk';

const face = () => card('module-tools').textContent!, tab = (name: string) => fireEvent.click(screen.getByRole('tab', { name: new RegExp(`^${name}`) }));
const wiring = async () => { await screen.findByRole('tab', { name: /^接线/ }, { timeout: 20_000 }); tab('接线'); await waitFor(() => expect(find('.session-wiring .canvas-node')).toBeTruthy()); };
/** 前面的存完了：人手没这么快，测试里一步挨着一步，得等一下。 */
const idle = () => waitFor(() => expect(screen.getAllByRole('button', { name: '帮我做这一步' })[0]!.hasAttribute('disabled')).toBe(false));
/** 手松开了，浏览器把这一下做完。只有这么一下，不等。 */
const letGo = () => act(async () => {});
/** 从目录点进第几关。 */
const goTo = async (number: number) => { const entry = () => document.querySelectorAll<HTMLButtonElement>('.course-level')[number - 1]!; await waitFor(() => expect(entry()?.disabled).toBe(false)); fireEvent.click(entry()); await waitFor(() => expect(entry().getAttribute('aria-current')).toBe('step')); };
/** 第五关任务 2，照旧跑过一次，组件箱里多出“保存会话”，“工具执行”多出“原始响应”。 */
async function taskTwo() {
  open('session-control'); await waitFor(() => expect(announce()).not.toBe(''), { timeout: 30_000 }); await through();
  await press('下一个任务：记进登记簿'); await waitFor(() => expect(announce()).not.toContain('这个任务做完了'), { timeout: 20_000 }); await through('资料取回来，先记一笔');
  await wiring(); await waitFor(() => expect(face()).toContain('原始响应')); await idle(); expect(face()).not.toContain('还没');
}

it('先接外面那一头，马上刷新，还在；这时看以前跑的那次，那份方案的模块照样收着，不说“里面还没用上”', async () => {
  await taskTwo(); const half = '“原始响应”里面还没用上';
  wire('call 输出 response', '工具执行 输入 原始响应'); expect(face()).toContain(half); await letGo(); await refresh();
  await wiring(); expect(face()).toContain(half);

  tab('会话'); await press('看这次走了哪几张'); await screen.findByRole('button', { name: '改回这个方案' }); await waitFor(() => expect(find('.session-inspected .canvas-node')).toBeTruthy());
  expect(card('module-context').textContent).toContain('4 样'); expect(face()).toContain('2 样'); expect(find('.session-inspected')!.textContent).not.toContain('还没'); enter('tools'); expect(bar()).not.toContain('还没'); back();
  // 只是看看，现在画布上的没动。
  await press('回到现在的'); await waitFor(() => expect(find('.session-inspected')).toBeNull()); expect(face()).toContain(half);
}, 200_000);

it('在模块里面接了一头，马上换到别的关，再刷新；回来还在，接着接外面那一头就通了', async () => {
  await taskTwo(); const half = '“原始响应”外面还没接';
  enter('tools'); const save = await take('session.save'); await idle(); wire('输入块 原始响应', `${save} 输入 response`); expect(bar()).toContain('“工具执行”的“原始响应”，外面还没接。'); await letGo();
  await goTo(4); await refresh(); await goTo(5); await wiring(); expect(face()).toContain(half);
  await idle(); wire('call 输出 response', '工具执行 输入 原始响应'); expect(face()).not.toContain('还没');
}, 200_000);
