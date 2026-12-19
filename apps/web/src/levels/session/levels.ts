// 第 5–11 关的任务表，按关卡标识找。没有任务表的会话关（以后加的）照旧用任务卡。
import type { SessionGuidedLevel } from './guide';
import { levelFiveGuide } from './level-05/tasks';
import { levelSixGuide } from './level-06/tasks';
import { levelSevenGuide } from './level-07/tasks';
import { levelEightGuide } from './level-08/tasks';
import { levelNineGuide } from './level-09/tasks';
import { levelTenGuide } from './level-10/tasks';
import { levelElevenGuide } from './level-11/tasks';

const LEVELS: ReadonlyMap<string, SessionGuidedLevel> = new Map([levelFiveGuide, levelSixGuide, levelSevenGuide, levelEightGuide, levelNineGuide, levelTenGuide, levelElevenGuide].map(level => [level.levelId, level]));
export const sessionGuidedLevel = (levelId: string): SessionGuidedLevel | undefined => LEVELS.get(levelId);
export const sessionGuidedLevels = (): readonly SessionGuidedLevel[] => [...LEVELS.values()];
