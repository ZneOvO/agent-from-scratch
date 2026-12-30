// 跟着任务走的画布关卡：前四关都在这里登记。
import type { JsonObject, Message } from '@agent-learning/contracts';
import type { CanvasTaskSet } from '../../../../../packages/levels/src/canvas-tasks';
import { readTrials } from '../guide/trials';
import { guideProgress, withGuide } from './guide';
import type { GuidedLevel } from './guide';
import { levelOne } from './level-01';
import { levelTwo } from './level-02';
import { levelThree } from './level-03';
import { levelFour } from './level-04';

const LEVELS: readonly GuidedLevel[] = [levelOne, levelTwo, levelThree, levelFour];
export const guidedLevel = (levelId: string): GuidedLevel | undefined => LEVELS.find(item => item.levelId === levelId);

/**
 * 这次运行不核对：先照现在的样子跑的那几次，本来就是要看她出错；通关以后写的自己的信，没有标准答案。
 * 拿去核对，组件上会冒出“需检查”，和页面上说的“这一次不核对”对不上。
 */
export function skipsCheck(level: GuidedLevel, state: JsonObject, run: { readonly runId: string; readonly target: { readonly kind: 'case' | 'teaching' } }): boolean {
  if (run.target.kind === 'teaching' && guideProgress(state, level.tasks.length).finished) return true;
  return Object.values(readTrials(state)).some(trial => trial.runId === run.runId);
}

/** 草稿里和题目有关的几样。 */
export interface TaskPosition { caseId: string | null; round: number; currentInput: string; history: Message[]; teachingState: JsonObject }

/** 通关后另写一封信。原练习的历史仍保存在草稿，不能变成另一位客人的记录。 */
export function practiceHistory(levelId: string, draft: Pick<TaskPosition, 'caseId' | 'history' | 'teachingState'>): Message[] {
  const level = guidedLevel(levelId);
  return level && draft.caseId === null && guideProgress(draft.teachingState, level.tasks.length).finished ? [] : draft.history;
}
/**
 * 第几个任务对着哪道题：要运行的任务是练习第几轮，用它自己的来信；最后一个任务是那道唯一的题。
 * 不用运行的任务借最近的练习轮占着位置，反正不发请求。题面用任务自己的信，没有就借那一轮的。
 */
export function taskTarget(level: GuidedLevel, task: number, set: Pick<CanvasTaskSet, 'cases'>): Pick<TaskPosition, 'caseId' | 'round' | 'currentInput'> {
  const numbered = level.tasks.map((item, index) => ({ item, index })).filter(({ item }) => typeof item.run === 'number');
  const own = level.tasks[task - 1]?.run;
  const borrowed = numbered.filter(({ index }) => index < task).at(-1) ?? numbered[0];
  const round = typeof own === 'number' ? own : typeof borrowed?.item.run === 'number' ? borrowed.item.run : 1;
  const letter = level.tasks[task - 1]?.letter?.text ?? borrowed?.item.letter?.text ?? '';
  return { caseId: own === 'final' ? set.cases[0]!.caseId : null, round, currentInput: letter };
}
/** 前几个任务存下来的问答，按练习轮次存。“放进聊天记录”就是把第 1 到第 n 轮的接起来。 */
export type SavedAnswers = Readonly<Record<string, readonly Message[]>>;
export function savedAnswers(state: JsonObject): SavedAnswers {
  const value = state.answers;
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  return Object.fromEntries(Object.entries(value).filter(([, pair]) => Array.isArray(pair) && pair.length === 2 && pair.every(item => item && typeof item === 'object' && !Array.isArray(item) && typeof item.content === 'string' && (item.role === 'user' || item.role === 'assistant')))) as unknown as SavedAnswers;
}
export const withAnswer = (state: JsonObject, round: number, pair: readonly Message[]): JsonObject => ({ ...state, answers: { ...savedAnswers(state), [String(round)]: pair.map(item => ({ ...item })) } as unknown as JsonObject });
/** 第 1 到第 rounds 轮的问答接成聊天记录。缺了哪一轮就是 null。 */
export function historyThrough(answers: SavedAnswers, rounds: number): Message[] | null {
  const pairs = Array.from({ length: rounds }, (_, index) => answers[String(index + 1)]);
  return pairs.every(Boolean) ? pairs.flatMap(pair => pair!.map(item => ({ ...item }))) : null;
}
/**
 * 打开草稿时对一遍：题目换过版本、任务改过以后，旧草稿也能接着用，不会停在一道已经没有的题上。
 * 没有要改的就原样返回。
 */
export function alignTaskPosition<T extends TaskPosition>(draft: T, levelId: string, set: Pick<CanvasTaskSet, 'cases' | 'teachingRounds'>): T {
  const level = guidedLevel(levelId), known = set.cases.some(item => item.caseId === draft.caseId);
  if (!level) return draft.caseId !== null && !known ? { ...draft, caseId: null, round: Math.min(draft.round, set.teachingRounds) } : draft;
  const last = level.tasks.length, saved = guideProgress(draft.teachingState, last);
  // 通关以后可以写自己的信，那时 caseId 是空的。
  if (saved.finished && (known || draft.caseId === null)) return draft;
  const target = taskTarget(level, saved.task, set), fresh = !draft.teachingState.guide;
  if (!fresh && draft.caseId === target.caseId && draft.currentInput === target.currentInput && draft.round === target.round) return draft;
  // 头一回按任务走：以前练习留下的聊天记录不是这些任务里的问答，清掉。
  return { ...draft, ...target, ...(fresh ? { history: [] } : {}), teachingState: withGuide(draft.teachingState, saved) };
}
