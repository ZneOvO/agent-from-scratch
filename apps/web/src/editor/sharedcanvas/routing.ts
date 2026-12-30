import type { CanvasGraph, CanvasEditorState } from '@agent-learning/contracts';
import type { GeometryMap } from './geometry';
import { projectNodes, nodePortAnchor, PORT_SOCKET_RADIUS, WIRE_SOCKET_GAP_PX, ARROW_STROKE_WIDTH } from './geometry';
import type { CanvasPoint } from './geometry';
import { cable, clearOf, curvePath, flatten, joined, rounded, segmentCrossesBox, straight, through, trimCurve } from './curves';
import type { Curve } from './curves';

export interface NodeBounds { id: string; x: number; y: number; width: number; height: number }
/** `curve` is what is drawn; `points` is the same line sampled, for measuring, fitting and hit positions. */
export interface RoutedEdge { curve: Curve; points: CanvasPoint[]; path: string; degraded: boolean; reason?: string }
export interface RoutingResult { edges: Map<string, RoutedEdge>; bounds: NodeBounds[]; expansions: number }
/** CLEARANCE keeps the planned corridor off the cards; the drawn curve may lean a little closer, never past WIRE_CLEARANCE. */
const CLEARANCE = 14, STUB = 22, WIRE_CLEARANCE = 6;
/** The short level stretch beside each socket. */
export const WIRE_LEAD = 16;
/** 回线离两端卡片的距离。右端还要让开工具和“更新”之间的两条短线。 */
export const LOOP_TURN = { out: 36, into: 26 } as const;
const equal = (a: CanvasPoint, b: CanvasPoint) => a.x === b.x && a.y === b.y;
const distance = (a: CanvasPoint, b: CanvasPoint) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
export function canvasBounds(graph: CanvasGraph, positions: CanvasEditorState['positions'], projection = projectNodes(graph)): NodeBounds[] {
  return graph.nodes.map((node, i) => ({ id: node.id, ...(positions[node.id] ?? { x: 40 + i * 280, y: 40 }), ...projection.get(node.id)! }));
}
const inflate = (r: NodeBounds, by: number): NodeBounds => ({ id: r.id, x: r.x - by, y: r.y - by, width: r.width + by * 2, height: r.height + by * 2 });
const expanded = (r: NodeBounds) => inflate(r, CLEARANCE);
const inside = (p: CanvasPoint, r: NodeBounds) => p.x > r.x + 0.01 && p.x < r.x + r.width - 0.01 && p.y > r.y + 0.01 && p.y < r.y + r.height - 0.01;
export function simplifyPoints(points: CanvasPoint[]) {
  const result: CanvasPoint[] = [];
  for (const p of points) {
    if (result.length && equal(result.at(-1)!, p)) continue;
    while (result.length > 1) { const a = result.at(-2)!, b = result.at(-1)!; if ((a.x === b.x && b.x === p.x && (b.y - a.y) * (p.y - b.y) >= 0) || (a.y === b.y && b.y === p.y && (b.x - a.x) * (p.x - b.x) >= 0)) result.pop(); else break; }
    result.push(p);
  }
  return result;
}
type HeapEntry = { id: number; score: number };
class MinHeap {
  private items: HeapEntry[] = [];
  push(value: HeapEntry) { const a = this.items; a.push(value); let i = a.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (a[p]!.score <= value.score) break; a[i] = a[p]!; i = p; } a[i] = value; }
  pop() { const a = this.items, first = a[0], last = a.pop(); if (a.length && last) { let i = 0; while (i * 2 + 1 < a.length) { let c = i * 2 + 1; if (c + 1 < a.length && a[c + 1]!.score < a[c]!.score) c++; if (a[c]!.score >= last.score) break; a[i] = a[c]!; i = c; } a[i] = last; } return first; }
}
interface Budget { remaining: number; used: number }
/** Bounded compressed-grid A*. No unbounded recursive routing or semantic helper nodes. */
function search(start: CanvasPoint, end: CanvasPoint, boxes: NodeBounds[], budget: Budget): CanvasPoint[] | undefined {
  if (boxes.some(r => inside(start, r) || inside(end, r))) return;
  const xs = [...new Set([start.x, end.x, ...boxes.flatMap(r => [r.x, r.x + r.width])])].sort((a, b) => a - b);
  const ys = [...new Set([start.y, end.y, ...boxes.flatMap(r => [r.y, r.y + r.height])])].sort((a, b) => a - b);
  const width = xs.length, id = (x: number, y: number) => y * width + x;
  const from = id(xs.indexOf(start.x), ys.indexOf(start.y)), to = id(xs.indexOf(end.x), ys.indexOf(end.y));
  const point = (n: number) => ({ x: xs[n % width]!, y: ys[Math.floor(n / width)]! });
  const costs = new Map([[from, 0]]), previous = new Map<number, number>(), visited = new Set<number>(), heap = new MinHeap();
  heap.push({ id: from, score: distance(start, end) });
  let local = 0;
  for (let entry = heap.pop(); entry && local < 3500 && budget.remaining > 0; entry = heap.pop()) {
    const current = entry.id;
    if (visited.has(current)) continue;
    visited.add(current); local++; budget.remaining--; budget.used++;
    if (current === to) { const result = [point(to)]; let cursor = to; while (previous.has(cursor)) { cursor = previous.get(cursor)!; result.push(point(cursor)); } return simplifyPoints(result.reverse()); }
    const x = current % width, y = Math.floor(current / width), a = point(current);
    const adjacent = [x > 0 ? current - 1 : -1, x + 1 < width ? current + 1 : -1, y > 0 ? current - width : -1, y + 1 < ys.length ? current + width : -1];
    for (const next of adjacent) {
      if (next < 0 || visited.has(next)) continue;
      const b = point(next);
      if (boxes.some(r => segmentCrossesBox(a, b, r))) continue;
      const parent = previous.get(current), prev = parent === undefined ? undefined : point(parent);
      const turn = prev && (prev.x === a.x) !== (a.x === b.x) ? 12 : 0;
      const cost = costs.get(current)! + distance(a, b) + turn;
      if (cost >= (costs.get(next) ?? Infinity)) continue;
      costs.set(next, cost); previous.set(next, current); heap.push({ id: next, score: cost + distance(b, end) });
    }
  }
}
export function routeOverlapLength(path: CanvasPoint[], used: CanvasPoint[][]) {
  let cost = 0;
  for (let i = 1; i < path.length; i++) for (const prior of used) for (let j = 1; j < prior.length; j++) {
    const a = path[i - 1]!, b = path[i]!, c = prior[j - 1]!, d = prior[j]!;
    if (a.x === b.x && c.x === d.x && a.x === c.x) cost += Math.max(0, Math.min(Math.max(a.y,b.y), Math.max(c.y,d.y)) - Math.max(Math.min(a.y,b.y), Math.min(c.y,d.y)));
    if (a.y === b.y && c.y === d.y && a.y === c.y) cost += Math.max(0, Math.min(Math.max(a.x,b.x), Math.max(c.x,d.x)) - Math.max(Math.min(a.x,b.x), Math.min(c.x,d.x)));
  }
  return cost;
}
function routeSegment(start: CanvasPoint, end: CanvasPoint, boxes: NodeBounds[], lane: number, budget: Budget, used: CanvasPoint[][]): CanvasPoint[] | undefined {
  const candidates: CanvasPoint[][] = [];
  const mid = (start.x + end.x) / 2 + lane;
  candidates.push([start, { x: mid, y: start.y }, { x: mid, y: end.y }, end], [start, { x: end.x, y: start.y }, end], [start, { x: start.x, y: end.y }, end]);
  for (const ratio of [0.25, 0.5, 0.75]) { const x = start.x + (end.x - start.x) * ratio; candidates.push([start, { x, y: start.y }, { x, y: end.y }, end]); }
  const channels = [...new Set(boxes.flatMap(r => [r.y - lane, r.y + r.height + lane]))].sort((a,b) => Math.abs(a-start.y)+Math.abs(a-end.y)-Math.abs(b-start.y)-Math.abs(b-end.y)).slice(0, 32);
  for (const y of channels) candidates.push([start, { x: start.x, y }, { x: end.x, y }, end]);
  // The middle of an open gap between rows looks best: prefer it to hugging either card. Later wires sit a few pixels off it.
  const left = Math.min(start.x, end.x), right = Math.max(start.x, end.x), across = boxes.filter(r => r.x < right && r.x + r.width > left);
  const rows = across.flatMap(r => [r.y, r.y + r.height]).sort((a, b) => a - b), middles = new Set<number>();
  for (let i = 1; i < rows.length; i++) {
    const y = (rows[i - 1]! + rows[i]!) / 2, spare = (rows[i]! - rows[i - 1]!) / 2;
    if (spare < 3 || middles.size >= 16 || across.some(r => y > r.y && y < r.y + r.height)) continue;
    const shifted = y + Math.max(-spare, Math.min(spare, ((lane - 6) % 48) * (lane % 2 ? 1 : -1)));
    middles.add(shifted); candidates.push([start, { x: start.x, y: shifted }, { x: end.x, y: shifted }, end]);
  }
  const valid = candidates.map(simplifyPoints).filter(path => clearOf(path, boxes));
  const cost = (path: CanvasPoint[]) => path.slice(1).reduce((n,p,i)=>n+distance(path[i]!,p),0) + path.length*10 + routeOverlapLength(path,used)*4 - (path.length === 4 && middles.has(path[1]!.y) && path[1]!.y === path[2]!.y ? 24 : 0);
  if (valid.length) return valid.map(path=>({path,cost:cost(path)})).sort((a,b)=>a.cost-b.cost)[0]!.path;
  return search(start, end, boxes, budget);
}
/** Pull the planned corridor taut: keep only the corners a straight wire could not skip. */
function taut(points: CanvasPoint[], boxes: NodeBounds[]) {
  const result = [points[0]!];
  for (let i = 0; i < points.length - 1;) {
    let next = points.length - 1;
    while (next > i + 1 && !clearOf([points[i]!, points[next]!], boxes)) next--;
    result.push(points[next]!); i = next;
  }
  return result;
}
const pick = (candidates: Iterable<Curve>, boxes: NodeBounds[]) => { for (const curve of candidates) if (clearOf(flatten(curve), boxes)) return curve; return undefined; };
/** Every real edge produces one route, including stable visible degradation for overlaps.
 * A wire is a soft cable: straight across when nothing is in the way, otherwise bent around the cards along a planned corridor. */
export function routeCanvas(graph: CanvasGraph, editor: Pick<CanvasEditorState, 'positions' | 'edgeCurves'>, projection: GeometryMap = projectNodes(graph)): RoutingResult {
  const bounds = canvasBounds(graph, editor.positions, projection), boxes = bounds.map(expanded), walls = bounds.map(r => inflate(r, WIRE_CLEARANCE)), byId = new Map(bounds.map(r => [r.id, r]));
  const result = new Map<string, RoutedEdge>(), budget = { remaining: 32_000, used: 0 }, used: CanvasPoint[][] = [];
  const previous = new Map(graph.edges.filter(e => e.kind === 'control' && e.to.port === 'enter').map(e => [e.to.nodeId, e.from]));
  const singleLoop = graph.edges.filter(e => e.kind === 'control' && e.to.port === 'repeat').length === 1;
  const groups = new Map<string, number>(), outgoing = new Map<string, number>(), incoming = new Map<string, number>(); let backLane = 0;
  const route = (id: string, curve: Curve, reason?: string) => { result.set(id, { curve, points: flatten(curve), path: curvePath(curve), degraded: Boolean(reason), ...(reason ? { reason } : {}) }); };
  for (const edge of [...graph.edges].sort((a,b)=>a.id.localeCompare(b.id))) {
    const source = byId.get(edge.from.nodeId), target = byId.get(edge.to.nodeId);
    const from = source && nodePortAnchor(source, projection.get(source.id)!, edge.from.port, 'output');
    const to = target && nodePortAnchor(target, projection.get(target.id)!, edge.to.port, 'input');
    if (!from || !to) { route(edge.id, cable(from ?? source ?? {x:0,y:0}, to ?? target ?? {x:50,y:50}), '端口不可用，请检查组件接线'); continue; }
    const group = `${source!.id}:${target!.id}`, ordinal = groups.get(group) ?? 0; groups.set(group,ordinal+1);
    const back = to.x <= from.x, lane = 6 + ordinal * 7 + (back ? backLane++ % 6 * 8 : 0);
    const sourceLane = outgoing.get(source!.id) ?? 0, targetLane = incoming.get(target!.id) ?? 0;
    outgoing.set(source!.id,sourceLane+1); incoming.set(target!.id,targetLane+1);
    const room = (point: CanvasPoint, own: string, direction: 1 | -1) => Math.min(Infinity, ...bounds.filter(box => box.id !== own && point.y > box.y - CLEARANCE && point.y < box.y + box.height + CLEARANCE)
      .map(box => direction === 1 ? box.x - point.x : point.x - box.x - box.width).filter(gap => gap >= 0));
    const manual = (editor.edgeCurves[edge.id] ?? []).slice(0,8);
    // A short straight lead keeps the arrow level and the wire square to its socket.
    const ahead = room(from, source!.id, 1), behind = room(to, target!.id, -1);
    const leadOut = Math.min(WIRE_LEAD, ahead / 4), leadIn = Math.min(WIRE_LEAD, behind / 4), out = { x: from.x + leadOut, y: from.y }, into = { x: to.x - leadIn, y: to.y };
    // Cards almost touching leave a lead shorter than the usual clearance: keep their own walls behind it.
    const near = walls.map((wall, i) => wall.id === source!.id || wall.id === target!.id ? inflate(bounds[i]!, Math.max(0, Math.min(WIRE_CLEARANCE, leadOut - 0.5, leadIn - 0.5))) : wall);
    const leads = (curve: Curve) => joined(straight(from, out), curve, straight(into, to));
    // 工具和压缩从上沿返回，答复从下沿返回。手摆成上下两张的，走两卡之间的缝。
    // 手调过拐点或这些路径被挡住时，交给下方的通用寻路。
    if (back && !manual.length) {
      const branch = previous.get(edge.from.nodeId);
      const shortLoop = !singleLoop && branch?.nodeId === edge.to.nodeId;
      const repeat = edge.kind === 'control' && edge.to.port === 'repeat' && (singleLoop || shortLoop || branch?.port === 'true' || branch?.port === 'false');
      const bottom = source!.y + source!.height, gap = target!.y - bottom;
      if (repeat || source!.x === target!.x && gap >= 2 * CLEARANCE && gap <= 80 && ordinal < 2) {
        const control = edge.kind === 'control';
        const turnOut = !singleLoop && branch?.port === 'false' ? 24 : LOOP_TURN.out;
        const right = from.x + Math.min(repeat ? turnOut : control ? 30 : 20, ahead * 0.6);
        const turnIn = !singleLoop && branch?.port === 'true' ? 44 : LOOP_TURN.into;
        const left = to.x - Math.min(repeat ? turnIn : control ? 20 : 30, behind * 0.6);
        let across = bottom + gap * (control ? 0.64 : 0.36);
        if (repeat) {
          const span = bounds.filter(b => b.x <= right && b.x + b.width >= left);
          // 工具执行和答复处理都接回同一入口时，各自沿本分支的外侧返回。
          across = !singleLoop && branch?.port === 'false'
            ? Math.max(...span.map(b => b.y + b.height)) + 48
            : Math.min(...span.map(b => b.y)) - (shortLoop ? 40 : 64);
        }
        const corners = [out, { x: right, y: from.y }, { x: right, y: across }, { x: left, y: across }, { x: left, y: to.y }, into];
        const turn = pick([64, 28, 10].map(radius => rounded(corners, radius)), near);
        if (turn) { route(edge.id, leads(turn)); continue; }
      }
    }
    // 下路的回信从判断下面送出；如果还要经过答复处理，就连它一起绕过。
    if (!manual.length && !back && edge.kind === 'data' && edge.to.port === 'text') {
      const last = previous.get(edge.to.nodeId), via = last && previous.get(last.nodeId);
      const branch = last?.port === 'false' ? byId.get(last.nodeId) : via?.port === 'false' ? byId.get(via.nodeId) : undefined;
      if (branch && (from.y < branch.y || via?.port === 'false') && to.y > branch.y + branch.height && branch.x > from.x) {
        const x = from.x + Math.min(48, (branch.x - from.x) * 0.72), before = last && byId.get(last.nodeId);
        const y = Math.max(to.y, before && before !== branch ? before.y + before.height + 22 : to.y);
        const left = to.x - Math.min(24, behind * 0.35);
        const corners = [out, { x, y: from.y }, { x, y }, ...(y === to.y ? [] : [{ x: left, y }, { x: left, y: to.y }]), into];
        const under = pick([80, 36, 12].map(radius => rounded(corners, radius)), near);
        if (under) { route(edge.id, leads(under)); continue; }
      }
    }
    const simple = manual.length ? pick([1, 0.7, 0.4].map(tension => through([out, ...manual, into], tension)), near) : pick([1, 0.72, 1.4, 0.5, 0.3].map(reach => cable(out, into, reach)), near);
    if (simple) { route(edge.id, leads(simple)); continue; }

    // Something is in the way. Plan a corridor along the cards first, then lay the cable in it.
    // Separate fan-in/fan-out as well as same-node pairs. Cap lanes for hostile
    // maximum graphs; geometric degradation stays visible and computation bounded.
    // In a narrow gap between two cards the wires share the middle, a few pixels apart.
    const stub = (available: number, laneIndex: number) => available - CLEARANCE < STUB + 9 * 8 ? Math.max(0, Math.min(available - CLEARANCE, Math.max(CLEARANCE, available / 2 + (laneIndex % 5 - 2) * 5))) : STUB + laneIndex % 10 * 8;
    const start = { x: from.x + stub(ahead, sourceLane), y: from.y }, end = { x: to.x - stub(behind, targetLane), y: to.y };
    // A fixed fan-in ray can otherwise merge into a different port's wire.
    if (routeOverlapLength([from, start], used)) start.x = from.x + Math.min(CLEARANCE, start.x - from.x);
    if (routeOverlapLength([end, to], used)) end.x = to.x - Math.min(CLEARANCE, to.x - end.x);
    let points: CanvasPoint[] = [start], bends: CanvasPoint[] = [out], blocked = !clearOf([from,start], boxes.filter(r=>r.id!==source!.id)) || !clearOf([end,to],boxes.filter(r=>r.id!==target!.id));
    for (const goal of [...manual, end]) {
      // The bounded recent-path set covers the full reference and 30/60 gate.
      const path = routeSegment(points.at(-1)!, goal, boxes, lane, budget, used.slice(-80));
      if (!path) { blocked = true; break; }
      points.push(...path.slice(1));
      // The wire may skip corners, never a point the learner placed.
      bends.push(...taut([bends.at(-1)!, ...path, ...(goal === end ? [into] : [])], boxes).slice(1));
    }
    if (blocked) { route(edge.id, leads(manual.length ? through([out, ...manual, into]) : cable(out, into)), manual.length ? '手动拐点与组件冲突，请调整拐点或重置路线' : '组件重叠或路线受限，请移动组件；连线仍保留'); continue; }
    points = simplifyPoints(points); used.push([from, ...points, to]);
    const full = simplifyPoints([from, ...points, to]), others = [...walls.filter(r => r.id !== source!.id && r.id !== target!.id), source!, target!];
    bends = bends.filter((p, i) => !i || !equal(p, bends[i - 1]!));
    const soft = pick([1, 0.75, 0.5].map(tension => through(bends, tension)), near);
    route(edge.id, soft ? leads(soft) : pick([110, 80, 56, 36, 22, 12].map(radius => rounded(full, radius)), others) ?? rounded(full, 8));
  }
  return { edges: result, bounds, expansions: budget.used };
}
/** Insert a manual constraint in traversal order, not in screen left-to-right order. */
export function insertRoutePoint(manual: CanvasPoint[], path: CanvasPoint[], point: CanvasPoint): CanvasPoint[] {
  const progress = (p: CanvasPoint) => {
    let travelled = 0, best = Infinity, at = 0;
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1]!, dx = path[i]!.x - a.x, dy = path[i]!.y - a.y, length = Math.hypot(dx, dy);
      const t = length ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / length ** 2)) : 0, delta = Math.hypot(a.x + dx * t - p.x, a.y + dy * t - p.y);
      if (delta < best) { best = delta; at = travelled + length * t; }
      travelled += length;
    }
    return at;
  };
  const next=[...manual], index=next.findIndex(p=>progress(p)>progress(point)); next.splice(index<0?next.length:index,0,point); return next.slice(0,8);
}

/** Rendering only: logical route endpoints remain socket centers for snapping/reconnection.
 * The wire starts at the socket's edge and its arrow stops two screen pixels short of the next one. */
export function visibleCurve(curve: Curve, zoom: number, startSocket = true, endSocket = true) {
  const visible = trimCurve(curve, startSocket ? PORT_SOCKET_RADIUS : 0, endSocket ? PORT_SOCKET_RADIUS + ARROW_STROKE_WIDTH / 2 + WIRE_SOCKET_GAP_PX / Math.max(zoom, 0.2) : 0);
  return { curve: visible, path: curvePath(visible) };
}
