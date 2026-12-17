// 跟着任务走的画布关卡。第 2–4 关还是“练习加正式题”的老样子，改一关就在这里登记一关。
import type { JsonObject } from '@agent-learning/contracts';
import type { CanvasTaskSet } from '../../../../../packages/levels/src/canvas-tasks';
import { guideProgress, withGuide } from './guide';
import type { GuidedLevel } from './guide';
import { levelOne } from './level-01';

const LEVELS: readonly GuidedLevel[] = [levelOne];
export const guidedLevel = (levelId: string): GuidedLevel | undefined => LEVELS.find(item => item.levelId === levelId);

/** 草稿里和题目有关的几样。 */
export interface TaskPosition { caseId: string | null; round: number; currentInput: string; teachingState: JsonObject }
/**
 * 打开草稿时对一遍：题目换过版本、任务改过以后，旧草稿也能接着用，不会停在一道已经没有的题上。
 * `ready` 表示前面的任务都通过了，可以做最后一个。没有要改的就原样返回。
 */
export function alignTaskPosition<T extends TaskPosition>(draft: T, levelId: string, set: Pick<CanvasTaskSet, 'cases' | 'teachingRounds'>, ready: boolean): T {
  const level = guidedLevel(levelId), known = set.cases.some(item => item.caseId === draft.caseId);
  if (!level) return draft.caseId !== null && !known ? { ...draft, caseId: null, round: Math.min(draft.round, set.teachingRounds) } : draft;
  const last = level.tasks.length, saved = guideProgress(draft.teachingState, last), final = set.cases[0]!.caseId;
  // 通关以后可以写自己的信，那时 caseId 是空的。
  if (saved.finished && (known || draft.caseId === null)) return draft;
  const progress = saved.task === last && !ready ? { task: last - 1, looked: false, finished: false } : saved.finished ? { ...saved, finished: true } : saved;
  const caseId = progress.task === last ? final : null, letter = level.tasks.find(task => typeof task.run === 'number')?.letter?.text ?? draft.currentInput;
  if (draft.caseId === caseId && draft.currentInput === letter && draft.round === 1 && progress === saved && draft.teachingState.guide) return draft;
  return { ...draft, caseId, round: 1, currentInput: letter, teachingState: withGuide(draft.teachingState, progress) };
}
