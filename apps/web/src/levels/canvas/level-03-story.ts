// 第三关：员工现在该说哪句话。只看真实的状态。
import type { ReactionKey } from '../../story';
import type { GuideMood } from './guide';
import { phoneReaction } from './level-01-story';

const BY_TASK: readonly (readonly [waiting: ReactionKey, passed: ReactionKey])[] = [
  ['level-03/intro', 'level-03/intro-done'],
  ['level-03/form', 'level-03/form-ready'],
  ['level-03/fill', 'level-03/requested'],
  ['level-03/errand', 'level-03/returned'],
  ['level-03/timetable', 'level-03/passed'],
];
export function levelThreeReaction(now: GuideMood): ReactionKey | null {
  const phone = phoneReaction(now, 'level-03/start', 'level-03/rejected');
  if (phone !== undefined) return phone;
  if (now.finished) return 'level-03/passed';
  const [waiting, passed] = BY_TASK[now.task - 1] ?? BY_TASK[0]!;
  // 导入不核对、给目录那个任务不运行，步骤做完了就算。
  return now.passed || now.done ? passed : waiting;
}
