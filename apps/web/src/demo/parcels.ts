// 第七关的回放：演示里“模型”替糖糖写告示、替周老师出问答时说的话，手写，不联网。
// 回什么只看这次真正发来的消息：系统提示里有没有 Skill 清单，读回来的是哪一份正文，资料读了没有。
// 没递清单，她照自己的写法写；有清单没有 read_skill，她只知道有哪一份，还是照自己的写法写；读到正文，才照正文的格式交。
import { estimateMessageTokens, estimateTextTokens, SKILL_LIST_INTRO } from '@agent-learning/contracts';
import type { Message } from '@agent-learning/contracts';
import type { ReplayReply, ReplayRequest } from '../../../../packages/integrations/src/replay';
import { SKILLS_INPUTS, skillBodyIn } from '../../../../packages/levels/src/skills-level';
import { STATION_CABINET } from '../../../../packages/levels/src/station-cabinet';

const { parcels } = STATION_CABINET;
const content = (message: Message | undefined) => message?.content ?? '';
const LETTERS: readonly string[] = Object.values(SKILLS_INPUTS);
const NOTICE_SKILL = 'notice-card', FAQ_SKILL = 'faq-card';

/** 系统提示里 Skill 清单上的名称。没有清单是空的。清单到第一行不是“- ”的地方为止。 */
function listed(messages: readonly Message[]): string[] {
  const system = content(messages.find(message => message.role === 'system')), at = system.lastIndexOf(SKILL_LIST_INTRO);
  if (at < 0) return [];
  const lines = system.slice(at + SKILL_LIST_INTRO.length).split('\n').slice(1), end = lines.findIndex(line => !line.startsWith('- '));
  return (end < 0 ? lines : lines.slice(0, end)).map(line => line.slice(2).split('：')[0]!.trim()).filter(Boolean);
}
/** 只问清单的那封：照清单回答，不动手写。 */
function listAnswer(names: readonly string[]): string {
  if (!names.length) return '我手上没有 Skill 清单，不知道有哪些 Skill 可以用。要写的话，我只能照自己平常的写法写。';
  const known: Record<string, string> = { [NOTICE_SKILL]: '写告示', [FAQ_SKILL]: '出问答' };
  const all = names.map(name => known[name] ? `${name}（${known[name]}）` : name).join('和');
  return `有 ${names.length} 份：${all}。${names.includes(NOTICE_SKILL) ? `这件事该用 ${NOTICE_SKILL}。` : '清单里没有写告示的那一份。'}`;
}

/** 没有手册时她自己想的写法：一段话，格式是她随手定的。 */
const OWN_NOTICE = '代收包裹告示\n各位街坊：包裹到站以后免费放 3 天，到站那天算第 1 天。第 4 天起每天收 1 元，取包裹的时候一起付。可以托人代领，代领的人带上取件条，在登记台签自己的名字。有不清楚的，请到登记台问。';
const OWN_FAQ = '1. 问：包裹能免费放几天？答：3 天，到站那天算第 1 天。\n2. 问：过了免费的日子怎么收钱？答：第 4 天起每天 1 元，取的时候一起付。\n3. 问：能不能托人代领？答：可以，代领的人要带取件条。';
/** 照 notice-card 的正文写的告示。数字照《代收包裹须知》。 */
const NOTICE = {
  formatVersion: '1.0.0', kind: 'notice', title: '告示：代收包裹',
  items: [
    { point: '包裹免费保管 3 天', explain: '包裹到站那天算第 1 天。', example: '周一到站的包裹，周三以前来取不收钱。', source: parcels.name },
    { point: '第 4 天起每天收 1 元', explain: '保管费在取包裹的时候一起付。', example: '周一到站的包裹，周四来取要付 1 元。', source: parcels.name },
    { point: '可以托人代领', explain: '代领的人要带上取件条，在登记台签自己的名字。', example: '糖糖拿着街坊的取件条，就能替街坊领包裹。', source: parcels.name },
  ],
};
/** 照 faq-card 的正文出的问答。basis 照抄资料原句，正式评测能通过。 */
const FAQ = {
  formatVersion: '1.0.0', kind: 'faq', title: '问答：代收包裹',
  items: [
    { question: '包裹能免费放几天？', answer: '3 天，到站那天算第 1 天。', basis: '包裹到站以后，免费保管 3 天。', source: parcels.name },
    { question: '过了免费的日子怎么收钱？', answer: '第 4 天起每天 1 元。', basis: '第 4 天起，每天收 1 元保管费。', source: parcels.name },
    { question: '能不能托人代领？', answer: '可以，代领的人要带取件条。', basis: '可以托人代领，代领的人要带取件条。', source: parcels.name },
  ],
};
const SUMMARY = `目标：照 Skill 替客人写东西，资料是《${parcels.name}》。\n用户的全部要求和约束：讲清三件事：免费保管几天；过了以后怎么收钱；能不能托人代领。\n已经完成的事：读过资料，按 Skill 的格式写过一份。\n还没做完的事：无。`;

function answer(request: ReplayRequest): ReplayReply | undefined {
  const messages = request.messages, last = content(messages.at(-1));
  // 写摘要的那次调用：压缩要求在最后。
  if (last.startsWith('把上面的对话整理成一份摘要')) return { text: SUMMARY };
  if (last.startsWith('用一句话概括')) return { text: `客人要按《${parcels.name}》写东西，她正在照 Skill 写。` };
  const index = messages.findLastIndex(message => message.role === 'user' && LETTERS.includes(content(message).trim()));
  if (index < 0) return undefined;
  const task = content(messages[index]).trim(), names = listed(messages);
  if (task === SKILLS_INPUTS.list) return { text: listAnswer(names) };
  const declared = new Set(request.tools.map(tool => (tool as { function?: { name?: unknown } }).function?.name));
  const notice = task === SKILLS_INPUTS.notice, wanted = notice ? NOTICE_SKILL : FAQ_SKILL, own = notice ? OWN_NOTICE : OWN_FAQ;
  const readPage = messages.some(message => message.role === 'tool' && content(message).includes(parcels.url));
  // 先读资料再写：没有读网页的工具，就说读不了。
  const page = (then: () => ReplayReply): ReplayReply => readPage ? then() : declared.has('read_webpage') ? { toolCalls: [{ name: 'read_webpage', arguments: { url: parcels.url } }] } : { text: `这次请求里没有声明读网页的工具，我没法读《${parcels.name}》。` };
  if (!names.includes(wanted)) return page(() => ({ text: names.length ? `清单里没有 ${wanted}，我只好照自己的写法写：\n${own}` : own }));
  if (!messages.some(message => skillBodyIn(message) === wanted)) {
    if (!declared.has('read_skill')) return page(() => ({ text: `清单里有 ${wanted}，可这次没有 read_skill，我读不到它的正文，只好照自己的写法写：\n${own}` }));
    return { toolCalls: [{ name: 'read_skill', arguments: { name: wanted } }] };
  }
  return page(() => ({ text: JSON.stringify(notice ? NOTICE : FAQ) }));
}
const isParcels = (messages: readonly Message[]) => messages.some(message => message.role === 'user' && LETTERS.includes(content(message).trim()));
/** 认不出来就返回 undefined，交给别的关卡的脚本。用量按字数算，上下文页和自动压缩靠它才能演示。 */
export function parcelsNotice(request: ReplayRequest): ReplayReply | undefined {
  if (!isParcels(request.messages)) return undefined;
  const reply = answer(request); if (!reply) return undefined;
  return { ...reply, usage: { inputTokens: estimateMessageTokens(request.messages) + estimateTextTokens(JSON.stringify(request.tools)), outputTokens: estimateTextTokens(reply.text ?? JSON.stringify(reply.toolCalls)) } };
}
