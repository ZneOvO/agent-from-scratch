// 第四关：员工现在该说哪句话。只看真实的状态。
import type { ReactionKey } from '../../story';
import type { GuideMood } from './guide';
import { phoneReaction } from './level-01-story';

const BY_TASK: readonly (readonly [waiting: ReactionKey, passed: ReactionKey])[] = [
  ['level-04/intro', 'level-04/intro-done'],
  ['level-04/return', 'level-04/returned'],
  ['level-04/judge', 'level-04/replied'],
  ['level-04/again', 'level-04/second-call'],
  ['level-04/cards', 'level-04/passed'],
];
export function levelFourReaction(now: GuideMood): ReactionKey | null {
  // 次数用完了：不是打不通，是圈数不够。
  if (!now.running && now.trouble === 'limit') return 'level-04/limit';
  const phone = phoneReaction(now, 'level-04/start', 'level-04/rejected');
  if (phone !== undefined) return phone;
  if (now.finished) return 'level-04/passed';
  const [waiting, passed] = BY_TASK[now.task - 1] ?? BY_TASK[0]!;
  // 导入不核对，步骤做完了就算。
  return now.passed || now.done ? passed : waiting;
}
