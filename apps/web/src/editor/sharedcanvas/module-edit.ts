// 画布上动模块：接线、删线、删卡、收成模块、往里添卡。里外两段线怎么算，都在 packages/levels/src/module-wires.ts；
// 这里只管把结果写回画布的编辑状态（位置、手调的线、选中的）。没有收好的模块时，和以前走同一条路。
import type { CanvasEditorState, CanvasGraph, ModuleKind, ModuleSegment } from '@agent-learning/contracts';
import type { ConnectOptions } from '../../../../../packages/capabilities/src';
import { connectModuleWire, cutModuleWires, dropModuleCards, moduleWireError, regroup, replaceGraph } from '../../../../../packages/levels/src/module-wires';
import type { ModuleBoard } from '../../../../../packages/levels/src/module-wires';
import { moduleHome, moduleTakes } from '../../../../../packages/levels/src/modules';
import type { Recognised } from '../../../../../packages/levels/src/modules';
import { addToModule, collectModule } from '../groups';
import type { EditorGroup } from '../groups';
import { cardOrigin, placed } from './group-display';
import type { CanvasPoint } from './geometry';
import { connectDocument, removeElements } from './state';
import type { CanvasDocument } from './state';

export const boardOf = (value: CanvasDocument): ModuleBoard => ({ graph: value.graph, groups: value.editorState.groups ?? [] });
export const hasModules = (value: Pick<CanvasDocument, 'editorState'>): boolean => value.editorState.groups?.some(group => group.module) ?? false;
const withGroups = (value: CanvasDocument, groups: readonly EditorGroup[]): CanvasDocument => ({ ...value, editorState: { ...value.editorState, groups: [...groups] } });
/** 方案里没有了的线，手调的弯和选中都不留。 */
const keepLive = (editorState: CanvasEditorState, graph: CanvasGraph): CanvasEditorState => { const live = new Set(graph.edges.map(edge => edge.id)); return { ...editorState, edgeCurves: Object.fromEntries(Object.entries(editorState.edgeCurves).filter(([id]) => live.has(id))), selectedEdgeIds: editorState.selectedEdgeIds.filter(id => live.has(id)) }; };
const settle = (value: CanvasDocument, { graph, groups }: ModuleBoard): CanvasDocument => ({ ...value, graph, editorState: { ...keepLive(value.editorState, graph), groups: [...groups] } });

/** 能不能接。能接是 null。 */
export const wireError = (value: CanvasDocument, wire: ModuleSegment): string | null => moduleWireError(boardOf(value), wire);
export interface WireOptions extends ConnectOptions { /** 换掉画面上的这一根。 */ readonly replacing?: string | undefined; /** 方案里多一根线时先用这个编号；一次多好几根的，后面几根另外编。 */ readonly id: string }
/** 接一根：卡接卡，或者卡接模块的口。接不了就抛代号，画布不变。 */
export function connectWire(value: CanvasDocument, wire: ModuleSegment, { replacing, id, ...options }: WireOptions): CanvasDocument {
  if (!hasModules(value)) return connectDocument(value, { id, ...wire }, replacing, options);
  const used = new Set(value.graph.edges.map(edge => edge.id).filter(edge => edge !== replacing));
  const newId = () => { const next = used.has(id) ? `edge-${crypto.randomUUID()}` : id; used.add(next); return next; };
  const board = connectModuleWire(boardOf(value), wire, { ...options, ...(replacing ? { replacing } : {}), newId });
  if (board.graph.edges.length > 512) throw new Error('EDGE_LIMIT');
  return settle(value, board);
}
/** 删几张卡、几根线。线的编号是画面上的：可以是方案里的，也可以是模块口上的一段。 */
export function removeFromCanvas(value: CanvasDocument, nodeIds: readonly string[], wireIds: readonly string[]): CanvasDocument {
  if (!hasModules(value)) return removeElements(value, nodeIds, wireIds);
  const board = dropModuleCards(cutModuleWires(boardOf(value), wireIds), nodeIds), rest = removeElements(value, nodeIds, []);
  return settle(rest, { graph: { ...rest.graph, edges: board.graph.edges }, groups: board.groups });
}
/** 方案在别处整个换过（替他接好一步）：对不上的半段去掉。两张卡跨着接的，里外两段一起有了。 */
export function reconcile(before: CanvasDocument, after: CanvasDocument): CanvasDocument {
  // 线和卡都没变（只改了配置、位置、名字），接了一头的照旧留着。
  const wired = (graph: CanvasGraph) => JSON.stringify([graph.nodes.map(node => node.id), graph.edges.map(({ id, kind, from, to }) => [id, kind, from, to])]);
  if (!hasModules(after) || before.graph === after.graph || wired(before.graph) === wired(after.graph)) return after;
  const ids = new Set(after.graph.nodes.map(node => node.id)), groups = (after.editorState.groups ?? []).flatMap(group => { const nodeIds = group.nodeIds.filter(id => ids.has(id)); return nodeIds.length === group.nodeIds.length ? [group] : nodeIds.length >= (group.module ? 1 : 2) ? [{ ...group, nodeIds }] : []; });
  return withGroups(after, replaceGraph(after.graph, groups).groups);
}
export function collect(value: CanvasDocument, selected: readonly string[]): { readonly value: CanvasDocument; readonly result: Recognised } {
  const { groups, result } = collectModule(boardOf(value), selected, value.editorState.displayNames);
  return { value: result.ok ? withGroups(value, groups) : value, result };
}
/** 放进这个模块：在里面从组件箱拿的，在外面点“收进”的。 */
export const putInside = (value: CanvasDocument, module: ModuleKind, nodeId: string): CanvasDocument => { const board = boardOf(value); return withGroups(value, regroup(board, addToModule(board.groups, module, nodeId))); };

/** 放在外面的这张，该不该收进哪个收着的模块：该的，卡下面会挂“收进‘X’”。几处都用得上、还说不准的也算，引导可能叫他收进去。 */
export function fitsModule({ graph, groups }: ModuleBoard, nodeId: string): boolean {
  const kept = groups.flatMap(group => group.module ?? []), home = moduleHome(graph, nodeId), kind = graph.nodes.find(node => node.id === nodeId)?.kind ?? '';
  return home === undefined ? kept.some(module => moduleTakes(module, kind)) : home !== null && kept.includes(home);
}
/** 外面那张模块卡摆在哪：里面几张的左上角。 */
export const moduleOrigin = (value: CanvasDocument, module: ModuleKind): CanvasPoint | null => {
  const group = value.editorState.groups?.find(item => item.module === module), ids = group?.nodeIds.filter(id => value.graph.nodes.some(node => node.id === id)) ?? [];
  return ids.length ? cardOrigin(ids, placed(value.graph, value.editorState.positions)) : null;
};
/** 在里面挪了卡，外面那张模块卡不动：整个里面一起挪回来。by 是挪了多远，视野跟着挪，看着就没动。 */
export function keepCardStill(before: CanvasDocument, after: CanvasDocument, module: ModuleKind): { readonly value: CanvasDocument; readonly by: CanvasPoint } {
  const from = moduleOrigin(before, module), to = moduleOrigin(after, module), by = from && to ? { x: from.x - to.x, y: from.y - to.y } : { x: 0, y: 0 };
  return by.x || by.y ? { value: shiftInside(after, module, by), by } : { value: after, by };
}
export function shiftInside(value: CanvasDocument, module: ModuleKind, by: CanvasPoint): CanvasDocument {
  const ids = new Set(value.editorState.groups?.find(item => item.module === module)?.nodeIds), all = placed(value.graph, value.editorState.positions), move = (point: CanvasPoint) => ({ x: point.x + by.x, y: point.y + by.y });
  const within = new Set(value.graph.edges.filter(edge => ids.has(edge.from.nodeId) && ids.has(edge.to.nodeId)).map(edge => edge.id));
  return { ...value, editorState: { ...value.editorState, positions: { ...value.editorState.positions, ...Object.fromEntries(value.graph.nodes.filter(node => ids.has(node.id)).map(node => [node.id, move(all[node.id]!)])) }, edgeCurves: Object.fromEntries(Object.entries(value.editorState.edgeCurves).map(([id, points]) => [id, within.has(id) ? points.map(move) : points])) } };
}
