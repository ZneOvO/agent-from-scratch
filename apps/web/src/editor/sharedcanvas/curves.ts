import type { CanvasPoint } from './geometry';

/** 一条线由三次贝塞尔首尾相接而成：第一个点，之后每三个点一段（两个控制点，一个落点）。 */
export type Curve = CanvasPoint[];
export interface Box { x: number; y: number; width: number; height: number }

const RIGHT: CanvasPoint = { x: 1, y: 0 };
const lerp = (a: CanvasPoint, b: CanvasPoint, t: number): CanvasPoint => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
const gap = (a: CanvasPoint, b: CanvasPoint) => Math.hypot(b.x - a.x, b.y - a.y);
const along = (p: CanvasPoint, direction: CanvasPoint, length: number): CanvasPoint => ({ x: p.x + direction.x * length, y: p.y + direction.y * length });
const unit = (p: CanvasPoint): CanvasPoint => { const length = Math.hypot(p.x, p.y); return length ? { x: p.x / length, y: p.y / length } : RIGHT; };
const line = (a: CanvasPoint, b: CanvasPoint): CanvasPoint[] => [lerp(a, b, 1 / 3), lerp(a, b, 2 / 3), b];

export function curvePath(curve: Curve) {
  if (curve.length < 4) return '';
  let path = `M ${curve[0]!.x},${curve[0]!.y}`;
  for (let i = 1; i + 2 < curve.length; i += 3) path += ` C ${curve[i]!.x},${curve[i]!.y} ${curve[i + 1]!.x},${curve[i + 1]!.y} ${curve[i + 2]!.x},${curve[i + 2]!.y}`;
  return path;
}
/** 取样成一串密的点：避让、量长度、找最近点都用它，不必解方程。 */
export function flatten(curve: Curve): CanvasPoint[] {
  const points = curve.slice(0, 1);
  for (let i = 0; i + 3 < curve.length; i += 3) {
    const [a, b, c, d] = [curve[i]!, curve[i + 1]!, curve[i + 2]!, curve[i + 3]!];
    const straight = Math.abs((b.x - a.x) * (d.y - a.y) - (b.y - a.y) * (d.x - a.x)) < 0.01 && Math.abs((c.x - a.x) * (d.y - a.y) - (c.y - a.y) * (d.x - a.x)) < 0.01;
    const steps = straight ? 1 : Math.min(40, Math.max(6, Math.ceil((gap(a, b) + gap(b, c) + gap(c, d)) / 14)));
    for (let step = 1; step <= steps; step++) {
      const t = step / steps, u = 1 - t;
      points.push(step === steps ? d : { x: u * u * u * a.x + 3 * u * u * t * b.x + 3 * u * t * t * c.x + t * t * t * d.x, y: u * u * u * a.y + 3 * u * u * t * b.y + 3 * u * t * t * c.y + t * t * t * d.y });
    }
  }
  return points;
}
/** 线段有没有穿进框里。只擦到边不算。 */
export function segmentCrossesBox(a: CanvasPoint, b: CanvasPoint, box: Box) {
  let enter = 0, leave = 1;
  for (const [start, delta, low, high] of [[a.x, b.x - a.x, box.x + 0.01, box.x + box.width - 0.01], [a.y, b.y - a.y, box.y + 0.01, box.y + box.height - 0.01]] as const) {
    if (delta === 0) { if (start <= low || start >= high) return false; continue; }
    const first = (low - start) / delta, second = (high - start) / delta;
    enter = Math.max(enter, Math.min(first, second)); leave = Math.min(leave, Math.max(first, second));
    if (enter >= leave) return false;
  }
  return true;
}
export const clearOf = (points: readonly CanvasPoint[], boxes: readonly Box[]) => {
  for (let i = 1; i < points.length; i++) for (const box of boxes) if (segmentCrossesBox(points[i - 1]!, points[i]!, box)) return false;
  return true;
};

/** 像一根软线：两头都水平进出端口，中间自然弯过去。`reach` 调两头伸出多远。 */
export function cable(from: CanvasPoint, to: CanvasPoint, reach = 1): Curve {
  const dx = to.x - from.x, dy = Math.abs(to.y - from.y);
  // 往前接，伸出一半距离；往回接，要先绕出去再折返，伸得远一些但不无限远。
  const pull = reach * (dx > 0 ? Math.max(dx / 2, Math.min(dy * 0.42, 96)) : Math.min(170, 46 + Math.hypot(dx, dy) * 0.22));
  return [from, along(from, RIGHT, pull), along(to, RIGHT, -pull), to];
}
/** 顺滑地经过每个点。两头水平；中间每个点的方向取前后两段的平均，所以没有折角。 */
export function through(knots: readonly CanvasPoint[], tension = 1): Curve {
  const last = knots.length - 1;
  const chords = knots.slice(1).map((p, i) => unit({ x: p.x - knots[i]!.x, y: p.y - knots[i]!.y }));
  const directions = knots.map((_, i) => i === 0 || i === last ? RIGHT : unit({ x: chords[i - 1]!.x + chords[i]!.x, y: chords[i - 1]!.y + chords[i]!.y }));
  // 和圆弧一样长的控制柄：转得越急，柄越长；上限免得往回折时甩出去太远。
  const handle = (direction: CanvasPoint, chord: CanvasPoint, length: number) => tension * Math.min(length * 2 / (3 * Math.max(0.2, 1 + direction.x * chord.x + direction.y * chord.y)), length * 1.1, 130);
  const curve: Curve = [knots[0]!];
  for (let i = 0; i < last; i++) {
    const a = knots[i]!, b = knots[i + 1]!, length = gap(a, b);
    let leave = handle(directions[i]!, chords[i]!, length), arrive = handle(directions[i + 1]!, chords[i]!, length);
    // 出端口先拐下去、再继续往前的，不用甩出去绕一下；真要往回走的才绕。
    const step = Math.max(12, (b.x - a.x) * 1.2);
    if (i === 0 && last > 1 && chords[1]!.x > 0.2) leave = Math.min(leave, step);
    if (i === last - 1 && last > 1 && chords[last - 2]!.x > 0.2) arrive = Math.min(arrive, step);
    curve.push(along(a, directions[i]!, leave), along(b, directions[i + 1]!, -arrive), b);
  }
  return curve;
}
/** 沿着一条横平竖直的路走，每个角都尽量放大成圆弯。 */
export function rounded(points: readonly CanvasPoint[], radius: number): Curve {
  const curve: Curve = [points[0]!]; let at = points[0]!;
  for (let i = 1; i < points.length - 1; i++) {
    const p = points[i]!, prior = points[i - 1]!, next = points[i + 1]!;
    const before = Math.min(radius, gap(prior, p) / 2), after = Math.min(radius, gap(p, next) / 2);
    const enter = along(p, unit({ x: prior.x - p.x, y: prior.y - p.y }), before), leave = along(p, unit({ x: next.x - p.x, y: next.y - p.y }), after);
    if (gap(at, enter) > 0.01) curve.push(...line(at, enter));
    curve.push(lerp(enter, p, 0.6), lerp(leave, p, 0.6), leave); at = leave;
  }
  if (gap(at, points.at(-1)!) > 0.01 || curve.length === 1) curve.push(...line(at, points.at(-1)!));
  return curve;
}
/** 按长度均匀取样，两条形状不同的线就能一点对一点地过渡。 */
export function resample(points: readonly CanvasPoint[], count: number): CanvasPoint[] {
  const lengths = points.slice(1).map((p, i) => gap(points[i]!, p)), total = lengths.reduce((sum, value) => sum + value, 0);
  let index = 0, travelled = 0;
  return Array.from({ length: count }, (_, i) => {
    const wanted = total * i / (count - 1);
    while (index < lengths.length - 1 && travelled + lengths[index]! < wanted) travelled += lengths[index++]!;
    return lengths[index] ? lerp(points[index]!, points[index + 1]!, Math.min(1, (wanted - travelled) / lengths[index]!)) : points[index]!;
  });
}
export const polyline = (points: readonly CanvasPoint[]) => `M ${points.map(p => `${p.x},${p.y}`).join(' L ')}`;
export const joined = (...parts: Curve[]): Curve => parts.reduce((all, part) => all.length ? [...all, ...part.slice(1)] : part, []);
export const straight = (a: CanvasPoint, b: CanvasPoint): Curve => [a, ...line(a, b)];

const split = ([a, b, c, d]: CanvasPoint[], t: number): [Curve, Curve] => {
  const ab = lerp(a!, b!, t), bc = lerp(b!, c!, t), cd = lerp(c!, d!, t), abc = lerp(ab, bc, t), bcd = lerp(bc, cd, t), middle = lerp(abc, bcd, t);
  return [[a!, ab, abc, middle], [middle, bcd, cd, d!]];
};
/** 从一头剪掉一段长度，弯的形状不变。剪完什么都不剩就返回空。 */
function trimStart(curve: Curve, amount: number): Curve {
  let rest = curve;
  while (rest.length >= 4 && amount > 0) {
    const points = flatten(rest.slice(0, 4)), lengths = points.slice(1).map((p, i) => gap(points[i]!, p)), total = lengths.reduce((sum, value) => sum + value, 0);
    if (total <= amount) { amount -= total; rest = rest.slice(3); continue; }
    let travelled = 0, index = 0;
    while (travelled + lengths[index]! < amount) travelled += lengths[index++]!;
    return [...split(rest.slice(0, 4), (index + (amount - travelled) / lengths[index]!) / lengths.length)[1], ...rest.slice(4)];
  }
  return rest.length >= 4 ? rest : [];
}
export const trimCurve = (curve: Curve, start: number, end: number): Curve => trimStart(trimStart(curve, start).reverse(), end).reverse();
