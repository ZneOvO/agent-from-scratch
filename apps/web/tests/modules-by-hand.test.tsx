// @vitest-environment jsdom
// 模块，整张页面上自己动手走一遍（docs/plans/learner-experience/modules-tasks.md 第四节）：选中、收成模块、双击进去、从组件箱拿、
// 点着端口接线、出来、在外面接、跑一次，四个模块都走到。后一关从前一关的完成页点进来，不刷新。模块里的事一步也不点“帮我做这一步”；
// 和模块没关系的步骤才点。回复是演示里预设好的，别的和学习者看到的一样。
import 'fake-indexeddb/auto';
import { appendFileSync } from 'node:fs';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { REPLAY_INSTANT } from '../../../packages/integrations/src/replay';
import { DemoApp, createDemoRuntime } from '../src/demo/start';
import type { DemoRuntime } from '../src/demo/start';
import { initializeCourseDraft } from '../src/levels/course';
import { diskLibrary } from './demo-fixture';
import { announce, browserDoubles, helpThrough, press } from './demo-walk';
import { markStorySeen } from './story-seen';
import { COMPONENTS_MET_KEY, INTRODUCED_KINDS } from '../src/levels/guide/component-intros';

let runtime: DemoRuntime | undefined;
afterEach(async () => {
  cleanup(); runtime?.installed.uninstall(); await runtime?.services.store.close(); await runtime?.installed.backend.close(); runtime = undefined;
  localStorage.clear(); vi.restoreAllMocks(); vi.unstubAllGlobals();
});
const unique = () => `modules-by-hand-${crypto.randomUUID()}`;
function open(levelId: string) {
  markStorySeen(); browserDoubles(); localStorage.setItem(COMPONENTS_MET_KEY, JSON.stringify(INTRODUCED_KINDS));
  runtime = createDemoRuntime({ path: '/learn/', levelId, library: diskLibrary(), pace: REPLAY_INSTANT, storage: { workspace: unique(), drafts: unique(), tutorials: unique(), connections: unique() }, store: { databaseName: unique(), claim: async () => true } });
  render(<DemoApp runtime={runtime} initializeDraft={initializeCourseDraft} />);
}

const find = (selector: string) => document.querySelector<HTMLElement>(selector);
/** 画布上看得到的：组件、模块卡、输入块、输出块。 */
const shown = () => [...document.querySelectorAll<HTMLElement>('.react-flow__node')].map(node => node.dataset.id!);
const card = (id: string) => { const found = find(`.react-flow__node[data-id="${id}"]`); if (!found) throw Error(`画布上看不到 ${id}：${shown().join('、')}`); return found; };
const notice = () => find('.canvas-notice')?.textContent ?? '';
const log = (...a: unknown[]) => appendFileSync('/tmp/x.txt', a.map(x => typeof x === 'string' ? x : JSON.stringify(x)).join(' ') + '\n');
const step = (text: string) => waitFor(() => expect(announce()).toContain(text), { timeout: 12_000 });
const steps = () => [...document.querySelectorAll('.guide-steps > li')].map(item => `${item.getAttribute('data-state')} ${item.querySelector('strong')?.textContent ?? ''}`);
const help = async (...texts: string[]) => { for (const text of texts) { await step(text); await press('帮我做这一步'); } };
/** 从组件箱拿一张，返回它的编号。 */
async function take(kind: string) { const before = shown(); fireEvent.click(await waitFor(() => { const found = find(`[data-add="${kind}"]`); expect(found?.hasAttribute('disabled')).toBe(false); return found!; })); return waitFor(() => { const added = shown().filter(id => !before.includes(id)); expect(added).toHaveLength(1); return added[0]!; }); }
/** 点两头接一根线。写口的名字，和读屏念的一样：“call 输出 text”“工具执行 输入 进入”“输入块 进入”。 */
function wire(from: string, to: string) { fireEvent.click(screen.getByLabelText(from)); fireEvent.click(screen.getByLabelText(to)); }
/** 选中几样：先点一张，按住 Shift 接着点。 */
function pick(...ids: string[]) { fireEvent.click(find('.react-flow__pane')!); ids.forEach((id, i) => { if (i === 1) fireEvent.keyDown(document, { key: 'Shift', code: 'ShiftLeft', shiftKey: true }); fireEvent.click(card(id), { shiftKey: i > 0 }); }); fireEvent.keyUp(document, { key: 'Shift', code: 'ShiftLeft' }); }
const collect = (...ids: string[]) => { pick(...ids); fireEvent.click(screen.getByRole('button', { name: '收成模块' })); };
const enter = (kind: string) => { fireEvent.doubleClick(card(`module-${kind}`)); expect(find('.canvas-module-bar')).toBeTruthy(); };
const back = () => { fireEvent.click(find('.canvas-module-back')!); expect(find('.canvas-module-bar')).toBeNull(); };
const remove = (id: string) => { pick(id); fireEvent.keyDown(card(id), { key: 'Delete', code: 'Delete' }); };

/** 这一步要接的那根，画布上哪些口亮着、圈着哪一块。 */
const lit = () => [...document.querySelectorAll<HTMLElement>('.canvas-port[data-hinted=true]')].map(port => [...port.querySelectorAll('[aria-label]')].map(item => item.getAttribute('aria-label')!).find(name => / (输入|输出) |^输[入出]块 /.test(name))!).sort();
const ringed = () => [...document.querySelectorAll<HTMLElement>('.react-flow__node')].flatMap(node => node.querySelector('.canvas-spot-tag') ? [`${node.dataset.id}：${node.querySelector('.canvas-spot-tag')!.textContent}`] : []);
const bar = () => find('.canvas-module-bar')?.textContent ?? '';
const read = async (title: string) => { await waitFor(() => expect(find('.coach-bubble h4')?.textContent).toBe(title), { timeout: 20_000 }); await press('看完了'); };
const onward = async (task: string, name: string) => { await step(`${task} 完成`); const from = task === '导入' ? find('.guide-rail')! : await screen.findByRole('dialog', { name: /完成$/ }); fireEvent.click(await within(from).findByRole('button', { name })); };
/** 第三关到第四关导入之前：和模块没关系，点“帮我做这一步”走完，从完成页进第四关。 */
async function throughThree() {
  await help('把工牌上登记单的格式要求删掉', '点“运行”，听听她怎么答', '看看她这次收到了什么'); await read('没有《寄信须知》的原文'); await help('把消息那一段合成一组', '双击这一组，看看里面，再收起来', '双击这一组，看看里面，再收起来'); await onward('导入', '下一个任务：给她工具目录');
  await help('放上“工具定义”', '填好工具目录，点“确认工具定义”', '把工具目录交给电话线', '让她能说要用工具'); await onward('任务 1', '下一个任务：她说要用工具');
  await help('再点“运行”，和导入那次比一比', '看看她要用哪个工具'); await read('她提出的工具请求'); await onward('任务 2', '下一个任务：让工具去取');
  await help('放上“Tool Use”', '把工具请求交给 Tool Use', '删掉回答连到出口的线', '把取回的资料放到出口', '点“运行”，和导入那次比一比', '看看取回了什么'); await read('取回来的原文'); await onward('任务 3', '下一个任务：先后由您定');
  await step('接执行线：LLM Call 做完，轮到 Tool Use'); fireEvent.click(within(await screen.findByRole('dialog', { name: '数据线和执行线' })).getByRole('button', { name: '知道了' }));
  await help('接执行线：LLM Call 做完，轮到 Tool Use', '再接一根：Tool Use 做完，轮到实际输出', '点“运行”', '收好信'); fireEvent.click(await within(await screen.findByRole('dialog', { name: '这一关通关了' })).findByRole('button', { name: '进入第四关' }));
}

it('第三关：自己把四样收成“上下文组装”，进去删一张、从组件箱另拿一张接好，在里面改工牌，出来跑一次；合组那两步也算做到了', async () => {
  open('call-tools'); await step('把工牌上登记单的格式要求删掉');
  // 少选一样，告诉他差什么，什么都不动；补上就收好了。
  collect('current', 'past', 'system'); expect(notice()).toBe('还差“消息组装”：它把这几样拼成一份消息，是这件事的最后一步。'); expect(shown()).toContain('compose');
  collect('current', 'past', 'system', 'compose'); expect(notice()).toContain('已收成“上下文组装”，里面有 4 样'); expect(shown().sort()).toEqual(['call', 'module-context', 'output']);
  // 进去：只看得到这个模块里的几样，外面的卡一张都没有。
  enter('context'); expect(bar()).toContain('第三关›上下文组装'); expect(shown().sort()).toEqual(['compose', 'current', 'module-context:messages', 'past', 'system']);
  // 删了一张，外面那半截还留着，说清差哪一头；从组件箱另拿的，直接算这个模块的，接上就通了。
  remove('compose'); expect(bar()).toContain('“上下文组装”的“消息列表”，里面还没接。');
  const compose = await take('messages.build'); wire('system 输出 text', `${compose} 输入 system`); wire('past 输出 messages', `${compose} 输入 history`); wire('current 输出 text', `${compose} 输入 currentInput`);
  expect(bar()).toContain('里面还没接'); wire(`${compose} 输出 messages`, '输出块 消息列表'); expect(bar()).not.toContain('还没接');
  // 在里面照样能打开详情，改工牌。
  fireEvent.click(card('system').querySelector('.canvas-node-inspect')!); const field = await waitFor(() => { const found = find('textarea[aria-label="系统提示"]'); expect(found).toBeTruthy(); return found!; }); fireEvent.change(field, { target: { value: '你叫小艾，在 AI 驿站接待客人。' } });
  fireEvent.click(screen.getByRole('button', { name: '关闭组件详情' })); await step('点“运行”，听听她怎么答'); await waitFor(() => expect(find('.component-details')).toBeNull()); back(); expect(card('module-context').textContent).toContain('4 样');
  await press('运行'); await help('看看她这次收到了什么'); await read('没有《寄信须知》的原文');
  // 引导眼下还说“合成一组”：自己收过、进去看过，那两步就算做到了，不催他再合一次。
  await step('导入 完成');
}, 120_000);

it('从第三关的完成页进第四关：两个模块自己收、自己进去接，里外两头都接上，跑一次，步骤打勾', async () => {
  open('call-tools'); await throughThree();
  await help('点“运行”，听听她怎么答', '找另一份资料写在哪'); await read('找另一份资料写在哪'); await help('看看她被叫了几次'); await read('她只被叫了一次'); await onward('导入', '下一个任务：看完再回');
  await step('放上四样新组件');
  // 第三关合的还是旧组：点“拆开”，再收成模块。
  fireEvent.click([...document.querySelectorAll('.canvas-group-card button')].find(button => button.textContent === '拆开')!);
  const use = shown().find(id => id.startsWith('tools-execute'))!; collect('current', 'past', 'system', 'compose'); expect(shown()).toContain('module-context');
  const history = await take('history.loop'), branch = await take('branch.tools'), round = await take('round.context'), said = await take('round.append'), got = await take('round.append');
  // 引导一次亮一根。口在模块里面的，外面那一半在模块卡上接：里面早接好了，接上就通。
  await step('把原来的消息交给循环历史'); expect(lit()).toEqual([`${history} 输入 initial`, '上下文组装 输出 消息列表']); wire('上下文组装 输出 消息列表', `${history} 输入 initial`);
  await step('让循环历史把消息递给她'); wire(`${history} 输出 messages`, 'call 输入 messages');
  await step('把新添的几条接到后面'); wire(`${round} 输出 messages`, `${history} 输入 update`);
  await step('把新添的两样加进去'); wire('call 输出 response', `${said} 输入 content`); wire(`${use} 输出 results`, `${got} 输入 content`);
  await help('删掉资料直通出口的线'); await step('把她的回信放到出口'); wire('call 输出 text', 'output 输入 text');
  await step('让判断看她有没有工具请求'); wire('call 输出 toolRequests', `${branch} 输入 toolRequests`);
  // 取资料、把结果放进去，两样收成“工具执行”。还没接好就收，告诉他先接哪一根。
  await step('接执行线'); collect(use, got); expect(notice()).toBe('“更新本轮上下文”还没接到“Tool Use”后面，接好线再收。');
  wire(`${history} 输出 next`, 'call 输入 enter'); wire('call 输出 next', `${said} 输入 enter`); wire(`${said} 输出 next`, `${branch} 输入 enter`); wire(`${branch} 输出 true`, `${use} 输入 enter`); wire(`${use} 输出 next`, `${got} 输入 enter`);
  collect(use, got); expect(notice()).toContain('已收成“工具执行”，里面有 2 样'); expect(shown().sort()).toEqual(['call', 'module-context', 'module-tools', 'output', branch, history, round, said, ...shown().filter(id => id.startsWith('tools-define'))].sort());
  // 原来跨过去的两根自动分成里外两段，不用重接：“进入”和“工具请求”都通着。
  await waitFor(() => expect(lit()).toEqual([`${branch} 输出 false`, 'output 输入 enter'])); wire(`${branch} 输出 false`, 'output 输入 enter');
  // 转回去的那根跨在模块边上：外面先接一半，再圈出模块卡让他进去，进去以后亮里面那两个口。
  await step('转回循环历史'); expect(lit()).toEqual([`${history} 输入 repeat`, '工具执行 输出 再转一圈'].sort()); wire('工具执行 输出 再转一圈', `${history} 输入 repeat`);
  expect(notice()).toContain('“工具执行”的“再转一圈”，里面还没接。'); expect(ringed()).toEqual(['module-tools：双击进去']);
  enter('tools'); expect(shown().sort()).toEqual(['module-tools:again', 'module-tools:enter', 'module-tools:toolRequests', got, use].sort()); expect(lit()).toEqual([`${got} 输出 next`, '输出块 再转一圈'].sort()); wire(`${got} 输出 next`, '输出块 再转一圈'); expect(bar()).not.toContain('还没接');
  await step('点“运行”，看她的回信'); back(); await press('运行'); await step('看看她第二次看到了什么');
}, 200_000);

/** 第四关点“帮我做这一步”走完，从完成页进第五关。 */
async function throughFour() {
  const each = async (text: string) => { await step(text); for (let i = 0; i < 12 && announce().includes(text); i++) { await press('帮我做这一步'); await new Promise(resolve => setTimeout(resolve, 100)); } };
  await help('点“运行”，听听她怎么答', '找另一份资料写在哪'); await read('找另一份资料写在哪'); await help('看看她被叫了几次'); await read('她只被叫了一次'); await onward('导入', '下一个任务：看完再回');
  await help('放上四样新组件', '把原来的消息交给循环历史', '让循环历史把消息递给她', '把新添的几条接到后面'); await each('把新添的两样加进去'); await help('删掉资料直通出口的线', '把她的回信放到出口', '让判断看她有没有工具请求');
  await step('接执行线'); fireEvent.click(within(await screen.findByRole('dialog', { name: '数据线和执行线' })).getByRole('button', { name: '知道了' })); await each('接执行线'); await help('转回循环历史', '点“运行”，看她的回信', '看看她第二次看到了什么'); await read('后面多了两条'); await onward('任务 1', '下一个任务：查完再查');
  await help('点“运行”，这回信里只有一个网址', '看看第二次请求的网址是哪来的'); await read('第二次请求的网址'); await onward('任务 2', '下一个任务：顺着查到底'); await help('点“运行”，和导入那次比一比', '收好信');
  fireEvent.click(await within(await screen.findByRole('dialog', { name: '这一关通关了' })).findByRole('button', { name: '进入第五关' })); await screen.findByRole('region', { name: '第五关工作区' }, { timeout: 30_000 });
}
/** 会话关：下一个任务；第一步的“先跑一次”点“帮我做这一步”，再翻到接线那一页。 */
const task = async (title: string, first: string) => { await press(`下一个任务：${title}`); await waitFor(() => expect(announce()).not.toContain('这个任务做完了'), { timeout: 20_000 }); await helpThrough(first); fireEvent.click(screen.getByRole('tab', { name: /^接线/ })); await waitFor(() => expect(find('.session-wiring .canvas-node')).toBeTruthy()); };

it('从第四关的完成页进第五关：“工具执行”多出一个“原始响应”，保存会话在里面拿、在里面接；回信那几样收成“答复处理”', async () => {
  open('build-loop'); await throughFour(); await helpThrough();
  // 任务 2：第五关起“工具执行”多一个“原始响应”。保存会话进去拿，直接算这个模块的；里外各接各的，两头都接上才算接好。
  await task('记进登记簿', '资料取回来，先记一笔'); expect(card('module-tools').textContent).toContain('原始响应');
  const id = (kind: string) => shown().find(item => item.startsWith(kind))!, branch = id('branch-tools'), history = id('history-loop');
  enter('tools'); expect(bar()).toContain('第五关›工具执行'); const got = id('round-append'), save = await take('session.save');
  wire(`${got} 输出 next`, `${save} 输入 enter`); wire(`${save} 输出 next`, '输出块 再转一圈'); wire('tool 输出 results', `${save} 输入 results`); wire('输入块 原始响应', `${save} 输入 response`);
  // 里面接好了，外面还没接：说清差哪一头，步骤也不打勾。回到外面接上，才算做到。
  expect(bar()).toContain('“工具执行”的“原始响应”，外面还没接。'); back(); expect(card('module-tools').textContent).toContain('“原始响应”外面还没接'); expect(announce()).toContain('资料取回来，先记一笔');
  wire('call 输出 response', '工具执行 输入 原始响应'); expect(card('module-tools').textContent).not.toContain('还没接');
  await step('回信寄出去之前，也记一笔'); const answer = await take('session.save'); wire(`${branch} 输出 false`, `${answer} 输入 enter`); wire(`${answer} 输出 next`, 'output 输入 enter'); wire('call 输出 response', `${answer} 输入 response`);
  await step('再在 A 上跑一次，看看登记簿'); await helpThrough();
  // 任务 3：载入会话在“上下文组装”里面拿、里面接。
  await task('接着上次办', '把登记簿里的对话递给她'); enter('context'); const load = await take('session.load'); wire(`${load} 输出 history`, 'compose 输入 history'); await step('再在 A 上跑一次，和刚才比一比'); await helpThrough();
  // 任务 4：取资料那条路在“工具执行”里接；回信那条路在外面接好三样，收成“答复处理”。
  await task('客人补一句', '资料记好以后，看看客人有没有补一句'); enter('tools'); const read = await take('session.readSupplements'), more = await take('round.append');
  wire(`${save} 输出 next`, `${read} 输入 enter`); wire(`${read} 输出 take`, `${more} 输入 enter`); wire(`${read} 输出 supplements`, `${more} 输入 content`); wire(`${more} 输出 next`, '输出块 再转一圈'); wire(`${read} 输出 empty`, '输出块 再转一圈');
  back(); await step('回信记好以后，也看一眼'); const look = await take('session.readSupplements'), add = await take('round.append');
  wire(`${answer} 输出 next`, `${look} 输入 enter`); wire(`${look} 输出 take`, `${add} 输入 enter`); wire(`${look} 输出 supplements`, `${add} 输入 content`); collect(answer, look, add); expect(notice()).toContain('已收成“答复处理”，里面有 3 样');
  // 先接外面，再进去接里面：“进入”和“原始响应”早就通着，另外两个口说清还没接。
  wire('答复处理 输出 再转一圈', `${history} 输入 repeat`); wire('答复处理 输出 办完', 'output 输入 enter'); expect(card('module-answer').textContent).toContain('“再转一圈”里面还没接，还有 1 个口');
  enter('answer'); expect(shown().sort()).toEqual(['module-answer:again', 'module-answer:done', 'module-answer:enter', 'module-answer:response', add, answer, look].sort()); wire(`${add} 输出 next`, '输出块 再转一圈'); wire(`${look} 输出 empty`, '输出块 办完'); expect(bar()).not.toContain('没接');
  await step('再在 A 上跑一次，再补一句'); await helpThrough(); expect(announce()).toContain('这个任务做完了');
}, 200_000);
