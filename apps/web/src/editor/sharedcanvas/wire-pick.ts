// 点线时算哪一根：不看谁画在上面，看谁离鼠标近。
import type { CanvasPoint } from './geometry';
import type { NodeBounds, RoutedEdge } from './routing';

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
/** 一根线走到一半的地方。 */
export function wireMiddle(points: readonly CanvasPoint[]): CanvasPoint {
  let rest = points.slice(1).reduce((sum, p, i) => sum + Math.hypot(p.x - points[i]!.x, p.y - points[i]!.y), 0) / 2;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!, b = points[i]!, length = Math.hypot(b.x - a.x, b.y - a.y);
    if (length && rest <= length) return { x: a.x + (b.x - a.x) * rest / length, y: a.y + (b.y - a.y) * rest / length };
    rest -= length;
  }
  return points[0] ?? { x: 0, y: 0 };
}
/** 线旁边的那句话放哪（中心点）：线的下面、上面，再不行就让到两头的卡片下面、上面。挑第一个不压着卡片的。 */
export function wireLabelSpot(points: readonly CanvasPoint[], ends: readonly NodeBounds[], bounds: readonly NodeBounds[], size: { width: number; height: number }): CanvasPoint {
  const middle = wireMiddle(points), away = size.height / 2 + 14;
  const rows = [middle.y + away, middle.y - away, ...(ends.length ? [Math.max(...ends.map(b => b.y + b.height)) + away, Math.min(...ends.map(b => b.y)) - away] : [])];
  const free = (y: number) => bounds.every(b => middle.x + size.width / 2 <= b.x || middle.x - size.width / 2 >= b.x + b.width || y + size.height / 2 <= b.y || y - size.height / 2 >= b.y + b.height);
  return { x: middle.x, y: rows.find(free) ?? rows[0]! };
}
