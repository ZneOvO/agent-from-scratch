// 前后对照用的记录：先照现在的样子跑一次（导入、任务的第一步），记下那次跑出了什么；
// 后面补好了用同一封信再跑，拿来并排看。每封信只记最早那一次。存在这一关的草稿里（teachingState.trials）。
// 这几次运行不核对、不算分，跳过的也记一笔，对照那边好写“没试”。画布关和会话关都用。
import type { JsonObject, JsonValue } from '@agent-learning/contracts';

/** 跑过的一次：哪次运行，当时的回答。会话关要看发给模型的消息，用 runId 去取。跳过了就只记跳过。 */
export type Trial = { readonly runId: string; readonly text: string } | { readonly skipped: true };
/** 回答很长时只留开头，草稿不能太大。 */
export const TRIAL_TEXT_LIMIT = 4000;

export function readTrials(state: JsonObject): Readonly<Record<string, Trial>> {
  const value = state.trials as JsonValue | undefined;
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const trials: Record<string, Trial> = {};
  for (const [key, item] of Object.entries(value)) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    if (item.skipped === true) trials[key] = { skipped: true };
    else if (typeof item.runId === 'string' && typeof item.text === 'string') trials[key] = { runId: item.runId, text: item.text };
  }
  return trials;
}
/** 记下这封信的一次。已经记过就不动：对照要的是最早那次。 */
export function withTrial(state: JsonObject, key: string, trial: Trial): JsonObject {
  const trials = readTrials(state);
  if (trials[key]) return state;
  const saved = 'skipped' in trial ? { skipped: true } : { runId: trial.runId, text: trial.text.slice(0, TRIAL_TEXT_LIMIT) };
  return { ...state, trials: { ...(state.trials as JsonObject | undefined ?? {}), [key]: saved } };
}
/** 这封信跑过的那次。跳过了、没跑过都是 null。 */
export function trialRun(state: JsonObject, key: string): { runId: string; text: string } | null {
  const trial = readTrials(state)[key];
  return trial && 'runId' in trial ? trial : null;
}
/** 运行结果写成一段字：只有一段回答就是那段，别的照原样排开。 */
export function outputText(outputs: unknown): string {
  if (outputs && typeof outputs === 'object' && !Array.isArray(outputs)) {
    const values = Object.values(outputs);
    if (values.length === 1 && typeof values[0] === 'string') return values[0];
  }
  if (outputs === undefined || outputs === null) return '';
  return typeof outputs === 'string' ? outputs : JSON.stringify(outputs, null, 2);
}
