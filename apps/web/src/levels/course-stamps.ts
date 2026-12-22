// 毕业页的一排章（第十一关细案第十三节）：课程里每一关一个，章上是那关最后一个任务的章，日期是通关那天。
import type { CompletionSnapshot, LevelManifest } from '@agent-learning/contracts';
import { guidedLevel } from './canvas';
import { sessionGuidedLevel } from './session/levels';
import type { CourseLevel } from './session/level-11/GraduationPanel';

/** 这一关收尾盖的大章。没有任务表的关写“通关”。 */
export function levelStamp(levelId: string): string {
  const canvas = guidedLevel(levelId)?.tasks.at(-1)?.stamp;
  if (canvas) return canvas.join('');
  return sessionGuidedLevel(levelId)?.tasks.at(-1)?.stamp ?? '通关';
}

/**
 * 课程里每一关：名字、章、通关那天。会话关看现在这一版的通关记录里最早的那一份；
 * 画布关（第 1–4 关）的记录在画布那边，由调用的人查好放进 canvasPassedAt。
 */
export function courseLevels(levels: readonly Pick<LevelManifest, 'id' | 'version' | 'title'>[], snapshots: readonly Pick<CompletionSnapshot, 'levelId' | 'levelVersion' | 'createdAt'>[], canvasPassedAt: Readonly<Record<string, string | null>>): CourseLevel[] {
  const first = new Map<string, string>(), current = new Map(levels.map(level => [level.id, level.version]));
  for (const snapshot of snapshots) if (snapshot.levelVersion === current.get(snapshot.levelId)) { const known = first.get(snapshot.levelId); if (!known || snapshot.createdAt < known) first.set(snapshot.levelId, snapshot.createdAt); }
  return levels.map(level => ({ id: level.id, title: level.title, stamp: levelStamp(level.id), passedAt: canvasPassedAt[level.id] ?? first.get(level.id) ?? null }));
}
