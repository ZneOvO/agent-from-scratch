// 只差一根线：断了一根，或者接错了一根，弄好它就全好了。引导说的是它，亮的是它，“帮我做这一步”也只接它，不搬卡、不重排。
// 照画布上看得见的线找（packages/levels/src/module-wires.ts）：外面一段、里面一段各算一根。细案 docs/plans/learner-experience/walk-7-fixes.md 第 2、3 条。
import type { CanvasEdge, CanvasEndpoint, CanvasGraph, CanvasModule, ModuleKind, ModuleSegment, SolutionSpec } from '@agent-learning/contracts';
import { CANVAS_COMPONENTS, isDataOnlyKind } from '../../../../../packages/capabilities/src';
import { MODULES, moduleCardId, moduleOfCard } from '../../../../../packages/levels/src/modules';
import { moduleHolding, moduleWireError, moduleWires } from '../../../../../packages/levels/src/module-wires';
import type { ModuleBoard, ModuleWire } from '../../../../../packages/levels/src/module-wires';
import { foldSession, unfoldSession, wireId } from '../../editor/session-canvas/fold';

export interface MissingWire {
  /** 画布上差的这一段，两头是卡，或者模块的口。 */
  readonly wire: ModuleSegment;
  /** 在哪一层接：外面是 null。 */
  readonly inside: ModuleKind | null;
  /** 接上它，方案里就通了的那一根，卡接卡。通了好几根的，是头一根。 */
  readonly edge: CanvasEdge;
  /** 接好以后的图。 */
  readonly graph: CanvasGraph;
  /** 不是断了，是接错了地方：现在接的是这一根。 */
  readonly instead?: ModuleWire;
}
type Open = CanvasEndpoint & { readonly control: boolean };
const key = ({ nodeId, port }: CanvasEndpoint) => `${nodeId} ${port}`;
/** 这一层能拉出线、能收线的口。模块的口在外面、在里面正好反过来。 */
function endsIn(graph: CanvasGraph, groups: readonly CanvasModule[], layer: ModuleKind | null): { readonly from: readonly Open[]; readonly to: readonly Open[] } {
  const cards = graph.nodes.filter(node => moduleHolding(groups, node.id) === layer).flatMap(node => (CANVAS_COMPONENTS.find(item => item.kind === node.kind)?.ports ?? []).map(({ name, direction, type }) => ({ nodeId: node.id, port: name, control: type === 'control', out: direction === 'output' })));
  const ports = groups.filter(({ module }) => layer === null || module === layer).flatMap(({ module }) => MODULES[module].ports.map(({ id, direction, type }) => ({ nodeId: moduleCardId(module), port: id, control: type === 'control', out: (direction === 'output') === (layer === null) })));
  const all = [...cards, ...ports];
  return { from: all.filter(end => end.out), to: all.filter(end => !end.out) };
}
/** 没有线走到的卡有几张。补对了，一张都不会落下。 */
const stranded = ({ nodes, edges }: CanvasGraph) => nodes.filter(node => !isDataOnlyKind(node.kind) && !edges.some(edge => edge.kind === 'control' && edge.to.nodeId === node.id)).length;
/** 一条路到头的地方：再转一圈、寄出去。两种接法都行，就接到这儿。 */
const ENDS: readonly string[] = ['repeat', 'again', 'done'];

/**
 * 一根一根试：每个空着的出口、每个空着的收数据的口，补上这一根，看 score 认不认。补不好的，再把已经接着的一根一根换个地方试。score 给的是接好了几步，不行就是 null。
 * 一根弄不好，或者本来就不差，是 null。组件里写的字、工具不影响认不认，试的时候不带，省得一遍一遍抄。
 */
export function missingWire(solution: SolutionSpec, groups: readonly CanvasModule[], score: (solution: SolutionSpec) => number | null): MissingWire | null {
  const [main, ...others] = solution.agents, light: SolutionSpec = { ...solution, agents: [{ ...main!, flow: { ...main!.flow, nodes: main!.flow.nodes.map(node => ({ ...node, config: {} })) } }, ...others] };
  if (score(light) !== null) return null;
  const board: ModuleBoard = { graph: foldSession(solution), groups }, { wires, strays } = moduleWires(board), same = (a: CanvasEndpoint, b: CanvasEndpoint) => a.nodeId === b.nodeId && a.port === b.port;
  // 接在模块口上的，顺着别的几段走到两头真的卡。口的另一头还空着，就一根都不通。
  const sources = (end: CanvasEndpoint): CanvasEndpoint[] => moduleOfCard(end.nodeId) ? wires.filter(wire => same(wire.to, end)).flatMap(wire => sources(wire.from)) : [end], targets = (end: CanvasEndpoint): CanvasEndpoint[] => moduleOfCard(end.nodeId) ? wires.filter(wire => same(wire.from, end)).flatMap(wire => targets(wire.to)) : [end];
  const { edges: now } = board.graph, isOutput = (id: string) => board.graph.nodes.some(node => node.id === id && node.kind === 'output');
  /** 接上这一根（instead 是换掉的那根），行不行。 */
  const attempt = (inside: ModuleKind | null, out: Open, into: Open, instead?: ModuleWire): (MissingWire & { readonly rank: readonly number[] })[] => {
    const wire: ModuleSegment = { kind: out.control ? 'control' : 'data', from: { nodeId: out.nodeId, port: out.port }, to: { nodeId: into.nodeId, port: into.port } };
    if (out.nodeId === into.nodeId || moduleWireError(board, wire)) return [];
    const edges = sources(wire.from).flatMap(a => targets(wire.to).map((b): CanvasEdge => ({ id: wireId(wire.kind, a, b), kind: wire.kind, from: a, to: b }))); if (!edges.length) return [];
    const graph = { ...board.graph, edges: [...now.filter(edge => !instead?.edges.includes(edge.id)), ...edges] }, steps = score(unfoldSession(light, graph) as SolutionSpec); if (steps === null) return [];
    return [{ wire, inside, edge: edges[0]!, graph, ...(instead ? { instead } : {}), rank: [-steps, moduleWires({ graph, groups }).strays.length, stranded(graph), ENDS.includes(into.port) || isOutput(into.nodeId) ? 0 : 1] }];
  };
  const layers = [null, ...groups.map(group => group.module)].map(layer => {
    const drawn = [...wires.filter(wire => wire.inside === layer), ...strays], { from, to } = endsIn(board.graph, groups, layer);
    return { layer, drawn, from, to, taken: new Set(drawn.flatMap(wire => [`from ${key(wire.from)}`, `to ${key(wire.to)}`])) };
  });
  const missing = layers.flatMap(({ layer, from, to, taken }) => [
    ...from.filter(end => end.control && !taken.has(`from ${key(end)}`)).flatMap(out => to.filter(end => end.control).flatMap(into => attempt(layer, out, into))),
    ...to.filter(end => !end.control && !taken.has(`to ${key(end)}`)).flatMap(into => from.filter(end => !end.control).flatMap(out => attempt(layer, out, into))),
  ]);
  const found = missing.length ? missing : layers.flatMap(({ layer, from, to }) => wires.filter(wire => wire.inside === layer).flatMap(wire => wire.kind === 'control'
    ? to.filter(end => end.control && !same(end, wire.to)).flatMap(into => attempt(layer, { ...wire.from, control: true }, into, wire))
    : from.filter(end => !end.control && !same(end, wire.from)).flatMap(out => attempt(layer, out, { ...wire.to, control: false }, wire))));
  // 几种都行的，先挑做成的步数多的；再挑每根线都有口可走的、没有卡落下的、接到这条路尽头的。
  const best = found.sort((a, b) => a.rank.map((value, index) => value - b.rank[index]!).find(Boolean) ?? 0)[0];
  if (!best) return null;
  const { rank: _rank, ...rest } = best;
  return rest;
}
