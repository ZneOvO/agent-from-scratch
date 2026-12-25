// @vitest-environment jsdom
// 第八关，从第七关的完成页不刷新进来（docs/plans/learner-experience/modules-tasks.md 第五、六节）：“上下文组装”里已经有 Skill 清单，
// 接线那一步自己动手，先漏掉清单，再照提示改对，自己跑一次打上勾。页面叫“记忆”，组件叫“长期记忆”。
import { screen, waitFor } from '@testing-library/react';
import { expect, it } from 'vitest';
import { all, announce, back, bar, card, enter, find, open, ringed, shown, step, take, through, wire } from './modules-walk';
import { passInto, runSample, wiring } from './level-onward';
import { press } from './demo-walk';

const guide = () => find('.guide-steps > li[data-state=now]')!.textContent!, size = () => card('module-context').querySelector('.canvas-folder-title span')!.textContent;

it('从第七关进来，拿“长期记忆”和 Skill 清单接成一串；漏了清单说得清，接对才打勾', async () => {
  open('skills-resources'); await passInto('第八关');
  await through(); await press('下一个任务：记下来'); await step('把 remember 加进来'); await through(); await press('下一个任务：先念一遍'); await step('先新建一个会话'); await through('把记下的也递给她'); await wiring();
  expect(all('.react-flow__node')).toHaveLength(11); expect(size()).toBe('6 样'); expect(guide()).toContain('进到“上下文组装”里改。'); expect(ringed()).toEqual(['module-context：双击进去']);
  expect(screen.getByRole('tab', { name: /^记忆/ })).toBeTruthy(); await waitFor(() => expect(find('[data-add="memory.notes"]')?.textContent).toContain('长期记忆'));
  enter('context'); expect(bar()).toContain('第八关›上下文组装'); const list = shown().find(id => id.startsWith('skill'))!, notes = await take('memory.notes'); expect(guide()).toContain('长期记忆：左边的系统提示、右边的系统提示');
  // 漏了清单：长期记忆带上了，目录又没了，叫他把清单接回去，不往下走。
  wire('system 输出 text', `${notes} 输入 system`); wire(`${notes} 输出 system`, 'compose 输入 system'); await step('把“Skill 清单”接回去'); expect(guide()).toContain('Skill 清单：右边的系统提示');
  wire(`${list} 输出 system`, `${notes} 输入 system`); await step('再新建一个会话，用示例文字跑一次'); back(); expect(all('.react-flow__node')).toHaveLength(11); expect(size()).toBe('7 样'); expect(shown()).not.toContain(notes);
  await runSample('再回王大爷'); await step('和第 1 步那次比一比'); await waitFor(() => expect(screen.getAllByText(/站长的习惯（4 条）/).length).toBeGreaterThan(0)); await through(); expect(announce()).toContain('任务 3 完成');
}, 300_000);
