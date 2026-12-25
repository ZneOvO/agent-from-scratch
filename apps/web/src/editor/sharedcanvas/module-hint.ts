// 引导说的还是两张真的卡：这一步接谁的哪个口到谁的哪个口。画布自己看这根线现在差哪一段、在哪一层接，
// 该亮哪两个口，还是该先进哪个模块、先回到上一层（modules-tasks.md 第四节“引导的‘去接线’停在外面，把该进的模块圈出来”）。
import type { CanvasEdge, CanvasEndpoint, CanvasGraph, ModuleKind } from '@agent-learning/contracts';
import { canvasConnectionError, canvasPort } from '../../../../../packages/capabilities/src';
import { moduleOfCard } from '../../../../../packages/levels/src/modules';
import { moduleHolding, moduleWires, replaceGraph } from '../../../../../packages/levels/src/module-wires';
import type { ModuleBoard } from '../../../../../packages/levels/src/module-wires';
import { sceneEndpoint } from './module-display';

export interface HintEnd { readonly kind: string; readonly port: string; readonly nodeId?: string }
/** 引导说的是不是画布上这一张。 */
export const hinted = (end: HintEnd, node: { readonly id: string; readonly kind: string }) => end.nodeId ? node.id === end.nodeId : node.kind === end.kind;
export interface WireHint { readonly from: HintEnd; readonly to: HintEnd; readonly cut?: boolean }
export interface SceneHint {
  /** 这一层该亮的口，写成画布上的编号。 */
  readonly outputs: readonly CanvasEndpoint[]; readonly inputs: readonly CanvasEndpoint[];
  /** 要删的那根，在这一层画成哪一根。 */
  readonly cut?: string;
  /** 要先进这个模块；back 是要先回到上一层。 */
  readonly enter?: ModuleKind; readonly back?: true;
  /** 这张卡在外面，要接的在模块里，又没有口可走：先收进去。 */
  readonly join?: { readonly nodeId: string; readonly module: ModuleKind };
}
const NONE: SceneHint = { outputs: [], inputs: [] };
const same = (a: CanvasEndpoint, b: CanvasEndpoint) => a.nodeId === b.nodeId && a.port === b.port;

export function sceneHint(board: ModuleBoard, hint: WireHint | undefined, inside: ModuleKind | null): SceneHint {
  if (!hint) return NONE;
  const { graph, groups } = board, froms = graph.nodes.filter(node => hinted(hint.from, node)), tos = graph.nodes.filter(node => hinted(hint.to, node));
  // 直接说模块的口也行：编号就是模块卡。
  const card = (end: HintEnd) => end.nodeId && moduleOfCard(end.nodeId) ? [{ nodeId: end.nodeId, port: end.port }] : null;
  const outputs = card(hint.from) ?? froms.map(node => ({ nodeId: node.id, port: hint.from.port })), inputs = card(hint.to) ?? tos.map(node => ({ nodeId: node.id, port: hint.to.port }));
  if (!groups.some(group => group.module)) return hint.cut ? { ...NONE, ...cutIn(cutting(graph, outputs, inputs)?.id) } : { outputs, inputs };
  const go = (layer: ModuleKind | null): SceneHint => layer !== null && inside === null ? { ...NONE, enter: layer } : { ...NONE, back: true };
  if (hint.cut) {
    const edge = cutting(graph, outputs, inputs); if (!edge) return NONE;
    const { wires, strays } = moduleWires(board), parts = wires.filter(wire => wire.edges.includes(edge.id)), here = parts.find(wire => wire.inside === inside);
    return here ? { ...NONE, cut: here.id } : parts.length ? go(parts[0]!.inside) : strays.some(item => item.id === edge.id) ? inside === null ? { ...NONE, cut: edge.id } : { ...NONE, back: true } : NONE;
  }
  // 一种卡有好几张、引导没说是哪一张的：哪一对在同一层就亮哪一对，都不在同一层的看第一对。
  const place = (end: CanvasEndpoint) => moduleOfCard(end.nodeId) ? inside : moduleHolding(groups, end.nodeId), near = (ends: readonly CanvasEndpoint[]) => ends.filter(end => place(end) === inside);
  if (near(outputs).length && near(inputs).length) return { outputs: near(outputs).map(end => sceneEndpoint(end, inside)), inputs: near(inputs).map(end => sceneEndpoint(end, inside)) };
  const from = outputs[0], to = inputs[0];
  // 有一头还没放上来：先亮看得见的那一头。
  if (!from || !to) return { outputs: near(outputs).map(end => sceneEndpoint(end, inside)), inputs: near(inputs).map(end => sceneEndpoint(end, inside)) };
  const a = place(from), b = place(to); if (a === b) return go(a);
  const kind = canvasPort(graph, from, 'output')?.type === 'control' ? 'control' as const : 'data' as const, wanted: CanvasEdge = { id: ' hint', kind, from, to };
  // 假装已经接上了，看它会从哪几段走，再看哪几段现在还没有。
  const without = { ...graph, edges: graph.edges.filter(edge => edge.kind !== kind || (kind === 'data' ? !same(edge.to, to) : !same(edge.from, from))) };
  if (canvasConnectionError(without, wanted)) return NONE;
  const next = replaceGraph({ ...without, edges: [...without.edges, wanted] }, groups), route = moduleWires(next).wires.filter(wire => wire.edges.includes(wanted.id)), have = moduleWires(board).wires;
  const missing = route.filter(wire => !have.some(item => item.kind === wire.kind && same(item.from, wire.from) && same(item.to, wire.to)));
  const here = missing.find(wire => wire.inside === inside);
  if (here) return { outputs: [sceneEndpoint(here.from, inside)], inputs: [sceneEndpoint(here.to, inside)] };
  if (missing.length) return go(missing[0]!.inside);
  if (route.length) return NONE;
  // 没有口给它走。外面那张还没接过线，就收进来；接过的，进到里面另拿一张。
  const [outer, module] = a === null ? [from.nodeId, b!] : [to.nodeId, a], loose = !graph.edges.some(edge => edge.from.nodeId === outer || edge.to.nodeId === outer);
  if (a !== null && b !== null) return go(a);
  return inside !== null ? { ...NONE, back: true } : loose ? { ...NONE, join: { nodeId: outer, module } } : { ...NONE, enter: module };
}
/** 要删的是哪一根：两头都对上的；引导只说准了收的那一头，就是接在那个口上的。 */
const cutting = (graph: CanvasGraph, outputs: readonly CanvasEndpoint[], inputs: readonly CanvasEndpoint[]) => { const into = graph.edges.filter(edge => inputs.some(end => same(end, edge.to))); return into.find(edge => outputs.some(end => same(end, edge.from))) ?? into[0]; };
const cutIn = (id: string | undefined): Pick<SceneHint, 'cut'> => id === undefined ? {} : { cut: id };
