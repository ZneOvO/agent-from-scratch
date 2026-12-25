// @vitest-environment jsdom
// 接线那一步的“卡住了”，在第七关整张页面上走：拿在了外面的先收进去，这时候不给“把该接的口亮出来”；自己接自己的，指名说清。
import { fireEvent, waitFor, within } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { announce, back, bar, card, enter, find, lit, open, ringed, shown, step, take, through, wire } from './modules-walk';
import { wiring } from './level-onward';
import { press } from './demo-walk';

const stuck = () => find('.guide-stuck')!, light = () => within(stuck()).queryByRole('button', { name: '把该接的口亮出来', hidden: true });

it('第七关：拿在外面时没有“把该接的口亮出来”，收进去才有，点了就带路；自己接自己说得清，点名字跳到那张卡', async () => {
  open('skills-resources'); vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1300); vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(800); // 画布得有大小，点名字才跳得过去。
  await step('导入'); await through(); await press('下一个任务：只念目录');
  await step('都加入可用列表'); await through('把目录递给她'); await wiring(); const list = await take('skills.list');
  await waitFor(() => expect(stuck().textContent).toContain('Skill 清单：先收进“上下文组装”，再接')); expect(light()).toBeNull();
  fireEvent.click(card(list).querySelector('.canvas-join')!); await waitFor(() => expect(shown()).not.toContain(list)); expect(stuck().textContent).not.toContain('先收进'); fireEvent.click(light()!); expect(ringed()).toEqual(['module-context：双击进去']);
  enter('context'); await waitFor(() => expect(lit()).toHaveLength(2)); fireEvent.click(within(stuck()).getByRole('button', { name: '不亮了', hidden: true }));

  // 右边接回自己的左边：接得上，这一步不打勾，“卡住了”指名说。
  wire(`${list} 输出 system`, `${list} 输入 system`); await waitFor(() => expect(stuck().textContent).toContain('“Skill 清单”的右边接到了它自己的左边。删掉这根线，左边接系统提示，右边接消息组装。'));
  expect(announce()).toContain('把目录递给她'); expect(stuck().textContent).not.toContain('还差一处'); expect(stuck().textContent).not.toContain('还空着的口'); expect(light()).toBeTruthy();
  back(); fireEvent.click(within(stuck()).getByRole('button', { name: 'Skill 清单', hidden: true })); await waitFor(() => expect(bar()).toContain('第七关›上下文组装')); expect(card(list).className).toContain('selected');
  // 照着改：左边换成系统提示，右边接消息组装。
  wire('system 输出 text', `${list} 输入 system`); expect(stuck().textContent).not.toContain('自己的左边'); wire(`${list} 输出 system`, 'compose 输入 system'); await step('用示例文字跑一次');
}, 120_000);
