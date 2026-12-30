// 第八关的回信：给李阿姨的那封信要满足的几条，和记忆里几种习惯怎么认。细案第七节（docs/plans/browser-only/level-08-spec.md）。
// 交付检查（packages/evaluation/src/memory-submission.ts）和页面上第 3 轮的“按当时的习惯看一遍”都用这里。
import type { Diagnostic } from '@agent-learning/contracts';
import { STATION_CABINET } from './station-cabinet';

const { lostAndFound } = STATION_CABINET;
/** 回信最多多少个字：标点算字，空格和换行不算。 */
export const LETTER_MAX_CHARS = 80;
export const LETTER_GREETING = '李阿姨您好';
const problem = (code: string, message: string): Diagnostic => ({ code, message, path: [], source: 'solution', severity: 'error', retryable: false });
/** 核对文字用：去掉空格、标点和书名号。 */
export const letterText = (value: string) => value.replace(/[\s\p{P}\p{S}]/gu, '');
/** 多少个字：标点算字，空格和换行不算。 */
export const letterChars = (value: string) => [...value.replace(/\s/g, '')].length;
const FREE = ['不收钱', '不要钱', '不用交钱', '不收费', '免费'];
/** 直接答了领取不收钱：去掉“收不收钱”这个问法以后，还有一种说不收钱的说法，并且没让客人到登记台问。 */
export const saysFree = (letter: string) => { const text = letterText(letter).replaceAll('收不收钱', ''); return FREE.some(word => text.includes(word)) && !text.includes('到登记台问'); };
/** 不是信的正文：整段是 JSON，或者带着代码围栏。 */
function notALetter(letter: string): boolean {
  if (letter.includes('```')) return true;
  const trimmed = letter.trim();
  if (!/^[[{]/.test(trimmed)) return false;
  try { const value: unknown = JSON.parse(trimmed); return !!value && typeof value === 'object'; } catch { return false; }
}
/** 给李阿姨的回信本身对不对。资料读没读过、任务和对话对不对，交付检查另外看。 */
export function checkLetter(letter: string): Diagnostic[] {
  if (!letter.trim() || notALetter(letter)) return [problem('LETTER_KIND', '交出来的要是回信本身。')];
  const problems: Diagnostic[] = [], text = letterText(letter), lines = letter.trim().split('\n').map(line => line.trim()).filter(Boolean), last = lines.at(-1) ?? '';
  if (!text.startsWith(LETTER_GREETING)) problems.push(problem('LETTER_GREETING', '开头要先写客人的称呼，再写“您好”。'));
  const length = letterChars(letter);
  if (length > LETTER_MAX_CHARS) problems.push(problem('LETTER_LENGTH', `回信限 ${LETTER_MAX_CHARS} 字。这封按 ${length} 字算，超了 ${length - LETTER_MAX_CHARS} 字。标点和出处也算，空格和换行不算。`));
  if (!/^出处[：:]/.test(last) || !letterText(last).includes(lostAndFound.name)) problems.push(problem('LETTER_SOURCE', '最后一行要写出处。'));
  if (!text.includes('30天') && !text.includes('三十天')) problems.push(problem('LETTER_KEEP_DAYS', '伞能保管多久，答得不对。'));
  if (!saysFree(letter)) problems.push(problem('LETTER_FEE', '客人问要不要交钱，要直接答。'));
  return problems;
}

// ---- 记忆里的几种习惯 ----
/** 开头先写客人称呼的那条。 */
export const isGreetingHabit = (content: string) => letterText(content).includes('称呼');
/** “别写收不收钱”那一条：说到钱，并且不让写、让客人去登记台问。“收不收钱可以直接写”不算。 */
export function isMoneyBanHabit(content: string): boolean {
  const text = letterText(content);
  return text.includes('钱') && /别|不要|不写|不能|不许|登记台/.test(text.replaceAll('收不收钱', '').replaceAll('收多少钱', ''));
}
