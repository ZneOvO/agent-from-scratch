// 第一关：员工现在该说哪句话。只看真实的状态。
import type { ReactionKey } from '../../story';
import type { GuideMood } from './guide';
import type { TroubleKind } from './trouble';

const TROUBLE: Record<Exclude<TroubleKind, 'credential'>, ReactionKey | null> = {
  balance: 'level-01/balance', busy: 'level-01/busy', address: 'level-01/address', network: 'level-01/network', other: 'level-01/failed', rejected: 'level-01/rejected',
  // 没核对成是页面自己的事，她不插嘴。
  unchecked: null,
};
export function levelOneReaction(now: GuideMood): ReactionKey | null {
  if (now.running) return 'level-01/start';
  if (now.trouble) return now.trouble === 'credential' ? now.again ? 'level-01/card-again' : 'level-01/card' : TROUBLE[now.trouble];
  if (now.fixed) return 'level-01/fixed';
  if (now.finished) return 'level-01/passed';
  if (now.task === 1) return 'level-01/arrived';
  if (now.task === 2) return now.passed ? 'level-01/done' : 'level-01/letter';
  return now.passed ? 'level-01/who' : 'level-01/second-letter';
}
