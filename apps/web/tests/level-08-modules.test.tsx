// @vitest-environment jsdom
// 第八关，从第七关的完成页不刷新进来（docs/plans/learner-experience/modules-tasks.md 第五、六节）：“上下文组装”里已经有 Skill 清单，
// 接线那一步自己动手，先漏掉清单，再照提示改对，自己跑一次打上勾。页面叫“记忆”，组件叫“长期记忆”。
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { expect, it } from 'vitest';
import { all, announce, back, bar, card, enter, find, open, ringed, shown, step, take, through, wire } from './modules-walk';
import { passInto, runSample, wiring } from './level-onward';
import { press } from './demo-walk';

/** 点“新建会话”，看先替他写上什么名字，点“确定”。 */
async function create(name: string) {
  await press('新建会话'); const made = await screen.findByRole('dialog', { name: '新建会话' }); expect((within(made).getByLabelText('会话名称') as HTMLInputElement).value).toBe(name);
  fireEvent.click(within(made).getByRole('button', { name: '确定' })); await waitFor(() => expect(find('.session-talk-head h3')?.textContent).toBe(name));
}
it('叫他再新建一个会话：下一封信不先填在跑过的那个里，“开始运行”灰着；新建好了再填。新会话的名字分得清', async () => {
  open('long-term-memory'); await step('新建一个会话，用示例文字跑一次'); fireEvent.click(within(await screen.findByRole('dialog', { name: /第八关/ })).getByRole('button', { name: '跳过' }));
  const box = () => find('.session-write textarea') as HTMLTextAreaElement, start = () => screen.getAllByRole('button', { name: '开始运行' }).at(-1) as HTMLButtonElement;
  await create('失物招领'); await waitFor(() => expect(box().value).toContain('跟你说说我回信的习惯')); await press('开始运行');
  // 步骤打勾的时候，那次运行可能还在收尾：等“开始运行”换回来再看。
  await step('再新建一个会话，用新的示例文字跑一次'); await waitFor(() => expect(screen.queryAllByRole('button', { name: '开始运行' })).not.toHaveLength(0)); await waitFor(() => expect(screen.getByRole('button', { name: '新建会话' }).hasAttribute('disabled')).toBe(false)); expect(box().value).toBe(''); expect(start().disabled).toBe(true);
  await create('失物招领 2'); await waitFor(() => expect(box().value).toContain('王大爷来信')); await waitFor(() => expect(start().disabled).toBe(false));
}, 120_000);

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
