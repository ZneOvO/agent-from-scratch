// 第 1–6 关的回放脚本：演示里"模型"说的每一句话都写在这里，手写，不联网。
// 脚本按这次真正发给模型的消息决定回什么：看任务是哪一个、已经读回了哪些网页、有没有收到补充要求。
// 所以方案连对了，回复就和调用顺序对得上；把线拆掉，回复也会像真模型那样缺东西。
// 这里的文字只是演示内容，不是判分依据。判分仍然由正式的评测代码来做。
import type { Message } from '@agent-learning/contracts';
import type { ReplayReply, ReplayRequest, ReplayScript } from '../../../../packages/integrations/src/replay';
import { BUILD_LOOP_URLS } from '../../../../packages/levels/src/build-loop';
import { normalizeTaskUrl } from '../../../../packages/levels/src/call-tools';
import { SESSION_PUBLIC_QUESTIONS } from '../../../../packages/levels/src/session-artifact';
import type { SessionArtifact, SessionTopic } from '../../../../packages/levels/src/session-artifact';
import { rainNight } from './rain-night';

const TUTORIAL = 'https://docs.python.org/3/tutorial/';
type CardTopic = 'arithmetic' | 'conditionals' | 'floatingpoint' | 'json' | 'venv';
interface PageFacts { topic: CardTopic; title: string; notes: string; answers: Record<string, number | boolean> }
/** 知识卡片的内容。数字和真假值来自对应的 Python 官方文档页面。 */
const PAGES: Record<string, PageFacts> = {
  [`${TUTORIAL}introduction.html`]: { topic: 'arithmetic', title: 'Python 入门：把解释器当计算器', notes: '// 是整除，结果向下取整，17 // 3 得 5；% 取余数，17 % 3 得 2。普通除法 / 的结果总是浮点数。', answers: { floorDivision: 5, remainder: 2 } },
  [`${TUTORIAL}controlflow.html`]: { topic: 'conditionals', title: 'if 语句：elif 和 else', notes: '一个 if 后面可以有零个或多个 elif，else 可以省略。elif 是 else if 的缩写，用来避免层层缩进。', answers: { multipleElif: true, elseOptional: true } },
  [`${TUTORIAL}floatingpoint.html`]: { topic: 'floatingpoint', title: '浮点数：二进制表示带来的误差', notes: '0.1 在二进制里存不精确，所以 0.1 + 0.1 + 0.1 == 0.3 不成立；要比较是否接近，用 math.isclose()。', answers: { exactThreeTenths: false, iscloseThreeTenths: true } },
  'https://docs.python.org/3/library/json.html': { topic: 'json', title: 'json 模块：编码和解码', notes: 'json.loads 把 JSON 的 null 转成 Python 的 None；json.dumps 把对象转成 JSON 格式的 str。', answers: { nullBecomesNone: true, dumpsReturnsString: true } },
  'https://docs.python.org/3/library/venv.html': { topic: 'venv', title: 'venv：创建虚拟环境', notes: '虚拟环境默认和系统的 site-packages 隔离。直接用环境里解释器的完整路径运行时，不需要先激活。', answers: { isolatedByDefault: true, activationRequired: false } },
};
const NO_TOOLS = '这次请求里没有声明任何工具，我没法读取网页。请先把工具声明接到模型调用上。';
const NO_PAGE = '我没有在这次收到的消息里看到网页的正文，没法根据它来写。请先让程序把读取结果交回给我。';

const same = (a: string, b: string) => { try { return normalizeTaskUrl(a) === normalizeTaskUrl(b); } catch { return false; } };
const text = (message: Message | undefined) => typeof message?.content === 'string' ? message.content : '';
function urlsIn(value: string): string[] { return [...new Set((value.match(/https:\/\/docs\.python\.org\/[a-zA-Z0-9/._-]+/g) ?? []).map(url => url.replace(/[.。]+$/, '')))]; }
const read = (url: string): ReplayReply => ({ toolCalls: [{ name: 'read_webpage', arguments: { url } }] });

// 第五关：运行中的补充不是新任务，它跟在任务后面。
const isSupplement = (value: string) => value.includes('零基础') && value.includes('常见错误提醒') && !value.includes('formatVersion');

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
function connectModel(task: string): ReplayReply | undefined {
  if (task.includes('Agent') && task.includes('两句话')) return { text: 'Agent 是一个围绕大模型搭起来的程序：模型负责判断下一步做什么，程序负责真的去做，比如读网页、调接口。它会把做完的结果再交回给模型，这样一轮一轮地推进，直到任务完成。' };
  if (task.includes('Agent') && task.includes('三个') && task.includes('步骤')) return { text: '1. 先让程序调用一次模型，看清楚发出去的请求和收回来的回答。\n2. 学会组织消息：把系统提示词、之前的对话和这次的问题一起交给模型。\n3. 给模型接上一个工具，再用循环让它自己决定什么时候用、什么时候结束。' };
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
  const topicIndex = (name: string) => users.reduce((found, value, index) => value.includes(name) ? index : found, -1);
  const topic = topicIndex('SQL') > topicIndex('Python') ? 'SQL' : topicIndex('Python') >= 0 ? 'Python' : undefined;
  const sessions = lastNumber(users, /每周\s*(?:安排)?\s*(\d+|[一两二三四五六七])\s*次/g), minutes = lastNumber(users, /(\d+)\s*分钟/g);
  if (current.task.includes('计划') && (current.task.includes('JSON 结构') || current.task.includes('规定格式'))) {
    // 只用这次收到的消息里真有的条件。历史没接上时，模型就是缺条件的。
    const missing = [topic ? '' : '学习目标', sessions ? '' : '每周几次', minutes ? '' : '每次多长时间'].filter(Boolean);
    if (missing.length) return { text: `我在这次收到的消息里没有找到${missing.join('、')}，没法给出完整的计划。请告诉我这些条件。` };
    const activities = topic === 'SQL' ? ['读一小节 SQL 教程', '对着示例表写查询', '复习上次写错的语句'] : ['读一小节 Python 教程', '跟着敲代码并运行', '做两道小练习巩固'];
    return { text: JSON.stringify({ goal: `学习 ${topic}`, sessionsPerWeek: sessions, minutesPerSession: minutes, activities }) };
  }
  if (current.task.includes('制定入门计划')) return { text: '好的，目标是学习 Python。要排出具体计划，我还需要知道两件事：每次能学多长时间，每周打算学几次。' };
  if (current.task.includes('每次只能学习')) return { text: topic ? `已记下：学习 ${topic}，每次 ${minutes ?? 30} 分钟。再告诉我每周学几次，就能排出计划。` : `已记下：每次 ${minutes ?? 30} 分钟。不过我在这次收到的消息里没有看到你要学什么，能再说一遍吗？` };
  if (current.task.includes('每周') && current.task.includes('保持不变')) return { text: topic && minutes ? `已更新：学习 ${topic}，每周 ${sessions ?? 3} 次，每次 ${minutes} 分钟。需要我按规定格式输出计划时告诉我。` : `已记下每周 ${sessions ?? 3} 次。不过这次收到的消息里没有之前说的目标和时长，我没法保持它们不变。` };
  return undefined;
}

// ---------- 第三、四关 ----------
function cards(current: View, urls: string[]): ReplayReply {
  const pending = urls.filter(url => !returned(current.after, url));
  if (pending.length) return current.hasTools ? { toolCalls: pending.slice(0, 2).map(url => ({ name: 'read_webpage', arguments: { url } })) } : { text: NO_TOOLS };
  const known = urls.map(url => ({ url, page: Object.entries(PAGES).find(([key]) => same(key, url))?.[1] })).filter((item): item is { url: string; page: PageFacts } => item.page !== undefined);
  return { text: JSON.stringify({ cards: known.map(({ url, page }) => ({ topic: page.topic, title: page.title, sourceUrl: url, notes: page.notes, answers: page.answers })) }) };
}
function tools(current: View): ReplayReply | undefined {
  const urls = urlsIn(current.task);
  if (current.task.includes('cards') && urls.length > 1) return cards(current, urls);
  if (current.task.includes('算术笔记') && current.task.includes('不要再读取')) {
    return current.all.some(message => message.role === 'tool') ? { text: '算术笔记：// 是整除，只保留商的整数部分并向下取整，比如 17 // 3 得 5；% 是取余，17 % 3 得 2。两者可以互相验算：5 * 3 + 2 正好是 17。普通除法 / 的结果总是浮点数。' } : { text: NO_PAGE };
  }
  if (urls.length === 1 && current.task.includes('read_webpage')) {
    if (!returned(current.after, urls[0]!)) return current.hasTools ? read(urls[0]!) : { text: NO_TOOLS };
    return { text: '网页已经读到了，正文在上面的工具结果里。' };
  }
  return undefined;
}

// ---------- 第五关 ----------
const NOTES: Record<SessionTopic, string> = {
  arithmetic: `Python 算术学习笔记\n\n1. 解释器可以当计算器用：+、-、*、/ 和括号的用法与数学里一样。\n2. 除法 / 的结果总是浮点数，比如 8 / 5 得 1.6。\n3. // 是整除，结果向下取整：17 // 3 得 5。\n4. % 取余数：17 % 3 得 2。可以验算：5 * 3 + 2 等于 17。\n5. ** 是乘方：5 ** 2 得 25，2 ** 7 得 128。\n6. 整数和浮点数混合运算时，结果是浮点数。\n\n资料来源：${BUILD_LOOP_URLS.arithmetic}`,
  conditionals: `Python 条件分支学习笔记\n\n1. if 后面写条件，条件成立时执行缩进的那一段代码。\n2. 一个 if 后面可以有零个或多个 elif。\n3. else 可以省略；写了的话，前面的条件都不成立时执行它。\n4. elif 是 else if 的缩写，用它可以避免一层套一层的缩进。\n5. 条件从上往下依次判断，只执行第一个成立的分支。\n6. if … elif … elif … 可以代替其他语言里的 switch 或 case。\n\n资料来源：${BUILD_LOOP_URLS.conditionals}`,
};
const QUICK: Record<SessionTopic, string> = {
  arithmetic: 'Python 算术速查\n\n/ 除法 → 结果总是浮点数（8 / 5 = 1.6）\n// 整除 → 向下取整（17 // 3 = 5）\n% 取余 → 17 % 3 = 2\n** 乘方 → 2 ** 7 = 128\n验算：商 * 除数 + 余数 = 被除数\n\n依据：本会话之前保存的笔记和读取结果。',
  conditionals: 'Python 条件分支速查\n\nif 条件: → 成立才执行\nelif 条件: → 可以有零个或多个\nelse: → 可以省略，前面都不成立时执行\n判断顺序：从上往下，只走第一个成立的分支\nelif = else if，少一层缩进\n\n依据：本会话之前保存的笔记和读取结果。',
};
const KNOWLEDGE: Record<SessionTopic, string[]> = {
  arithmetic: ['除法 / 的结果总是浮点数。', '// 是整除，结果向下取整。', '% 得到除法的余数。', '** 用来算乘方。', '商乘除数再加余数，等于被除数。', '整数和浮点数混合运算，结果是浮点数。'],
  conditionals: ['if 的条件成立时，执行缩进的代码。', '一个 if 后面可以有零个或多个 elif。', 'else 可以省略。', 'elif 是 else if 的缩写。', '条件从上往下判断，只执行第一个成立的分支。', '前面的条件都不成立时，才执行 else。'],
};
type Draft = { id: string; prompt: string; options: [string, string, string, string]; key: 'A' | 'B' | 'C' | 'D'; explanation: string; commonMistake: string };
const publicPrompt = (topic: SessionTopic, id: string) => SESSION_PUBLIC_QUESTIONS[topic].find(question => question.id === id)!.prompt;
const QUESTIONS: Record<SessionTopic, Draft[]> = {
  arithmetic: [
    { id: 'floor-division', prompt: publicPrompt('arithmetic', 'floor-division'), options: ['4', '4.75', '3', '5'], key: 'A', explanation: '// 是整除，只保留商的整数部分并向下取整。19 除以 4 是 4.75，向下取整得 4。', commonMistake: '把 // 当成普通除法，答成 4.75。' },
    { id: 'remainder', prompt: publicPrompt('arithmetic', 'remainder'), options: ['4', '0.75', '3', '1'], key: 'C', explanation: '% 取余数。19 = 4 × 4 + 3，所以余数是 3。', commonMistake: '把余数和商弄混，答成 4。' },
    { id: 'power', prompt: '2 ** 7 的结果是什么？', options: ['14', '49', '128', '127'], key: 'C', explanation: '** 是乘方，2 ** 7 表示 7 个 2 相乘，结果是 128。', commonMistake: '把 ** 当成乘法，答成 14。' },
    { id: 'true-division', prompt: '下面哪个表达式的结果是浮点数？', options: ['17 // 3', '17 % 3', '5 ** 2', '17 / 3'], key: 'D', explanation: '除法 / 的结果总是浮点数。两个整数做整除、取余、乘方，结果还是整数。', commonMistake: '以为两个整数相除，结果也一定是整数。' },
  ],
  conditionals: [
    { id: 'branch-zero', prompt: publicPrompt('conditionals', 'branch-zero'), options: ['正数', '零', '负数', '什么都不输出'], key: 'B', explanation: 'x = 0 时，x > 0 不成立，接着判断 elif x == 0，成立，所以输出"零"。', commonMistake: '只看了第一个条件，就以为会走到 else。' },
    { id: 'branch-negative', prompt: publicPrompt('conditionals', 'branch-negative'), options: ['正数', '零', '程序报错', '负数'], key: 'D', explanation: 'x = -2 时，前两个条件都不成立，执行 else，输出"负数"。', commonMistake: '以为 else 也要写条件才会执行。' },
    { id: 'elif-count', prompt: '一个 if 语句后面最多可以写几个 elif？', options: ['不能写', '只能写 1 个', '最多 2 个', '没有数量限制'], key: 'D', explanation: '教程里说，if 后面可以有零个或多个 elif，数量没有限制。', commonMistake: '以为 elif 和 else 一样只能出现一次。' },
    { id: 'else-optional', prompt: '关于 else 部分，下面哪个说法是对的？', options: ['每个 if 都必须写 else', 'else 可以省略', 'else 要写在 elif 前面', '一个 if 可以写多个 else'], key: 'B', explanation: '教程里说，else 部分是可选的，不需要时可以不写。', commonMistake: '以为每个 if 都要配一个 else。' },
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
const topicOfUrl = (value: string): SessionTopic | undefined => urlsIn(value).some(url => same(url, BUILD_LOOP_URLS.conditionals)) ? 'conditionals' : urlsIn(value).some(url => same(url, BUILD_LOOP_URLS.arithmetic)) ? 'arithmetic' : undefined;
function sessionControl(current: View): ReplayReply | undefined {
  const { task } = current;
  if (task.includes('最终自测卷') && task.includes('kind="self-test"')) {
    const topic: SessionTopic = task.includes('topic="conditionals"') ? 'conditionals' : 'arithmetic';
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
    return { text: QUICK[earlier.includes('条件分支') || topicOfUrl(earlier) === 'conditionals' ? 'conditionals' : 'arithmetic'] };
  }
  if (task.includes('read_webpage') && task.includes('学习笔记')) {
    const topic = topicOfUrl(task);
    if (!topic) return undefined;
    if (!returned(current.after, BUILD_LOOP_URLS[topic])) return current.hasTools ? read(BUILD_LOOP_URLS[topic]) : { text: NO_TOOLS };
    return { text: NOTES[topic] };
  }
  return undefined;
}

/** 第 1–6 关的回放脚本。第六关在 rain-night.ts。脚本里没有的请求返回 undefined，由回放宿主回一句固定的话。 */
export const demoScript: ReplayScript = request => {
  const storm = rainNight(request); if (storm) return storm;
  const current = view(request);
  if (!current) return undefined;
  return sessionControl(current) ?? tools(current) ?? composeMessages(current) ?? connectModel(current.task);
};
