// @vitest-environment jsdom
// 第二关连着走到第四关，全自己动手，一次“帮我做这一步”都不点（docs/plans/learner-experience/modules-tasks.md 第五节）。
// 后一关都从前一关的完成页点进去，不刷新。故意选错、格式又写回去、中途刷新的，也都走得下去；旧进度里没收过模块的，进来时替他收好。回复是演示里预设好的，别的和学习者看到的一样。
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { expect, it } from 'vitest';
import { passLevels } from '../../../tests/e2e/pass-levels';
import { demoSecret } from '../src/demo/entry';
import { press } from './demo-walk';
import { MODULES_MET_KEY } from '../src/levels/guide/module-intros';
import { all, announce, back, bar, card, collect, enter, find, lit, notice, onward, open, read, refresh, ringed, shown, step, take, wire } from './modules-walk';

/** 改了东西要存一下，那一会儿画布点不动。 */
const free = () => waitFor(() => expect(find('.teaching-canvas')!.closest('[inert]')).toBeNull());
const known = async (name: string) => { const dialog = await screen.findByRole('dialog', { name }); fireEvent.click(within(dialog).getByRole('button', { name: '知道了' })); await waitFor(() => expect(screen.queryByRole('dialog', { name })).toBeNull()); return dialog; };
const id = (kind: string) => shown().find(item => item.startsWith(kind))!;
/** 照亮着的两个口接一根；说好的名字对不上就不接。 */
async function join(text: string, from: string, to: string) { await step(text); await waitFor(() => expect(lit()).toEqual([from, to].sort())); wire(from, to); }
/** 双击一张卡，等它的详情打开。正在存的时候双击没有动静，过一会儿再来一下。 */
const inspect = (card: string) => waitFor(() => { if (!find('.component-details')) fireEvent.doubleClick(find(`.canvas-node[data-node-id^="${card}"] header`)!); expect(find('.component-details')).toBeTruthy(); }, { interval: 300 });
const look = async (card: string, title: string) => { await inspect(card); await read(title); };
const close = async () => { if (find('.component-details')) fireEvent.click(screen.getByRole('button', { name: '关闭组件详情' })); await waitFor(() => expect(find('.component-details')).toBeNull()); await free(); };
/** 双击“系统提示”，照旁边给的改。 */
async function badge(change: (old: string, given: string) => string) {
  await inspect('system'); const field = await waitFor(() => { const found = find('textarea[aria-label="系统提示"]') as HTMLTextAreaElement | null; expect(found).toBeTruthy(); return found!; });
  const given = await waitFor(() => { const said = document.querySelector('.coach-bubble')?.textContent?.match(/(?:照抄这句就行|照抄这段就行|用这句换掉原来的话)：(.*?)(?:您自己加过|复制)/su)?.[1]; expect(said).toBeTruthy(); return said!.trim(); });
  fireEvent.change(field, { target: { value: change(field.value, given) } }); await close();
}
/** 删一根线。这里画不出线，点不着；学习者也能打开组件，在“连线”里点“断开”。点线按 Delete 由端到端守着。 */
const cut = async (text: string, card: string, wire: string) => { await step(text); await inspect(card); fireEvent.click(await waitFor(() => { const row = all('.component-details button').find(button => button.textContent === '断开' && button.parentElement!.textContent!.includes(wire)); expect(row).toBeTruthy(); return row!; })); await close(); };
/** 点一个按钮，直到引导换了样子：刚跑完还在存的时候，点了没有动静。 */
const tap = async (name: string, then: string) => waitFor(() => { if (announce().includes(then)) return; const button = screen.getAllByRole('button', { name })[0]!; if (!button.hasAttribute('disabled')) fireEvent.click(button); expect(announce()).toContain(then); }, { interval: 200 });
/** 照提示按住 Shift 一样一样点，不先点空白处。 */
const shiftPick = (...ids: string[]) => { fireEvent.keyDown(document, { key: 'Shift', code: 'ShiftLeft', shiftKey: true }); for (const id of ids) fireEvent.click(card(id), { shiftKey: true }); fireEvent.keyUp(document, { key: 'Shift', code: 'ShiftLeft' }); };
const rings = (...ids: string[]) => waitFor(() => expect(ringed().sort()).toEqual(ids.map(id => `${id}：按住 Shift 点它`).sort()));
const runButton = () => screen.getAllByRole<HTMLButtonElement>('button', { name: '运行' })[0]!;
const run = async () => { await free(); await press('运行'); };
/** 收好信，从完成页进下一关。正在存的时候整页都点不动，等目录里那一关点得动了再点。 */
const finish = async (level: string, number: number) => { await step('收好信，结束这一关'); await press('收好信'); const dialog = await screen.findByRole('dialog', { name: '这一关通关了' }); await waitFor(() => expect(document.querySelectorAll<HTMLButtonElement>('.course-level')[number - 1]!.disabled).toBe(false)); fireEvent.click(within(dialog).getByRole('button', { name: `进入${level}` })); };

/** 第二关，做到最后一个任务。 */
async function levelTwo() {
  await step('点“运行”，听听她怎么介绍自己'); await run(); await step('换下一封，再点“运行”'); await tap('换下一封', '看她怎么答这一封'); await run(); await step('看看她这次收到了什么'); await look('call', '只有这一封信'); await close(); await onward('导入', '下一个任务：工牌');
  await step('放上“系统提示”和“消息组装”'); await take('system.prompt'); await take('messages.build'); const system = id('system'), compose = id('messages-build');
  await step('在工牌上写她的名字'); await badge((_old, given) => given);
  await join('把工牌接到组装上', `${system} 输出 text`, `${compose} 输入 system`);
  expect(notice()).toContain('这根线已接好，整条路还没接通');
  await join('把信接到组装上', 'current 输出 text', `${compose} 输入 currentInput`);
  await cut('删掉上一关那根直通的线', 'call', '本轮用户消息'); await join('把叠好的消息交给电话线', `${compose} 输出 messages`, 'call 输入 messages');
  expect(notice()).not.toContain('整条路还没接通');
  await step('再点“运行”，和导入那次比一比'); await run(); await step('看看她这次收到了什么'); await look('call', '这回是两条消息'); await close(); await onward('任务 1', '放进聊天记录，去下一个任务');
  await step('放上“历史消息”'); const past = await take('input.history'); await join('把聊天记录接到组装上', `${past} 输出 messages`, `${compose} 输入 history`);
  await step('再点“运行”，和导入那次比一比'); await run(); await step('看看她这次收到了什么'); await look('call', '这回有四条'); await close(); await onward('任务 2', '放进聊天记录，去下一个任务');
  await step('先点“运行”，看她自己写的登记单'); await run(); await read('她自己编的格式'); await step('把登记单的格式写进工牌'); await known('JSON 是什么'); await badge((old, given) => `${old}\n${given}`);
  await step('再点“运行”，和第一次比一比'); await run(); await onward('任务 3', '下一个任务：换一位客人');
  return { system, compose, past };
}
const COLLECT = '把备消息的四样收成一个模块', VISIT = '双击“上下文组装”，进去看看，再回来', BADGE = '进到“上下文组装”里，把工牌上登记单的格式要求删掉', TOOLS = '把 Tool Use 和它后面那张收成一个模块';

it('第二关到第四关全自己动手：收成“上下文组装”，进第三关还收着，进去改工牌；第四关收成“工具执行”，进第五关两个都收着', async () => {
  open('compose-messages'); localStorage.removeItem(MODULES_MET_KEY);
  const { system, compose, past } = await levelTwo(), four = ['current', system, past, compose];
  // 第一次讲模块：讲解里说清什么是模块。没收，“运行”是灰的，停上去看得到为什么。
  await step(COLLECT); await free(); expect(runButton().disabled).toBe(true); expect(runButton().title).toBe(`先做这一步：${COLLECT}`);
  // 任务 3 双击过“系统提示”，进来时已经不选中了：四样都圈着，照提示点四下，正好选齐。
  await rings(...four); shiftPick(system, past, 'current', compose); await rings(); expect(find('.canvas-module-collect')!.textContent).toContain('点这里');
  // 多选一张，说它该留在外面，什么都不动。
  expect(find('.guide-rail')!.textContent).toContain('做同一件事的几样，收成一个模块。'); collect(...four, 'call'); expect(notice()).toContain('“LLM Call”把消息发给模型，不管备消息，留在外面。'); expect(shown()).toHaveLength(6); expect(announce()).toContain(COLLECT);
  collect(...four); expect(shown().sort()).toEqual(['call', 'module-context', 'output']); const intro = await known('上下文组装'); expect(intro.querySelector('.canvas-folder-title')!.textContent).toBe('上下文组装4 样');
  await step(VISIT); expect(ringed()).toEqual(['module-context：双击进去']); enter('context'); await waitFor(() => expect(bar()).toContain('先回到上一层')); expect(shown()).toEqual(expect.arrayContaining(four)); back(); await step('点“运行”，回这封信'); await waitFor(() => expect(runButton().disabled).toBe(false)); await run();
  await waitFor(() => expect(find('.guide-rail')!.textContent).toContain('收好信')); await finish('第三关', 3);

  // 第三关：导入三步。要改的工牌在模块里，先圈模块，进去再圈工牌。
  await step(BADGE); expect(shown().sort()).toEqual(['call', 'module-context', 'output']); expect(announce()).toContain('第 1 / 3 步'); expect(ringed()).toEqual(['module-context：双击进去']);
  enter('context'); await waitFor(() => expect(ringed()).toEqual([`${system}：双击这里，打开设置`])); await badge((_old, given) => given);
  await step('点“运行”，听听她怎么答'); back(); await run(); await step('看看她这次收到了什么'); await look('call', '没有《寄信须知》的原文'); await close(); await onward('导入', '下一个任务：给她工具目录');
  await step('放上“工具定义”'); const form = await take('tools.define'); await step('填好工具目录，点“确认工具定义”'); await inspect(form); fireEvent.click(await screen.findByRole('button', { name: /^编辑工具定义/ }));
  const settings = within(document.querySelector<HTMLElement>('.task-settings-dialog')!); fireEvent.change(settings.getByLabelText('工具用途'), { target: { value: '读取一个公开网页，返回网页的标题和正文。' } }); fireEvent.change(settings.getByLabelText('网址参数的类型'), { target: { value: 'string' } });
  const required = settings.getByRole('checkbox') as HTMLInputElement; if (!required.checked) fireEvent.click(required); fireEvent.change(settings.getByLabelText('网址参数说明'), { target: { value: '从客人的信里取完整的网址。' } }); fireEvent.click(await settings.findByRole('button', { name: '确认工具定义' })); await waitFor(() => expect(document.querySelector('.task-settings-dialog')).toBeNull()); await close();
  await join('把工具目录交给电话线', `${form} 输出 tools`, 'call 输入 tools'); await step('让她能说要用工具'); await inspect('call'); fireEvent.click(await waitFor(() => { const box = find('[data-coach="toolCalls"] input'); expect(box).toBeTruthy(); return box!; })); await close(); await onward('任务 1', '下一个任务：她说要用工具');
  await step('再点“运行”，和导入那次比一比'); await run(); await step('看看她要用哪个工具'); await look('call', '她提出的工具请求'); await close(); await onward('任务 2', '下一个任务：让工具去取');
  await step('放上“Tool Use”'); const use = await take('tools.execute'); await join('把工具请求交给 Tool Use', 'call 输出 toolRequests', `${use} 输入 toolRequests`); await cut('删掉回答连到出口的线', 'output', 'LLM Call'); await join('把取回的资料放到出口', `${use} 输出 results`, 'output 输入 toolResults');
  await step('点“运行”，和导入那次比一比'); await run(); await step('看看取回了什么'); await look('tools-execute', '取回来的原文'); await close(); await onward('任务 3', '下一个任务：先后由您定');
  await step('接执行线：LLM Call 做完，轮到 Tool Use'); await known('数据线和执行线'); await join('接执行线：LLM Call 做完', 'call 输出 next', `${use} 输入 enter`); await join('再接一根：Tool Use 做完', `${use} 输出 next`, 'output 输入 enter');
  // 画布头一回乱起来：气泡指着“整理”提一句。不点也能运行；点了，线一根不少，气泡自己收（walk-8-fixes.md 第 14 条）。
  await step('点“运行”'); await waitFor(() => expect(document.querySelector('.coach-bubble')?.textContent).toBe('线绕在一起了？点“整理”，卡片会顺着线排好。线不变，不喜欢还能撤销。知道了')); expect(document.querySelector('[data-coached]')).toBe(find('.canvas-arrange')); expect(runButton().disabled).toBe(false);
  fireEvent.click(find('.canvas-arrange')!); await waitFor(() => expect(document.querySelector('.coach-bubble')).toBeNull()); expect(announce()).toContain('第 3 / 4 步。点“运行”'); await run(); await finish('第四关', 4);

  // 第四关：提示说的是看得见的那张模块卡，亮的也是它的口。
  await step('点“运行”，听听她怎么答'); await waitFor(() => expect(shown()).toContain('module-context')); await run(); await step('找另一份资料写在哪'); fireEvent.click(await waitFor(() => { const more = find('.letter-results .fetched-page-more'); expect(more).toBeTruthy(); return more!; })); await read('找另一份资料写在哪'); await step('看看她被叫了几次'); await look('call', '她只被叫了一次'); await close(); await onward('导入', '下一个任务：看完再回');
  await step('放上收件夹和第一张“更新”'); const round = await take('round.context'), said = await take('round.append');
  await join('让第一张“更新”收到她的原话', 'call 输出 response', `${said} 输入 content`); await join('让她说完就记', 'call 输出 next', `${said} 输入 enter`); await join('记完请求，再去取资料', `${said} 输出 next`, `${use} 输入 enter`);
  await step('在 Tool Use 旁再放一张'); const got = await take('round.append');
  await join('让第二张“更新”收到资料', `${use} 输出 results`, `${got} 输入 content`); await join('取到资料就记下来', `${use} 输出 next`, `${got} 输入 enter`); await join('记完资料，先照旧送到出口', `${got} 输出 next`, 'output 输入 enter');
  await step('点“运行”，试试这条直线'); await run(); await step('看看记下了什么'); await read('记下了，她读过了吗？');
  await step('放上“是否有工具请求”'); const branch = await take('branch.tools');
  await join('让判断看她有没有工具请求', 'call 输出 toolRequests', `${branch} 输入 toolRequests`); await join('记完她的话，先判断', `${said} 输出 next`, `${branch} 输入 enter`); await join('有请求才去取资料', `${branch} 输出 true`, `${use} 输入 enter`);
  await cut('删掉资料直通出口的线', 'output', '工具结果'); await join('把她的回信放到出口', 'call 输出 text', 'output 输入 text'); await join('无请求才送出回信', `${branch} 输出 false`, 'output 输入 enter');
  await step('放上“循环历史”'); const history = await take('history.loop');
  await step('先放进原来的消息'); expect(find('.guide-steps li[aria-current=step]')!.textContent).toContain('“上下文组装”的“消息列表”→ 循环历史的“历史上下文”'); await join('先放进原来的消息', '上下文组装 输出 消息列表', `${history} 输入 initial`);
  await join('让循环历史把消息递给她', `${history} 输出 messages`, 'call 输入 messages'); await join('每次备好消息就叫她', `${history} 输出 next`, 'call 输入 enter'); await join('把刚才记下的内容接在后面', `${round} 输出 messages`, `${history} 输入 update`);
  await join('记完资料，转回去再读', `${got} 输出 next`, `${history} 输入 repeat`); await step('点“运行”，看她的回信'); await run(); await step('看看她第二次看到了什么');
  const second = async (title: string) => { await inspect('call'); fireEvent.click(await waitFor(() => { const turn = all('.component-details button').find(button => button.textContent!.includes('第 2 次')); expect(turn).toBeTruthy(); return turn!; })); await read(title); await close(); };
  await second('后面多了两条'); await onward('任务 1', '下一个任务：查完再查'); await step('点“运行”，这回信里只有一个网址'); await run(); await step('看看第二次请求的网址是哪来的'); await second('第二次请求的网址'); await onward('任务 2', '下一个任务：顺着查到底');
  // 两张“更新本轮上下文”长得一样：要选的那张圈着；选成另一张，说清要的是哪张。
  // 任务 2 双击过 LLM Call，进来时也不选中了：照提示点两下，正好两张。
  await step(TOOLS); await free(); expect(runButton().title).toBe(`先做这一步：${TOOLS}`); await rings(got, use); shiftPick(use, got); await rings(); expect(find('.canvas-module-collect')!.textContent).toContain('点这里'); collect(use, said); expect(notice()).toContain('要选的是把工具结果带回去的那张。'); expect(announce()).toContain(TOOLS);
  collect(use, got); await known('工具执行'); expect(shown()).toEqual(expect.arrayContaining(['module-context', 'module-tools'])); await step('点“运行”，和导入那次比一比'); await run(); await finish('第五关', 5);
  await screen.findByRole('region', { name: '第五关工作区' }, { timeout: 30_000 }); fireEvent.click(screen.getByRole('tab', { name: /^接线/ })); await waitFor(() => expect(shown()).toEqual(expect.arrayContaining(['module-context', 'module-tools'])));
}, 300_000);

it('第三关导入做完，又把格式写回了工牌：不插别的步骤，只叫他进“上下文组装”里删格式；中途刷新，还在这一步', async () => {
  open('call-tools'); await step(BADGE); await free(); expect(all('.guide-rail button').filter(button => button.textContent!.includes('跳过'))).toEqual([]);
  enter('context'); let form = ''; await badge((old, given) => { form = old; return given; }); await step('点“运行”，听听她怎么答'); back(); await run(); await step('看看她这次收到了什么'); await look('call', '没有《寄信须知》的原文'); await close();
  // 进下一个任务清掉选中的，只清这一样：不占撤销，卡都在原处。
  const places = () => all('.react-flow__node').map(node => node.style.transform), chosen = () => all('.react-flow__node.selected').map(node => node.dataset.id); shiftPick('call'); await waitFor(() => expect(chosen()).toEqual(['call'])); const before = places();
  await onward('导入', '下一个任务：给她工具目录'); await step('放上“工具定义”'); await waitFor(() => expect(chosen()).toEqual([])); expect(places()).toEqual(before);
  enter('context'); await inspect('system'); fireEvent.change(await waitFor(() => { const field = find('textarea[aria-label="系统提示"]'); expect(field).toBeTruthy(); return field!; }), { target: { value: form } }); await close(); await step('把登记单的格式从工牌上删掉'); back(); expect(ringed()).toEqual(['module-context：双击进去']); expect(find('.guide-steps li[aria-current=step]')!.textContent).toContain('进“上下文组装”里双击“系统提示”');
  await free(); enter('context'); await refresh(); await step('把登记单的格式从工牌上删掉'); expect(shown()).toContain('module-context'); expect(ringed()).toEqual(['module-context：双击进去']);
  enter('context'); await badge((_old, given) => given); await step('放上“工具定义”'); await waitFor(() => expect(bar()).toContain('先回到上一层')); back(); await take('tools.define'); await step('填好工具目录');
  for (const word of ['合成一组', '展开', '折叠', '叠好的消息', '再收起来']) expect(find('.guide-rail')!.textContent).not.toContain(word);
}, 120_000);

it('里面的卡被删光了，模块就没了：引导带他放回来、接好；这一关没有收模块那一步，不拦他', async () => {
  open('call-tools'); await step(BADGE); await free(); enter('context');
  for (const id of ['compose', 'past', 'system', 'current']) { await free(); fireEvent.click(card(id).querySelector('.canvas-node-delete')!); }
  await waitFor(() => expect(shown().sort()).toEqual(['call', 'output'])); expect(bar()).toBe(''); expect(notice()).toContain('一张都没有了，已经回到上一层');
  await step('把“本轮用户消息”和“实际输出”放回画布'); await free(); const letter = await take('input.current'); await step('把“系统提示”和“消息组装”放回画布'); await free(); const system = await take('system.prompt'); await free(); const compose = await take('messages.build');
  await join('把工牌接回组装上', `${system} 输出 text`, `${compose} 输入 system`); await join('把信接回组装上', `${letter} 输出 text`, `${compose} 输入 currentInput`); await join('把备好的消息接回电话线', `${compose} 输出 messages`, 'call 输入 messages');
  await step('点“运行”，听听她怎么答'); await waitFor(() => expect(runButton().disabled).toBe(false));
}, 120_000);

it('旧进度里没收过模块：通关时画布上一张模块卡都没有，进第三、四关时替他收好，不弹介绍', async () => {
  open('connect-model'); localStorage.removeItem(MODULES_MET_KEY); await step('把 LLM Call 放到画布上');
  // 四关都用没收过模块的方案做完：和很早以前通关留下的记录一样。
  const call = async <T,>(path: string, body?: unknown): Promise<T> => { const response = await fetch(`/api/v1${path}`, body === undefined ? {} : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); const value = await response.json() as T; if (!response.ok) throw Error(`${path} ${response.status} ${JSON.stringify(value)}`); return value; };
  await passLevels(call, { secret: demoSecret() }); await refresh();
  for (const [number, rest, first] of [[3, ['call', 'output'], BADGE], [4, ['call', 'definitions', 'output', 'tool'], '点“运行”，听听她怎么答']] as const) {
    // 刚打开的那一会儿在接电话线、在存，点了没有动静：等“帮我做这一步”能按了再点。
    await waitFor(() => expect(screen.getAllByRole('button', { name: '帮我做这一步' })[0]!.hasAttribute('disabled')).toBe(false)); await free(); fireEvent.click(document.querySelectorAll('.course-level')[number - 1]!); await waitFor(() => expect(shown().sort()).toEqual([...rest, 'module-context'].sort())); await step(first);
    expect(card('module-context').textContent).toContain('4 样'); expect(screen.queryByRole('dialog', { name: '上下文组装' })).toBeNull();
  }
}, 120_000);
