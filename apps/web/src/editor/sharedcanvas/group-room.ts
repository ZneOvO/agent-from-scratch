// 收着的组只有一张小卡片，旁边的组件会挨着它摆。展开（或者拆开）以后里面几样露出来，占的地方大得多，
// 这里算旁边的要让开多远。只算位置，不改方案。
import type { CanvasEditorState, CanvasGraph } from '@agent-learning/contracts';
import type { Box } from './curves';
import type { CanvasPoint } from './geometry';
import { FRAME_TAB, placed } from './group-display';
import type { GroupDisplay } from './group-display';
import { FLOW_GAP } from './layout';

/** 每样组件要挪多远。不用挪的不在里面。 */
export type Shifts = ReadonlyMap<string, CanvasPoint>;
/** 按 shifts 挪组件。两头挪得一样远的线，学习者放的控制点跟着一起挪。 */
export function shifted(graph: CanvasGraph, editor: Pick<CanvasEditorState, 'positions' | 'edgeCurves'>, shifts: Shifts): Pick<CanvasEditorState, 'positions' | 'edgeCurves'> {
  const at = placed(graph, editor.positions), move = (point: CanvasPoint, by: CanvasPoint) => ({ x: point.x + by.x, y: point.y + by.y });
  return {
    positions: { ...editor.positions, ...Object.fromEntries([...shifts].flatMap(([id, by]) => at[id] ? [[id, move(at[id], by)]] : [])) },
    edgeCurves: Object.fromEntries(Object.entries(editor.edgeCurves).map(([id, points]) => {
      const edge = graph.edges.find(item => item.id === id), from = edge && shifts.get(edge.from.nodeId), to = edge && shifts.get(edge.to.nodeId);
      return [id, from && to && from.x === to.x && from.y === to.y ? points.map(point => move(point, from)) : points];
    })),
  };
}
/** 画布上能一起挪的东西：一样组件，或者一整组。 */
interface Unit { readonly ids: readonly string[]; readonly box: Box }
const frameBox = ({ x, y, width, height }: Box): Box => ({ x, y: y - FRAME_TAB, width, height: height + FRAME_TAB });
function units(display: GroupDisplay, except: ReadonlySet<string>): Unit[] {
  const framed = new Set(display.frames.flatMap(frame => frame.group.nodeIds)), cards = new Set(display.cards.map(card => card.id));
  return [
    ...display.cards.map(card => ({ ids: card.group.nodeIds, box: { ...card.position, width: card.geometry.width, height: card.geometry.height } })),
    ...display.frames.map(frame => ({ ids: frame.group.nodeIds, box: frameBox(frame) })),
    ...display.graph.nodes.flatMap(node => { const at = display.editor.positions[node.id], size = display.projection.get(node.id); return cards.has(node.id) || framed.has(node.id) || !at || !size ? [] : [{ ids: [node.id], box: { x: at.x, y: at.y, width: size.width, height: size.height } }]; }),
  ].filter(unit => !unit.ids.some(id => except.has(id)));
}
/** 画出来的东西各占多大一块，看得全不全用它量。 */
export const displayBoxes = (display: GroupDisplay): Box[] => units(display, new Set()).map(unit => unit.box);

/**
 * before 里收着的那一组，到 after 里露出来了（展开或者拆开）。旁边的让开：在卡片右边的一起往右，下面的一起往下，上面的一起往上。
 * 同一边的挪得一样远，它们之间摆好的样子不散。本来就碰不到的，谁也不挪。
 */
export function roomToOpen(before: GroupDisplay, after: GroupDisplay, groupId: string): Shifts {
  const card = before.cards.find(item => item.group.id === groupId), shifts = new Map<string, CanvasPoint>();
  if (!card) return shifts;
  const members = new Set(card.group.nodeIds), frame = after.frames.find(item => item.group.id === groupId);
  const boxes = card.group.nodeIds.flatMap(id => { const at = after.editor.positions[id], size = after.projection.get(id); return at && size ? [{ x: at.x, y: at.y, width: size.width, height: size.height }] : []; });
  if (!boxes.length) return shifts;
  const edges = [...boxes, ...(frame ? [frameBox(frame)] : [])];
  const left = Math.min(...edges.map(b => b.x)), top = Math.min(...edges.map(b => b.y)), right = Math.max(...edges.map(b => b.x + b.width)), bottom = Math.max(...edges.map(b => b.y + b.height));
  // 里面的组件和右边的组件之间要走线，照平时两列之间的距离留。
  const clearRight = Math.max(...boxes.map(b => b.x + b.width)) + FLOW_GAP, cardRight = card.position.x + card.geometry.width, cardBottom = card.position.y + card.geometry.height;
  const others = units(after, members);
  const onRight = others.filter(({ box }) => box.x >= cardRight - 1), rest = others.filter(unit => !onRight.includes(unit));
  const below = rest.filter(({ box }) => box.y >= cardBottom - 1), above = rest.filter(({ box }) => box.y + box.height <= card.position.y + 1);
  const across = ({ box }: Unit) => box.x < right && box.x + box.width > left, beside = ({ box }: Unit) => box.y < bottom && box.y + box.height > top;
  const push = (side: readonly Unit[], by: CanvasPoint) => { for (const unit of side) for (const id of unit.ids) shifts.set(id, by); };
  const inWay = onRight.filter(unit => beside(unit) && unit.box.x < right + 24);
  if (inWay.length) push(onRight, { x: Math.ceil(clearRight - Math.min(...inWay.map(unit => unit.box.x))), y: 0 });
  const under = below.filter(unit => across(unit) && unit.box.y < bottom + 12);
  if (under.length) push(below, { x: 0, y: Math.ceil(bottom + 24 - Math.min(...under.map(unit => unit.box.y))) });
  const over = above.filter(unit => across(unit) && unit.box.y + unit.box.height > top - 8);
  if (over.length) push(above, { x: 0, y: Math.floor(top - 16 - Math.max(...over.map(unit => unit.box.y + unit.box.height))) });
  return shifts;
}
