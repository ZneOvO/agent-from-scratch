// 第二关：员工现在该说哪句话。只看真实的状态。
import type { ReactionKey } from '../../story';
import type { GuideMood } from './guide';
import { phoneReaction } from './level-01-story';

const BY_TASK: readonly (readonly [waiting: ReactionKey, passed: ReactionKey])[] = [
  ['level-02/intro', 'level-02/intro-done'],
  ['level-02/badge', 'level-02/named'],
  ['level-02/forgot', 'level-02/remembered'],
  ['level-02/format', 'level-02/formatted'],
  ['level-02/new-guest', 'level-02/passed'],
];
export function levelTwoReaction(now: GuideMood): ReactionKey | null {
  const phone = phoneReaction(now, 'level-02/start', 'level-02/rejected');
  if (phone !== undefined) return phone;
  if (now.finished) return 'level-02/passed';
  const [waiting, passed] = BY_TASK[now.task - 1] ?? BY_TASK[0]!;
  // 导入不核对，做完了就算。
  return now.passed || now.task === 1 && now.done ? passed : waiting;
}
