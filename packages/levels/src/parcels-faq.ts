// 第七关交的问答：最后一次任务的原文、问答的格式，和读问答的方法。细案第七节（docs/plans/browser-only/level-07-spec.md）。
// 格式写在示例 Skill faq-card 里（example-skills.ts），不在任务里；交付检查在 packages/evaluation/src/skills-submission.ts。
// 不检查模型读了哪一份 Skill，也不检查调没调 read_skill：只看交出来的东西。
import type { Diagnostic } from '@agent-learning/contracts';
import { STATION_CABINET } from './station-cabinet';

const { parcels } = STATION_CABINET;
/** 第 3 轮的任务，一字不改才能交付。它不说格式：格式要从 Skill 正文里来。 */
export const PARCELS_FAQ_PROMPT = `码头镇小学的周老师要带学生来驿站参观，想先出几道问答。资料是《${parcels.name}》 ${parcels.url} 。按这三件事各出一道：免费保管几天；过了以后怎么收钱；能不能托人代领。`;
/** 问答的固定要求。和 faq-card 的正文一致。 */
export const PARCELS_FAQ_RULES = Object.freeze({ formatVersion: '1.0.0', kind: 'faq', titlePrefix: '问答：', items: 3, answerMaxChars: 40, basisMinChars: 6, source: parcels.name });

export interface ParcelsFaqItem { question: string; answer: string; basis: string; source: string }
export interface ParcelsFaq { formatVersion: string; kind: string; title: string; items: ParcelsFaqItem[] }

const FIELDS = ['formatVersion', 'kind', 'title', 'items'], ITEM_FIELDS = ['question', 'answer', 'basis', 'source'];
const problem = (code: string, message: string, path: string[] = []): Diagnostic => ({ code, message, path, source: 'solution', severity: 'error', retryable: false });
const isObject = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
/** 少了哪几栏、多了哪几栏，照实说。都对就是空的。 */
function fieldsSaid(value: Record<string, unknown>, keys: readonly string[]): string {
  const say = (word: string, names: readonly string[]) => names.length ? `${word}了${names.length === 1 ? '一' : ` ${names.length} `}栏：${names.join('、')}。` : '';
  return say('少', keys.filter(key => !(key in value))) + say('多', Object.keys(value).filter(key => !keys.includes(key)));
}
/** 太长的只引开头，好认出是哪一段。 */
const quoted = (text: string) => `“${[...text].length > 30 ? `${[...text].slice(0, 30).join('')}……` : text}”`;
/** 读不成 JSON：是包了代码围栏，前后多了字，还是根本不是。 */
function notJson(output: string): string {
  const from = output.indexOf('{'), to = output.lastIndexOf('}');
  let inside: unknown; try { inside = from < 0 ? undefined : JSON.parse(output.slice(from, to + 1)); } catch { inside = undefined; }
  if (!isObject(inside)) return '交出来的不是 JSON。要的是一个 JSON 对象。';
  const before = output.slice(0, from).trim(), after = output.slice(to + 1).trim();
  if (/^```\w*$/.test(before) && (!after || after === '```')) return 'JSON 外面多了代码围栏（```），只交里面那个 JSON 对象。';
  return `JSON ${before && after ? '前后都' : before ? '前面' : '后面'}多了字：${[before, after].filter(Boolean).map(quoted).join('')}。只交那个 JSON 对象。`;
}
/** 比较文字时去掉空格、标点和书名号。 */
export const plainText = (value: string): string => value.replace(/[\s\p{P}]/gu, '');
const countChars = (value: string) => [...value.replace(/\s/g, '')].length;

/** 只看是不是一个字段齐全、没有多余字段的 JSON 对象，不是就说清少了什么、多了什么。字段的值对不对，交给 checkParcelsFaq。 */
export function parseParcelsFaq(output: string): { ok: true; value: ParcelsFaq } | { ok: false; diagnostics: Diagnostic[] } {
  let value: unknown, message: string;
  try { value = JSON.parse(output); message = isObject(value) ? fieldsSaid(value, FIELDS) : '交出来的是 JSON，可不是一个对象。最外面要用花括号 { } 包起来。'; } catch { message = notJson(output); }
  return message ? { ok: false, diagnostics: [problem('FAQ_JSON', message)] } : { ok: true, value: value as ParcelsFaq };
}

/** 三道问答的条数、每一道的四栏齐不齐。都对是空的。 */
function itemsSaid(items: unknown): string {
  if (!Array.isArray(items)) return 'items 里要是三道问答，一件事一道。';
  if (items.length !== PARCELS_FAQ_RULES.items) return `周老师要三道，一件事一道。这次是 ${items.length} 道。`;
  return items.map((item: unknown, index) => {
    if (!isObject(item)) return `第 ${index + 1} 道要是一个对象，写齐四栏：${ITEM_FIELDS.join('、')}。`;
    const fields = fieldsSaid(item, ITEM_FIELDS), empty = ITEM_FIELDS.filter(key => key in item && !(typeof item[key] === 'string' && item[key].trim()));
    return fields ? `第 ${index + 1} 道${fields}` : empty.length ? `第 ${index + 1} 道的 ${empty.join('、')} 要写上字。` : '';
  }).join('');
}
/**
 * 问答对不对。materials 是这个会话里真的读到的《代收包裹须知》正文，可能读了不止一次。
 * 种类不对就不往下查：多半是读错了 Skill，后面的话都对不上。条数或字段不对，也不查每一条。
 */
export function checkParcelsFaq(faq: ParcelsFaq, materials: readonly string[]): Diagnostic[] {
  const problems: Diagnostic[] = [], add = (code: string, message: string, path: string[] = []) => { problems.push(problem(code, message, path)); };
  if (!materials.length) add('FAQ_MATERIAL', '还没读过资料。');
  if (faq.formatVersion !== PARCELS_FAQ_RULES.formatVersion || faq.kind !== PARCELS_FAQ_RULES.kind) { add('FAQ_KIND', '这次要的是问答。看看模型读的是哪一份 Skill。', ['kind']); return problems; }
  if (typeof faq.title !== 'string' || !/^\s*问答[：:]/.test(faq.title)) add('FAQ_TITLE', '标题的写法在 Skill 正文里。', ['title']);
  const items = faq.items, wrong = itemsSaid(items);
  if (wrong) { add('FAQ_ITEMS', wrong, ['items']); return problems; }
  const answers = items.map(item => plainText(item.answer)), bodies = materials.map(plainText);
  items.forEach((item, index) => { if (countChars(item.answer) > PARCELS_FAQ_RULES.answerMaxChars) add('FAQ_ANSWER_LENGTH', '回答太长了，Skill 里写着上限。', ['items', String(index), 'answer']); });
  if (!/3天|三天/.test(answers[0]!)) add('FAQ_FREE_DAYS', '免费保管几天，答得不对。', ['items', '0', 'answer']);
  if (!/1元|一元/.test(answers[1]!)) add('FAQ_FEE', '过了以后怎么收钱，答得不对。', ['items', '1', 'answer']);
  if (!answers[2]!.includes('可以') || !answers[2]!.includes('取件条') || answers[2]!.includes('不可以')) add('FAQ_PROXY', '能不能代领，答得不对或不全。', ['items', '2', 'answer']);
  if (bodies.length) items.forEach((item, index) => {
    const basis = plainText(item.basis);
    if (basis.length < PARCELS_FAQ_RULES.basisMinChars || !bodies.some(body => body.includes(basis))) add('FAQ_BASIS', `这一句在资料里找不到：${item.basis.trim().replace(/[。．.！!？?]+$/u, '')}。`, ['items', String(index), 'basis']);
  });
  items.forEach((item, index) => { if (plainText(item.source) !== plainText(PARCELS_FAQ_RULES.source)) add('FAQ_SOURCE', '出处要写资料名。', ['items', String(index), 'source']); });
  return problems;
}
