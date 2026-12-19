// 第十一关：员工该说哪句话（细案第十一节）。按任务说开始、收尾那句；交付通过说毕业那句。只读状态，不改任何东西。
import type { ReactionKey } from '../../../story';
import type { SessionProgress } from '../page';

/** 每个任务开始、收尾说的话。任务从 1 数，导入也算；任务 4 的收尾是毕业那句。 */
const START: readonly ReactionKey[] = ['level-11/intro-start', 'level-11/carry-start', 'level-11/unattended-start', 'level-11/stations-start', 'level-11/delivery-start'];
const DONE: readonly ReactionKey[] = ['level-11/intro-done', 'level-11/carry-done', 'level-11/unattended-done', 'level-11/stations-done', 'level-11/graduated'];

export function reaction(progress: SessionProgress): ReactionKey | null {
  const { guide, round } = progress;
  const index = Math.min(Math.max(guide ? guide.task - 1 : round, 0), START.length - 1);
  if (guide?.complete) return DONE[index]!;
  return START[index]!;
}
