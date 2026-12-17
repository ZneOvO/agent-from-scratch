// 哪一关都可能说的话。
import type { Reaction } from './lines';

export const commonReactions = {
  'staff/offline': { text: '线断了。接上就能找到我。', state: 'confused' },
} satisfies Record<string, Reaction>;
