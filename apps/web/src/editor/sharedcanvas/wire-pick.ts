// 点线时算哪一根：不看谁画在上面，看谁离鼠标近。
import { clearOf, resample, segmentCrossesBox } from './curves';
import type { Box } from './curves';
import type { CanvasPoint } from './geometry';
import type { RoutedEdge } from './routing';

/** 离线多近算点到它（屏幕像素）；引导正叫学习者删的那根，远一点也算。 */
export const PICK_PX = 12, CUT_PICK_PX = 28;
const toSegment = (p: CanvasPoint, a: CanvasPoint, b: CanvasPoint) => {
  const dx = b.x - a.x, dy = b.y - a.y, t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(a.x + dx * t - p.x, a.y + dy * t - p.y);
};
export const distanceToWire = (point: CanvasPoint, wire: readonly CanvasPoint[]) => wire.slice(1).reduce((best, p, i) => Math.min(best, toSegment(point, wire[i]!, p)), Infinity);
/** 鼠标附近的线，近的在前。cut 是该删的那根，够得着就排第一。 */
export function wiresNear(routes: ReadonlyMap<string, Pick<RoutedEdge, 'points'>>, point: CanvasPoint, zoom: number, cut?: string | null): string[] {
  return [...routes].map(([id, route]) => ({ id, away: distanceToWire(point, route.points) * zoom }))
    .filter(({ id, away }) => away <= (id === cut ? CUT_PICK_PX : PICK_PX))
    .sort((a, b) => Number(b.id === cut) - Number(a.id === cut) || a.away - b.away).map(({ id }) => id);
}
/** “点这根，再按 Delete”的牌子在屏幕上占多大（像素），照两句话里长的那句算；离线至少留多宽。 */
const CUT_TAG = { width: 196, height: 30 }, CUT_GAP = 14;
/** 该删的那根线的牌子：at 是牌子正中间，on 是它指着线上的哪一点。 */
export interface CutTag { readonly at: CanvasPoint; readonly on: CanvasPoint }
/**
 * 牌子放在线旁边，不压着线：线看得见，也点得到。从线的中间往上下左右找，挑最近的；能不盖住卡片、别的线就不盖，尽量放在看得见的地方（seen）。
 * scale 是牌子比画布大几倍（tagScale）。
 */
export function placeCutTag(wire: readonly CanvasPoint[], cards: readonly Box[], others: readonly (readonly CanvasPoint[])[], scale: number, seen?: Box): CutTag {
  const width = CUT_TAG.width * scale, height = CUT_TAG.height * scale, gap = CUT_GAP * scale;
  const box = ({ x, y }: CanvasPoint, room = 0): Box => ({ x: x - width / 2 - room, y: y - height / 2 - room, width: width + 2 * room, height: height + 2 * room });
  // 卡片四周再让开一点，牌子不贴着卡边。
  const near = cards.map(b => ({ x: b.x - 6 * scale, y: b.y - 6 * scale, width: b.width + 12 * scale, height: b.height + 12 * scale })), covered = (a: Box) => near.reduce((sum, b) => sum + Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y)), 0);
  const outside = (a: Box) => seen !== undefined && (a.x < seen.x || a.y < seen.y || a.x + a.width > seen.x + seen.width || a.y + a.height > seen.y + seen.height);
  let best: { tag: CutTag; cost: number } | undefined;
  for (const [index, on] of (wire.length > 1 ? resample(wire, 21) : wire).entries()) for (const [dx, dy, bias] of [[0, 1, 0], [0, -1, 2], [1, 0, 12], [-1, 0, 12]] as const) for (let away = 0; away <= 240; away += 8) {
    const reach = (dx ? width : height) / 2 + gap + away * scale, at = { x: on.x + dx * reach, y: on.y + dy * reach }, own = box(at);
    if (!clearOf(wire, [box(at, gap - 2 * scale)])) continue;
    const cost = away + bias + Math.abs(index - 10) * 6 + covered(own) / (height * scale) * 1.5 + (cards.some(card => segmentCrossesBox(on, at, card)) ? 200 : 0) + others.filter(line => !clearOf(line, [own])).length * 20 + (outside(own) ? 10_000 : 0);
    if (!best || cost < best.cost) best = { tag: { at, on }, cost };
  }
  return best?.tag ?? { at: wireMiddle(wire), on: wireMiddle(wire) };
}
/** 一根线走到一半的地方。加拐点的把手放在这里。 */
export function wireMiddle(points: readonly CanvasPoint[]): CanvasPoint {
  let rest = points.slice(1).reduce((sum, p, i) => sum + Math.hypot(p.x - points[i]!.x, p.y - points[i]!.y), 0) / 2;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!, b = points[i]!, length = Math.hypot(b.x - a.x, b.y - a.y);
    if (length && rest <= length) return { x: a.x + (b.x - a.x) * rest / length, y: a.y + (b.y - a.y) * rest / length };
    rest -= length;
  }
  return points[0] ?? { x: 0, y: 0 };
}
