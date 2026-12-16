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
const sameKeys = (value: Record<string, unknown>, keys: readonly string[]) => Object.keys(value).length === keys.length && keys.every(key => key in value);
/** 比较文字时去掉空格、标点和书名号。 */
export const plainText = (value: string): string => value.replace(/[\s\p{P}]/gu, '');
const countChars = (value: string) => [...value.replace(/\s/g, '')].length;

/** 只看是不是一个字段齐全、没有多余字段的 JSON 对象。字段的值对不对，交给 checkParcelsFaq。 */
export function parseParcelsFaq(output: string): { ok: true; value: ParcelsFaq } | { ok: false; diagnostics: Diagnostic[] } {
  let value: unknown;
  try { value = JSON.parse(output); } catch { value = undefined; }
  if (!isObject(value) || !sameKeys(value, FIELDS)) return { ok: false, diagnostics: [problem('FAQ_JSON', '交出来的要是一个 JSON 对象，不带代码围栏。')] };
  return { ok: true, value: value as unknown as ParcelsFaq };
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
  const items = faq.items;
  if (!Array.isArray(items) || items.length !== PARCELS_FAQ_RULES.items || !items.every(item => isObject(item) && sameKeys(item, ITEM_FIELDS) && ITEM_FIELDS.every(key => typeof item[key] === 'string' && item[key].trim()))) {
    add('FAQ_ITEMS', '周老师要三道，一件事一道。', ['items']); return problems;
  }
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
