// 会话关的演示怎么在 jsdom 里走：一路点“帮我做这一步”，像学习者不想动手时那样。demo-sessions-page、demo-subagents-page 共用。
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { expect, vi } from 'vitest';

export function browserDoubles() {
  vi.spyOn(HTMLElement.prototype, 'getClientRects').mockReturnValue([new DOMRect(0, 0, 800, 600)] as unknown as DOMRectList);
  vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }));
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  vi.stubGlobal('DOMMatrixReadOnly', class { m22 = 1; });
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
}
export const announce = () => document.querySelector('.guide-announce')?.textContent ?? '';
/** 等到能点就点。查和点在同一下里：分开的话，中间存了一次方案，按钮又灰了，点了没反应。 */
export const press = (name: string) => waitFor(() => { const found = screen.getAllByRole('button', { name })[0]!; expect(found.hasAttribute('disabled')).toBe(false); fireEvent.click(found); }, { timeout: 30_000 });
const openView = () => document.querySelector<HTMLElement>('dialog.session-dialog[open]');

/** 点过以后等着：换到下一步了，或者开了一个要看的窗口。要看的步骤得点两下（先翻到那一页，再点“看完了”），所以按钮又能按、过一会儿还没换，就回去再点。 */
async function moved(said: string) {
  const start = Date.now(); let ready = 0;
  while (Date.now() - start < 30_000) {
    if (announce() !== said || openView()) return;
    const button = screen.queryAllByRole('button', { name: '帮我做这一步' })[0]; ready = button && !button.hasAttribute('disabled') ? ready || Date.now() : 0;
    // 气泡已经出来了，就是要再点一下的那种。没有气泡，多半是机器忙、还没换过来，多等一会儿，免得同一步点好几遍。
    if (ready && Date.now() - ready > (screen.queryByRole('button', { name: '看完了' }) ? 400 : 6000)) return;
    await new Promise(resolve => setTimeout(resolve, 40));
  }
}
/** 一路点“帮我做这一步”，直到这个任务做完，或者读屏提示到了写着 stop 的那一步。打开的窗口看过就关上。返回走过的每一步。 */
export async function helpThrough(stop?: string): Promise<string[]> {
  const walked: string[] = []; let same = 0;
  for (let clicks = 0; clicks < 60; clicks++) {
    const said = announce();
    if (said.includes('这个任务做完了') || said.includes('这一关通关了') || (stop && said.includes(stop))) return walked;
    if (walked.at(-1) === said) same += 1; else { walked.push(said); same = 0; }
    if (same > 3) throw new Error(`点了“帮我做这一步”，这一步没做完：${said}`);
    // 上一下可能还没做完（“试两种设置”的窗口一打开就关了，摘要还在写）：等着的时候已经换到下一步了，就从头再看，不再点。
    if (!await waitFor(() => { if (announce() !== said) return false; const found = screen.getAllByRole('button', { name: '帮我做这一步' })[0]!; expect(found.hasAttribute('disabled')).toBe(false); fireEvent.click(found); return true; }, { timeout: 30_000 })) continue;
    await moved(said);
    const view = openView(); if (view) { fireEvent.click(within(view).getByRole('button', { name: '关闭' })); await waitFor(() => expect(openView()).toBeNull()); }
  }
  throw new Error('一个任务点了 60 次“帮我做这一步”还没做完');
}
