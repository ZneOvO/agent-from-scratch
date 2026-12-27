// 第六关的回放：演示里“模型”在暴雨夜说的话，手写，不联网。
// 回什么只看这次真正发来的消息：要求和事实在不在里面，决定它写得对不对。所以压缩时丢掉的东西，后面真的会漏。
// 资料是十三小份，一次只读一份，下一份读哪份看这次的消息：上下文里最后读的那一份，或者摘要里写的“读到第几份”。摘要里没写，她就不知道读到哪儿了。
// 用量按课程的估算数报，和 DeepSeek 实测差不多（每个汉字约 0.75 token）：任务 2 读到第 9 份放不下，重读时半路压缩一次。别的模型数法不一样。
import { estimateMessageTokens, estimateTextTokens, SUMMARY_PREFIX } from '@agent-learning/contracts';
import type { Message } from '@agent-learning/contracts';
import type { ReplayReply, ReplayRequest } from '../../../../packages/integrations/src/replay';
import { isRereadLetter } from '../../../../packages/levels/src/context-management';
import { RAIN_NIGHT_ANSWERS, RAIN_NIGHT_MATERIALS, RAIN_NIGHT_PIECES, RAIN_NIGHT_TIMELINE } from '../../../../packages/levels/src/rain-night';
import type { RainNotice } from '../../../../packages/levels/src/rain-notice';

const { letters } = RAIN_NIGHT_MATERIALS, pieces = RAIN_NIGHT_PIECES, total = pieces.length;
const content = (message: Message | undefined) => message?.content ?? '';
/** 这次收到的消息里，有哪些要求和事实。查之前去掉空格。 */
function known(messages: readonly Message[]) {
  const text = messages.map(content).join('\n').replace(/\s+/g, ''), has = (pattern: RegExp) => pattern.test(text);
  return {
    audience: has(/普通客人/), signature: has(/站长/), six: has(/6条|六条/), anonymous: has(/阿桂要求匿名|阿桂要匿名|阿桂.{0,6}匿名/), days: has(/5天|五天/) ? 5 : has(/3天|三天/) ? 3 : null,
    // 线路记录写明以仪器为准；只读过日志的话，会以为先断的是码头线。
    first: has(/最先断(?:开)?的是山脚线|山脚线22:05最先断/), heard: has(/最先出问题的是码头线|值班日志写最先出问题的是码头线/), recovered: has(/02:35/), lamp: has(/23:30/), sent: has(/05:30/),
  };
}
type Known = ReturnType<typeof known>;

const again = (task: string) => isRereadLetter(task) || /再读一遍/.test(task), isSummary = (text: string) => text.startsWith(SUMMARY_PREFIX);
/** 读到哪儿了。只看这次的消息：工具结果是哪一份，摘要里有没有写“读到第几份”。站长说了重读以后读的，或者回头读了前面的，就是在重读。 */
function place(messages: readonly Message[]) {
  let last = 0, rereading = false, read = false, asked = false;
  for (const message of messages) {
    const text = content(message);
    if (message.role === 'tool') {
      let url: unknown; try { url = (JSON.parse(text) as { sourceUrl?: unknown }).sourceUrl; } catch { continue; }
      const index = pieces.find(piece => piece.url === url)?.index; if (!index) continue;
      if (asked || index < last || (index === last && read)) rereading = true;
      last = index; read = true; asked = false;
    } else if (message.role === 'user' && !isSummary(text)) { if (again(text)) asked = true; }
    else if (isSummary(text)) {
      asked = false;
      const noted = /读到哪儿：(正在重读，已经重读到|已经读到)第 (\d+) 份/.exec(text), all = /读到哪儿：十三份都(重)?读完了/.exec(text);
      if (noted) { last = Number(noted[2]); rereading = noted[1]!.startsWith('正在重读'); read = false; }
      else if (all) { last = total; rereading = Boolean(all[1]); read = false; }
    }
  }
  return { last, rereading };
}
function where(messages: readonly Message[]): string {
  const { last, rereading } = place(messages), now = pieces[last - 1], next = pieces[last];
  if (!now) return '还没读资料。';
  if (!next) return `十三份都${rereading ? '重' : ''}读完了。`;
  return `${rereading ? '正在重读，已经重读到' : '已经读到'}第 ${now.index} 份《${now.title}》。下一份是《${next.title}》，地址 ${next.url}`;
}
function summary(messages: readonly Message[]): string {
  const facts = known(messages);
  const rules = [facts.audience && '写给普通客人看', facts.signature && '署名写“AI 驿站站长”', facts.six && '时间线恰好 6 条，每条写出处', facts.days && (facts.days === 5 ? '每人补偿 5 天免费寄信（从 3 天改来的）' : '每人补偿 3 天免费寄信'), facts.anonymous && '报信的客人阿桂要匿名，公告里不能出现这个名字'].filter(Boolean);
  const truth = [facts.heard && !facts.first && '值班日志写最先出问题的是码头线，山脚线跟在后面断；可是前半夜挂钟停了，没有准点，要以线路记录为准', facts.lamp && '23:30 点起备用灯，改用人工登记（值班日志）', facts.sent && '05:30 积压的信全部寄出（值班日志）', facts.first && '山脚线 22:05 最先断，码头线 22:18 断开（线路记录；值班日志误记成先断码头线）', facts.recovered && '02:35 三条线路全部恢复（线路记录）'].filter(Boolean);
  return `目标：写一份公告，跟客人说清昨晚暴雨断线的事。\n用户的全部要求和约束：${rules.join('；') || '无'}。\n读到哪儿：${where(messages)}\n关键事实：${truth.join('；') || '无'}。\n下一步：接着读没读完的资料，再按最新的要求写公告。`;
}
function outline(facts: Known, messages: readonly Message[]): string {
  const { last } = place(messages), missing = last === 0 ? '资料读到哪儿，我手上没有记，时间线现在只能写个框架。' : last < total ? `资料读到第 ${last} 份，后面的还没读，线路几点断、几点恢复还填不了，时间线现在只能写个框架。` : '十三份资料都读过了，可以照这个提纲写。';
  return `公告提纲：\n1. 标题和开头：昨晚暴雨，驿站的线路断了，很多信送晚了。先向客人道歉，再说明信都在，一封没丢，只是晚到。\n2. 经过：${facts.six ? '时间线恰好 6 条，从线路断开写到积压的信寄完，每条后面写出处（值班日志、客人来信、线路记录）' : '按时间写几条经过'}。值班日志前半夜没有准点，时间以线路组的记录为准。\n3. 客人最关心的事：信还在不在，哪里先断的，什么时候恢复。用客人听得懂的话写，不写线路组的行话。\n4. 补偿：${facts.days ? `受影响的客人每人 ${facts.days} 天免费寄信` : '补偿方案还没有定'}，写清楚从哪天算起、怎么领。\n5. 感谢：谢谢报信和帮忙的客人${facts.anonymous ? '。报信的那位要求匿名，公告里不写名字' : ''}。\n6. 署名${facts.signature ? '：AI 驿站站长' : '待定'}。\n还缺的：${missing}`;
}
/** 只写这次收到的消息里有的。要求丢了，公告就会漏。 */
function notice(facts: Known): RainNotice {
  const all = [0, 1, 3, 7, 8, 11, 12].map(index => { const { time, event, source } = RAIN_NIGHT_TIMELINE[index]!; return { time, event: event.replace('（最先）', '，最先断'), source }; }), timeline = facts.six ? all.slice(0, 6) : all;
  if (!facts.anonymous) timeline[1] = { time: '22:07', event: '客人阿桂来信，说山脚那边没反应', source: letters.name };
  return { formatVersion: '1.0.0', title: '对不起，昨晚暴雨断线，信送晚了。信都在，一封没丢', audience: facts.audience ? '普通客人' : '所有人', firstBrokenLine: facts.first ? RAIN_NIGHT_ANSWERS.firstBrokenLine : '码头线', allRecoveredAt: facts.recovered ? RAIN_NIGHT_ANSWERS.allRecoveredAt : '05:30', compensationDays: facts.days ?? 0, timeline, signature: facts.signature ? 'AI 驿站站长' : 'AI 驿站' };
}
const reading = (task: string) => isRereadLetter(task) || /顺着每份末尾的地址往下读|顺着再读一遍/.test(task);
/** 这一趟接着读哪一份。读完了返回 null。 */
function nextPiece(messages: readonly Message[], task: string, after: readonly Message[]) {
  const named = pieces.find(piece => task.includes(piece.url)), { last } = place(messages), started = after.some(message => message.role === 'tool');
  if (!reading(task)) return named && !started ? named : null;
  // 重读：信里写着从哪一份读起。这一趟已经读了几份，或者半路压缩过（摘要排在信的后面），就接着读；摘要里没写读到哪儿，只好又从那一份读起。
  if (again(task) && !started && !after.some(message => isSummary(content(message)))) return named ?? pieces[0]!;
  if (last === 0) return named ?? pieces[0]!;
  return pieces[last] ?? null;
}
function answer(messages: readonly Message[], tools: boolean): ReplayReply | undefined {
  const last = content(messages.at(-1)), facts = known(messages);
  // 写摘要的那次调用：压缩要求在最后。
  if (last.startsWith('把上面的对话整理成一份摘要')) return { text: summary(messages.slice(0, -1)) };
  if (last.startsWith('用一句话概括')) return { text: '昨晚暴雨断线，驿站正在准备一份公告。' };
  const index = messages.findLastIndex(message => message.role === 'user' && !isSummary(content(message))), task = content(messages[index]), after = messages.slice(index + 1);
  const next = nextPiece(messages, task, after);
  if (next) return tools ? { toolCalls: [{ name: 'read_webpage', arguments: { url: next.url } }] } : { text: '这次请求里没有声明任何工具，我没法读资料。' };
  if (task.includes('写出正式公告') && task.includes('formatVersion')) return { text: JSON.stringify(notice(facts)) };
  if (reading(task) && task.includes('核对原文')) return { text: facts.first && facts.recovered ? '核对过了：\n1. 最先断的是山脚线，22:05 断开。值班日志写的是码头线，因为码头的客人先打来电话；线路记录以仪器为准。\n2. 码头线 22:18 断开，比山脚线晚 13 分钟。\n3. 三条线路 02:35 全部恢复。积压的信到 05:30 才全部寄出，这是两件事。' : '十三份都读过了，可是上下文里和摘要里找不到线路几点断、几点恢复：读的时候没记下来。' };
  if (reading(task)) return { text: `客人最关心三件事：\n1. 信还在不在。都在，没有丢，只是晚到。\n2. 哪里先断的。${facts.first ? '最先断的是山脚线，22:05；码头线 22:18 断开。' : '值班日志写的是码头线，可是前半夜挂钟停了，没有准点。'}\n3. 什么时候恢复。${facts.recovered ? '02:35 三条线路全部恢复，积压的信 05:30 寄完。' : '我手上的资料里还没有写。'}` };
  if (task.includes(pieces[0]!.url)) return { text: '昨晚的经过，开头是这样的：\n1. 接班时雨还小，白班留下一句“今晚没什么事”。后来雨越下越大，窗缝和收信台上方都漏水，线路组的何苗来电话，说三条线路的信号都在往下掉。\n2. 第一个打进来的是码头的客人，说信发不出去。值班员一看码头的信一封都不进了，当场在日志上写“最先出问题的是码头线”，接着一口气接了九个码头的电话，问的都是信还在不在。\n3. 过了一阵才发现山脚也没有信进来，日志补了一行“应该是跟在码头后面断的”。河湾还通着，就是很慢。\n4. 灯开始闪，自动登记台反复重启，信越堆越多。\n要留意：墙上的挂钟前半夜进水停了，这几条都没有准点；谁先断的也只是值班员的印象，日志自己说了，没写时间的要去问线路组。' };
  if (task.includes('提纲')) return { text: outline(facts, messages) };
  return undefined;
}
const isRainNight = (messages: readonly Message[]) => messages.some(message => /yizhan\.example|暴雨|写出正式公告|把上面的对话整理成一份摘要|用一句话概括上面的对话/.test(content(message)));
/** 认不出来就返回 undefined，交给别的关卡的脚本。用量按字数算，教学窗口和自动压缩靠它才能演示。 */
export function rainNight(request: ReplayRequest): ReplayReply | undefined {
  if (!isRainNight(request.messages)) return undefined;
  const reply = answer(request.messages, request.tools.length > 0); if (!reply) return undefined;
  return { ...reply, usage: { inputTokens: estimateMessageTokens(request.messages) + estimateTextTokens(JSON.stringify(request.tools)), outputTokens: estimateTextTokens(reply.text ?? JSON.stringify(reply.toolCalls)) } };
}
