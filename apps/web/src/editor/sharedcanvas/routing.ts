import type { CanvasGraph, CanvasEditorState } from '@agent-learning/contracts';
import type { GeometryMap } from './geometry';
import { projectNodes, nodePortAnchor, PORT_SOCKET_RADIUS, WIRE_SOCKET_GAP_PX, ARROW_STROKE_WIDTH } from './geometry';
import type { CanvasPoint } from './geometry';

export interface NodeBounds { id: string; x: number; y: number; width: number; height: number }
export interface RoutedEdge { points: CanvasPoint[]; path: string; degraded: boolean; reason?: string }
export interface RoutingResult { edges: Map<string, RoutedEdge>; bounds: NodeBounds[]; expansions: number }
const CLEARANCE = 14, STUB = 22;
const equal = (a: CanvasPoint, b: CanvasPoint) => a.x === b.x && a.y === b.y;
const distance = (a: CanvasPoint, b: CanvasPoint) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
export function canvasBounds(graph: CanvasGraph, positions: CanvasEditorState['positions'], projection = projectNodes(graph)): NodeBounds[] {
  return graph.nodes.map((node, i) => ({ id: node.id, ...(positions[node.id] ?? { x: 40 + i * 280, y: 40 }), ...projection.get(node.id)! }));
}
const expanded = (r: NodeBounds): NodeBounds => ({ id: r.id, x: r.x - CLEARANCE, y: r.y - CLEARANCE, width: r.width + CLEARANCE * 2, height: r.height + CLEARANCE * 2 });
const inside = (p: CanvasPoint, r: NodeBounds) => p.x > r.x + 0.01 && p.x < r.x + r.width - 0.01 && p.y > r.y + 0.01 && p.y < r.y + r.height - 0.01;
export function segmentCrossesBox(a: CanvasPoint, b: CanvasPoint, r: NodeBounds) {
  if (a.x === b.x) return a.x > r.x + 0.01 && a.x < r.x + r.width - 0.01 && Math.max(a.y, b.y) > r.y + 0.01 && Math.min(a.y, b.y) < r.y + r.height - 0.01;
  if (a.y === b.y) return a.y > r.y + 0.01 && a.y < r.y + r.height - 0.01 && Math.max(a.x, b.x) > r.x + 0.01 && Math.min(a.x, b.x) < r.x + r.width - 0.01;
  return true; // Routes are rectilinear; an accidental diagonal is never counted safe.
}
const safe = (points: CanvasPoint[], boxes: NodeBounds[]) => points.slice(1).every((p, i) => !boxes.some(r => segmentCrossesBox(points[i]!, p, r)));
export function simplifyPoints(points: CanvasPoint[]) {
  const result: CanvasPoint[] = [];
  for (const p of points) {
    if (result.length && equal(result.at(-1)!, p)) continue;
    while (result.length > 1) { const a = result.at(-2)!, b = result.at(-1)!; if ((a.x === b.x && b.x === p.x && (b.y - a.y) * (p.y - b.y) >= 0) || (a.y === b.y && b.y === p.y && (b.x - a.x) * (p.x - b.x) >= 0)) result.pop(); else break; }
    result.push(p);
  }
  return result;
}
export function roundedPath(points: CanvasPoint[], radius = 8) {
  if (!points.length) return '';
  let path = `M ${points[0]!.x},${points[0]!.y}`;
  for (let i = 1; i < points.length; i++) {
    const p = points[i]!, next = points[i + 1], prior = points[i - 1]!;
    if (!next) { path += ` L ${p.x},${p.y}`; continue; }
    const before = Math.min(radius, distance(prior, p) / 2), after = Math.min(radius, distance(p, next) / 2);
    const enter = { x: p.x + Math.sign(prior.x - p.x) * before, y: p.y + Math.sign(prior.y - p.y) * before };
    const leave = { x: p.x + Math.sign(next.x - p.x) * after, y: p.y + Math.sign(next.y - p.y) * after };
    path += ` L ${enter.x},${enter.y} Q ${p.x},${p.y} ${leave.x},${leave.y}`;
  }
  return path;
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
function routeSegment(start: CanvasPoint, end: CanvasPoint, boxes: NodeBounds[], lane: number, budget: Budget, used: CanvasPoint[][], outerY?: number): CanvasPoint[] | undefined {
  const candidates: CanvasPoint[][] = [];
  if (outerY !== undefined) candidates.push([start, { x: start.x, y: outerY }, { x: end.x, y: outerY }, end]);
  else {
    const mid = (start.x + end.x) / 2 + lane;
    candidates.push([start, { x: mid, y: start.y }, { x: mid, y: end.y }, end], [start, { x: end.x, y: start.y }, end], [start, { x: start.x, y: end.y }, end]);
    for (const ratio of [0.25, 0.5, 0.75]) { const x = start.x + (end.x - start.x) * ratio; candidates.push([start, { x, y: start.y }, { x, y: end.y }, end]); }
    const channels = [...new Set(boxes.flatMap(r => [r.y - lane, r.y + r.height + lane]))].sort((a,b) => Math.abs(a-start.y)+Math.abs(a-end.y)-Math.abs(b-start.y)-Math.abs(b-end.y)).slice(0, 32);
    for (const y of channels) candidates.push([start, { x: start.x, y }, { x: end.x, y }, end]);
  }
  const valid = candidates.map(simplifyPoints).filter(path => safe(path, boxes));
  const cost = (path: CanvasPoint[]) => path.slice(1).reduce((n,p,i)=>n+distance(path[i]!,p),0) + path.length*10 + routeOverlapLength(path,used)*4;
  if (valid.length) return valid.map(path=>({path,cost:cost(path)})).sort((a,b)=>a.cost-b.cost)[0]!.path;
  if (outerY !== undefined) {
    const waypoint = { x: (start.x + end.x) / 2, y: outerY };
    const first = search(start, waypoint, boxes, budget), second = first && search(waypoint, end, boxes, budget);
    return first && second ? simplifyPoints([...first, ...second]) : undefined;
  }
  return search(start, end, boxes, budget);
}
/** Every real edge produces one route, including stable visible degradation for overlaps. */
export function routeCanvas(graph: CanvasGraph, editor: Pick<CanvasEditorState, 'positions' | 'edgeCurves'>, projection: GeometryMap = projectNodes(graph)): RoutingResult {
  const bounds = canvasBounds(graph, editor.positions, projection), boxes = bounds.map(expanded), byId = new Map(bounds.map(r => [r.id, r]));
  const result = new Map<string, RoutedEdge>(), budget = { remaining: 32_000, used: 0 }, used: CanvasPoint[][] = [];
  const top = Math.min(0, ...boxes.map(r => r.y)), bottom = Math.max(0, ...boxes.map(r => r.y + r.height));
  const groups = new Map<string, number>(), outgoing = new Map<string, number>(), incoming = new Map<string, number>(); let backLane = 0;
  for (const edge of [...graph.edges].sort((a,b)=>a.id.localeCompare(b.id))) {
    const source = byId.get(edge.from.nodeId), target = byId.get(edge.to.nodeId);
    const from = source && nodePortAnchor(source, projection.get(source.id)!, edge.from.port, 'output');
    const to = target && nodePortAnchor(target, projection.get(target.id)!, edge.to.port, 'input');
    if (!from || !to) { const points = [from ?? source ?? {x:0,y:0}, to ?? target ?? {x:50,y:50}]; result.set(edge.id,{ points, path:roundedPath(points), degraded:true, reason:'端口不可用，请检查组件接线' }); continue; }
    const group = `${source!.id}:${target!.id}`, ordinal = groups.get(group) ?? 0; groups.set(group,ordinal+1);
    const lane = 6 + ordinal * 7;
    const sourceLane = outgoing.get(source!.id) ?? 0, targetLane = incoming.get(target!.id) ?? 0;
    outgoing.set(source!.id,sourceLane+1); incoming.set(target!.id,targetLane+1);
    // Separate fan-in/fan-out as well as same-node pairs. Cap lanes for hostile
    // maximum graphs; geometric degradation stays visible and computation bounded.
    // Wider readable cards can leave a narrow but usable historical corridor.
    // Bound fan-out stubs by the nearest obstacle instead of crossing a neighbor
    // before the router gets a chance to use that corridor. Positions stay intact.
    const stub = (point: CanvasPoint, own: string, direction: 1 | -1, laneIndex: number) => {
      const room = boxes.filter(box => box.id !== own && point.y > box.y && point.y < box.y + box.height)
        .map(box => direction === 1 ? box.x - point.x : point.x - box.x - box.width).filter(gap => gap >= 0);
      const available = Math.min(Infinity, ...room);
      if (available < STUB + 9 * 8) {
        // Leave the corridor itself to routeSegment's independent lane search.
        // Long fixed rays can falsely merge an opposite port at the same y.
        return Math.min(CLEARANCE, available);
      }
      return STUB + laneIndex % 10 * 8;
    };
    const start = { x: from.x + stub(from, source!.id, 1, sourceLane), y: from.y }, end = { x: to.x - stub(to, target!.id, -1, targetLane), y: to.y };
    // A fixed fan-in ray can otherwise merge into a different port's wire.
    if (routeOverlapLength([from, start], used)) start.x = from.x + Math.min(CLEARANCE, start.x - from.x);
    if (routeOverlapLength([end, to], used)) end.x = to.x - Math.min(CLEARANCE, to.x - end.x);
    const manual = (editor.edgeCurves[edge.id] ?? []).slice(0,8);
    const back = !manual.length && to.x <= from.x;
    const margin = 26 + (back ? ++backLane * 10 : 0);
    const nearerTop = start.y + end.y - 2 * top < 2 * bottom - start.y - end.y;
    const outerY = back ? (nearerTop ? top - margin : bottom + margin) : undefined;
    let points: CanvasPoint[] = [from, start], degraded = !safe([from,start], boxes.filter(r=>r.id!==source!.id)) || !safe([end,to],boxes.filter(r=>r.id!==target!.id));
    const goals = [...manual, end]; let cursor = start;
    for (const goal of goals) {
      // The bounded recent-path set covers the full reference and 30/60 gate.
      let path = routeSegment(cursor, goal, boxes, lane, budget, used.slice(-80), outerY);
      if (!path) { degraded = true; path = [cursor,{x:cursor.x,y:goal.y},goal]; }
      points.push(...path.slice(1)); cursor = goal;
    }
    points.push(to); points=simplifyPoints(points); used.push(points);
    result.set(edge.id,{ points, path:roundedPath(points), degraded, ...(degraded?{reason:manual.length?'手动拐点与组件冲突，请调整拐点或重置路线':'组件重叠或路线受限，请移动组件；连线仍保留'}:{}) });
  }
  return { edges: result, bounds, expansions: budget.used };
}
/** Insert a manual constraint in traversal order, not in screen left-to-right order. */
export function insertRoutePoint(manual: CanvasPoint[], path: CanvasPoint[], point: CanvasPoint): CanvasPoint[] {
  const progress = (p: CanvasPoint) => { let travelled=0, best=Infinity, at=0; for(let i=1;i<path.length;i++){const a=path[i-1]!,b=path[i]!,length=distance(a,b); const projected={x:Math.max(Math.min(a.x,b.x),Math.min(Math.max(a.x,b.x),p.x)),y:Math.max(Math.min(a.y,b.y),Math.min(Math.max(a.y,b.y),p.y))}; const delta=distance(p,projected); if(delta<best){best=delta;at=travelled+distance(a,projected);} travelled+=length;} return at; };
  const next=[...manual], index=next.findIndex(p=>progress(p)>progress(point)); next.splice(index<0?next.length:index,0,point); return next.slice(0,8);
}

/** Rendering only: logical route endpoints remain socket centers for snapping/reconnection.
 * Trim along the polyline, including short/degraded segments, without rewriting manual constraints. */
export function visibleRoute(points: readonly CanvasPoint[], zoom: number, startSocket = true, endSocket = true) {
  const trim = (path: CanvasPoint[], amount: number): CanvasPoint[] => {
    while (path.length > 1 && amount > 0) {
      const a = path[0]!, b = path[1]!, length = Math.hypot(b.x - a.x, b.y - a.y);
      if (length <= amount) { amount -= length; path.shift(); }
      else { path[0] = { x: a.x + (b.x - a.x) * amount / length, y: a.y + (b.y - a.y) * amount / length }; break; }
    }
    return path;
  };
  let visible = points.map(p => ({ ...p }));
  if (startSocket) visible = trim(visible, PORT_SOCKET_RADIUS);
  if (endSocket) visible = trim(visible.reverse(), PORT_SOCKET_RADIUS + ARROW_STROKE_WIDTH / 2 + WIRE_SOCKET_GAP_PX / Math.max(zoom, 0.2)).reverse();
  return { points: visible, path: visible.length > 1 ? roundedPath(visible, 18) : '' };
}
