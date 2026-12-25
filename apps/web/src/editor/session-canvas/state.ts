// 会话关的画布打开时长什么样、哪些是带来的、哪些能动。细案第二节“能动什么”“从第四关带过来”。
import { CanvasEditorStateSchema, CANVAS_VERSION } from '@agent-learning/contracts';
import type { CanvasEditorState, CanvasGraph, CapabilityDefinition, DraftSolution, EditorState, FlowSpec, NodeSpec, SolutionSpec } from '@agent-learning/contracts';
import { isDataOnlyKind, teachingComponent } from '../../../../../packages/capabilities/src';
import type { QuantityLimits } from '../../../../../packages/capabilities/src';
import { moduleCardId } from '../../../../../packages/levels/src/modules';
import type { Port } from '../loop/adapter';
import type { WiringScope } from '../session/adapter';
import { projectNodes } from '../sharedcanvas/geometry';
import { arrangeScene, cardOrigin, groupDisplay, plugPorts, withModuleCards } from '../sharedcanvas/group-display';
import type { OpenedEnd } from '../sharedcanvas/group-display';
import { componentTitle, portName } from '../sharedcanvas/visual-model';
import { arrangeCanvas, availablePosition, FLOW_GAP, MODULE_ZOOM, SESSION_WIDTH, SESSION_ZOOM } from '../sharedcanvas/layout';
import { moduleScene } from '../sharedcanvas/module-display';
import type { ModuleScene } from '../sharedcanvas/module-display';
import { arrangeInside } from '../sharedcanvas/module-layout';
import { preservedCanvasFromSession } from '../sharedcanvas/session-adapter';
import { foldSession } from './fold';

/** 带来的组件：第四关那张画布上有的。没有那张画布（直接点进来的演示、换过方案的），就是组件箱里拿不到的那些，加上收她的话、收工具结果的两张“更新”。 */
export function broughtCards(solution: DraftSolution, editor: Pick<EditorState, 'fieldValues'>, limits: QuantityLimits, owns?: (flow: FlowSpec, node: NodeSpec) => boolean): string[] {
  // 第六关起，前一关自己拿的也是带来的：只有这一关的几种算自己拿的。
  if (owns) { const flow = (solution as SolutionSpec).agents[0]!.flow, own = new Set(flow.nodes.filter(node => owns(flow, node)).map(node => node.id)); return foldSession(solution).nodes.filter(node => !own.has(node.id)).map(node => node.id); }
  const graph = foldSession(solution), before = preservedCanvasFromSession(editor as EditorState)?.graph.nodes.map(node => node.id);
  if (before && graph.nodes.some(node => before.includes(node.id))) return graph.nodes.filter(node => before.includes(node.id)).map(node => node.id);
  const first = new Map<string, string>();
  for (const edge of graph.edges) if (edge.kind === 'data' && edge.to.port === 'content') { const from = graph.nodes.find(node => node.id === edge.from.nodeId)!.kind; if (['llm.call', 'tools.execute'].includes(from) && !first.has(from)) first.set(from, edge.to.nodeId); }
  return graph.nodes.filter(node => node.kind === 'round.append' ? [...first.values()].includes(node.id) : !node.kind.startsWith('session.') && limits[node.kind] === undefined).map(node => node.id);
}
/** 写回时照它核对：执行线都能接，带来的组件收数据的口只有 opened 里的能改，能加能删的只有这一关的几种。 */
export function canvasScope(solution: DraftSolution, definitions: readonly CapabilityDefinition[], limits: QuantityLimits, brought: readonly string[], opened: readonly OpenedEnd[]): WiringScope {
  const nodes = solution.agents[0]!.flow.nodes, drawn = new Set(foldSession(solution).nodes.map(node => node.id)), owner = (id: string) => drawn.has(id) ? id : id.slice(0, id.lastIndexOf('/'));
  const editablePorts = nodes.flatMap((node): Port[] => {
    const definition = definitions.find(item => item.id === node.kind && item.version === node.version), inner = !drawn.has(node.id);
    // 清空那一块不画，谁也动不了；另外两块只露“进入”“再次执行”。
    if (!definition || inner && node.id.endsWith('/empty')) return [];
    const port = (kind: Port['kind']) => (name: string): Port => ({ nodeId: node.id, kind, port: name });
    const control = isDataOnlyKind(node.kind) ? [] : [port('entry')('enter'), ...(inner ? [] : definition.exits.map(port('exit')))];
    const free = !brought.includes(owner(node.id));
    return [...control, ...definition.outputs.map(item => port('output')(item.name)), ...definition.inputs.filter(item => free || opened.some(end => end.nodeId === node.id && end.port === item.name && end.direction !== 'output')).map(item => port('input')(item.name))];
  });
  return { definitions, visibleNodeIds: nodes.map(node => node.id), editablePorts, cards: { limits, brought } };
}
/** 画布的样子存在这个名字下面。 */
export const SESSION_CANVAS_FIELD = 'sessionCanvas';
/**
 * 画布打开时的样子。存过就用存的；第一次打开，位置、起的名字、合好的组从第四关那张画布搬过来，视野重新摆。
 * 没有位置的卡找空地方放，不压着别人；一张都没有位置的（直接点进来的演示），整张排一遍。
 */
export function openSessionCanvas(solution: DraftSolution, editor: Pick<EditorState, 'fieldValues'>): CanvasEditorState {
  const graph = foldSession(solution), saved = CanvasEditorStateSchema.safeParse(editor.fieldValues[SESSION_CANVAS_FIELD]), before = preservedCanvasFromSession(editor as EditorState)?.editorState;
  const fresh = { version: CANVAS_VERSION, viewport: { x: 0, y: 0, zoom: 1 }, edgeCurves: {}, selectedNodeIds: [], selectedEdgeIds: [] };
  const state: CanvasEditorState = saved.success ? saved.data : before ? { ...fresh, positions: before.positions, displayNames: before.displayNames, ...(before.groups ? { groups: before.groups } : {}) } : { ...fresh, positions: {}, displayNames: {} };
  return { ...state, positions: settle(graph, state) };
}
/** 模块里面，两边的输入块、输出块各要占一条地方，中间摆卡的横着能用多宽。 */
const INSIDE_WIDTH = SESSION_WIDTH / SESSION_ZOOM - 516;
/** 画布外面一层现在的样子：收好的模块各是一张卡片。口按最多的算，卡片不会比这更高。 */
const outside = (graph: CanvasGraph, editor: Pick<CanvasEditorState, 'positions' | 'groups'>, shapes: ReturnType<typeof projectNodes>): ModuleScene => moduleScene(graph, editor, shapes, { inside: null, level: 5, round: Infinity, zoom: SESSION_ZOOM });
/** 一张都没有位置：整张排一遍。收着的组、模块当一张卡片排；里面几样自己先排好，打开的时候才不乱。 */
function arrangeAll(graph: CanvasGraph, names: CanvasEditorState['displayNames'], groups: NonNullable<CanvasEditorState['groups']>): CanvasEditorState['positions'] {
  const shapes = projectNodes(graph, names, true, SESSION_ZOOM), title = (id: string) => names[id] || componentTitle(graph.nodes.find(node => node.id === id)?.kind ?? ''), kind = (id: string) => graph.nodes.find(node => node.id === id)?.kind;
  const inner = Object.assign({}, ...groups.map(group => { const own = (id: string) => group.nodeIds.includes(id); const inside = { ...graph, nodes: graph.nodes.filter(node => own(node.id)), edges: graph.edges.filter(edge => own(edge.from.nodeId) && own(edge.to.nodeId)) }; return group.module ? arrangeInside(inside, shapes, INSIDE_WIDTH) : arrangeCanvas(inside, {}, shapes); })) as CanvasEditorState['positions'];
  const layer = outside(graph, { positions: inner, groups }, shapes), scene = groupDisplay(layer.graph, { positions: layer.positions, edgeCurves: {}, groups: [...layer.groups] }, layer.projection, SESSION_ZOOM, (id, port) => `${title(id)} · ${portName(kind(id), port)}`, plugPorts(graph));
  return arrangeScene(graph, withModuleCards(scene, layer.cards), inner, SESSION_WIDTH / (layer.cards.length ? MODULE_ZOOM : SESSION_ZOOM));
}
/**
 * 没有位置的卡找地方放：挨着连着它的那张，在线走的方向上；谁也没连，就放到最底下。
 * 算在模块里的，只看这个模块里的几张，外面那张模块卡不跟着动；外面的，把模块当一张卡片躲开。
 */
export function settle(graph: CanvasGraph, { positions, displayNames, groups = [] }: Pick<CanvasEditorState, 'positions' | 'displayNames' | 'groups'>): CanvasEditorState['positions'] {
  const shapes = projectNodes(graph, displayNames), result = { ...positions }, placed = () => graph.nodes.filter(node => result[node.id]);
  if (!placed().length) return arrangeAll(graph, displayNames, groups);
  const moduleOf = (id: string) => groups.find(group => group.module && group.nodeIds.includes(id));
  for (const node of graph.nodes) {
    const component = teachingComponent(node.kind, CANVAS_VERSION);
    if (result[node.id]) continue;
    const module = moduleOf(node.id), mates = placed().filter(item => module?.nodeIds.includes(item.id)), shown = mates.length ? mates : placed(), ids = new Set(shown.map(item => item.id));
    const near = { ...graph, nodes: shown, edges: graph.edges.filter(edge => ids.has(edge.from.nodeId) && ids.has(edge.to.nodeId)) };
    const layer = mates.length ? { graph: near, positions: result, projection: shapes } : outside(near, { positions: result, groups }, shapes);
    const now = layer.graph.nodes.map(item => ({ id: item.id, ...layer.positions[item.id]!, ...layer.projection.get(item.id)! })), own = shapes.get(node.id)!;
    const box = (id: string) => { const holder = mates.length ? undefined : moduleOf(id)?.module; return now.find(item => item.id === (holder ? moduleCardId(holder) : id)); };
    const before = graph.edges.filter(edge => edge.to.nodeId === node.id).map(edge => box(edge.from.nodeId)).find(Boolean), after = graph.edges.filter(edge => edge.from.nodeId === node.id).map(edge => box(edge.to.nodeId)).find(Boolean);
    const origin = before ? { x: before.x + before.width + FLOW_GAP, y: before.y } : after ? { x: after.x - own.width - FLOW_GAP, y: after.y } : { x: Math.min(...now.map(item => item.x)), y: Math.max(...now.map(item => item.y + item.height)) + 60 };
    result[node.id] = availablePosition(layer.graph, layer.positions, component ?? { kind: node.kind, version: CANVAS_VERSION, title: node.kind, minimumLevel: 5, ports: [] }, origin, layer.projection, own);
    if (!mates.length) continue;
    const members = mates.map(item => item.id), was = cardOrigin(members, result), is = cardOrigin([...members, node.id], result);
    for (const id of [...members, node.id]) result[id] = { x: result[id]!.x + was.x - is.x, y: result[id]!.y + was.y - is.y };
  }
  return result;
}
