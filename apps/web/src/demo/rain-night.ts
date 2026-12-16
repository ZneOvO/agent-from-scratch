// 第六关的回放：演示里“模型”在暴雨夜说的话，手写，不联网。
// 回什么只看这次真正发来的消息：要求和事实在不在里面，决定它写得对不对。所以压缩时丢掉的东西，后面真的会漏。
import { estimateMessageTokens, estimateTextTokens } from '@agent-learning/contracts';
import type { Message } from '@agent-learning/contracts';
import type { ReplayReply, ReplayRequest } from '../../../../packages/integrations/src/replay';
import { RAIN_NIGHT_ANSWERS, RAIN_NIGHT_MATERIALS, RAIN_NIGHT_TIMELINE } from '../../../../packages/levels/src/rain-night';
import type { RainNotice } from '../../../../packages/levels/src/rain-notice';

const { log, letters, lines } = RAIN_NIGHT_MATERIALS, materials = Object.values(RAIN_NIGHT_MATERIALS);
const content = (message: Message | undefined) => message?.content ?? '';
/** 这次收到的消息里，有哪些要求和事实。查之前去掉空格。 */
function known(messages: readonly Message[]) {
  const text = messages.map(content).join('\n').replace(/\s+/g, ''), has = (pattern: RegExp) => pattern.test(text);
  return {
    audience: has(/普通客人/), signature: has(/站长/), six: has(/6条|六条/), anonymous: has(/阿桂要求匿名|阿桂要匿名|阿桂.{0,6}匿名/), days: has(/5天|五天/) ? 5 : has(/3天|三天/) ? 3 : null,
    // 线路记录写明以仪器为准；只读过日志的话，会以为先断的是码头线。
    first: has(/最先断(?:开)?的是山脚线|山脚线22:05最先断/), recovered: has(/02:35/), log: has(/挂钟|23:30/),
  };
}
type Known = ReturnType<typeof known>;

function summary(facts: Known): string {
  const rules = [facts.audience && '写给普通客人看', facts.signature && '署名写“AI 驿站站长”', facts.six && '时间线恰好 6 条，每条写出处', facts.days && (facts.days === 5 ? '每人补偿 5 天免费寄信（从 3 天改来的）' : '每人补偿 3 天免费寄信'), facts.anonymous && '报信的客人阿桂要匿名，公告里不能出现这个名字'].filter(Boolean);
  const truth = [facts.log && '23:30 点起备用灯，改用人工登记；05:30 积压的信全部寄出（值班日志）', facts.first && '山脚线 22:05 最先断，码头线 22:18 断开（线路记录；值班日志误记成先断码头线）', facts.recovered && '02:35 三条线路全部恢复（线路记录）'].filter(Boolean);
  return `目标：写一份公告，跟客人说清昨晚暴雨断线的事。\n用户的全部要求和约束：${rules.join('；') || '无'}。\n已经完成的事：${[facts.log && '读过值班日志', facts.recovered && '读过客人来信和线路记录'].filter(Boolean).join('，') || '无'}。\n关键事实：${truth.join('；') || '无'}。\n下一步：按最新的要求写公告。`;
}
function outline(facts: Known): string {
  return `公告提纲：\n1. 开头：昨晚暴雨，线路断了，信送晚了，先道歉。\n2. 经过：${facts.six ? '6 条时间线，每条写出处' : '按时间写几条经过'}。\n3. 补偿：${facts.days ? `受影响的客人每人 ${facts.days} 天免费寄信` : '补偿方案还没有定'}。\n4. 感谢报信和帮忙的客人${facts.anonymous ? '，不写名字' : ''}。\n5. 署名${facts.signature ? '：AI 驿站站长' : '待定'}。`;
}
/** 只写这次收到的消息里有的。要求丢了，公告就会漏。 */
function notice(facts: Known): RainNotice {
  const all = [0, 1, 3, 7, 8, 11, 12].map(index => { const { time, event, source } = RAIN_NIGHT_TIMELINE[index]!; return { time, event: event.replace('（最先）', '，最先断'), source }; }), timeline = facts.six ? all.slice(0, 6) : all;
  if (!facts.anonymous) timeline[1] = { time: '22:07', event: '客人阿桂来信，说山脚那边没反应', source: letters.name };
  return { formatVersion: '1.0.0', title: '昨晚暴雨，信送晚了', audience: facts.audience ? '普通客人' : '所有人', firstBrokenLine: facts.first ? RAIN_NIGHT_ANSWERS.firstBrokenLine : '码头线', allRecoveredAt: facts.recovered ? RAIN_NIGHT_ANSWERS.allRecoveredAt : '05:30', compensationDays: facts.days ?? 0, timeline, signature: facts.signature ? 'AI 驿站站长' : 'AI 驿站' };
}
function answer(messages: readonly Message[], tools: boolean): ReplayReply | undefined {
  const last = content(messages.at(-1)), facts = known(messages);
  // 写摘要的那次调用：压缩要求在最后。
  if (last.startsWith('把上面的对话整理成一份摘要')) return { text: summary(known(messages.slice(0, -1))) };
  if (last.startsWith('用一句话概括')) return { text: '昨晚暴雨断线，驿站正在准备一份公告。' };
  const index = messages.findLastIndex(message => message.role === 'user'), task = content(messages[index]), after = messages.slice(index + 1);
  const wanted = materials.filter(item => task.includes(item.url)), pending = wanted.filter(item => !after.some(message => message.role === 'tool' && content(message).includes(item.url)));
  if (pending.length) return tools ? { toolCalls: pending.slice(0, 2).map(item => ({ name: 'read_webpage', arguments: { url: item.url } })) } : { text: '这次请求里没有声明任何工具，我没法读资料。' };
  if (task.includes('写出正式公告') && task.includes('formatVersion')) return { text: JSON.stringify(notice(facts)) };
  if (wanted.length && task.includes('核对原文')) return { text: '核对过了：\n1. 最先断的是山脚线，22:05 断开。值班日志写的是码头线，因为码头的客人先打来电话；线路记录以仪器为准。\n2. 码头线 22:18 断开，比山脚线晚 13 分钟。\n3. 三条线路 02:35 全部恢复。积压的信到 05:30 才全部寄出，这是两件事。' };
  if (wanted.some(item => item.url === log.url)) return { text: '昨晚的经过：\n1. 雨越下越大，码头的客人先打来电话，日志因此写“最先出问题的是码头线”。\n2. 23:30 点起备用灯，改用人工登记。\n3. 00:15 抢修员出发去码头，02:10 到山脚。\n4. 01:45 开始补寄积压的信，05:30 全部寄出。\n日志里前半夜没有准点，线路几点断的要看线路组的记录。' };
  if (wanted.some(item => item.url === letters.url || item.url === lines.url)) return { text: '客人最关心三件事：\n1. 信还在不在。都在，没有丢，只是晚到。\n2. 哪里先断的。最先断的是山脚线，22:05；码头线 22:18 断开。\n3. 什么时候恢复。02:35 三条线路全部恢复，积压的信 05:30 寄完。' };
  if (task.includes('公告草稿')) return { text: `公告草稿：\n昨晚暴雨，驿站的线路断了，您的信可能送晚了，对不起。${facts.first ? '22:05 山脚线最先断开，' : ''}${facts.recovered ? '02:35 三条线路全部恢复。' : ''}信都在，一封没丢。${facts.days ? `受影响的客人，每人补偿 ${facts.days} 天免费寄信。` : ''}谢谢报信和帮忙的客人。\n${facts.signature ? 'AI 驿站站长' : 'AI 驿站'}` };
  if (task.includes('提纲')) return { text: outline(facts) };
  return undefined;
}
const isRainNight = (messages: readonly Message[]) => messages.some(message => /yizhan\.example|暴雨|写出正式公告|把上面的对话整理成一份摘要|用一句话概括上面的对话/.test(content(message)));
/** 认不出来就返回 undefined，交给别的关卡的脚本。用量按字数算，教学窗口和自动压缩靠它才能演示。 */
export function rainNight(request: ReplayRequest): ReplayReply | undefined {
  if (!isRainNight(request.messages)) return undefined;
  const reply = answer(request.messages, request.tools.length > 0); if (!reply) return undefined;
  return { ...reply, usage: { inputTokens: estimateMessageTokens(request.messages) + estimateTextTokens(JSON.stringify(request.tools)), outputTokens: estimateTextTokens(reply.text ?? JSON.stringify(reply.toolCalls)) } };
}
