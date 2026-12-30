// 重走一关会话关：会话、交付、方案回到刚进来时的样子，这一关自己用的几样东西跟着清。通关快照和模型连接不动。
// 有几样东西几关共用一份（Skill 可用列表、记忆、派件程序）：只有头一回用到它的那一关重走才清，后面的关重走时接着用。
import type { Draft } from '@agent-learning/contracts';
import { PRACTICE_SET_IDS } from '@agent-learning/contracts';
import type { WorkspaceServices } from '../../WorkspaceApp';
import type { SessionControl } from '../../local-backend/session-control';
import { restartedDraft } from '../../workspace/session-start';
import { anniversaryRoutesFor, memoryStoreFor, projectStoreFor, skillStoreFor } from './lifetime';
import type { SessionLevelPage } from './page';
import { getSessionPage } from './pages';

/** 这一关头一回用到它：前一关的页面上还没有。 */
const startsUsing = (page: SessionLevelPage, part: 'skills' | 'memory') => !!page[part] && !getSessionPage(page.definition.inherits.levelId)?.[part];
/** 除了方案、进度和会话，这一关还会清掉什么。写给学习者看。passed：通关过；毕业以后才有自由试运行。 */
export function restartLosses(page: SessionLevelPage, passed: boolean): string[] {
  return [
    ...startsUsing(page, 'skills') ? ['可用列表里的 Skill，自己导入的也算。后面几关用的是同一份'] : [],
    ...startsUsing(page, 'memory') ? ['记忆里记下的全部内容。后面几关用的是同一份'] : [],
    ...page.anniversary ? ['练习和彩排的记录，练习用的记忆和项目', ...passed ? ['自由试运行的会话。再毕业一次，才能接着自由试运行'] : []] : page.project ? ['派件程序里改过的地方。换回这一关开头的底稿'] : [],
  ];
}
/**
 * start 是第一次进这一关时的草稿（session-start 的 sessionLevelDraft）。新草稿一存好就交给 saved：后面几样万一没清成，页面拿的也不是旧的那份，不然以后都存不上。
 * 没做完就抛错，再点一次就行，每一样都可以重复清。
 */
export async function restartSessionLevel({ services, page, control, start, saved }: { services: WorkspaceServices; page: SessionLevelPage; control: SessionControl; start: Draft; saved(draft: Draft): void }): Promise<void> {
  const { workspaceId } = control, board = page.anniversary?.board(services, workspaceId);
  // 彩排、评测两次运行中间，会话是空闲的，要问那块板。
  if (board?.getSnapshot().busy) throw new Error('正在彩排或评测，等它跑完再重走。');
  saved(await control.restart(stored => restartedDraft(start, stored)));
  if (startsUsing(page, 'skills')) await skillStoreFor(services).clear(workspaceId);
  if (startsUsing(page, 'memory')) await memoryStoreFor(services).clear(workspaceId);
  if (board) {
    await board.restart();
    for (const setId of PRACTICE_SET_IDS) anniversaryRoutesFor(services, workspaceId).setAttended(setId, true);
  } else if (page.project) await projectStoreFor(services).restore(workspaceId, page.project.drafts[0]!);
}
