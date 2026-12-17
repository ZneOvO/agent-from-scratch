// 第 1–4 关：每关的开场和收尾是哪一段；第 2–4 关员工现在该说哪句话。只读状态，不改任何东西。
// 第一关跟着任务走，它的反应在 levels/canvas/level-01-story.ts。
import type { ReactionKey, SceneKey } from '../story';

export type CanvasStoryLevel = 1 | 2 | 3 | 4;
export const CANVAS_SCENES: Readonly<Record<CanvasStoryLevel, { opening: SceneKey; closing: SceneKey }>> = {
  1: { opening: 'level-01/opening', closing: 'level-01/closing' },
  2: { opening: 'level-02/opening', closing: 'level-02/closing' },
  3: { opening: 'level-03/opening', closing: 'level-03/closing' },
  4: { opening: 'level-04/opening', closing: 'level-04/closing' },
};

/** 页面现在的样子。都来自真实的运行和评测，不看文字。 */
export interface CanvasSituation {
  level: Exclude<CanvasStoryLevel, 1>;
  /** 现在做的是正式题，不是练习。 */
  formal: boolean;
  /** 有一次运行正在进行。 */
  running: boolean;
  /** 这次运行里，模型已经开始调用几次。读不到时是 0。 */
  modelCalls: number;
  /** 这次运行里，工具已经开始执行。 */
  toolStarted: boolean;
  /** 当前这道题最近一次运行。还没运行过是 null。 */
  run: { status: string; limitHit: boolean } | null;
  /** 这次运行的评测结果。没评测、结果过期或记录不全时是 null。 */
  judgment: 'success' | 'failure' | null;
  /** 这次评测让这一关通过了。 */
  completed: boolean;
}

type ReactingLevel = CanvasSituation['level'];
const START: Record<ReactingLevel, ReactionKey> = { 2: 'level-02/start', 3: 'level-03/start', 4: 'level-04/start' };
const DONE: Record<ReactingLevel, ReactionKey> = { 2: 'level-02/done', 3: 'level-03/done', 4: 'level-04/done' };
const REJECTED: Record<ReactingLevel, ReactionKey> = { 2: 'level-02/rejected', 3: 'level-03/rejected', 4: 'level-04/rejected' };
const PASSED: Record<ReactingLevel, ReactionKey> = { 2: 'level-02/passed', 3: 'level-03/passed', 4: 'level-04/passed' };

/** 员工的反应：看最近发生的一件事。没有值得说的就不说。 */
export function canvasReaction(now: CanvasSituation): ReactionKey | null {
  const { level, run } = now;
  if (now.running) {
    if (level === 3 && now.toolStarted) return 'level-03/requested';
    if (level === 4 && now.modelCalls >= 2) return 'level-04/second-call';
    return START[level];
  }
  if (!run) return null;
  if (now.judgment === 'failure') return REJECTED[level];
  if (now.judgment === 'success') {
    if (now.completed) return PASSED[level];
    if (level === 2 && !now.formal) return 'level-02/round-passed';
  }
  if (run.status === 'completed') return DONE[level];
  if (level === 4 && run.limitHit) return 'level-04/limit';
  if (run.status === 'failed') return level === 3 ? 'level-03/failed' : null;
  return null;
}
