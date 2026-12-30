// 作品卡上的接线图：和接线页收好模块以后外面那一层一样，四个模块各是一张卡，线接在它们的边上。
// 标准方案沿模型主轴排布图标和名字。自定义接法沿用接线页的整理顺序，优先走行列间的空隙。
import { overviewLayout } from './card-overview';
import { CANVAS_VERSION } from '@agent-learning/contracts';
import type { CanvasEdge, CanvasGraph, DraftSolution } from '@agent-learning/contracts';
import { findModules, MODULES, moduleCardId } from '../../../../../../packages/levels/src/modules';
import { foldSession } from '../../../editor/session-canvas/fold';
import { clearOf, curvePath, flatten, rounded } from '../../../editor/sharedcanvas/curves';
import type { Box } from '../../../editor/sharedcanvas/curves';
import { projectNodes } from '../../../editor/sharedcanvas/geometry';
import type { CanvasPoint } from '../../../editor/sharedcanvas/geometry';
import { settleColumn } from '../../../editor/sharedcanvas/module-layout';
import { arrangeCanvas } from '../../../editor/sharedcanvas/layout';
import { moduleScene } from '../../../editor/sharedcanvas/module-display';
import { componentTitle } from '../../../editor/sharedcanvas/visual-model';

/** 图上的一张卡。模块卡另外写颜色和里面有几样。 */
export interface DiagramCard { id: string; kind: string; name: string; module: { color: string; count: number } | null }
export interface CardDiagram { nodes: DiagramCard[]; edges: CanvasEdge[] }

/** 照方案读出外面那一层。只带名字、种类和线的两头，不带卡里的设置。 */
export function cardDiagram(solution: DraftSolution): CardDiagram {
  if (!solution.agents[0]) return { nodes: [], edges: [] };
  const graph = foldSession(solution), groups = findModules(graph).map(({ module, nodeIds }) => ({ id: moduleCardId(module), module, name: MODULES[module].name, nodeIds: [...nodeIds], collapsed: true }));
  const scene = moduleScene(graph, { positions: {}, groups }, projectNodes(graph), { inside: null, level: Infinity, round: 0, zoom: 1 }), cards = new Map(scene.cards.map(card => [card.id, card]));
  return {
    nodes: scene.graph.nodes.map(({ id, kind }) => { const card = cards.get(id); return { id, kind, name: card?.name ?? componentTitle(kind), module: card ? { color: MODULES[card.module].color, count: card.nodeIds.length } : null }; }),
    edges: scene.graph.edges.map(({ id, kind, from, to }) => ({ id, kind, from: { ...from }, to: { ...to } })),
  };
}

// ---- 卡片 ----

/** 字多大、一行多高、四边留多少；一列和一列之间、一行和一行之间留多宽走线。图框放不下就整张缩小。 */
const FONT = 13, LINE = 17, PAD = 8, COLUMN = 15, ROW = 20;
/** 一行最多几个字：再长就换行，名字不截断。 */
const WRAP = 5.5;
const wide = (text: string) => [...text].reduce((sum, char) => sum + (char.codePointAt(0)! > 255 ? 1 : 0.62), 0);
const WORDS = new Intl.Segmenter('zh', { granularity: 'word' });
/** 长的名字分成几行，每行差不多长。词不拆开：“是否有”“工具请求”。 */
export function nameLines(name: string): string[] {
  const parts = [...WORDS.segment(name)].map(part => part.segment), rows = Math.max(1, Math.ceil(wide(name) / WRAP));
  // 一行从最短的试起，放得进这几行为止。
  for (let most = wide(name) / rows; ; most += 0.5) {
    const lines = [''];
    for (const part of parts) { const last = lines.at(-1)!; if (last && wide((last + part).trim()) > most) lines.push(part); else lines[lines.length - 1] = last + part; }
    if (lines.length <= rows) return lines.map(line => line.trim()).filter(Boolean);
  }
}
export interface DiagramBox extends Box { id: string; kind: string; compact?: boolean; lines: string[]; note: string | null; color: string | null }

function compactBox(node: DiagramCard): Omit<DiagramBox, 'x' | 'y'> {
  const lines = nameLines(node.name), note = node.module && `${node.module.count} 样`;
  return { id: node.id, kind: node.kind, lines, note, color: node.module?.color ?? null,
    compact: true, width: Math.max(80, Math.ceil(Math.max(1, ...lines.map(wide)) * FONT) + 38), height: (lines.length + (note ? 1 : 0)) * LINE + 12 };
}

/** 谁在哪一列、上下怎么排，照接线页的“整理”；列和列、行和行之间留多宽，这里自己定，刚好填满 ratio 那么扁的图框。一根线都没接的，在底下横着排。 */
function place({ nodes, edges }: CardDiagram, ratio: number): DiagramBox[] {
  const cards = nodes.map(compactBox);
  const wired = new Set(edges.flatMap(edge => [edge.from.nodeId, edge.to.nodeId])), main = cards.filter(card => wired.has(card.id));
  const graph: CanvasGraph = { version: CANVAS_VERSION, entryNodeId: null, bindings: [], edges, nodes: nodes.filter(node => wired.has(node.id)).map(({ id, kind }) => ({ id, kind, version: CANVAS_VERSION, config: {} })) };
  const geometry = projectNodes(graph), at = arrangeCanvas(graph, {}, geometry);
  const center = (card: (typeof cards)[number]) => at[card.id]!.y + geometry.get(card.id)!.height / 2;
  const columns = [...new Set(main.map(card => at[card.id]!.x))].sort((a, b) => a - b).map(x => main.filter(card => at[card.id]!.x === x).sort((a, b) => at[a.id]!.y - at[b.id]!.y));
  const widths = columns.map(column => Math.max(...column.map(card => card.width))), total = widths.reduce((sum, width) => sum + width + COLUMN, -COLUMN);
  const loose = looseRows(cards.filter(card => !wired.has(card.id)), Math.max(total, 480));
  if (!columns.length) return loose.boxes;
  // 对齐接线页上同一路的组件。按列压缩留白，各列同时保留分支相对高度。
  const tall = Math.max(...main.map(b => b.height)), top = Math.min(...main.map(center)), bottom = Math.max(...main.map(center));
  const height = total * ratio - loose.height;
  const span = Math.max(1, bottom - top), scale = Math.max(0, (height - tall) / span);
  let left = 0;
  const placed = columns.flatMap((column, i) => {
    const ys = settleColumn(column.map(card => ({ id: card.id, height: card.height, want: (center(card) - top) * scale - card.height / 2 })), ROW);
    const x = left + widths[i]! / 2;
    left += widths[i]! + COLUMN;
    return column.map(card => ({ ...card, x: x - card.width / 2, y: ys.get(card.id)! }));
  });
  const lower = Math.max(...placed.map(box => box.y + box.height)) + ROW;
  return [...loose.boxes.map(box => ({ ...box, y: box.y + lower })), ...placed];
}
/** 一行一行往右排，排满 most 那么宽就换行。 */
function looseRows(cards: readonly Omit<DiagramBox, 'x' | 'y'>[], most: number): { boxes: DiagramBox[]; height: number } {
  const boxes: DiagramBox[] = []; let x = 0, y = 0, tall = 0;
  for (const card of cards) { if (x && x + card.width > most) { x = 0; y += tall + PAD; tall = 0; } boxes.push({ ...card, x, y }); x += card.width + PAD; tall = Math.max(tall, card.height); }
  return { boxes, height: cards.length ? y + tall + ROW : 0 };
}

// ---- 走线 ----

/** 线离别的卡至少多远；一条过道里并排几根，隔多远。 */
const CLEAR = 5, LANES = [0, -7, 7];
type Side = CanvasPoint & { nx: number; ny: number };
/** 一张卡四边能接线的地方：每边三处。 */
const sidesOf = (box: Box): Side[] => [0.5, 0.25, 0.75].flatMap(t => [
  { x: box.x + box.width, y: box.y + box.height * t, nx: 1, ny: 0 }, { x: box.x, y: box.y + box.height * t, nx: -1, ny: 0 },
  { x: box.x + box.width * t, y: box.y, nx: 0, ny: -1 }, { x: box.x + box.width * t, y: box.y + box.height, nx: 0, ny: 1 },
]);
const gap = (a: CanvasPoint, b: CanvasPoint) => Math.hypot(a.x - b.x, a.y - b.y);
/** 从卡边出去要朝外，不贴着边走。 */
const outward = (side: Side, to: CanvasPoint) => { const length = gap(side, to); return length > 6 && ((to.x - side.x) * side.nx + (to.y - side.y) * side.ny) / length > 0.4; };
const middles = (spans: readonly (readonly [number, number])[], room: number) => {
  const sorted = [...spans].sort((a, b) => a[0] - b[0]), result = [sorted[0]![0] - room]; let end = sorted[0]![1];
  for (const [from, to] of sorted) { if (from > end) result.push((end + from) / 2); end = Math.max(end, to); }
  return [...result, end + room];
};
export interface DiagramWire { from: string; to: string; kind: CanvasEdge['kind']; path: string; points: CanvasPoint[]; angle: number; label?: { x: number; y: number; text: string } }

function route(boxes: readonly DiagramBox[], edges: readonly CanvasEdge[]): DiagramWire[] {
  const byId = new Map(boxes.map(box => [box.id, box])), walls = boxes.map(box => ({ id: box.id, x: box.x - CLEAR, y: box.y - CLEAR, width: box.width + CLEAR * 2, height: box.height + CLEAR * 2 }));
  // 卡和卡之间的过道，横竖交叉的地方都是可以拐弯的点。
  const columns = middles(boxes.map(box => [box.x, box.x + box.width]), 14), rows = middles(boxes.map(box => [box.y, box.y + box.height]), 19);
  const turns = rows.flatMap(y => LANES.flatMap(lane => columns.map(x => ({ x, y: y + lane })))).filter(point => clearOf([point, { x: point.x + 0.1, y: point.y }], walls));
  const open = turns.map((a, i) => turns.flatMap((b, j) => i !== j && clearOf([a, b], walls) ? [j] : []));
  const far = (edge: CanvasEdge) => gap(byId.get(edge.from.nodeId)!, byId.get(edge.to.nodeId)!), drawn: CanvasPoint[][] = [], taken = new Map<string, string>(), spot = (point: CanvasPoint) => `${point.x.toFixed(1)}:${point.y.toFixed(1)}`;
  /** 和画好的线叠在一起、或者交叉，都多算一段路。 */
  const crowd = (a: CanvasPoint, b: CanvasPoint) => drawn.reduce((sum, line) => sum + line.slice(1).reduce((cost, d, i) => cost + clash(a, b, line[i]!, d), 0), 0);
  return [...edges].sort((a, b) => far(a) - far(b)).map(edge => {
    const from = byId.get(edge.from.nodeId)!, to = byId.get(edge.to.nodeId)!, others = walls.filter(wall => wall.id !== from.id && wall.id !== to.id);
    const near = [...others, from, to], cost = (a: CanvasPoint, b: CanvasPoint) => gap(a, b) + crowd(a, b) + 14, busy = (side: Side) => taken.has(spot(side)) ? 26 : 0;
    const starts = sidesOf(from), ends = sidesOf(to); let best: { cost: number; points: CanvasPoint[] } = { cost: Infinity, points: [starts[0]!, ends[0]!] };
    // 先沿列间或行间的空隙正交走线，只有被多张卡挡住才去找绕行路线。
    for (const a of starts) for (const b of ends) {
      const paths: CanvasPoint[][] = [];
      if ((a.x === b.x || a.y === b.y) && a.nx === -b.nx && a.ny === -b.ny) paths.push([a, b]);
      else if (a.nx && b.ny) paths.push([a, { x: b.x, y: a.y }, b]);
      else if (a.ny && b.nx) paths.push([a, { x: a.x, y: b.y }, b]);
      else if (a.nx) for (const x of columns) paths.push([a, { x, y: a.y }, { x, y: b.y }, b]);
      else for (const row of rows) for (const lane of LANES) paths.push([a, { x: a.x, y: row + lane }, { x: b.x, y: row + lane }, b]);
      for (const path of paths) {
        if (gap(b, path.at(-2)!) < 11 || !outward(a, path[1]!) || !outward(b, path.at(-2)!) || !clearOf(path, near)) continue;
        const value = path.slice(1).reduce((total, p, i) => total + cost(path[i]!, p), 0) + busy(a) + busy(b);
        if (value < best.cost) best = { cost: value, points: path };
      }
    }
    if (!Number.isFinite(best.cost)) {
      const costs = turns.map(() => Infinity), before = turns.map((): number | Side => -1), done = new Set<number>();
      turns.forEach((turn, i) => { for (const a of starts) if (outward(a, turn) && clearOf([a, turn], near)) { const value = cost(a, turn) + busy(a); if (value < costs[i]!) { costs[i] = value; before[i] = a; } } });
      for (;;) {
        let i = -1; costs.forEach((value, j) => { if (!done.has(j) && value < (i < 0 ? best.cost : costs[i]!)) i = j; });
        if (i < 0) break;
        done.add(i); const turn = turns[i]!;
        for (const b of ends) if (outward(b, turn) && clearOf([turn, b], near)) {
          const value = costs[i]! + cost(turn, b) + busy(b);
          if (value < best.cost) { const points: CanvasPoint[] = [turn, b]; let back = before[i]!; while (typeof back === 'number') { points.unshift(turns[back]!); back = before[back]!; } best = { cost: value, points: [back, ...points] }; }
        }
        for (const j of open[i]!) if (!done.has(j)) { const value = costs[i]! + cost(turn, turns[j]!); if (value < costs[j]!) { costs[j] = value; before[j] = i; } }
      }
    }
    const { points } = best, curve = [12, 8, 4, 2].map(radius => rounded(points, radius)).find(item => clearOf(flatten(item), others)) ?? rounded(points, 1), line = flatten(curve), last = points.at(-1)!, prior = points.at(-2)!;
    drawn.push(points); for (const point of [points[0]!, last]) taken.set(spot(point), edge.id);
    return { from: from.id, to: to.id, kind: edge.kind, path: curvePath(curve), points: line, angle: Math.atan2(last.y - prior.y, last.x - prior.x) * 180 / Math.PI };
  });
}
/** 两段线：几乎叠在一起，按叠了多长算；交叉一次，算一小段。 */
function clash(a: CanvasPoint, b: CanvasPoint, c: CanvasPoint, d: CanvasPoint): number {
  const length = gap(a, b), other = gap(c, d); if (length < 0.1 || other < 0.1) return 0;
  const ux = (b.x - a.x) / length, uy = (b.y - a.y) / length, side = (p: CanvasPoint) => (p.x - a.x) * uy - (p.y - a.y) * ux, on = (p: CanvasPoint) => (p.x - a.x) * ux + (p.y - a.y) * uy;
  if (Math.abs(side(c)) < 4 && Math.abs(side(d)) < 4) return 4 * Math.max(0, Math.min(length, Math.max(on(c), on(d))) - Math.max(0, Math.min(on(c), on(d))));
  if (side(c) * side(d) >= 0) return 0;
  const t = on(c) + (on(d) - on(c)) * side(c) / (side(c) - side(d)); return t > 0 && t < length ? 18 : 0;
}

export interface DiagramLayout { boxes: DiagramBox[]; wires: DiagramWire[]; x: number; y: number; width: number; height: number }

/** 多放了几张没接线的组件，主图仍保留原来的走线。额外组件下置，左右居中。 */
function withLooseCards(nodes: DiagramCard[], edges: CanvasEdge[], portrait: boolean): DiagramLayout | null {
  const wired = new Set(edges.flatMap(edge => [edge.from.nodeId, edge.to.nodeId]));
  if (!wired.size || wired.size === nodes.length) return null;
  const main = overviewLayout(nodes.filter(node => wired.has(node.id)), edges, portrait ? nameLines : undefined);
  if (!main) return null;
  const cards = nodes.filter(node => !wired.has(node.id)).map(compactBox);
  const { boxes } = looseRows(cards, portrait ? main.width : main.width * 1.45);
  const span = Math.max(...boxes.map(box => box.x + box.width)), width = Math.max(main.width, span);
  const extra = boxes.map(box => ({ ...box, x: box.x + (main.width - span) / 2, y: box.y + main.height + 14 }));
  return { ...main, x: (main.width - width) / 2, width, height: Math.max(...extra.map(box => box.y + box.height)), boxes: [...main.boxes, ...extra] };
}

/** 排好卡，走好线。大小是没缩过的；x、y、width、height 是整张图占的地方。 */
export function layoutDiagram(diagram: CardDiagram, ratio: number, portrait = false): DiagramLayout {
  // 多根线连同一对卡时合为一根，控制线优先。两种布局读同一份实际连线。
  const ids = new Set(diagram.nodes.map(node => node.id)), pairs = new Map<string, CanvasEdge>();
  for (const edge of diagram.edges) {
    const a = edge.from.nodeId, b = edge.to.nodeId, key = JSON.stringify([a, b]);
    if (ids.has(a) && ids.has(b) && a !== b && (!pairs.has(key) || edge.kind === 'control')) pairs.set(key, edge);
  }
  const edges = [...pairs.values()];
  const overview = overviewLayout(diagram.nodes, edges, portrait ? nameLines : undefined) ?? withLooseCards(diagram.nodes, edges, portrait);
  if (overview) return overview;
  if (!diagram.nodes.length) return { boxes: [], wires: [], x: 0, y: 0, width: 0, height: 0 };
  const boxes = place(diagram, ratio), wires = route(boxes, edges);
  const points = [...boxes.flatMap(box => [{ x: box.x, y: box.y }, { x: box.x + box.width, y: box.y + box.height }]), ...wires.flatMap(wire => wire.points)], xs = points.map(p => p.x), ys = points.map(p => p.y);
  const x = Math.min(...xs), y = Math.min(...ys);
  return { boxes, wires, x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
}
export const DIAGRAM_TEXT = { font: FONT, line: LINE, pad: PAD } as const;
