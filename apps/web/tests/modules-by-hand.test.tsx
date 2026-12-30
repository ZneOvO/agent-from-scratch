// @vitest-environment jsdom
// 模块，整张页面上自己动手走一遍（docs/plans/learner-experience/modules-tasks.md 第四节）：选中、收成模块、双击进去、从组件箱拿、
// 点着端口接线、出来、在外面接、跑一次，四个模块都走到。后一关从前一关的完成页点进来，不刷新。模块里的事一步也不点“帮我做这一步”；
// 和模块没关系的步骤才点。回复是演示里预设好的，别的和学习者看到的一样。
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { press } from './demo-walk';
import { announce, back, bar, card, collect, enter, find, help, lit, notice, onward, open, read, refresh, remove, ringed, shown, step, take, through, wire } from './modules-walk';

/** 真的第三关一打开就收好了（见 levels-02-04-by-hand.test.tsx）。这里要他自己收，所以前三关的画布不替他收。 */
vi.mock('../src/editor/modules', async original => {
  const actual = await original<typeof import('../src/editor/modules')>();
  return { ...actual, gatherModules: (graph: Parameters<typeof actual.gatherModules>[0], groups: Parameters<typeof actual.gatherModules>[1]) => graph.nodes.some(node => node.kind === 'round.append') ? actual.gatherModules(graph, groups) : [...groups] };
});

/** 第三关到第四关导入之前：和模块没关系，点“帮我做这一步”走完，从完成页进第四关。 */
async function throughThree() {
  await help('把工牌上登记单的格式要求删掉', '点“运行”，听听她怎么答', '看看她这次收到了什么'); await read('没有《寄信须知》的原文'); await onward('导入', '下一个任务：给她工具目录');
  await help('放上“工具定义”', '填好工具目录，点“确认工具定义”', '把工具目录交给电话线', '让她能说要用工具'); await onward('任务 1', '下一个任务：她说要用工具');
  await help('再点“运行”，和导入那次比一比', '看看她要用哪个工具'); await read('她提出的工具请求'); await onward('任务 2', '下一个任务：让工具去取');
  await help('放上“Tool Use”', '把工具请求交给 Tool Use', '删掉回答连到出口的线', '把取回的资料放到出口', '点“运行”，和导入那次比一比', '看看取回了什么'); await read('取回来的原文'); await onward('任务 3', '下一个任务：先后由您定');
  await step('接执行线：LLM Call 做完，轮到 Tool Use'); fireEvent.click(within(await screen.findByRole('dialog', { name: '数据线和执行线' })).getByRole('button', { name: '知道了' }));
  await help('接执行线：LLM Call 做完，轮到 Tool Use', '再接一根：Tool Use 做完，轮到实际输出', '点“运行”', '收好信'); fireEvent.click(await within(await screen.findByRole('dialog', { name: '这一关通关了' })).findByRole('button', { name: '进入第四关' }));
}

it('第三关：自己把四样收成“上下文组装”，进去删一张、从组件箱另拿一张接好，在里面改工牌，出来跑一次', async () => {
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
  await step('导入 完成');
}, 120_000);

it('从第三关的完成页进第四关：两个模块自己收、自己进去接，里外两头都接上，跑一次，步骤打勾', async () => {
  open('call-tools'); await throughThree();
  await help('点“运行”，听听她怎么答', '找另一份资料写在哪'); await read('找另一份资料写在哪'); await help('看看她被叫了几次'); await read('她只被叫了一次'); await onward('导入', '下一个任务：看完再回');
  await step('放上收件夹和第一张“更新”');
  const use = shown().find(id => id.startsWith('tools-execute'))!; collect('current', 'past', 'system', 'compose'); expect(shown()).toContain('module-context');
  const round = await take('round.context'), said = await take('round.append');
  await step('让第一张“更新”收到她的原话'); wire('call 输出 response', `${said} 输入 content`); wire('call 输出 next', `${said} 输入 enter`); wire(`${said} 输出 next`, `${use} 输入 enter`);
  await step('在 Tool Use 旁再放一张'); const got = await take('round.append');
  await step('让第二张“更新”收到资料'); wire(`${use} 输出 results`, `${got} 输入 content`);
  // 没接好执行线就收，要告诉他先接哪一根。
  await step('取到资料就记下来'); collect(use, got); expect(notice()).toBe('“更新本轮上下文”还没接到“Tool Use”后面，接好线再收。');
  wire(`${use} 输出 next`, `${got} 输入 enter`); wire(`${got} 输出 next`, 'output 输入 enter');
  await help('点“运行”，试试这条直线'); await read('记下了，她读过了吗？');
  await step('放上“是否有工具请求”'); const branch = await take('branch.tools');
  await step('让判断看她有没有工具请求'); wire('call 输出 toolRequests', `${branch} 输入 toolRequests`); wire(`${said} 输出 next`, `${branch} 输入 enter`); wire(`${branch} 输出 true`, `${use} 输入 enter`);
  await help('删掉资料直通出口的线'); await step('把她的回信放到出口'); wire('call 输出 text', 'output 输入 text');
  await waitFor(() => expect(lit()).toEqual([`${branch} 输出 false`, 'output 输入 enter'])); wire(`${branch} 输出 false`, 'output 输入 enter');
  await step('放上“循环历史”'); const history = await take('history.loop');
  await step('先放进原来的消息'); expect(lit()).toEqual([`${history} 输入 initial`, '上下文组装 输出 消息列表']); wire('上下文组装 输出 消息列表', `${history} 输入 initial`);
  await step('让循环历史把消息递给她'); wire(`${history} 输出 messages`, 'call 输入 messages'); wire(`${history} 输出 next`, 'call 输入 enter');
  await step('把刚才记下的内容接在后面'); wire(`${round} 输出 messages`, `${history} 输入 update`);
  // 原来跨过去的两根自动分成里外两段，不用重接：“进入”和“工具请求”都通着。
  collect(use, got); expect(notice()).toContain('已收成“工具执行”，里面有 2 样'); expect(shown().sort()).toEqual(['call', 'module-context', 'module-tools', 'output', branch, history, round, said, ...shown().filter(id => id.startsWith('tools-define'))].sort());
  // 转回去的那根跨在模块边上：外面先接一半，再圈出模块卡让他进去，进去以后亮里面那两个口。
  await step('记完资料，转回去再读'); expect(lit()).toEqual([`${history} 输入 repeat`, '工具执行 输出 再转一圈'].sort()); wire('工具执行 输出 再转一圈', `${history} 输入 repeat`);
  expect(notice()).toContain('“工具执行”的“再转一圈”，里面还没接。'); expect(ringed()).toEqual(['module-tools：双击进去']);
  enter('tools'); expect(shown().sort()).toEqual(['module-tools:again', 'module-tools:enter', 'module-tools:toolRequests', got, use].sort()); expect(lit()).toEqual([`${got} 输出 next`, '输出块 再转一圈'].sort()); wire(`${got} 输出 next`, '输出块 再转一圈'); expect(bar()).not.toContain('还没接');
  await step('点“运行”，看她的回信'); back(); await press('运行'); await step('看看她第二次看到了什么');
}, 300_000);

/** 第四关点“帮我做这一步”走完，从完成页进第五关。 */
async function throughFour() {
  await help('点“运行”，听听她怎么答', '找另一份资料写在哪'); await read('找另一份资料写在哪'); await help('看看她被叫了几次'); await read('她只被叫了一次'); await onward('导入', '下一个任务：看完再回');
  await help('放上收件夹和第一张“更新”', '让第一张“更新”收到她的原话');
  await step('让她说完就记'); fireEvent.click(within(await screen.findByRole('dialog', { name: '数据线和执行线' })).getByRole('button', { name: '知道了' }));
  await help('让她说完就记', '记完请求，再去取资料', '在 Tool Use 旁再放一张', '让第二张“更新”收到资料', '取到资料就记下来', '记完资料，先照旧送到出口', '点“运行”，试试这条直线');
  await read('记下了，她读过了吗？');
  await help('放上“是否有工具请求”', '让判断看她有没有工具请求', '记完她的话，先判断', '有请求才去取资料', '删掉资料直通出口的线', '把她的回信放到出口', '无请求才送出回信');
  await help('放上“循环历史”', '先放进原来的消息', '让循环历史把消息递给她', '每次备好消息就叫她', '把刚才记下的内容接在后面', '记完资料，转回去再读', '点“运行”，看她的回信');
  await help('看看她第二次看到了什么'); await read('后面多了两条'); await onward('任务 1', '下一个任务：查完再查');
  await help('点“运行”，这回信里只有一个网址', '看看第二次请求的网址是哪来的'); await read('第二次请求的网址'); await onward('任务 2', '下一个任务：顺着查到底'); await help('把 Tool Use 和它后面那张收成一个模块', '点“运行”，和导入那次比一比', '收好信');
  fireEvent.click(await within(await screen.findByRole('dialog', { name: '这一关通关了' })).findByRole('button', { name: '进入第五关' })); await screen.findByRole('region', { name: '第五关工作区' }, { timeout: 30_000 });
}
/** 会话关：下一个任务；第一步的“先跑一次”点“帮我做这一步”，再翻到接线那一页。 */
const task = async (title: string, first: string) => { await press(`下一个任务：${title}`); await waitFor(() => expect(announce()).not.toContain('这个任务做完了'), { timeout: 20_000 }); await through(first); fireEvent.click(screen.getByRole('tab', { name: /^接线/ })); await waitFor(() => expect(find('.session-wiring .canvas-node')).toBeTruthy()); };

it('从第四关的完成页进第五关：“工具执行”多出一个“原始响应”，保存会话在里面拿、在里面接；回信那几样收成“答复处理”', async () => {
  open('build-loop'); await throughFour(); await through();
  // 任务 2：第五关起“工具执行”多一个“原始响应”。保存会话进去拿，直接算这个模块的；里外各接各的，两头都接上才算接好。
  await task('记进登记簿', '资料取回来，先记一笔'); await waitFor(() => expect(card('module-tools').textContent).toContain('原始响应'));
  const id = (kind: string) => shown().find(item => item.startsWith(kind))!, branch = id('branch-tools'), history = id('history-loop');
  enter('tools'); expect(bar()).toContain('第五关›工具执行'); const got = id('round-append'), save = await take('session.save');
  wire(`${got} 输出 next`, `${save} 输入 enter`); wire(`${save} 输出 next`, '输出块 再转一圈'); wire('tool 输出 results', `${save} 输入 results`); wire('输入块 原始响应', `${save} 输入 response`);
  // 里面接好了，外面还没接：说清差哪一头，步骤也不打勾。回到外面接上，才算做到。
  expect(bar()).toContain('“工具执行”的“原始响应”，外面还没接。'); back(); expect(card('module-tools').textContent).toContain('“原始响应”外面还没接'); expect(announce()).toContain('资料取回来，先记一笔');
  // 只接了一头的，翻到别的页再翻回来、刷新，都还在。
  const waits = async () => waitFor(() => expect(card('module-tools').textContent).toContain('“原始响应”外面还没接'), { timeout: 20_000 }), wiring = () => fireEvent.click(screen.getByRole('tab', { name: /^接线/ }));
  fireEvent.click(screen.getByRole('tab', { name: /^会话/ })); expect(find('.session-wiring .canvas-node')).toBeNull(); wiring(); await waits();
  // 半截线不进方案，跟着组一起存，接上当场就存：前面几根存完就刷新，不等停手。刚接上就刷新的，见 modules-half-wires.test.tsx。
  await waitFor(() => expect(screen.getAllByRole('button', { name: '帮我做这一步' })[0]!.hasAttribute('disabled')).toBe(false)); await refresh(); await screen.findByRole('tab', { name: /^接线/ }, { timeout: 20_000 }); wiring(); await waits(); await step('资料取回来，先记一笔');
  wire('call 输出 response', '工具执行 输入 原始响应'); expect(card('module-tools').textContent).not.toContain('还没接');
  await step('回信寄出去之前，也记一笔'); const answer = await take('session.save'); wire(`${branch} 输出 false`, `${answer} 输入 enter`); wire(`${answer} 输出 next`, 'output 输入 enter'); wire('call 输出 response', `${answer} 输入 response`);
  await step('再在 A 上跑一次，看看登记簿'); await through();
  // 任务 3：载入会话在“上下文组装”里面拿、里面接。
  await task('接着上次办', '把登记簿里的对话递给她'); enter('context'); const load = await take('session.load'); wire(`${load} 输出 history`, 'compose 输入 history'); await step('再在 A 上跑一次'); await through();
  // 任务 4：取资料那条路在“工具执行”里接；回信那条路在外面接好三样，收成“答复处理”。
  await task('客人补一句', '资料记好以后，看看客人有没有补一句'); enter('tools'); const read = await take('session.readSupplements'), more = await take('round.append');
  wire(`${save} 输出 next`, `${read} 输入 enter`); wire(`${read} 输出 take`, `${more} 输入 enter`); wire(`${read} 输出 supplements`, `${more} 输入 content`); wire(`${more} 输出 next`, '输出块 再转一圈'); wire(`${read} 输出 empty`, '输出块 再转一圈');
  back(); await step('回信记好以后，也看一眼'); const look = await take('session.readSupplements'), add = await take('round.append');
  wire(`${answer} 输出 next`, `${look} 输入 enter`); wire(`${look} 输出 take`, `${add} 输入 enter`); wire(`${look} 输出 supplements`, `${add} 输入 content`); collect(answer, look, add); expect(notice()).toContain('已收成“答复处理”，里面有 3 样');
  // 先接外面，再进去接里面：“进入”和“原始响应”早就通着，另外两个口说清还没接。
  wire('答复处理 输出 再转一圈', `${history} 输入 repeat`); wire('答复处理 输出 办完', 'output 输入 enter'); expect(card('module-answer').textContent).toContain('“再转一圈”里面还没接，还有 1 个口');
  enter('answer'); expect(shown().sort()).toEqual(['module-answer:again', 'module-answer:done', 'module-answer:enter', 'module-answer:response', add, answer, look].sort()); wire(`${add} 输出 next`, '输出块 再转一圈'); wire(`${look} 输出 empty`, '输出块 办完'); expect(bar()).not.toContain('没接');
  await step('再在 A 上跑一次，再补一句'); await through(); expect(announce()).toContain('这个任务做完了');
}, 300_000);

it('从第五关的完成页进第六关：前几关的三个模块都替他收好；写摘要的三样收成“上下文压缩”，单独跑一次，再从外面接进那一圈', async () => {
  open('session-control'); await waitFor(() => expect(announce()).not.toBe(''), { timeout: 30_000 }); await through();
  for (const title of ['记进登记簿', '接着上次办', '客人补一句', '再排一件', '交付小测']) { await press(`下一个任务：${title}`); await waitFor(() => expect(announce()).not.toContain('这个任务做完了'), { timeout: 20_000 }); await through(title === '交付小测' ? '选择作品并评测' : undefined); }
  await press('帮我做这一步'); fireEvent.click(await within(await screen.findByRole('dialog', { name: '选择作品并评测' }, { timeout: 20_000 })).findByRole('button', { name: '开始评测' })); await waitFor(() => expect(announce()).not.toContain('选择作品并评测'), { timeout: 20_000 }); await through();
  fireEvent.click(await within(await screen.findByRole('dialog', { name: '这一关通关了' })).findByRole('button', { name: '进入第六关' })); fireEvent.click(within(await screen.findByRole('dialog', { name: /暴雨夜/ }, { timeout: 30_000 })).getByRole('button', { name: '跳过' }));
  await waitFor(() => expect(announce()).toContain('任务 1 ·'), { timeout: 20_000 }); await through();
  // 任务 2：三样接好，收成“上下文压缩”。外面一根都没接，单独点“压缩”照样跑，不算错。
  await task('写成摘要', '把旧内容写成摘要'); expect(shown().sort()).toEqual(['call', 'definitions', 'history', 'module-answer', 'module-context', 'module-tools', 'output', 'predicate', 'round', 'said']);
  const split = await take('context.split'), writer = await take('llm.call'), update = await take('context.update');
  wire(`${split} 输出 next`, `${writer} 输入 enter`); wire(`${writer} 输出 next`, `${update} 输入 enter`); wire(`${split} 输出 old`, `${writer} 输入 messages`); wire(`${split} 输出 recent`, `${update} 输入 recent`); wire(`${writer} 输出 text`, `${update} 输入 summary`);
  collect(split, writer, update); expect(notice()).toContain('已收成“上下文压缩”，里面有 3 样'); expect(card('module-compaction').textContent).not.toContain('还没接');
  await step('点“压缩”，看前后差多少'); await through(); expect(announce()).toContain('这个任务做完了');
  await press('下一个任务：取舍'); await waitFor(() => expect(announce()).not.toContain('这个任务做完了')); await through();
  // 任务 4：检查用量在里面拿、里面接；三个口到外面接进那一圈。
  await task('自动压缩', '每次叫她之前，先看一眼用量'); wire('history 输出 next', '上下文压缩 输入 进入'); wire('上下文压缩 输出 没超过', 'call 输入 enter'); expect(card('module-compaction').textContent).toContain('“进入”里面还没用上，还有 1 个口');
  enter('compaction'); const check = await take('context.check'); wire('输入块 进入', `${check} 输入 enter`); wire(`${check} 输出 under`, '输出块 没超过'); expect(bar()).not.toContain('还没'); await step('超过了，先压缩，再接着转');
  wire(`${check} 输出 over`, `${split} 输入 enter`); wire(`${update} 输出 next`, '输出块 压缩完'); expect(bar()).toContain('“上下文压缩”的“压缩完”，外面还没接。'); back(); wire('上下文压缩 输出 压缩完', 'history 输入 repeat'); expect(card('module-compaction').textContent).toContain('4 样');
  await step('用示例文字让她把十三份重读一遍'); await through(); expect(announce()).toContain('这个任务做完了');
}, 300_000);
