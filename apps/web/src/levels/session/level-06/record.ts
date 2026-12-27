// 第六关照记录写的话：读的是哪一份、这一趟读到第几份满、在哪压缩的。“第几份”都从记录里数，不写死。
import type { SessionArchive } from '@agent-learning/contracts';
import { piecesRead } from '../../../../../../packages/levels/src/context-management';
import { RAIN_NIGHT_PIECES } from '../../../../../../packages/levels/src/rain-night';
import type { RainNightPiece } from '../../../../../../packages/levels/src/rain-night';
import { formatTokens } from '../../../context/context-usage';
import type { RunStep } from '../run-steps';

const BY_URL = new Map(RAIN_NIGHT_PIECES.map(piece => [piece.url, piece]));
/** 这个地址是十三份里的哪一份。不是就是 null。 */
export const pieceOf = (url: string): RainNightPiece | null => BY_URL.get(url) ?? null;
/** 台阶上写的“读了《值班日志（二）》”。 */
export const readLabel = (url: string): string | null => { const piece = pieceOf(url); return piece ? `《${piece.title}》` : null; };
/** 这几级台阶上读过的，第几份。 */
export const pieceIndexes = (steps: readonly RunStep[]): number[] => steps.flatMap(step => step.readUrls.flatMap(url => pieceOf(url)?.index ?? []));
/**
 * 第一次压缩的时候读到第几份了。还没读过、没压缩过是 undefined。引导和右边那句都照它说。
 * 刚读回来的那一份压缩时原样留着，记在压缩后面那一次调用上，所以多看一级。
 */
export const compactedAt = (steps: readonly RunStep[]): number | undefined => { const first = steps.findIndex(step => step.kind === 'compaction'); return first < 0 ? undefined : pieceIndexes(steps.slice(0, first + 2)).at(-1); };
/** 台阶下面的那一句话。没满、也没压缩过的运行不说。 */
export function runSentence(archive: SessionArchive, steps: readonly RunStep[]): string | null {
  const over = steps.findIndex(step => step.kind === 'call' && step.over), tidied = steps.filter(step => step.kind === 'compaction').length;
  if (over >= 0) {
    const last = pieceIndexes(steps.slice(0, over + 1)).at(-1);
    if (last === undefined) return '放不下了，这次运行停下。';
    return piecesRead(archive).filter(piece => piece.index === last).length > 1 ? `这个模型把十三份都放下了，重读到第 ${last} 份，放不下了。` : `这个模型读到第 ${last} 份，放不下了。`;
  }
  if (!tidied) return null;
  const before = compactedAt(steps), read = new Set(pieceIndexes(steps)).size;
  return `这次${before === undefined ? '一开头就' : `读到第 ${before} 份`}压缩了${tidied === 1 ? '一次' : ` ${tidied} 次`}${read ? `，读完了 ${read} 份` : ''}。${whyMore(steps)}`;
}
/**
 * 压缩前那个数，为什么比前一次递给她的还多，常常比窗口都大：检查看的是上一次用了多少，那以后又读回来一份，还没递给她，压缩时一起算。
 * 一开头就压缩的，前面没有哪一次可说，不写。
 */
function whyMore(steps: readonly RunStep[]): string {
  const at = steps.findIndex(step => step.kind === 'compaction'), tidy = steps[at], last = steps[at - 1];
  return tidy?.kind === 'compaction' && last?.kind === 'call' && tidy.before > last.tokens ? `第 ${last.number} 次过了阈值，所以先压缩。压缩前约 ${formatTokens(tidy.before)}，连刚读回来、还没递给她的那一份也算在里面。` : '';
}
