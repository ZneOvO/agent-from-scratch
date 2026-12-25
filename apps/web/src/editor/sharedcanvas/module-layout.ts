// 模块里面怎么摆（docs/plans/learner-experience/modules-tasks.md 第四节）：输入块一排在左、输出块一排在右，挨着用它的那张卡；
// 里面整理时照线从左往右排，接在一起的两张卡，口对着口。
import type { CanvasEdge, CanvasEditorState, CanvasEndpoint, CanvasGraph } from '@agent-learning/contracts';
import type { CanvasPoint, GeometryMap, NodeGeometry } from './geometry';

/** 输入块、输出块离里面的卡多远；块和块之间留多少。 */
export const BLOCK_GAP = 88;
const BLOCK_ROW = 20;
/** 里面的卡，左右、上下各留多少。地方不够时左右最少留多少。最多排几列，再多的叠到最后一列里。 */
const INSIDE_GAP = 72, INSIDE_ROW = 42, INSIDE_TIGHT = 46, INSIDE_COLUMNS = 5;

export interface PlacedCard extends CanvasPoint { readonly id: string; readonly geometry: NodeGeometry }
export interface SizedBlock { readonly id: string; readonly geometry: NodeGeometry }

const portOf = (geometry: NodeGeometry, port: string, direction: 'input' | 'output') => geometry.ports.find(item => item.name === port && item.direction === direction);
/** 一列里几样各自想待在哪（顶边），照想的先后排，挤在一起的整块挪，不重叠，离想的地方最近。 */
export function settleColumn(items: readonly { readonly id: string; readonly want: number; readonly height: number }[], gap: number): Map<string, number> {
  const runs: { ids: { id: string; at: number }[]; want: number; count: number; height: number }[] = [];
  for (const { id, want, height } of [...items].sort((a, b) => a.want - b.want)) {
    runs.push({ ids: [{ id, at: 0 }], want, count: 1, height });
    for (;;) {
      const last = runs.at(-1)!, before = runs.at(-2);
      if (!before || before.want + before.height + gap <= last.want) break;
      const shift = before.height + gap, count = before.count + last.count;
      runs.splice(-2, 2, { ids: [...before.ids, ...last.ids.map(item => ({ id: item.id, at: item.at + shift }))], want: (before.want * before.count + (last.want - shift) * last.count) / count, count, height: shift + last.height });
    }
  }
  return new Map(runs.flatMap(run => run.ids.map(({ id, at }) => [id, Math.round(run.want + at)] as const)));
}

/**
 * 输入块、输出块摆在哪。左边一排、右边一排各对齐，上下挨着用它的那张卡，线短、少交叉。
 * 用它的那张在好几列以外、中间还隔着别的卡的，摆到那几张下面，线从底下走。还没人用的排在最后。
 */
export function blockPositions(cards: readonly PlacedCard[], blocks: readonly SizedBlock[], edges: readonly CanvasEdge[]): CanvasEditorState['positions'] {
  const left = cards.length ? Math.min(...cards.map(card => card.x)) : 300, right = cards.length ? Math.max(...cards.map(card => card.x + card.geometry.width)) : 300;
  const top = cards.length ? Math.min(...cards.map(card => card.y)) : 40, bottom = cards.length ? Math.max(...cards.map(card => card.y + card.geometry.height)) : 40, at = new Map(cards.map(card => [card.id, card]));
  const result: CanvasEditorState['positions'] = {};
  for (const side of ['input', 'output'] as const) {
    // 输入块的插口往外给，输出块的插口往里收。
    const own = blocks.filter(block => block.geometry.ports[0]!.direction === (side === 'input' ? 'output' : 'input')), widest = Math.max(0, ...own.map(block => block.geometry.width));
    const wanted = own.map((block, index) => {
      const socket = block.geometry.ports[0]!, ends = edges.flatMap((edge): { card: PlacedCard; y: number }[] => {
        const mine: CanvasEndpoint = side === 'input' ? edge.from : edge.to, other = side === 'input' ? edge.to : edge.from, card = mine.nodeId === block.id ? at.get(other.nodeId) : undefined;
        return card ? [{ card, y: card.y + (portOf(card.geometry, other.port, side)?.y ?? card.geometry.height / 2) }] : [];
      });
      // 离这一边最近的那张说了算。
      const near = ends.sort((a, b) => (side === 'input' ? a.card.x - b.card.x : b.card.x + b.card.geometry.width - a.card.x - a.card.geometry.width) || a.y - b.y)[0];
      if (!near) return { id: block.id, height: block.geometry.height, want: bottom + 1000 + index, idle: true, reach: 0 };
      const between = cards.filter(card => card !== near.card && (side === 'input' ? card.x + card.geometry.width <= near.card.x : card.x >= near.card.x + near.card.geometry.width) && card.y - 12 < near.y && card.y + card.geometry.height + 12 > near.y);
      const y = between.length ? Math.max(...between.map(card => card.y + card.geometry.height)) + 40 : near.y;
      return { id: block.id, height: block.geometry.height, want: y - socket.y, idle: false, reach: side === 'input' ? near.card.x : -near.card.x - near.card.geometry.width };
    });
    // 想待在同一个地方的，近的在上，远的在下。
    const live = wanted.filter(item => !item.idle).map((item, index) => ({ ...item, want: item.want + index / 1000 })).sort((a, b) => a.want - b.want || a.reach - b.reach), tops = settleColumn(live, BLOCK_ROW);
    let next = live.length ? Math.max(...live.map(item => tops.get(item.id)! + item.height)) + BLOCK_ROW : top;
    for (const item of wanted.filter(item => item.idle)) { tops.set(item.id, next); next += item.height + BLOCK_ROW; }
    for (const block of own) result[block.id] = { x: side === 'input' ? left - BLOCK_GAP - widest : right + BLOCK_GAP, y: tops.get(block.id)! };
  }
  return result;
}

interface Link { readonly from: string; readonly to: string; readonly out: string; readonly in: string; readonly kind: CanvasEdge['kind'] }
/**
 * 里面整理：照线从左往右一列一列排，接在一起的两张卡口对着口。只给东西、不等别人的卡，挨着用它的那张：
 * 用它的那张已经在最左边，就叠在它上面。graph 只放这个模块里的几张和它们之间的线。返回的位置从 (0, 0) 起。
 */
export function arrangeInside(graph: CanvasGraph, projection: GeometryMap, maxWidth = Infinity): CanvasEditorState['positions'] {
  const ids = graph.nodes.map(node => node.id); if (!ids.length) return {};
  const all: Link[] = graph.edges.filter(edge => ids.includes(edge.from.nodeId) && ids.includes(edge.to.nodeId)).map(edge => ({ from: edge.from.nodeId, to: edge.to.nodeId, out: edge.from.port, in: edge.to.port, kind: edge.kind }));
  // 一圈一圈的线从先放上来的那张断开。
  const incoming = new Map(ids.map(id => [id, all.filter(link => link.to === id).length])), order: string[] = [], ready = ids.filter(id => !incoming.get(id));
  while (order.length < ids.length) {
    const id = ready.shift() ?? ids.find(item => !order.includes(item))!; if (order.includes(id)) continue;
    order.push(id);
    for (const link of all.filter(item => item.from === id)) { const left = incoming.get(link.to)! - 1; incoming.set(link.to, left); if (!left) ready.push(link.to); }
  }
  const rank = new Map(order.map((id, index) => [id, index])), links = all.filter(link => rank.get(link.from)! < rank.get(link.to)!);
  const into = (id: string) => links.filter(link => link.to === id), outOf = (id: string) => links.filter(link => link.from === id);
  // 只给东西的卡：没人给它，也不在执行线上。它们跟着用它的那张走。
  const gives = new Set(ids.filter(id => !into(id).length && outOf(id).length > 0 && outOf(id).every(link => link.kind === 'data')));
  const depth = new Map<string, number>();
  for (const id of order) depth.set(id, Math.max(0, ...into(id).filter(link => !gives.has(link.from)).map(link => depth.get(link.from)! + 1)));
  const over = new Map<string, string>();
  for (const id of gives) {
    const users = outOf(id).map(link => link.to).filter(user => !gives.has(user)), first = users.length ? users.reduce((a, b) => depth.get(b)! < depth.get(a)! ? b : a) : undefined;
    if (first === undefined) depth.set(id, 0); else if (depth.get(first) === 0 && links.some(link => link.kind === 'control')) { depth.set(id, 0); over.set(id, first); } else depth.set(id, depth.get(first)! - 1);
  }
  const lowest = Math.min(...depth.values()); for (const [id, value] of depth) depth.set(id, Math.min(value - lowest, INSIDE_COLUMNS - 1));
  const columns = Array.from({ length: Math.max(...depth.values()) + 1 }, (_, column) => order.filter(id => depth.get(id) === column)).filter(column => column.length), size = (id: string) => projection.get(id)!;
  const widths = columns.map(column => Math.max(...column.map(id => size(id).width))), spare = (maxWidth - widths.reduce((sum, width) => sum + width, 0)) / Math.max(1, columns.length - 1), gap = Math.floor(Math.max(INSIDE_TIGHT, Math.min(INSIDE_GAP, spare)));
  const y = (id: string, port: string, direction: 'input' | 'output') => portOf(size(id), port, direction)?.y ?? size(id).height / 2, tops = new Map<string, number>();
  const place = (column: readonly string[], want: (id: string) => number) => { for (const [id, top] of settleColumn(column.map((id, index) => ({ id, want: want(id) + index / 1000, height: size(id).height })), INSIDE_ROW)) tops.set(id, top); };
  // 先排做事的几张，再把只给东西的插进各自那一列。
  const wantFrom = (id: string) => { const [main] = into(id).filter(link => tops.has(link.from)).sort((a, b) => Number(a.kind === 'data') - Number(b.kind === 'data')); return main ? tops.get(main.from)! + y(main.from, main.out, 'output') - y(id, main.in, 'input') : 0; };
  for (const column of columns) place(column.filter(id => !gives.has(id)), wantFrom);
  for (const column of columns.toReversed()) {
    const guests = column.filter(id => gives.has(id)); if (!guests.length) continue;
    const want = (id: string) => { const on = over.get(id); if (on) return tops.get(on)! - INSIDE_ROW - size(id).height; const [main] = outOf(id).filter(link => tops.has(link.to)); return main ? tops.get(main.to)! + y(main.to, main.in, 'input') - y(id, main.out, 'output') : 0; };
    const wants = new Map(column.map(id => [id, gives.has(id) ? want(id) : tops.get(id)!]));
    place(column, id => wants.get(id)!);
  }
  const highest = Math.min(...tops.values()), result: CanvasEditorState['positions'] = {};
  let x = 0;
  columns.forEach((column, index) => { for (const id of column) result[id] = { x, y: tops.get(id)! - highest }; x += widths[index]! + gap; });
  return result;
}
