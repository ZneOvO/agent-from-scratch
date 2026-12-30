// 第 1–11 关的回放脚本：演示里"模型"说的每一句话都写在这里，手写，不联网。
// 脚本按这次真正发给模型的消息决定回什么：看任务是哪一个、已经读回了哪些网页、有没有收到补充要求。
// 所以方案连对了，回复就和调用顺序对得上；把线拆掉，回复也会像真模型那样缺东西。
// 这里的文字只是演示内容，不是判分依据。判分仍然由正式的评测代码来做。
import type { Message } from '@agent-learning/contracts';
import type { ReplayReply, ReplayRequest, ReplayScript } from '../../../../packages/integrations/src/replay';
import { BUILD_LOOP_URLS } from '../../../../packages/levels/src/build-loop';
import { normalizeTaskUrl } from '../../../../packages/levels/src/call-tools';
import { SESSION_PUBLIC_QUESTIONS } from '../../../../packages/levels/src/session-artifact';
import { FORWARDING_CHAIN } from '../../../../packages/levels/src/forwarding-chain';
import { STATION_CABINET } from '../../../../packages/levels/src/station-cabinet';
import type { SessionArtifact, SessionTopic } from '../../../../packages/levels/src/session-artifact';
import { GREETING } from '../credentials/greeting';
import { anniversary } from './anniversary';
import { dispatchProgram } from './dispatch';
import { lostAndFound } from './lost-and-found';
import { parcelsNotice } from './parcels';
import { rainNight } from './rain-night';
import { yearEnd } from './year-end';

const NO_TOOLS = '这次请求里没有声明任何工具，我没法读取网页。请先把工具声明接到模型调用上。';
/** 第三关导入：没有工具目录，打不开链接，只好凭印象，而且记错了：《寄信须知》里写的是 20 克。说对了就看不出查资料有什么用。第四关任务 1 拿这句和查过以后的回信并排比。 */
export const GUESS = '我打不开链接。一般平信 100 克以内都行，再重可能要多付钱，具体您最好再问问驿站。';
/** 换成赶船那封信，也一样只能凭印象。 */
const GUESS_TIMETABLE = '我打不开链接。码头线我记得一天就一班，早上发车，具体您最好再问问驿站。';
/** 第四关任务 1：看过取回的《寄信须知》再答，几个数都照资料里的写。 */
export const MAILING_ANSWER = '一封平信最重 20 克，收 1 元。超过 20 克到 60 克，每多 20 克加 1 元，零头按 20 克算。超过 60 克请按包裹寄。';

const same = (a: string, b: string) => { try { return normalizeTaskUrl(a) === normalizeTaskUrl(b); } catch { return false; } };
const text = (message: Message | undefined) => typeof message?.content === 'string' ? message.content : '';
function urlsIn(value: string): string[] { return [...new Set((value.match(/https:\/\/yizhan\.example\/[a-zA-Z0-9/._-]+/g) ?? []).map(url => url.replace(/[.。]+$/, '')))]; }
const read = (url: string): ReplayReply => ({ toolCalls: [{ name: 'read_webpage', arguments: { url } }] });

// 第五关：运行中的补充不是新任务，它跟在任务后面。
const isSupplement = (value: string) => value.includes('第一次接触') && value.includes('常见错误提醒') && !value.includes('formatVersion');

interface View { task: string; before: Message[]; after: Message[]; all: Message[]; hasTools: boolean }
function view(request: ReplayRequest): View | undefined {
  const all = request.messages;
  let index = -1;
  for (let i = all.length - 1; i >= 0; i--) if (all[i]!.role === 'user' && !isSupplement(text(all[i]))) { index = i; break; }
  if (index < 0) return undefined;
  return { task: text(all[index]), before: all.slice(0, index), after: all.slice(index + 1), all, hasTools: request.tools.length > 0 };
}
/** 任务之后已经读回来的网页。工具结果里带着实际读取的网址。 */
const returned = (messages: Message[], url: string) => messages.some(message => message.role === 'tool' && urlsIn(text(message)).some(found => same(found, url)));

// ---------- 第一关 ----------
// 第一、二关她还没查过资料：预设回信只说谁都知道的事，不写《寄信须知》里的价钱、克数、钟点。没查过就没有依据，到第三关才讲。
function connectModel(task: string): ReplayReply | undefined {
  // 任务 1 接电话线时打的那次招呼（credentials/greeting.ts）。
  if (task === GREETING) return { text: '听得到，线路很清楚。您请说。' };
  if (task.includes('打个招呼')) return { text: '欢迎光临 AI 驿站，今天是我们开业的第一天。要寄信、取包裹或者问线路，都可以到登记台找我。' };
  if (task.includes('第一次寄信') && task.includes('两句话')) return { text: '准备一个信封，正面写清收信人的名字和地址，左上角写上您自己的名字，再把信装进去。封口前再核对一遍，拿到登记台就行。' };
  if (task.includes('三个') && task.includes('步骤')) return { text: '1. 把信装进信封，正面写收信人的名字和地址，左上角写寄信人的名字。\n2. 到登记台称一下重量，按重量付钱。\n3. 把信交给登记台，它会跟着下一班车出发。' };
  return undefined;
}

// ---------- 第二关 ----------
const CHINESE_DIGITS: Record<string, number> = { 一: 1, 两: 2, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7 };
function lastNumber(values: string[], pattern: RegExp): number | undefined {
  let found: number | undefined;
  for (const value of values) for (const match of value.matchAll(pattern)) found = CHINESE_DIGITS[match[1]!] ?? Number(match[1]);
  return found;
}
function composeMessages(current: View): ReplayReply | undefined {
  const users = current.all.filter(message => message.role === 'user').map(text);
  const placeIndex = (name: string) => users.reduce((found, value, index) => value.includes(name) ? index : found, -1);
  const place = placeIndex('山脚村') > placeIndex('码头镇') ? '山脚村' : placeIndex('码头镇') >= 0 ? '码头镇' : undefined;
  const times = lastNumber(users, /每周\s*寄?\s*(\d+|[一两二三四五六七])\s*次/g), letters = lastNumber(users, /每次\s*寄?\s*(\d+|[一两二三四五六七])\s*封/g);
  const system = current.all.filter(message => message.role === 'system').map(text).join('\n');
  if (current.task.includes('登记单') && current.task.includes('格式')) {
    // 只用这次收到的消息里真有的条件。历史没接上时，模型就是缺条件的。
    const missing = [place ? '' : '寄到哪里', times ? '' : '每周寄几次', letters ? '' : '每次寄几封'].filter(Boolean);
    if (missing.length) return { text: `我在这次收到的消息里没有找到${missing.join('、')}，没法写出完整的登记单。请告诉我这些条件。` };
    // 工牌上没写格式，就照自己的习惯写，程序读不了。
    if (!system.includes('destination')) return { text: `好的，最新的登记单：寄往${place}，每周 ${times} 次，每次 ${letters} 封。记得信封上写清收信人的名字和地址，封口前再核对一遍。` };
    return { text: JSON.stringify({ destination: place, timesPerWeek: times, lettersPerTime: letters, reminders: ['信封正面写清收信人的名字和地址', '左上角写上寄信人的名字', '封口前再核对一遍名字和地址'] }) };
  }
  if (current.task.includes('帮我登记')) {
    // 工牌上写了名字才说得出来。没有工牌时自称 AI 助手，演示里导入那次就看得到。
    const name = system.match(/你叫[ \t\u3000]*([^，,。\s]+)/)?.[1];
    return { text: `${name ? `您好，我叫${name}。` : '您好，我是一个 AI 助手。'}好的，${place ? `寄往${place}` : '我来登记'}。要写好登记单，我还需要知道两件事：每次寄几封，每周寄几次。` };
  }
  if (/每次\s*寄?\s*(\d+|[一两二三四五六七])\s*封/.test(current.task)) return { text: place ? `已记下：寄往${place}，每次 ${letters ?? 2} 封。再告诉我每周寄几次，就能写出登记单。` : `已记下：每次 ${letters ?? 2} 封。不过我在这次收到的消息里没有看到要寄到哪里，能再说一遍吗？` };
  return undefined;
}

// ---------- 第三、四关 ----------
/** 已经读回来的网页是哪几个。看工具结果自己报的网址，不看正文：正文里会写着下一份的网址，那一份还没读。 */
function fetched(messages: Message[]): string[] {
  return messages.flatMap(message => {
    if (message.role !== 'tool') return [];
    try { const source = (JSON.parse(text(message)) as { sourceUrl?: unknown }).sourceUrl; return typeof source === 'string' ? [source] : []; } catch { return []; }
  });
}
/**
 * 第四关的两封信：信里只给一份资料的网址，下一份的网址写在读回来的资料里。
 * 每次只要一份：信里那一个和读回来的资料里写着的网址当中，还没读回来的第一个。全读回来了，就写资料卡。
 * 所以“新增上下文”没接回循环历史时她看不到第一份，只会一直要第一份；没有循环时取回一份就停。
 */
function follow(current: View, first: string): ReplayReply {
  const got = fetched(current.after), mentioned = [first, ...current.after.filter(message => message.role === 'tool').flatMap(message => urlsIn(text(message)))];
  const next = mentioned.find(url => !got.some(done => same(done, url)));
  if (next) return current.hasTools ? read(next) : { text: NO_TOOLS };
  const pages = FORWARDING_CHAIN.filter(page => got.some(done => same(done, page.url)));
  return { text: JSON.stringify({ cards: pages.map(page => ({ title: page.name, sourceUrl: page.url, notes: page.facts.map(fact => fact.sentence).join(''), answers: Object.fromEntries(page.facts.map(fact => [fact.field, fact.answer])) })) }) };
}
function tools(current: View): ReplayReply | undefined {
  const urls = urlsIn(current.task);
  if (current.task.includes('cards') && urls.length === 1 && urls[0]!.includes('/notice/')) return follow(current, urls[0]!);
  // 第三关的客人只把网址写在信里，没说用工具。没有工具目录时她只能凭印象答，演示里导入那次就看得到。
  if (urls.length === 1 && !current.hasTools && same(urls[0]!, STATION_CABINET.mailing.url)) return { text: GUESS };
  if (urls.length === 1 && !current.hasTools && same(urls[0]!, STATION_CABINET.timetable.url) && current.task.includes('赶船')) return { text: GUESS_TIMETABLE };
  if (urls.length === 1 && current.hasTools) {
    // 收到的消息里没有取回的那一页，她就一直要这一页：资料没接回来时，演示里看到的和真模型一样。
    if (!returned(current.after, urls[0]!)) return read(urls[0]!);
    return { text: same(urls[0]!, STATION_CABINET.mailing.url) ? MAILING_ANSWER : '网页已经读到了，正文在上面的工具结果里。' };
  }
  return undefined;
}

// ---------- 第五关 ----------
const NOTES: Record<SessionTopic, string> = {
  mailing: `寄信笔记\n\n1. 一封平信最重 20 克，20 克以内收 1 元。\n2. 超过 20 克，每多出 20 克加 1 元：21 到 40 克 2 元，41 到 60 克 3 元。\n3. 超过 60 克的按包裹寄。\n4. 信封里不能装液体、活物和碎了会伤人的东西。\n5. 信封正面写收信人的名字和地址，左上角写寄信人的名字。\n6. 登记台早上七点开门，傍晚五点关门；关门后投进信箱的信算第二天交的。\n\n资料来源：${BUILD_LOOP_URLS.mailing}`,
  timetable: `线路笔记\n\n1. 驿站有三条线路：码头线、山脚线、河湾线。\n2. 码头线每天 3 班：07:30、12:00、17:30，一周七天都发车。\n3. 山脚线周一到周六每天 2 班：08:00、15:00，周日不发车。\n4. 河湾线每天 1 班：09:00，一周七天都发车。\n5. 发车时间是车离开驿站的时间，不是信送到的时间。\n6. 信交到登记台以后，跟着下一班车走。\n\n资料来源：${BUILD_LOOP_URLS.timetable}`,
};
const QUICK: Record<SessionTopic, string> = {
  mailing: '寄信速查\n\n平信最重 → 20 克\n价钱 → 20 克以内 1 元，21 到 40 克 2 元，41 到 60 克 3 元\n超过 60 克 → 按包裹寄\n不能装 → 液体、活物、碎了会伤人的东西\n交信 → 早上七点到傍晚五点\n\n依据：本会话之前保存的笔记和读取结果。',
  timetable: '线路速查\n\n码头线 → 每天 3 班：07:30、12:00、17:30\n山脚线 → 周一到周六每天 2 班：08:00、15:00，周日不发车\n河湾线 → 每天 1 班：09:00\n发车时间 → 车离开驿站的时间\n交了信 → 跟下一班车走\n\n依据：本会话之前保存的笔记和读取结果。',
};
const KNOWLEDGE: Record<SessionTopic, string[]> = {
  mailing: ['一封平信最重 20 克。', '20 克以内的平信收 1 元。', '每多出 20 克加 1 元，不满 20 克也按 20 克算。', '超过 60 克的按包裹寄。', '信封里不能装液体。', '登记台傍晚五点关门。'],
  timetable: ['码头线每天 3 班，一周七天都发车。', '山脚线周一到周六每天 2 班。', '山脚线周日不发车。', '河湾线每天 1 班。', '发车时间是车离开驿站的时间。', '信交到登记台以后，跟着下一班车走。'],
};
type Draft = { id: string; prompt: string; options: [string, string, string, string]; key: 'A' | 'B' | 'C' | 'D'; explanation: string; commonMistake: string };
const publicPrompt = (topic: SessionTopic, id: string) => SESSION_PUBLIC_QUESTIONS[topic].find(question => question.id === id)!.prompt;
const QUESTIONS: Record<SessionTopic, Draft[]> = {
  mailing: [
    { id: 'max-weight', prompt: publicPrompt('mailing', 'max-weight'), options: ['10 克', '20 克', '40 克', '60 克'], key: 'B', explanation: '《寄信须知》里写着：一封平信最重 20 克。超过 20 克也能寄，但要多付钱。', commonMistake: '把“超过 60 克按包裹寄”记成了平信的上限，答成 60 克。' },
    { id: 'heavy-letter', prompt: publicPrompt('mailing', 'heavy-letter'), options: ['1 元', '2 元', '3 元', '4 元'], key: 'C', explanation: '50 克落在 41 克到 60 克这一档，这一档收 3 元。', commonMistake: '只记得平信 1 元，忘了超重要加钱。' },
    { id: 'no-liquid', prompt: '下面哪样东西不能装进信封？', options: ['干花', '照片', '墨水', '剪报'], key: 'C', explanation: '信封里不能装液体，墨水是液体。干花、照片、剪报只要不超重都可以装。', commonMistake: '以为只要东西小就都能装。' },
    { id: 'closing-time', prompt: '登记台傍晚几点关门？', options: ['四点', '五点', '六点', '七点'], key: 'B', explanation: '登记台每天早上七点开门，傍晚五点关门。', commonMistake: '把早上开门的七点当成了关门时间。' },
  ],
  timetable: [
    { id: 'harbor-runs', prompt: publicPrompt('timetable', 'harbor-runs'), options: ['1 班', '2 班', '3 班', '4 班'], key: 'C', explanation: '《线路时刻表》里写着：码头线每天 3 班，07:30、12:00、17:30。', commonMistake: '把山脚线的 2 班记到了码头线头上。' },
    { id: 'foothill-runs', prompt: publicPrompt('timetable', 'foothill-runs'), options: ['1 班', '2 班', '3 班', '4 班'], key: 'B', explanation: '山脚线周一到周六每天 2 班，08:00 和 15:00。周日不发车。', commonMistake: '把码头线的 3 班记到了山脚线头上。' },
    { id: 'foothill-sunday', prompt: '山脚线周日发不发车？', options: ['发车，和平时一样', '不发车', '只发早班', '只发下午班'], key: 'B', explanation: '周日线路组要进林子检查杆子，山脚线这一天停开。', commonMistake: '以为三条线路每天都发车。' },
    { id: 'riverbend-time', prompt: '河湾线每天那一班几点发车？', options: ['07:30', '08:00', '09:00', '12:00'], key: 'C', explanation: '河湾线每天 1 班，09:00 发车。', commonMistake: '把码头线的早班 07:30 当成了河湾线的。' },
  ],
};
/** 演示里"模型"交付的练习卷或自测卷。测试会用正式的作品检查来核对它。 */
export function demoArtifact(topic: SessionTopic, kind: SessionArtifact['kind']): SessionArtifact {
  const keys = ['A', 'B', 'C', 'D'] as const;
  return {
    formatVersion: '1.0.0', kind, topic, ...(kind === 'exercise' ? { knowledgePoints: [...KNOWLEDGE[topic]] } : {}),
    questions: QUESTIONS[topic].map(question => ({ id: question.id, prompt: question.prompt, options: question.options.map((value, index) => ({ key: keys[index]!, text: value })) })),
    answers: QUESTIONS[topic].map(question => ({ questionId: question.id, optionKey: question.key, explanation: question.explanation, commonMistake: question.commonMistake, sourceUrls: [BUILD_LOOP_URLS[topic]] })),
  };
}
const topicOfUrl = (value: string): SessionTopic | undefined => urlsIn(value).some(url => same(url, BUILD_LOOP_URLS.timetable)) ? 'timetable' : urlsIn(value).some(url => same(url, BUILD_LOOP_URLS.mailing)) ? 'mailing' : undefined;
function sessionControl(current: View): ReplayReply | undefined {
  const { task } = current;
  if (task.includes('最终自测卷') && task.includes('kind="self-test"')) {
    const topic: SessionTopic = task.includes('topic="timetable"') ? 'timetable' : 'mailing';
    // 自测卷要沿用本会话里已经完成的练习。历史没载入时，模型看不到那份练习。
    if (!current.before.some(message => message.role === 'assistant' && text(message).includes('"kind":"exercise"'))) return { text: '我在这次收到的消息里没有找到本会话已完成的练习，没法整理成自测卷。请先确认会话历史已经载入。' };
    return { text: JSON.stringify(demoArtifact(topic, 'self-test')) };
  }
  if (task.includes('候选练习') && task.includes('kind="exercise"')) {
    const topic = topicOfUrl(task);
    if (!topic) return undefined;
    if (!returned(current.after, BUILD_LOOP_URLS[topic])) return current.hasTools ? read(BUILD_LOOP_URLS[topic]) : { text: NO_TOOLS };
    const waiting = task.includes('运行中另行补充') && !current.after.some(message => message.role === 'user' && isSupplement(text(message)));
    if (waiting) return { text: `资料已经读完，6 个知识点和 8 道候选题也拟好了。你说会在运行中补充"面向谁、保留几题"，但我还没有收到这条补充，所以先不交付最终练习。` };
    return { text: JSON.stringify(demoArtifact(topic, 'exercise')) };
  }
  if (task.includes('速查版')) {
    const earlier = current.before.map(text).join('\n');
    if (!current.before.some(message => message.role === 'assistant' || message.role === 'tool')) return { text: '我在这次收到的消息里没有看到之前保存的笔记或资料，没法整理速查版。界面上能看到历史，不等于历史已经交给了我。' };
    return { text: QUICK[topicOfUrl(earlier) ?? (earlier.includes('线路笔记') ? 'timetable' : 'mailing')] };
  }
  if (task.includes('read_webpage') && task.includes('笔记')) {
    const topic = topicOfUrl(task);
    if (!topic) return undefined;
    if (!returned(current.after, BUILD_LOOP_URLS[topic])) return current.hasTools ? read(BUILD_LOOP_URLS[topic]) : { text: NO_TOOLS };
    return { text: NOTES[topic] };
  }
  return undefined;
}

/** 第 1–9 关的回放脚本。第六关在 rain-night.ts，第七关在 parcels.ts，第八关在 lost-and-found.ts，第九关在 dispatch.ts。脚本里没有的请求返回 undefined，由回放宿主回一句固定的话。 */
export const demoScript: ReplayScript = request => {
  // 第十关只认那四封信和自己写出去的派活单。意见簿的网址也在 yizhan.example 上，要在第六关前面认。
  const integrated = anniversary(request); if (integrated) return integrated;
  const subagents = yearEnd(request); if (subagents) return subagents;
  // 第九关只认那五封信，不会和别的关撞上。
  const coding = dispatchProgram(request); if (coding) return coding;
  // 第八关的资料网址也在 yizhan.example 上，要在第六关前面认。
  const letters = lostAndFound(request); if (letters) return letters;
  // 第七关的资料也在 yizhan.example 上，同样要在第六关前面认。
  const skills = parcelsNotice(request); if (skills) return skills;
  const storm = rainNight(request); if (storm) return storm;
  const current = view(request);
  if (!current) return undefined;
  return sessionControl(current) ?? tools(current) ?? composeMessages(current) ?? connectModel(current.task);
};
