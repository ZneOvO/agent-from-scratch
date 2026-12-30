// 画布上的模块怎么画（docs/plans/learner-experience/modules-tasks.md 第四节）。
// 外面一层：收好的模块是一张模块卡，口用模块自己的名字，几根线去同一个地方画成一根。
// 进到里面：只有这个模块的几张，左边一排输入块、右边一排输出块。
// 只算画面：“画出来的图”和它的位置、大小都从方案和收着的模块里现算，不存。路线、连线、视野都照它。
import { CANVAS_VERSION } from '@agent-learning/contracts';
import type { CanvasEdge, CanvasEditorState, CanvasEndpoint, CanvasGraph, CanvasModule, CanvasPort, ModuleKind } from '@agent-learning/contracts';
import { canvasPort } from '../../../../../packages/capabilities/src';
import { moduleCardId, moduleOfCard, modulePorts } from '../../../../../packages/levels/src/modules';
import type { ModulePort } from '../../../../../packages/levels/src/modules';
import { moduleHolding, moduleWires, openModulePorts } from '../../../../../packages/levels/src/module-wires';
import type { ModuleWire } from '../../../../../packages/levels/src/module-wires';
import { moduleBlockGeometry, moduleGeometry } from './geometry';
import type { CanvasPoint, GeometryMap, NodeGeometry } from './geometry';
import { cardOrigin, placed } from './positions';
import { arrangeCanvas } from './layout';
import { blockPositions } from './module-layout';

/** “画出来的图”里模块卡、输入块、输出块的种类。不进方案。 */
export const moduleCardKind = (module: ModuleKind) => `module.${module}`;
export const MODULE_INPUT_KIND = 'module-input', MODULE_OUTPUT_KIND = 'module-output';
/** 输入块、输出块在画布上的编号：一个口一块。 */
export const moduleBlockId = (module: ModuleKind, port: string) => `${moduleCardId(module)}:${port}`;
const STRAY = 'stray:';
/** 跨过边界、没有口给它走的线，在模块卡上占的那一行写什么。 */
export const STRAY_LABEL = '没有口可走';
export const strayPort = (edgeId: string) => `${STRAY}${edgeId}`;
export const isStrayPort = (port: string) => port.startsWith(STRAY);

export interface ModuleCardPort extends CanvasPort {
  /** 写在卡上的名字。 */
  readonly label: string;
  /** 只接了一头：差哪一头，那句话怎么说。 */
  readonly missing?: 'outside' | 'inside'; readonly text?: string;
  /** 这个任务刚多出来的口，外面还没接：闪一下。 */
  readonly fresh?: true;
}
/** nodeIds 是里面有哪几张。 */
export interface ModuleCard { readonly id: string; readonly module: ModuleKind; readonly name: string; readonly nodeIds: readonly string[]; readonly position: CanvasPoint; readonly geometry: NodeGeometry; readonly ports: readonly ModuleCardPort[] }
export interface ModuleBlock { readonly id: string; readonly module: ModuleKind; readonly port: ModulePort; readonly geometry: NodeGeometry; readonly position: CanvasPoint; readonly missing?: 'outside' | 'inside'; readonly text?: string }
export interface ModuleScene {
  /** 这一层画出来的图。没有模块时就是方案本身，同一个对象。 */
  readonly graph: CanvasGraph;
  readonly projection: GeometryMap;
  readonly positions: CanvasEditorState['positions'];
  /** 走向能自己调的线：画的就是方案里那一根。接在模块口上的，走向跟着模块走。 */
  readonly edgeCurves: CanvasEditorState['edgeCurves'];
  readonly cards: readonly ModuleCard[]; readonly blocks: readonly ModuleBlock[];
  /** 这一层画的线。画的是模块口之间的一段时，编号不是方案里的。 */
  readonly wires: ReadonlyMap<string, ModuleWire>;
  /** 没有口可走的那几根，编号是方案里的。 */
  readonly strays: ReadonlyMap<string, CanvasEdge>;
  /** 现在在哪个模块里面；在外面是 null。 */
  readonly inside: ModuleKind | null;
}
export interface ModuleSceneOptions { readonly inside: ModuleKind | null; readonly level: number; readonly round: number; readonly zoom: number; /** 拖着卡走的时候，输入块、输出块留在原来的地方。 */ readonly held?: CanvasEditorState['positions'] | null }

type ModuleEditor = Pick<CanvasEditorState, 'positions' | 'groups'> & Partial<Pick<CanvasEditorState, 'edgeCurves'>>;
/** 画布上收好的模块。成员都不在了的不算。 */
export const collectedModules = (graph: CanvasGraph, groups: readonly CanvasModule[] = []): CanvasModule[] => {
  if (!groups.length) return [];
  const ids = new Set(graph.nodes.map(node => node.id));
  return groups.flatMap(item => { const nodeIds = item.nodeIds.filter(id => ids.has(id)); return nodeIds.length ? [{ ...item, nodeIds }] : []; });
};
const NO_WIRES: ReadonlyMap<string, ModuleWire> = new Map(), NO_STRAYS: ReadonlyMap<string, CanvasEdge> = new Map();
const plain = (port: ModulePort): CanvasPort => ({ name: port.id, direction: port.direction, type: port.type, required: false });

/** 画布上的一个口，换成方案和模块认得的说法：输入块、输出块就是模块自己的口。 */
export function boardEndpoint({ nodeId, port }: CanvasEndpoint): CanvasEndpoint {
  const at = nodeId.indexOf(':'), module = at < 0 ? undefined : moduleOfCard(nodeId.slice(0, at));
  return module ? { nodeId: moduleCardId(module), port } : { nodeId, port };
}
/** 反过来：这一层里，模块的口画在哪一块上。 */
export const sceneEndpoint = ({ nodeId, port }: CanvasEndpoint, inside: ModuleKind | null): CanvasEndpoint => inside && nodeId === moduleCardId(inside) ? { nodeId: moduleBlockId(inside, port), port } : { nodeId, port };

/**
 * 画布这一层该画什么。没有收好的模块时，原样返回方案的图和位置：画布和以前一模一样。
 * 位置先照整张方案补齐（没存位置的按顺序排第一行），再只留这一层的。
 */
export function moduleScene(graph: CanvasGraph, editor: ModuleEditor, projection: GeometryMap, { inside, level, round, zoom, held }: ModuleSceneOptions): ModuleScene {
  const { positions, edgeCurves: curves = {} } = editor, modules = collectedModules(graph, editor.groups);
  if (!modules.length) return { graph, projection, positions, edgeCurves: curves, cards: [], blocks: [], wires: NO_WIRES, strays: NO_STRAYS, inside: null };
  const board = { graph, groups: modules }, { wires, strays } = moduleWires(board), open = openModulePorts(board);
  const all = placed(graph, positions), here = modules.find(item => item.module === inside);
  const gap = (module: ModuleKind, port: ModulePort) => { const item = open.find(entry => entry.module === module && entry.port.id === port.id); return item ? { missing: item.missing, text: item.text } : {}; };
  const layer = wires.filter(wire => wire.inside === (here?.module ?? null)), node = (id: string, kind: string): CanvasGraph['nodes'][number] => ({ id, kind, version: CANVAS_VERSION, config: {} });
  /** 有线接着的口，里外哪一头都算：还没到时候也露出来。 */
  const wired = (module: ModuleKind) => wires.flatMap(wire => [wire.from, wire.to]).filter(end => end.nodeId === moduleCardId(module)).map(end => end.port);
  const edgeOf = new Map(graph.edges.map(edge => [edge.id, edge]));
  const draw = (wire: ModuleWire): CanvasEdge => edgeOf.get(wire.id) ?? { id: wire.id, kind: wire.kind, from: sceneEndpoint(wire.from, here?.module ?? null), to: sceneEndpoint(wire.to, here?.module ?? null) };
  const shown = new Map(layer.map(wire => [wire.id, wire])), curvesOf = (edges: readonly CanvasEdge[]) => Object.fromEntries(edges.flatMap(edge => edgeOf.get(edge.id) === edge && curves[edge.id] ? [[edge.id, curves[edge.id]!]] : []));
  if (here) {
    const members = graph.nodes.filter(item => here.nodeIds.includes(item.id)), edges = layer.map(draw), own = new Map(members.map(item => [item.id, projection.get(item.id)!]));
    const sized = modulePorts(here.module, { level, round }, wired(here.module)).map(port => {
      const missing = gap(here.module, port), role = port.direction === 'input' ? '输入' : '输出';
      return { id: moduleBlockId(here.module, port.id), module: here.module, port, ...missing, geometry: moduleBlockGeometry({ ...plain(port), direction: port.direction === 'input' ? 'output' : 'input' }, port.name, missing.missing ? `${role}\u3000${missingLabel(port, missing.missing)}` : role) };
    });
    const at = blockPositions(members.map(item => ({ id: item.id, ...all[item.id]!, geometry: own.get(item.id)! })), sized, edges), blocks = sized.map((block): ModuleBlock => ({ ...block, position: held?.[block.id] ?? at[block.id]! }));
    return {
      graph: { ...graph, nodes: [...members, ...blocks.map(block => node(block.id, block.port.direction === 'input' ? MODULE_INPUT_KIND : MODULE_OUTPUT_KIND))], edges, entryNodeId: members.some(item => item.id === graph.entryNodeId) ? graph.entryNodeId : null },
      projection: new Map([...own, ...blocks.map(block => [block.id, block.geometry] as const)]),
      positions: { ...Object.fromEntries(members.map(item => [item.id, all[item.id]!])), ...Object.fromEntries(blocks.map(block => [block.id, block.position])) },
      edgeCurves: curvesOf(edges), cards: [], blocks, wires: shown, strays: NO_STRAYS, inside: here.module,
    };
  }
  const gathered = new Set(modules.flatMap(item => item.nodeIds)), outer = graph.nodes.filter(item => !gathered.has(item.id));
  const cards = modules.map(({ module, name, nodeIds }): ModuleCard => {
    const id = moduleCardId(module), outside = new Set(layer.flatMap(wire => [wire.from, wire.to]).filter(end => end.nodeId === id).map(end => end.port));
    const ports: ModuleCardPort[] = [
      ...modulePorts(module, { level, round }, wired(module)).map(port => ({ ...plain(port), label: port.name, ...gap(module, port), ...(port.since?.level === level && port.since.round === round && !outside.has(port.id) ? { fresh: true as const } : {}) })),
      ...strays.flatMap((edge): ModuleCardPort[] => {
        const side = (end: CanvasEndpoint, direction: 'input' | 'output') => moduleHolding(modules, end.nodeId) === module ? [{ name: strayPort(edge.id), label: STRAY_LABEL, direction, type: canvasPort(graph, end, direction)?.type ?? (edge.kind === 'control' ? 'control' : 'text'), required: false }] : [];
        return [...side(edge.to, 'input'), ...side(edge.from, 'output')];
      }),
    ];
    return { id, module, name, nodeIds, ports, position: cardOrigin(nodeIds, all), geometry: moduleGeometry(ports, name, zoom, port => (port as ModuleCardPort).label) };
  });
  const strayEnd = (edge: CanvasEdge, end: CanvasEndpoint): CanvasEndpoint => { const module = moduleHolding(modules, end.nodeId); return module ? { nodeId: moduleCardId(module), port: strayPort(edge.id) } : end; };
  const edges = [...layer.map(draw), ...strays.map(edge => ({ ...edge, from: strayEnd(edge, edge.from), to: strayEnd(edge, edge.to) }))];
  return {
    graph: { ...graph, nodes: [...outer, ...cards.map(card => node(card.id, moduleCardKind(card.module)))], edges, entryNodeId: outer.some(item => item.id === graph.entryNodeId) ? graph.entryNodeId : null },
    projection: new Map([...outer.map(item => [item.id, projection.get(item.id)!] as const), ...cards.map(card => [card.id, card.geometry] as const)]),
    positions: { ...Object.fromEntries(outer.map(item => [item.id, all[item.id]!])), ...Object.fromEntries(cards.map(card => [card.id, card.position])) },
    edgeCurves: curvesOf(edges), cards, blocks: [], wires: shown, strays: new Map(strays.map(edge => [edge.id, edge])), inside: null,
  };
}
/** 整理：照画出来的图排，模块卡当一张卡片排，排好以后里面几样跟着卡片挪。返回每一样的新位置。 */
export function arrangeScene(graph: CanvasGraph, scene: Pick<ModuleScene, 'graph' | 'positions' | 'projection' | 'cards'>, before: CanvasEditorState['positions'], maxWidth: number, layout = arrangeCanvas): CanvasEditorState['positions'] {
  const arranged = layout(scene.graph, scene.positions, scene.projection, maxWidth), result = { ...before }, all = placed(graph, before);
  for (const [id, point] of Object.entries(arranged)) {
    const card = scene.cards.find(item => item.id === id);
    if (!card) { result[id] = point; continue; }
    for (const member of card.nodeIds) result[member] = { x: all[member]!.x + point.x - card.position.x, y: all[member]!.y + point.y - card.position.y };
  }
  return result;
}
/** 块上、模块卡上那几个字：差哪一头。 */
export const missingLabel = (port: Pick<ModulePort, 'direction'>, missing: 'outside' | 'inside') => missing === 'outside' ? '外面还没接' : port.direction === 'input' ? '里面还没用上' : '里面还没接';
