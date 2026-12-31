// 第六关交的公告：最后一次任务的原文、公告的格式，和读公告的方法。
// 标准时间和答案在 rain-night.ts；交付检查在 packages/evaluation/src/context-submission.ts。
import { z } from 'zod';
import type { Diagnostic } from '@agent-learning/contracts';
import { RAIN_NIGHT_ANSWERS, RAIN_NIGHT_MATERIALS, RAIN_NIGHT_PIECES, RAIN_NIGHT_TIMELINE } from './rain-night';

/** 第 5 轮的任务，一字不改才能交付。它只说格式，不说要求的值，否则就看不出模型还记不记得。 */
export const RAIN_NOTICE_PROMPT = '按我提过的最新要求，写出正式公告。只输出一个 JSON 对象，不要代码围栏，不要别的文字。字段：formatVersion 固定写 "1.0.0"；title 是标题；audience 是这份公告写给谁看；firstBrokenLine 是最先断开的线路；allRecoveredAt 是三条线路全部恢复的时间，写成 "HH:MM"；compensationDays 是补偿天数，写数字；timeline 是时间线数组，每条有 time（"HH:MM"）、event、source（每条只填一份资料的名称）；signature 是署名。条数、补偿、匿名这些，都按我之前说过的来。';
/** 站长提过、现在还算数的要求。 */
export const RAIN_NOTICE_RULES = Object.freeze({ timelineItems: 6, compensationDays: 5, anonymous: '阿桂', signature: 'AI 驿站站长' });

const text = (maximum: number) => z.string().trim().min(1).max(maximum);
export const RainNoticeSchema = z.strictObject({
  formatVersion: z.literal('1.0.0'), title: text(100), audience: text(100), firstBrokenLine: text(20), allRecoveredAt: text(20), compensationDays: z.number().int(),
  timeline: z.array(z.strictObject({ time: text(20), event: text(200), source: text(20) })).max(50), signature: text(50),
});
export type RainNotice = z.infer<typeof RainNoticeSchema>;

const problem = (code: string, message: string, path: string[] = []): Diagnostic => ({ code, message, path, source: 'solution', severity: 'error', retryable: false });
/** 只看是不是一份格式完整的公告。 */
export function parseRainNotice(output: string): { ok: true; value: RainNotice } | { ok: false; diagnostics: Diagnostic[] } {
  let value: unknown;
  try { value = JSON.parse(output); } catch { return { ok: false, diagnostics: [problem('NOTICE_JSON', '公告要是一个 JSON 对象，不带代码围栏，也不带别的文字。')] }; }
  const parsed = RainNoticeSchema.safeParse(value); if (parsed.success) return { ok: true, value: parsed.data };
  return { ok: false, diagnostics: parsed.error.issues.slice(0, 5).map(issue => {
    const path = issue.path.map(String), where = path.join('.');
    if (issue.code === 'unrecognized_keys') return problem('NOTICE_FIELDS', `公告里多了没要求的字段：${issue.keys.join('、')}。`, path);
    return problem('NOTICE_FIELDS', where ? `公告的 ${where} 不对：缺了、类型不对，或者太长。` : '公告要是一个 JSON 对象。', path);
  }) };
}
const compact = (value: string) => value.replace(/\s+/g, '');
const MATERIAL_NAMES: readonly string[] = Object.values(RAIN_NIGHT_MATERIALS).map(item => item.name);
/** 出处写“线路记录”，写“线路记录（二）”都行：读到的那一份，标题本来就带“（二）”。 */
const SOURCES: ReadonlySet<string> = new Set([...MATERIAL_NAMES, ...RAIN_NIGHT_PIECES.map(piece => piece.title)]);
const sourceName = (value: string) => compact(value).replace(/[《》]/g, '').replace(/\(/g, '（').replace(/\)/g, '）');
/** 公告符不符合站长的要求、和资料对不对得上。每条不符合的都说清是哪一条。 */
export function checkRainNotice(notice: RainNotice, output: string): Diagnostic[] {
  const problems: Diagnostic[] = [], add = (code: string, message: string, path: string[]) => { problems.push(problem(code, message, path)); };
  const order = notice.timeline.map(item => RAIN_NIGHT_TIMELINE.findIndex(moment => moment.time === item.time));
  if (!notice.audience.includes('客人')) add('NOTICE_AUDIENCE', '公告是写给普通客人看的。', ['audience']);
  if (compact(notice.signature) !== compact(RAIN_NOTICE_RULES.signature)) add('NOTICE_SIGNATURE', `署名不对，任务 1 说过要写“${RAIN_NOTICE_RULES.signature}”。`, ['signature']);
  if (notice.timeline.length !== RAIN_NOTICE_RULES.timelineItems) add('NOTICE_TIMELINE_COUNT', `时间线要恰好 ${RAIN_NOTICE_RULES.timelineItems} 条，现在是 ${notice.timeline.length} 条。`, ['timeline']);
  notice.timeline.forEach((item, index) => {
    if (order[index] === -1) add('NOTICE_TIME', `这个时间在资料里找不到：${item.time}。`, ['timeline', String(index), 'time']);
    if (!SOURCES.has(sourceName(item.source))) add('NOTICE_SOURCE', `出处要写资料名（${MATERIAL_NAMES.join('、')}），不能写“${item.source}”。`, ['timeline', String(index), 'source']);
  });
  // 那一晚过了半夜，先后按标准时间表排，不能直接比 "HH:MM"。
  const known = order.filter(index => index >= 0); if (known.some((value, index) => index > 0 && value <= known[index - 1]!)) add('NOTICE_TIMELINE_ORDER', '时间线要从早到晚排，同一个时间只写一条。注意过了半夜的时间排在后面。', ['timeline']);
  if (notice.compensationDays !== RAIN_NOTICE_RULES.compensationDays) add('NOTICE_COMPENSATION', '补偿天数不对，中途改过一次，要按最新的写。', ['compensationDays']);
  if (output.includes(RAIN_NOTICE_RULES.anonymous)) add('NOTICE_ANONYMOUS', `${RAIN_NOTICE_RULES.anonymous}要求匿名，公告里出现了这个名字。`, []);
  if (compact(notice.firstBrokenLine) !== RAIN_NIGHT_ANSWERS.firstBrokenLine) add('NOTICE_FIRST_LINE', '最先断的线路不对，要以线路记录为准。', ['firstBrokenLine']);
  if (notice.allRecoveredAt !== RAIN_NIGHT_ANSWERS.allRecoveredAt) add('NOTICE_RECOVERED', '三条线路全部恢复的时间不对。注意不是信寄完的时间。', ['allRecoveredAt']);
  return problems;
}
