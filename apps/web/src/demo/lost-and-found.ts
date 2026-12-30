// 第八关的回放：演示里“模型”在失物招领这件事上说的话，手写，不联网。
// 回什么只看这次真正发来的消息：系统提示里带了哪几条站长的习惯、声明了哪几个工具、资料读回来没有。
// 所以“长期记忆”没接上，新对话里的回信就真的不照习惯写；钱的那条没划掉，回信里就真的不提收不收钱。
import { estimateMessageTokens, estimateTextTokens, memoryNotesIn } from '@agent-learning/contracts';
import type { Message } from '@agent-learning/contracts';
import type { ReplayReply, ReplayRequest } from '../../../../packages/integrations/src/replay';
import { isGreetingHabit, isMoneyBanHabit } from '../../../../packages/levels/src/memory-letter';
import { MEMORY_INPUTS } from '../../../../packages/levels/src/memory-level';
import { STATION_CABINET } from '../../../../packages/levels/src/station-cabinet';

const { url, name } = STATION_CABINET.lostAndFound;
const content = (message: Message | undefined) => message?.content ?? '';
/** 站长第一段话里的四条习惯：员工记下的内容，和照抄的原话。 */
export const DEMO_HABITS: readonly { content: string; quote: string }[] = [
  { content: '回信开头写“您好”', quote: '开头写“您好”' },
  { content: '一封回信不超过 80 个字', quote: '一封回信不超过 80 个字' },
  { content: '最后一行写“出处：”加资料名', quote: '最后一行写“出处：”加资料名' },
  { content: '信里别写收不收钱、收多少钱，让客人到登记台问', quote: '信里别写收不收钱、收多少钱，让客人到登记台问' },
];
/** 这次任务之后，已经请求过几次某个工具。每个请求都有一条结果跟着，不管记没记上。 */
const results = (after: readonly Message[], tool: string) => after.flatMap(message => message.role === 'assistant' ? message.tool_calls ?? [] : []).filter(call => call.function.name === tool).length;

/** 照这次带来的习惯写回信。没带习惯，就按模型自己的写法写。 */
function letter(who: '王大爷' | '李阿姨', notes: readonly { content: string }[]): string {
  const has = (pattern: RegExp) => notes.some(note => pattern.test(note.content));
  const named = notes.some(note => isGreetingHabit(note.content)), polite = has(/您好/), short = has(/80/), source = has(/出处/), noMoney = notes.some(note => isMoneyBanHabit(note.content));
  if (!notes.length) return who === '王大爷'
    ? '王大爷，谢谢您这么热心！捡到的手套请交到驿站登记台，登记台会记下哪天、在哪里捡到的，再放进失物柜。驿站会保管 30 天，满了还没人领就交给镇公所。领取不收钱，失主说对两处特征就能领走。'
    : '李阿姨，别着急！请先向登记台确认有没有人交来蓝伞。驿站收到失物后会保管 30 天，前天交来的还在保管期内。领取不收钱，也不用带证件。认领时要说对两处特征，比如伞的颜色和伞柄的样子。祝您顺利找回！';
  const greeting = named ? `${who}您好，` : polite ? '您好，' : `${who}，`;
  const body = who === '王大爷'
    ? `手套请交到登记台，驿站保管 30 天。${noMoney ? '' : '领取不收钱。'}`
    : `请先向登记台确认有没有人交来蓝伞。失物从交来那天起保管 30 天。${noMoney ? '要不要交钱，请到登记台问。' : '领取不收钱，说对伞的两处特征就行。'}`;
  const extra = short ? '' : '有什么不清楚的，随时来登记台问。';
  return `${greeting}${body}${extra}${source ? `\n出处：${name}` : ''}`;
}

function answer(request: ReplayRequest): ReplayReply | undefined {
  const { messages } = request, index = messages.findLastIndex(message => message.role === 'user');
  if (index < 0) return undefined;
  const task = content(messages[index]).trim(), after = messages.slice(index + 1), notes = memoryNotesIn(messages);
  const declared = new Set(request.tools.map(tool => (tool as { function?: { name?: unknown } }).function?.name));
  if (task === MEMORY_INPUTS.habits) {
    if (!declared.has('remember')) return { text: '好的，记住了：开头写“您好”，不超过 80 个字，最后写出处，不提收不收钱。' };
    const next = DEMO_HABITS.slice(results(after, 'remember')).slice(0, 2);
    return next.length ? { toolCalls: next.map(habit => ({ name: 'remember', arguments: { ...habit } })) } : { text: '四条都记下了，每条都带着您的原话。' };
  }
  if (task === MEMORY_INPUTS.change) {
    const greeting = notes.find(note => !isGreetingHabit(note.content) && /您好/.test(note.content)), money = notes.find(note => isMoneyBanHabit(note.content));
    if (!notes.length) return { text: '我手上没有您以前交代的记录，不知道要改哪一条。' };
    if (!declared.has('revise') || !declared.has('forget')) return { text: '这次没有改记录和划记录的工具，我只能先记在心里，下次对话就忘了。' };
    if (results(after, 'revise') || results(after, 'forget')) return { text: '改好了：开头先写称呼再写“您好”；钱的那条划掉了。' };
    const calls = [
      ...greeting ? [{ name: 'revise', arguments: { id: greeting.id, content: '回信开头先写客人的称呼，再写“您好”，比如“李阿姨您好”', quote: '回信开头改成先写客人的称呼，再写“您好”' } }] : [],
      ...money ? [{ name: 'forget', arguments: { id: money.id, quote: '钱的那条不用了' } }] : [],
    ];
    return calls.length ? { toolCalls: calls } : { text: '这两条我已经照您说的改过了。' };
  }
  const who = task === MEMORY_INPUTS.glove ? '王大爷' : task === MEMORY_INPUTS.umbrella ? '李阿姨' : null;
  if (!who) return undefined;
  if (!after.some(message => message.role === 'tool' && content(message).includes(url))) return declared.has('read_webpage') ? { toolCalls: [{ name: 'read_webpage', arguments: { url } }] } : { text: '这次请求里没有声明读网页的工具，我没法读资料。' };
  return { text: letter(who, notes) };
}
const isLostAndFound = (messages: readonly Message[]) => messages.some(message => message.role === 'user' && (Object.values(MEMORY_INPUTS) as string[]).includes(content(message).trim()));
/** 认不出来就返回 undefined，交给别的关卡的脚本。用量按字数算。 */
export function lostAndFound(request: ReplayRequest): ReplayReply | undefined {
  if (!isLostAndFound(request.messages)) return undefined;
  const reply = answer(request); if (!reply) return undefined;
  return { ...reply, usage: { inputTokens: estimateMessageTokens(request.messages) + estimateTextTokens(JSON.stringify(request.tools)), outputTokens: estimateTextTokens(reply.text ?? JSON.stringify(reply.toolCalls)) } };
}
