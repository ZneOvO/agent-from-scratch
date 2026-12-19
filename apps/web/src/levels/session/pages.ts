// 会话关卡的页面登记表。加一关，在这里加一条。关卡定义登记在 packages/levels/src/session-levels.ts。
import { levelFivePage } from './level-05/page';
import { levelSixPage } from './level-06/page';
import { levelSevenPage } from './level-07/page';
import { levelEightPage } from './level-08/page';
import { levelNinePage } from './level-09/page';
import { levelTenPage } from './level-10/page';
import { levelElevenPage } from './level-11/page';
import type { SessionLevelPage } from './page';

export const SESSION_PAGES: readonly SessionLevelPage[] = [levelFivePage, levelSixPage, levelSevenPage, levelEightPage, levelNinePage, levelTenPage, levelElevenPage];
export const getSessionPage = (levelId: string): SessionLevelPage | undefined => SESSION_PAGES.find(page => page.definition.level.id === levelId);
