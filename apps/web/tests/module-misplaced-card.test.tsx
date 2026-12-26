// @vitest-environment jsdom
// 引导叫他拿组件、接线，要带对路（docs/plans/learner-experience/modules-tasks.md 第四节）：归哪个收着的模块，就去哪一层拿。
// 整张页面上走：模块里删掉一张，照着画布圈的、亮的、挂的按钮一下一下点；卡拿在了外面，再走一遍；全点“帮我做这一步”，再走一遍。哪一条都不会看见“没有口可走”。
import { fireEvent, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { press } from './demo-walk';
import { all, announce, back, bar, card, collect, enter, find, help, lit, open, remove, ringed, shown, step, take, through, wire } from './modules-walk';

const PARTS = '把“系统提示”和“消息组装”放回画布', FORM = '把工具目录交给电话线', BADGE = '把工牌上登记单的格式要求删掉', FIRST = '资料取回来，先记一笔', LOAD = '把登记簿里的对话递给她';
const strays = () => all('.canvas-port[data-stray]').length, asked = () => find('.canvas-join[data-asked="true"]');
/** 改了东西要存一下，那一会儿画布点不动。 */
const free = () => waitFor(() => expect(find('.teaching-canvas')!.closest('[inert]')).toBeNull());
/** 照着画布上说的做一下：挂着按钮就点，圈着模块就进，圈着“回到上一层”就出来，亮着两个口就接。都没有就是没带路。 */
function follow() {
  const move = asked(), into = ringed().find(item => item.endsWith('：双击进去')), ends = lit();
  if (move) fireEvent.click(move);
  else if (bar().includes('先回到上一层')) back();
  else if (into) enter(into.split('：')[0]!.replace('module-', ''));
  else if (ends.length === 2) { const start = ends.find(name => name.includes(' 输出 ') || name.startsWith('输入块'))!; wire(start, ends.find(name => name !== start)!); }
  else throw Error(`没带路：${announce()}｜${bar()}｜${ringed().join('、')}｜${ends.join('、')}`);
}
async function followTo(text: string) { for (let i = 0; i < 24 && !announce().includes(text); i++) { follow(); await free(); await new Promise(resolve => setTimeout(resolve, 60)); expect(strays(), `${announce()}｜${bar()}`).toBe(0); } expect(announce()).toContain(text); }
/** 第三关，“上下文组装”收好，进到里面，把“消息组装”删掉。 */
async function lost() { open('call-tools'); await step(BADGE); collect(...shown().filter(id => id !== 'call' && id !== 'output')); enter('context'); remove(shown().find(id => id.startsWith('compose'))!); await step(PARTS); await free(); }

it('第三关：在模块里删了“消息组装”，人在里面就在里面拿，不叫他回到上一层；照着圈的、亮的一步步接回去', async () => {
  await lost(); expect(bar()).not.toContain('先回到上一层'); const mine = await take('messages.build'); await free(); expect(bar()).toContain('上下文组装'); expect(shown()).toContain(mine);
  await followTo(BADGE); if (bar()) back(); expect(all('.canvas-module-card .canvas-port-label').map(item => item.textContent)).toEqual(['消息列表']); expect(card('module-context').textContent).toContain('双击进去看');
}, 120_000);
it('第三关：人在外面，先圈模块；他还是拿在了外面，也带他收进去，再进去接', async () => {
  await lost(); back(); await waitFor(() => expect(ringed()).toEqual(['module-context：双击进去'])); const mine = await take('messages.build'); await free();
  await waitFor(() => expect(asked()?.textContent).toBe('收进“上下文组装”')); expect(card(mine).contains(asked())).toBe(true); expect(ringed()).toEqual([]); await followTo(BADGE); expect(strays()).toBe(0);
}, 120_000);
it('第三关：一路点“帮我做这一步”，卡拿进模块里，线也接在里面；拿在了外面的也一样', async () => {
  await lost(); back(); await help(PARTS); expect(bar()).toContain('第三关›上下文组装'); expect(strays()).toBe(0);
  for (let i = 0; i < 6 && !announce().includes(BADGE); i++) { await help(announce()); expect(strays()).toBe(0); } expect(announce()).toContain(BADGE); if (bar()) back(); expect(shown().sort()).toEqual(['call', 'module-context', 'output']);
  enter('context'); remove(shown().find(id => id.startsWith('messages-build'))!); await step(PARTS); await free(); back(); await take('messages.build'); await free();
  for (let i = 0; i < 6 && !announce().includes(BADGE); i++) { await help(announce()); expect(strays()).toBe(0); } expect(announce()).toContain(BADGE); if (bar()) back(); expect(shown().sort()).toEqual(['call', 'module-context', 'output']);
}, 120_000);
it('第三关：“工具定义”该放外面，人在模块里就叫他出来；非要在里面拿，也带他拿到外面', async () => {
  open('call-tools'); await step(BADGE); collect(...shown().filter(id => id !== 'call' && id !== 'output')); await through('导入 完成'); await press('下一个任务：给她工具目录'); await step('放上“工具定义”'); await free();
  // 刚替他改过的工牌会圈一会儿，等它过去。
  if (!bar()) { await waitFor(() => expect(ringed()).toEqual([])); enter('context'); } await waitFor(() => expect(bar()).toContain('接下来在外面，先回到上一层')); const form = await take('tools.define'); await free();
  await through(FORM); await free(); if (!bar()) { expect(ringed()).toEqual(['module-context：双击进去']); enter('context'); } expect(card(form).contains(asked())).toBe(true); expect(asked()!.textContent).toBe('拿到外面');
  follow(); await free(); expect(shown()).not.toContain(form); follow(); expect(shown()).toContain(form); follow(); await waitFor(() => expect(announce()).not.toContain(FORM)); expect(strays()).toBe(0);
}, 120_000);

const wiring = async () => { const tab = [...document.querySelectorAll<HTMLElement>('[role="tab"]')].find(item => item.textContent?.startsWith('接线'))!; if (tab.getAttribute('aria-selected') !== 'true') fireEvent.click(tab); await waitFor(() => expect(find('.session-wiring .canvas-node')).toBeTruthy()); };
/** 第五关做到“记进登记簿”要接线的那一步。 */
async function five() { open('session-control'); vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1300); vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(800); await step('任务 1'); await through(); await press('下一个任务：记进登记簿'); await waitFor(() => expect(announce()).not.toContain('做完了')); await through(FIRST); await wiring(); }
const insideOf = (kind: string) => Number(card(`module-${kind}`).querySelector('.canvas-folder-title span')!.textContent!.replace(' 样', ''));

it('第五关：“保存会话”拿在了外面，先带他收进“工具执行”；外面那一段接上了，再圈着叫他进去；请她接，也接在里面', async () => {
  await five(); expect(ringed()).toEqual([]); const had = insideOf('tools'), save = await take('session.save'); await waitFor(() => expect(asked()?.textContent).toBe('收进“工具执行”')); expect(card(save).contains(asked())).toBe(true); expect(ringed()).toEqual([]); expect(find('.guide-stuck')!.textContent).toContain('先收进“工具执行”');
  fireEvent.click(asked()!); await waitFor(() => expect(lit()).toEqual(['call 输出 response', '工具执行 输入 原始响应'])); expect(ringed()).toEqual([]); follow(); await waitFor(() => expect(ringed()).toEqual(['module-tools：双击进去'])); expect(lit()).toEqual([]); expect(shown()).not.toContain(save); expect(insideOf('tools')).toBe(had + 1);
  // 反悔了，又放回外面：直接请她接。
  for (let i = 0; i < 2; i++) { await free(); fireEvent.click(find('[aria-label="撤销"]')!); } await waitFor(() => expect(shown()).toContain(save)); await help(FIRST); await waitFor(() => expect(bar()).toContain('第五关›工具执行')); expect(shown()).toContain(save); expect(strays()).toBe(0); back(); expect(strays()).toBe(0); expect(insideOf('tools')).toBe(had + 1);
}, 120_000);
it('第五关：一路点“帮我做这一步”，替他拿的卡都在该在的模块里，“保存会话”在“工具执行”，“载入会话”在“上下文组装”', async () => {
  await five(); const had = insideOf('tools'), ready = insideOf('context'); await help(FIRST); await waitFor(() => expect(bar()).toContain('第五关›工具执行')); expect(strays()).toBe(0); back(); expect(insideOf('tools')).toBe(had + 1); expect(strays()).toBe(0);
  await through(); await press('下一个任务：接着上次办'); await waitFor(() => expect(announce()).not.toContain('做完了')); await through(LOAD); await help(LOAD); await wiring(); await waitFor(() => expect(bar()).toContain('第五关›上下文组装')); back(); expect(insideOf('context')).toBe(ready + 1); expect(strays()).toBe(0);
}, 120_000);
