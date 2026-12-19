// 第十关的三本意见簿：码头线、山脚线、河湾线。细案第五节。
// 原文写在 ./year-end/ 里的三个文件：一条意见一项，带上它说的是哪件事（topic）。这里拼成 Markdown，
// packages/levels/scripts/generate-year-end.ts 写进 materials/year-end/<slug>.md，再用 scripts/build-original-webpages.ts 生成网页快照。
// 每本埋好三件提得最多的事，次数各不相同；别的事每件不超过 3 次。packages/levels/tests/year-end.test.ts 核对。
// 那三件事和次数是平台的“答案”，不判分：任务 2 跑完，引导把它和她的汇总并排放，请站长自己看。
import { HEWAN_BOOK } from './year-end/hewan-book';
import { MATOU_BOOK } from './year-end/matou-book';
import { SHANJIAO_BOOK } from './year-end/shanjiao-book';

export const YEAR_END_SLUGS = Object.freeze(['matou-book', 'shanjiao-book', 'hewan-book'] as const);
export type YearEndSlug = typeof YEAR_END_SLUGS[number];
/** 一条意见：几月几日，谁（只写称呼），说了什么。topic 是这条说的是哪件事，一条只说一件。 */
export interface YearEndEntry { month: number; day: number; who: string; text: string; topic: string }
/** 一本意见簿的原文：开头一段说明（“虚构资料，仅供课程练习。”后面接的话），然后按月份排的意见。 */
export interface YearEndBook { intro: string; entries: readonly YearEndEntry[] }
/** 提得最多的一件事：topic 和意见里的一样，label 是给站长看的说法。 */
export interface YearEndTopic { topic: string; label: string; count: number }
export interface YearEndMaterial { slug: YearEndSlug; name: string; line: string; url: string; topics: readonly [YearEndTopic, YearEndTopic, YearEndTopic] }

const topic = (id: string, label: string, count: number): YearEndTopic => Object.freeze({ topic: id, label, count });
/** 三本意见簿和每本提得最多的三件事（细案第五节那张表）。 */
export const YEAR_END_MATERIALS: Readonly<Record<YearEndSlug, YearEndMaterial>> = Object.freeze({
  'matou-book': Object.freeze({ slug: 'matou-book', name: '码头线意见簿', line: '码头线', url: 'https://yizhan.example/year-end/matou-book', topics: Object.freeze([topic('damp', '下雨天包裹受潮', 9), topic('slip-blown', '取件条塞在门缝里被风吹走', 7), topic('early-close', '傍晚五点关门太早', 6)] as const) }),
  'shanjiao-book': Object.freeze({ slug: 'shanjiao-book', name: '山脚线意见簿', line: '山脚线', url: 'https://yizhan.example/year-end/shanjiao-book', topics: Object.freeze([topic('no-sunday', '周日不派件', 8), topic('afternoon', '送信员下午才到', 6), topic('heavy', '老人搬不动大件，要人帮忙', 5)] as const) }),
  'hewan-book': Object.freeze({ slug: 'hewan-book', name: '河湾线意见簿', line: '河湾线', url: 'https://yizhan.example/year-end/hewan-book', topics: Object.freeze([topic('ferry', '渡船停航那几天包裹过不了河', 8), topic('proxy-slip', '代领要取件条太麻烦', 6), topic('blurry-slip', '取件条上的字看不清', 5)] as const) }),
});
export const YEAR_END_BOOKS: Readonly<Record<YearEndSlug, YearEndBook>> = Object.freeze({ 'matou-book': MATOU_BOOK, 'shanjiao-book': SHANJIAO_BOOK, 'hewan-book': HEWAN_BOOK });
/** 计划的字数（快照 textContent 的字数，含标点和换行，不含标题），误差不超过 5%。 */
export const YEAR_END_PLANNED_LENGTH = 9_000;
/** 一条意见（连日期和称呼）多少字。 */
export const YEAR_END_ENTRY_LENGTH = Object.freeze({ minimum: 60, maximum: 110 });
/** 一本多少条。 */
export const YEAR_END_ENTRY_COUNT = Object.freeze({ minimum: 90, maximum: 110 });
/** 别的事每件最多几次。 */
export const YEAR_END_OTHER_MAX = 3;

const MONTHS = ['一月', '二月', '三月', '四月', '五月', '六月', '七月', '八月', '九月', '十月', '十一月', '十二月'];
/** 一条意见写成的那一段。 */
export const yearEndParagraph = (entry: YearEndEntry): string => `${entry.month}月${entry.day}日，${entry.who}：${entry.text}`;
/** 拼成资料的 Markdown：一个一级标题，一段说明，十二个月各一节，一条一段。 */
export function yearEndMarkdown(slug: YearEndSlug): string {
  const material = YEAR_END_MATERIALS[slug], book = YEAR_END_BOOKS[slug], parts = [`# ${material.name}`, `虚构资料，仅供课程练习。${book.intro}`];
  for (let month = 1; month <= 12; month++) {
    const entries = book.entries.filter(entry => entry.month === month);
    if (!entries.length) continue;
    parts.push(`## ${MONTHS[month - 1]}`, ...entries.map(yearEndParagraph));
  }
  return `${parts.join('\n\n')}\n`;
}
const length = (text: string) => [...text].length;
const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
/** 原文不合规矩的地方，一条一句。textLength 是快照正文的字数（由调用的人用 parseMaterial 量）。 */
export function yearEndProblems(slug: YearEndSlug, textLength?: number): string[] {
  const material = YEAR_END_MATERIALS[slug], book = YEAR_END_BOOKS[slug], problems: string[] = [], counts = new Map<string, number>();
  if (book.entries.length < YEAR_END_ENTRY_COUNT.minimum || book.entries.length > YEAR_END_ENTRY_COUNT.maximum) problems.push(`一共 ${book.entries.length} 条，要 ${YEAR_END_ENTRY_COUNT.minimum}–${YEAR_END_ENTRY_COUNT.maximum} 条。`);
  let previous = 0;
  for (const [index, entry] of book.entries.entries()) {
    const where = `第 ${index + 1} 条（${entry.month}月${entry.day}日，${entry.who}）`, paragraph = yearEndParagraph(entry), size = length(paragraph);
    counts.set(entry.topic, (counts.get(entry.topic) ?? 0) + 1);
    if (!Number.isInteger(entry.month) || entry.month < 1 || entry.month > 12 || !Number.isInteger(entry.day) || entry.day < 1 || entry.day > DAYS_IN_MONTH[entry.month - 1]!) problems.push(`${where}：日期不对。`);
    const order = entry.month * 100 + entry.day;
    if (order < previous) problems.push(`${where}：没按日子排。`);
    previous = order;
    if (size < YEAR_END_ENTRY_LENGTH.minimum || size > YEAR_END_ENTRY_LENGTH.maximum) problems.push(`${where}：${size} 字，要 ${YEAR_END_ENTRY_LENGTH.minimum}–${YEAR_END_ENTRY_LENGTH.maximum} 字。`);
    if (!entry.who.trim() || /[：:，,\s]/.test(entry.who)) problems.push(`${where}：称呼里不能有标点和空格。`);
    if (/\d{1,2}[:：]\d{2}/.test(entry.text)) problems.push(`${where}：不写钟点，说“傍晚五点”这样的话。`);
    if (/\n/.test(entry.text) || /\*\*|`|\[|\]|^\s*[>|#-]/.test(entry.text)) problems.push(`${where}：一条写成一行纯文字，不用 Markdown 符号。`);
  }
  for (const wanted of material.topics) {
    const got = counts.get(wanted.topic) ?? 0;
    if (got !== wanted.count) problems.push(`“${wanted.label}”（${wanted.topic}）要正好 ${wanted.count} 次，现在 ${got} 次。`);
  }
  const top = new Set(material.topics.map(item => item.topic));
  for (const [name, count] of counts) if (!top.has(name) && count > YEAR_END_OTHER_MAX) problems.push(`别的事每件最多 ${YEAR_END_OTHER_MAX} 次，“${name}”有 ${count} 次。`);
  for (let month = 1; month <= 12; month++) if (!book.entries.some(entry => entry.month === month)) problems.push(`${MONTHS[month - 1]}一条也没有。`);
  if (textLength !== undefined && Math.abs(textLength - YEAR_END_PLANNED_LENGTH) / YEAR_END_PLANNED_LENGTH > 0.05) problems.push(`正文 ${textLength} 字，要在 ${YEAR_END_PLANNED_LENGTH} 字上下 5% 以内（${Math.ceil(YEAR_END_PLANNED_LENGTH * 0.95)}–${Math.floor(YEAR_END_PLANNED_LENGTH * 1.05)}）。`);
  return problems;
}
