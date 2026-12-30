// @vitest-environment jsdom
// 第七关，从第六关的完成页不刷新进来（docs/plans/learner-experience/modules-tasks.md 第五、六节）：第六关存着的是一份没收过模块的旧画布，进来替他收好；
// 接线那一步自己动手，先拿错地方、接错口，再照提示改对，自己跑一次打上勾；接着走到通关。
import { fireEvent, waitFor } from '@testing-library/react';
import { expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import { all, announce, back, bar, card, enter, find, notice, open, ringed, shown, step, take, through, wire } from './modules-walk';
import { passInto, runSample, savedDraft, uncollect, wiring } from './level-onward';
import { press } from './demo-walk';

const guide = () => find('.guide-steps > li[data-state=now]')!.textContent!, size = () => card('module-context').querySelector('.canvas-folder-title span')!.textContent;
/** 外面看得到的：十一样，四个模块各一张。 */
const outside = () => { for (const kind of ['context', 'tools', 'answer', 'compaction']) expect(shown()).toContain(`module-${kind}`); expect(all('.react-flow__node')).toHaveLength(11); };

it('从第六关进来，没收过的旧画布替他收好；在外面拿的收进“上下文组装”，接错了有话说，两根都接对才打勾', async () => {
  open('context-management'); await passInto('第七关', () => uncollect('context-management'));
  await through(); await press('下一个任务：只念目录'); await step('都加入可用列表'); await through('把目录递给她'); await wiring(); outside(); expect(size()).toBe('5 样');
  // 第六关那份真的一直没收着：这四个是进来时收的。
  expect((await savedDraft('context-management')).editorState.fieldValues.sessionCanvas).toMatchObject({ groups: [] });
  expect(guide()).toContain('进到“上下文组装”里，找到系统提示和消息组装。拿一张“Skill 清单”，放在空的地方，接在它俩中间。'); expect(ringed()).toEqual(['module-context：双击进去']);
  // 没进去，在外面拿的：卡片下面请他收进去，“卡住了”也先说这个。
  const list = await take('skills.list'); await waitFor(() => expect(card(list).querySelector('.canvas-join')?.textContent).toBe('收进“上下文组装”')); expect(guide()).toContain('先收进“上下文组装”，再接左边的系统提示、右边的系统提示');
  fireEvent.click(card(list).querySelector('.canvas-join')!); await waitFor(() => expect(shown()).not.toContain(list)); outside(); expect(size()).toBe('6 样'); expect(ringed()).toEqual(['module-context：双击进去']);
  enter('context'); expect(bar()).toContain('第七关›上下文组装'); expect(shown()).toEqual(expect.arrayContaining(['system', 'compose', list, 'module-context:messages']));
  // 接错地方：说一声，线不动。只接一半，还差哪个口说得清。
  wire(`${list} 输出 system`, 'compose 输入 history'); expect(notice()).toBe('没连上：这两个端口类型不一样。'); expect(announce()).toContain('把目录递给她'); fireEvent.keyDown(document, { key: 'Escape' });
  wire('system 输出 text', `${list} 输入 system`); expect(announce()).toContain('把目录递给她'); expect(guide()).toContain('Skill 清单：右边的系统提示'); expect(guide()).not.toContain('左边的系统提示');
  wire(`${list} 输出 system`, 'compose 输入 system'); await step('用示例文字跑一次'); back(); outside(); expect(bar()).toBe('');
  await runSample('有哪些手册'); await step('看“上下文”里的“Skill 清单”'); await through(); expect(announce()).toContain('任务 1 完成');
  // 任务 2 找正文从哪一次进来：一打开停在最后一次，翻一下正文还在，不给“看完了”；翻到没有正文的那次才给。
  await press('下一个任务：要正文'); await through('翻到头一次'); const body = () => all('.context-parts details[data-part="skillBody"]').length, bubble = () => document.querySelector('.coach-bubble')?.textContent ?? '', over = () => screen.queryByRole('button', { name: '看完了' }), turn = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
  await waitFor(() => expect(bubble()).toContain('点“上一次”，翻到头一次。')); expect([body(), over()]).toEqual([1, null]);
  turn('上一次'); await waitFor(() => expect(find('.context-position')!.textContent).toContain('第 2 次调用')); expect([body(), over()]).toEqual([1, null]); expect(bubble()).toContain('点“上一次”');
  turn('上一次'); await waitFor(() => expect(over()).toBeTruthy()); expect(body()).toBe(0); expect(bubble()).toContain('点“下一次”往后看。');
  // 再往后翻，“看完了”一直在；点了才打勾。
  turn('下一次'); await waitFor(() => expect(body()).toBe(1)); expect(bubble()).toContain('看到了，就点开这一行读两句。'); fireEvent.click(over()!); await step('和导入那次比一比');
}, 300_000);
