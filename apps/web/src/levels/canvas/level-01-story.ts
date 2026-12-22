// 第一关：员工现在该说哪句话。只看真实的状态。打不通电话时说的话，第二关起也用这一份。
import type { ReactionKey } from '../../story';
import type { GuideMood } from './guide';
import type { TroubleKind } from './trouble';

const TROUBLE: Record<Exclude<TroubleKind, 'credential'>, ReactionKey | null> = {
  balance: 'level-01/balance', busy: 'level-01/busy', address: 'level-01/address', network: 'level-01/network', other: 'level-01/failed', rejected: 'level-01/rejected', limit: 'level-01/failed',
  // 没核对成是页面自己的事，她不插嘴。
  unchecked: null,
};
/** 正在运行、打不通、刚换好卡的时候说什么。都不是就返回 undefined，由各关自己接着说。 */
export function phoneReaction(now: GuideMood, start: ReactionKey, rejected: ReactionKey): ReactionKey | null | undefined {
  if (now.running) return start;
  if (now.trouble) return now.trouble === 'credential' ? now.again ? 'level-01/card-again' : 'level-01/card' : now.trouble === 'rejected' ? rejected : TROUBLE[now.trouble];
  if (now.fixed) return 'level-01/fixed';
  return undefined;
}
export function levelOneReaction(now: GuideMood): ReactionKey | null {
  // 打招呼没打通的时候，还没有人来应聘。
  if (now.task === 1 && now.trouble) return null;
  const phone = phoneReaction(now, 'level-01/start', 'level-01/rejected');
  if (phone !== undefined) return phone;
  if (now.finished) return 'level-01/passed';
  if (now.task === 1) return 'level-01/arrived';
  if (now.task === 2) return now.passed ? 'level-01/done' : 'level-01/letter';
  return now.passed ? 'level-01/who' : 'level-01/second-letter';
}
