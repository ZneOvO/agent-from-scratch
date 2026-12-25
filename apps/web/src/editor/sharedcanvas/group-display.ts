// 画布上的组怎么画（细案第五节）：收起的组换成一张卡片，穿过边界的线改接到卡片的口上，组里的线不画；
// 展开的组外面围一圈浅框。只算画面，不改方案：路线、视野、碰撞都照这张“画出来的图”算。
import { CANVAS_VERSION } from '@agent-learning/contracts';
import type { CanvasEditorState, CanvasGraph, CanvasPort } from '@agent-learning/contracts';
import { canvasPort } from '../../../../../packages/capabilities/src';
import { boundaryPorts } from '../groups';
import type { EditorGroup, GroupLink, GroupPort } from '../groups';
import { groupGeometry } from './geometry';
import { arrangeCanvas } from './layout';
import type { CanvasPoint, GeometryMap, NodeGeometry } from './geometry';

export const GROUP_CARD_KIND = 'group';
/** 展开的组：框的上边离组件多远（留给“起点”牌子），框外面那块标签多高。 */
const FRAME_TOP = 38;
export const FRAME_TAB = 38;
/** 收起的组卡片在画布上的标识。不进方案，只在画面里用。 */
export const groupCardId = (groupId: string) => `group:${groupId}`;
/** 这一步要接的口：不写 direction 的是收数据的口，写了的是往外给的口。 */
export interface OpenedEnd { readonly nodeId: string; readonly port: string; readonly direction?: 'output' }
export interface GroupCardPort extends GroupPort { readonly name: string; readonly type: CanvasPort['type'] }
export interface GroupCard { readonly id: string; readonly group: EditorGroup; readonly position: CanvasPoint; readonly geometry: NodeGeometry; readonly ports: readonly GroupCardPort[] }
export interface GroupFrame { readonly group: EditorGroup; readonly x: number; readonly y: number; readonly width: number; readonly height: number }
export interface GroupDisplay {
  /** 画出来的图：收起的组换成卡片，线改接卡片。 */
  readonly graph: CanvasGraph;
  readonly projection: GeometryMap;
  readonly editor: Pick<CanvasEditorState, 'positions' | 'edgeCurves'>;
  readonly cards: readonly GroupCard[]; readonly frames: readonly GroupFrame[];
  /** 收在卡片里、这会儿不画的组件。 */
  readonly hidden: ReadonlySet<string>;
  /** 组件在哪张卡片里。 */
  readonly cardOf: ReadonlyMap<string, string>;
  /** 改接到卡片上的线。能在卡片上重接，不能加拐点。 */
  readonly rerouted: ReadonlySet<string>;
}
/** 当一张卡片摆的：收着的组、模块卡。它们一挪，收在里面的几样一起挪。 */
export type PlacedGroup = Pick<GroupCard, 'id' | 'group' | 'position' | 'geometry'>;
/** 摆位置用的画面。模块卡也算在里面。 */
export type SceneLayout = Omit<GroupDisplay, 'cards'> & { readonly cards: readonly PlacedGroup[] };
export const withModuleCards = (display: GroupDisplay, cards: readonly PlacedGroup[]): SceneLayout => cards.length ? { ...display, cards: [...display.cards, ...cards] } : display;
/**
 * 拉线用的尺寸：组件收在卡片里时，它的口就在卡片上露出来的那个位置，没露出来的口接不到；整张卡片都算它的地方。
 * 端口还是真组件的端口，所以接上去、换线、删线都和组展开着的时候一样。
 */
export function wireGeometry(graph: CanvasGraph, positions: CanvasEditorState['positions'], projection: GeometryMap, display: Pick<GroupDisplay, 'cards' | 'hidden'>): GeometryMap {
  if (!display.hidden.size) return projection;
  const at = placed(graph, positions), cards = new Map(display.cards.flatMap(card => card.group.nodeIds.map(id => [id, card] as const)));
  return new Map([...projection].map(([id, own]): [string, NodeGeometry] => {
    const card = cards.get(id);
    if (!card) return [id, own];
    const x = card.position.x - at[id]!.x, y = card.position.y - at[id]!.y;
    const ports = card.geometry.ports.flatMap(anchor => { const port = card.ports.find(item => item.name === anchor.name && item.direction === anchor.direction); return port?.nodeId === id ? [{ ...anchor, name: port.port, x: anchor.x + x, y: anchor.y + y }] : []; });
    return [id, { ...own, body: { x, y, width: card.geometry.width, height: card.geometry.height }, ports }];
  }));
}
export const canvasLinks = (graph: CanvasGraph): GroupLink[] => graph.edges.map(edge => ({ from: edge.from, to: edge.to, control: edge.kind === 'control' }));
/** 和画布、路线一样的默认位置：没存位置的组件按顺序排在第一行。 */
export const placed = (graph: CanvasGraph, positions: CanvasEditorState['positions']): CanvasEditorState['positions'] =>
  Object.fromEntries(graph.nodes.map((node, index) => [node.id, positions[node.id] ?? { x: 40 + index * 280, y: 40 }]));
/** 第七关起，“上下文组装”的卡片上要多露两个口，卡片会变高。会话关整理的时候先照高的留地方，到时候不压着底下那张。 */
export const plugPorts = (graph: CanvasGraph): OpenedEnd[] => graph.nodes.flatMap((node): OpenedEnd[] => node.kind === 'messages.build' ? [{ nodeId: node.id, port: 'system' }] : node.kind === 'system.prompt' ? [{ nodeId: node.id, port: 'text', direction: 'output' }] : []);
/** 整理：照画出来的图排，收起的组当一张卡片排，排好以后组里几样跟着卡片挪。返回每一样的新位置。 */
export function arrangeScene(graph: CanvasGraph, scene: SceneLayout, before: CanvasEditorState['positions'], maxWidth: number): CanvasEditorState['positions'] {
  const arranged = arrangeCanvas(scene.graph, scene.editor.positions, scene.projection, maxWidth), result = { ...before }, all = placed(graph, before);
  for (const [id, point] of Object.entries(arranged)) {
    const card = scene.cards.find(item => item.id === id);
    if (!card) { result[id] = point; continue; }
    for (const member of card.group.nodeIds) result[member] = { x: all[member]!.x + point.x - card.position.x, y: all[member]!.y + point.y - card.position.y };
  }
  return result;
}
/** 收起的卡片放在组里几样的左上角。 */
export function cardOrigin(nodeIds: readonly string[], positions: CanvasEditorState['positions']): CanvasPoint {
  const points = nodeIds.map(id => positions[id]).filter((point): point is CanvasPoint => Boolean(point));
  return points.length ? { x: Math.min(...points.map(p => p.x)), y: Math.min(...points.map(p => p.y)) } : { x: 40, y: 40 };
}

/**
 * label 给出卡片上一个口的字：“组件 · 端口”。只认 editorState.groups 里成员都还在的组。
 * 没有组时原样返回，画布和以前一模一样。
 * opened 是这一步要接、还没有线穿过边界的口：收在组里也要在卡片上露出来，不用展开。不写 direction 的是收数据的口。
 */
export function groupDisplay(graph: CanvasGraph, editor: Pick<CanvasEditorState, 'positions' | 'edgeCurves' | 'groups'>, projection: GeometryMap, zoom: number, label: (nodeId: string, port: string) => string, opened: readonly OpenedEnd[] = []): GroupDisplay {
  const ids = new Set(graph.nodes.map(node => node.id));
  const groups = (editor.groups ?? []).filter(group => group.nodeIds.filter(id => ids.has(id)).length >= 2).map(group => ({ ...group, nodeIds: group.nodeIds.filter(id => ids.has(id)) }));
  if (!groups.length) return { graph, projection, editor, cards: [], frames: [], hidden: new Set(), cardOf: new Map(), rerouted: new Set() };
  const positions = placed(graph, editor.positions), links = canvasLinks(graph);
  const cards: GroupCard[] = [], frames: GroupFrame[] = [], cardOf = new Map<string, string>(), portName = new Map<string, string>();
  for (const group of groups) {
    if (!group.collapsed) {
      const boxes = group.nodeIds.map(id => ({ ...positions[id]!, ...(projection.get(id) ?? { width: 0, height: 0 }) }));
      const left = Math.min(...boxes.map(b => b.x)), top = Math.min(...boxes.map(b => b.y)), right = Math.max(...boxes.map(b => b.x + b.width)), bottom = Math.max(...boxes.map(b => b.y + b.height));
      frames.push({ group, x: left - 20, y: top - FRAME_TOP, width: right - left + 40, height: bottom - top + FRAME_TOP + 20 });
      continue;
    }
    const id = groupCardId(group.id), { inputs, outputs } = boundaryPorts(group, links), used = new Set<string>();
    for (const { nodeId, port, direction = 'input' } of opened) { const side = direction === 'input' ? inputs : outputs; if (group.nodeIds.includes(nodeId) && !side.some(item => item.nodeId === nodeId && item.port === port)) side.push({ nodeId, port, direction, control: false }); }
    const ports = [...inputs, ...outputs].map(port => {
      const base = label(port.nodeId, port.port);
      let name = base, index = 2;
      while (used.has(`${port.direction}:${name}`)) name = `${base} ${index++}`;
      used.add(`${port.direction}:${name}`);
      portName.set(`${port.direction}:${port.nodeId}:${port.port}`, name);
      const type = canvasPort(graph, { nodeId: port.nodeId, port: port.port }, port.direction)?.type ?? (port.control ? 'control' : 'text');
      return { ...port, name, type };
    });
    for (const member of group.nodeIds) cardOf.set(member, id);
    cards.push({ id, group, ports, position: cardOrigin(group.nodeIds, positions), geometry: groupGeometry(ports.map(port => ({ name: port.name, direction: port.direction, type: port.type, required: false })), group.name, group.nodeIds.length, zoom) });
  }
  const hidden = new Set(cardOf.keys()), rerouted = new Set<string>();
  const edges = graph.edges.flatMap(edge => {
    const fromCard = cardOf.get(edge.from.nodeId), toCard = cardOf.get(edge.to.nodeId);
    if (fromCard && fromCard === toCard) return [];
    if (!fromCard && !toCard) return [edge];
    rerouted.add(edge.id);
    return [{
      ...edge,
      from: fromCard ? { nodeId: fromCard, port: portName.get(`output:${edge.from.nodeId}:${edge.from.port}`)! } : edge.from,
      to: toCard ? { nodeId: toCard, port: portName.get(`input:${edge.to.nodeId}:${edge.to.port}`)! } : edge.to,
    }];
  });
  const shown = new Map([...projection].filter(([id]) => !hidden.has(id)));
  for (const card of cards) shown.set(card.id, card.geometry);
  return {
    graph: { ...graph, nodes: [...graph.nodes.filter(node => !hidden.has(node.id)), ...cards.map(card => ({ id: card.id, kind: GROUP_CARD_KIND, version: CANVAS_VERSION, config: {} }))], edges },
    projection: shown,
    editor: { positions: { ...positions, ...Object.fromEntries(cards.map(card => [card.id, card.position])) }, edgeCurves: Object.fromEntries(Object.entries(editor.edgeCurves).filter(([id]) => !rerouted.has(id))) },
    cards, frames, hidden, cardOf, rerouted,
  };
}
