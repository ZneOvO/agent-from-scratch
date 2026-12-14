import type { CanvasGraph, CanvasEditorState, TeachingComponent } from '@agent-learning/contracts';
import { canvasBounds } from './routing';
import type { NodeBounds, RoutingResult } from './routing';
import { nodeGeometry, projectNodes } from './geometry';
import type { CanvasPoint, GeometryMap } from './geometry';

const COLUMN_GAP = 54, ROW_GAP = 42;

/** A vertical gap is safe: sockets only protrude from the left and right. */
export function hasCrowdedPorts(bounds: NodeBounds[], projection: GeometryMap, target: number) {
  return bounds.some((a, i) => bounds.slice(i + 1).some(b => {
    if (a.y >= b.y + b.height || b.y >= a.y + a.height) return false;
    const [left, right] = a.x <= b.x ? [a, b] : [b, a];
    const gap = right.x - (left.x + left.width);
    if (gap < 0) return true;
    if (gap >= target) return false;
    const rows = (box: NodeBounds, side: 'input' | 'output') => projection.get(box.id)!.ports.filter(p => p.direction === side).map(p => box.y + p.y);
    const outputs = rows(left, 'output'), inputs = rows(right, 'input');
    const touches = (y: number, box: NodeBounds) => y + target / 2 > box.y && y - target / 2 < box.y + box.height;
    return outputs.some(y => inputs.some(t => Math.abs(y - t) < target)) ||
      (gap < target / 2 && (outputs.some(y => touches(y, right)) || inputs.some(y => touches(y, left))));
  }));
}
/** Clicking adds near the current view; existing entities never move as a side effect. */
export function availablePosition(graph: CanvasGraph, positions: CanvasEditorState['positions'], component: TeachingComponent, origin: CanvasPoint, projection = projectNodes(graph), size = nodeGeometry(component.ports, component.title), visibleWidth = Infinity): CanvasPoint {
  const bounds = canvasBounds(graph, positions, projection);
  const columns = Math.max(1, Math.min(5, Math.floor((visibleWidth + COLUMN_GAP) / (size.width + COLUMN_GAP))));
  for (let row = 0; row <= bounds.length; row++) for (let column = 0; column < columns; column++) {
    const point = { x: origin.x + column * (size.width + COLUMN_GAP), y: origin.y + row * (size.height + ROW_GAP) };
    if (bounds.every(r => point.x + size.width + 26 <= r.x || point.x >= r.x + r.width + 26 || point.y + size.height + 26 <= r.y || point.y >= r.y + r.height + 26)) return point;
  }
  return { x: origin.x, y: Math.max(origin.y, ...bounds.map(r => r.y + r.height)) + ROW_GAP };
}
/** Stable data-flow order. Feedback into a loop's update port belongs to the next iteration. */
function flowOrder(graph: CanvasGraph) {
  const outgoing = new Map(graph.nodes.map(n => [n.id, [] as string[]]));
  const incoming = new Map(graph.nodes.map(n => [n.id, 0]));
  for (const edge of graph.edges) {
    if (edge.kind !== 'data' || edge.to.port === 'update' || !outgoing.has(edge.from.nodeId) || !incoming.has(edge.to.nodeId)) continue;
    outgoing.get(edge.from.nodeId)!.push(edge.to.nodeId);
    incoming.set(edge.to.nodeId, incoming.get(edge.to.nodeId)! + 1);
  }
  const ready = graph.nodes.filter(n => !incoming.get(n.id)).map(n => n.id), seen = new Set<string>();
  while (seen.size < graph.nodes.length) {
    const id = ready.shift() ?? graph.nodes.find(n => !seen.has(n.id))!.id;
    if (seen.has(id)) continue;
    seen.add(id);
    for (const target of outgoing.get(id)!) {
      incoming.set(target, incoming.get(target)! - 1);
      if (!incoming.get(target)) ready.push(target);
    }
  }
  return [...seen];
}
/** Only explicit arrangement can move existing nodes. Each track uses its actual cards. */
export function arrangeCanvas(graph: CanvasGraph, positions: CanvasEditorState['positions'], projection = projectNodes(graph)): CanvasEditorState['positions'] {
  const ordered = flowOrder(graph);
  const columns = Math.min(5, Math.ceil(Math.sqrt(ordered.length * 1.25)));
  const bounds = new Map(canvasBounds(graph, positions, projection).map(b => [b.id, b]));
  const widths = Array<number>(columns).fill(0), heights: number[] = [];
  ordered.forEach((id, i) => {
    const box = bounds.get(id)!, column = i % columns, row = Math.floor(i / columns);
    widths[column] = Math.max(widths[column]!, box.width);
    heights[row] = Math.max(heights[row] ?? 0, box.height);
  });
  const offsets = (sizes: number[], gap: number) => { let next = 40; return sizes.map(size => { const start = next; next += size + gap; return start; }); };
  const xs = offsets(widths, COLUMN_GAP), ys = offsets(heights, ROW_GAP);
  return Object.fromEntries(ordered.map((id, i) => [id, { x: xs[i % columns]!, y: ys[Math.floor(i / columns)]! }]));
}

/** Center a local route and its endpoints without changing the player's zoom.
 * If all incident routes cannot fit, prefer the selected node to offscreen neighbors. */
export function neighborhoodView(id: string, graph: CanvasGraph, routes: RoutingResult, zoom: number, width: number, height: number) {
  const own = routes.bounds.find(b => b.id === id);
  if (!own) return;
  const points = (b: typeof own) => [{ x: b.x, y: b.y }, { x: b.x + b.width, y: b.y + b.height }];
  let region = points(own);
  const peers = graph.edges.filter(e => e.from.nodeId === id || e.to.nodeId === id).map(e => {
    const peer = routes.bounds.find(b => b.id === (e.from.nodeId === id ? e.to.nodeId : e.from.nodeId));
    return peer ? [...points(peer), ...(routes.edges.get(e.id)?.points ?? [])] : [];
  });
  const extent = (world: CanvasPoint[]) => {
    const xs = world.map(p => p.x), ys = world.map(p => p.y);
    return { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
  };
  for (const points of peers) {
    const union = [...region, ...points], box = extent(union);
    if ((box.right - box.left) * zoom <= width - 72 && (box.bottom - box.top) * zoom <= height - 28) region = union;
  }
  const box = extent(region);
  return { x: (width + 44 - (box.left + box.right) * zoom) / 2, y: (height - (box.top + box.bottom) * zoom) / 2, zoom };
}
