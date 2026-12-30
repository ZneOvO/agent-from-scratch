// @vitest-environment jsdom
// 第七轮走查第二到第四关那几条，整张页面上看一遍（docs/plans/learner-experience/walk-7-fixes.md 第二节第 8、15、17、27 条）。
// 回复是演示里预设好的；和这几条没关系的步骤点“帮我做这一步”，顺便看它跟着走得通。
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { openDB } from 'idb';
import { expect, it } from 'vitest';
import { getCanvasTaskSet } from '../../../packages/levels/src';
import { demoGraph } from '../src/demo/graphs';
import { gatherModules } from '../src/editor/modules';
import { guidedLevel, taskTarget } from '../src/levels/canvas';
import { COMPONENTS_MET_KEY, INTRODUCED_KINDS } from '../src/levels/guide/component-intros';
import { press } from './demo-walk';
import { all, announce, back, bar, card, enter, find, help, onward, open, read, refresh, step, through, wire } from './modules-walk';

const free = () => waitFor(() => expect(find('.teaching-canvas')!.closest('[inert]')).toBeNull());
const runButton = () => screen.getAllByRole<HTMLButtonElement>('button', { name: '运行' })[0]!;
const why = (text: string) => waitFor(() => { expect(runButton().title).toBe(text); expect(runButton().disabled).toBe(true); });
/** 现在开着的介绍：小字和标题。没开是 null。 */
const intro = () => { const dialog = document.querySelector<HTMLElement>('dialog.intro-dialog[open]'); return dialog && [dialog.querySelector('header small')?.textContent, dialog.querySelector('h2')?.textContent].join('｜'); };
const known = async (name: string) => { await waitFor(() => expect(intro()).toBe(`新组件｜${name}`)); fireEvent.click(within(document.querySelector<HTMLElement>('dialog.intro-dialog[open]')!).getByRole('button', { name: '知道了' })); await waitFor(() => expect(intro()).toBeNull()); };
/** 双击一张卡，等它的详情打开。正在存的时候双击没有动静，过一会儿再来一下。 */
const inspect = (start: string) => waitFor(() => { if (!find('.component-details')) fireEvent.doubleClick(find(`.canvas-node[data-node-id^="${start}"] header`)!); expect(find('.component-details .detail-wires')).toBeTruthy(); }, { interval: 300 });
const shut = async () => { if (find('.component-details')) fireEvent.click(screen.getByRole('button', { name: '关闭组件详情' })); await waitFor(() => expect(find('.component-details')).toBeNull()); await free(); };
const rows = () => all('.detail-wires li > span').map(row => row.textContent!);
const disconnect = async (text: string) => { const row = all('.detail-wires li').find(item => item.textContent!.includes(text))!; expect(row, rows().join('；')).toBeTruthy(); fireEvent.click(within(row).getByRole('button', { name: /^断开/ })); await waitFor(() => expect(rows().some(item => item.includes(text))).toBe(false)); };
/** 点一次运行，等它说清为什么没跑。 */
const refused = async () => { await free(); await press('运行'); await waitFor(() => expect(find('.workbench-diagnostics')).toBeTruthy()); };
const red = () => all('.react-flow__node').filter(node => node.querySelector('[data-diagnostic=true]')).map(node => node.dataset.id!), faulty = () => all('.canvas-port[data-fault=true]').map(port => port.textContent);
const problems = () => all('.workbench-diagnostics button').map(item => item.textContent);

/** 第四关直接从最后一个任务打开：圈搭好了，两个模块都收着，再跑通一次。 */
async function lastTask() {
  open('build-loop'); await step('点“运行”，听听她怎么答'); await free(); await waitFor(() => expect(screen.getAllByRole('button', { name: '帮我做这一步' })[0]!.hasAttribute('disabled')).toBe(false));
  const graph = demoGraph('build-loop'), level = guidedLevel('build-loop')!, task = level.tasks.length;
  for (const { name } of await indexedDB.databases()) {
    const db = await openDB(name!); if (db.objectStoreNames.contains('drafts')) for (const key of await db.getAllKeys('drafts')) if (String(key).includes('build-loop')) {
      const draft = await db.get('drafts', key); if (draft.editorState?.viewport) await db.put('drafts', { ...draft, ...taskTarget(level, task, getCanvasTaskSet('build-loop')!), graph: { ...graph, bindings: draft.graph.bindings }, editorState: { ...draft.editorState, positions: {}, groups: gatherModules(graph, []) }, teachingState: { ...draft.teachingState, guide: { task, finished: false } } }, key);
    }
    db.close();
  }
  await refresh(); await help('点“运行”，和导入那次比一比'); await step('收好信，结束这一关'); await shut();
}

it('第四关：导入看的时候说“先做这一步”；三张新组件用到哪张才介绍哪张，“帮我做这一步”跟着走得通', async () => {
  open('build-loop'); localStorage.setItem(COMPONENTS_MET_KEY, JSON.stringify(INTRODUCED_KINDS.filter(kind => !['history.loop', 'round.append', 'branch.tools'].includes(kind))));
  // 第 15 条：电话线早接通了，不再说“先接通电话线”；导入做完，说点哪个按钮。
  await help('点“运行”，听听她怎么答'); await why('先做这一步：找另一份资料写在哪'); await help('找另一份资料写在哪'); await read('找另一份资料写在哪'); await why('先做这一步：看看她被叫了几次');
  await help('看看她被叫了几次'); await read('她只被叫了一次'); await step('导入 完成'); await why('先做这一步：点“下一个任务：看完再回”'); await onward('导入', '下一个任务：看完再回');
  // 只到需要的这一步才介绍组件。看完一页，箱子里正好是现在能拿的东西。
  await step('放上收件夹和第一张“更新”'); expect(card('call').textContent).not.toContain('原始响应'); await known('本轮新增上下文，和更新它的组件');
  await waitFor(() => expect(card('call').textContent).toContain('原始响应'));
  expect(find('[data-add="branch.tools"]')).toBeNull(); expect(find('[data-add="history.loop"]')).toBeNull();
  await help('放上收件夹和第一张“更新”', '让第一张“更新”收到她的原话'); await step('让她说完就记'); fireEvent.click(await within(await screen.findByRole('dialog', { name: '数据线和执行线' })).findByRole('button', { name: '知道了' }));
  await through('看看记下了什么'); expect(intro()).toBeNull(); await read('记下了，她读过了吗？');
  await step('放上“是否有工具请求”'); await known('是否有工具请求'); expect(find('[data-add="history.loop"]')).toBeNull();
  await through('放上“循环历史”'); await known('循环历史');
  await through('任务 1 完成'); expect(intro()).toBeNull();
}, 180_000);

it('第四关：收成“工具执行”以后，断线、接错都标在外面那张模块卡上；在设置里断开，只断外面那段', async () => {
  await lastTask();
  // 第 17 条：“连线”写的是看得见的模块卡；断开的只是外面那段，撤销一次就回来。
  await inspect('call'); expect(rows()).toContain('右边“工具请求”→ 工具执行的“工具请求”'); expect(rows().join()).not.toContain('Tool Use');
  await disconnect('工具执行的“工具请求”'); expect(card('module-tools').textContent).toContain('“工具请求”外面还没接'); await shut();
  // 第 8 条：点运行，标的是模块卡和那个口，里面的卡不标。
  await refused(); expect(red()).toEqual(['module-tools']); expect(faulty()).toEqual(['工具请求']); expect(problems()).toEqual(['“工具执行”的“工具请求”，外面还没接。']);
  fireEvent.click(find('.canvas-module-failing')!); const told = await screen.findByRole('dialog', { name: '工具执行' }); expect(within(told).getByRole('alert').textContent).toBe('哪里不对“工具执行”的“工具请求”，外面还没接。'); expect(bar()).toBe('');
  fireEvent.click(within(told).getByRole('button', { name: '知道了' })); await waitFor(() => expect(screen.queryByRole('dialog', { name: '工具执行' })).toBeNull()); expect(red()).toEqual(['module-tools']);
  await press('撤销'); await waitFor(() => expect(card('module-tools').textContent).not.toContain('还没接')); expect(red()).toEqual([]); expect(problems()).toEqual([]);
  // 顺带：“再转一圈”接错了地方，标的是这根，说该接到哪。
  for (const [to, name] of [['call', ' LLM Call '], ['output', '实际输出'], ['predicate', '“是否有工具请求”']] as const) {
    wire('工具执行 输出 再转一圈', `${to} 输入 enter`); await refused(); expect(red()).toEqual(['module-tools']); expect(faulty()).toEqual(['再转一圈']); expect(problems()).toEqual([`“再转一圈”接到了${name}的“进入”，新添的几条没人收走。到外面，把它接到循环历史的“再次执行”。`]);
    await press('撤销'); await waitFor(() => expect(problems()).toEqual([]));
  }
  // 里面两张卡之间断了一根：标的是模块卡，不是外面的循环历史；双击进去停在空着“继续”的 Tool Use，说清接到哪。
  const gap = '“工具执行”里的“Tool Use”的“继续”还没接到下一个组件。把它接到“更新本轮上下文”的“进入”，那个口空着。';
  enter('tools'); await inspect('tool'); await disconnect('右边“继续”'); await shut(); back(); await refused(); expect(red()).toEqual(['module-tools']); expect(problems()).toEqual([gap]);
  enter('tools'); await waitFor(() => expect(find('.component-details')).toBeTruthy()); expect(red()).toEqual(['tool']); expect(find('.component-details')!.textContent).toContain(gap); await shut();
  wire('tool 输出 next', 'got 输入 enter'); await waitFor(() => expect(problems()).toEqual([])); back();
  // “再转一圈”接到 LLM Call，顶掉了“循环历史 → LLM Call”。照提示改回去以后，说清就差这一根。
  wire('工具执行 输出 再转一圈', 'call 输入 enter'); wire('工具执行 输出 再转一圈', 'history 输入 repeat'); await refused(); expect(red()).toEqual(['history']); expect(problems()).toEqual(['“循环历史”的“继续”还没接到下一个组件。把它接到“LLM Call”的“进入”，那个口空着。']);
  wire('history 输出 next', 'call 输入 enter'); await waitFor(() => expect(problems()).toEqual([]));
  // 漏在里面的，点“需检查”就进去。
  enter('tools'); await inspect('tool'); expect(rows()).toContain('左边“工具请求”← 输入块的“工具请求”'); expect(rows()).toContain('右边“工具结果”→ “工具执行”里的更新本轮上下文的“新增内容”'); await shut(); await inspect('got'); expect(find('.component-details h2')!.textContent).toBe('“工具执行”里的更新本轮上下文'); await disconnect('输出块的“再转一圈”'); await shut(); back();
  await refused(); expect(problems()).toEqual(['“工具执行”的“再转一圈”，里面还没接。']); fireEvent.click(find('.canvas-module-failing')!); await waitFor(() => expect(bar()).toContain('工具执行')); expect(screen.queryByRole('dialog', { name: '工具执行' })).toBeNull();
}, 120_000);

it('第三关：不用运行的任务，“运行”说先做哪一步；LLM Call 的“连线”写的是“上下文组装”，断开只断外面那段', async () => {
  open('call-tools'); await help('把工牌上登记单的格式要求删掉', '点“运行”，听听她怎么答'); await why('先做这一步：看看她这次收到了什么'); await help('看看她这次收到了什么'); await read('没有《寄信须知》的原文'); await onward('导入', '下一个任务：给她工具目录');
  await step('放上“工具定义”'); await why('先做这一步：放上“工具定义”'); await shut(); if (bar()) back();
  await inspect('call'); expect(rows()).toContain('左边“消息列表”← 上下文组装的“消息列表”'); await disconnect('上下文组装的“消息列表”'); expect(card('module-context').textContent).toContain('“消息列表”外面还没接');
  await step('把备好的消息接回电话线'); await why('先做这一步：把备好的消息接回电话线'); await shut(); await press('撤销'); await step('放上“工具定义”'); expect(card('module-context').textContent).not.toContain('还没接');
  await through('任务 1 完成'); await why('先做这一步：点“下一个任务：她说要用工具”'); expect(announce()).toContain('任务 1 完成');
}, 120_000);
