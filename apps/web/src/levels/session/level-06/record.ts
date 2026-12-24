// 第六关照记录写的话：读的是哪一份、这一趟读到第几份满、在哪收的桌子。“第几份”都从记录里数，不写死。
import type { SessionArchive } from '@agent-learning/contracts';
import { piecesRead } from '../../../../../../packages/levels/src/context-management';
import { RAIN_NIGHT_PIECES } from '../../../../../../packages/levels/src/rain-night';
import type { RainNightPiece } from '../../../../../../packages/levels/src/rain-night';
import type { RunStep } from '../run-steps';

const BY_URL = new Map(RAIN_NIGHT_PIECES.map(piece => [piece.url, piece]));
/** 这个地址是十三份里的哪一份。不是就是 null。 */
export const pieceOf = (url: string): RainNightPiece | null => BY_URL.get(url) ?? null;
/** 台阶上写的“读了《值班日志（二）》”。 */
export const readLabel = (url: string): string | null => { const piece = pieceOf(url); return piece ? `《${piece.title}》` : null; };
/** 台阶下面的那一句话。没满、也没收过桌子的运行不说。 */
export function runSentence(archive: SessionArchive, steps: readonly RunStep[]): string | null {
  const indexes = (list: readonly RunStep[]) => list.flatMap(step => step.readUrls.flatMap(url => pieceOf(url)?.index ?? []));
  const over = steps.findIndex(step => step.kind === 'call' && step.over), tidied = steps.filter(step => step.kind === 'compaction').length;
  if (over >= 0) {
    const last = indexes(steps.slice(0, over + 1)).at(-1);
    if (last === undefined) return '桌子满了，这次运行停下。';
    return piecesRead(archive).filter(piece => piece.index === last).length > 1 ? `这个模型把十三份都摆下了，重读到第 ${last} 份，桌子满了。` : `这个模型读到第 ${last} 份，桌子满了。`;
  }
  if (!tidied) return null;
  // 刚读回来的那一份压缩时原样留着，记在压缩后面那一次调用上，所以多看一级。
  const before = indexes(steps.slice(0, steps.findIndex(step => step.kind === 'compaction') + 2)).at(-1), read = new Set(indexes(steps)).size;
  return `这次${before === undefined ? '一开头就' : `读到第 ${before} 份`}收了${tidied === 1 ? '一次' : ` ${tidied} 次`}桌子${read ? `，读完了 ${read} 份` : ''}。`;
}
