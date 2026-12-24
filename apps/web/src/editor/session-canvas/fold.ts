// 会话方案和画布上的图来回换。存的、跑的、评测的还是方案，画布照着它画；学习者改了图，再写回去。
// 细案见 docs/plans/learner-experience/session-canvas-spec.md 附录三“折叠和写回”。
//
// “循环历史”在方案里是好几块，画布上合成一张，口和第四关一模一样：
//   <编号>/init    放进第一叠    → “历史上下文”“进入”
//   <编号>/update  接上新添的    → “新增上下文”“再次执行”
//   <编号>/empty   清空本轮新增  → 不画，写回时一定还在
//   <编号>         读整叠        → “消息列表”“继续”
// finish 画成 output。别的一对一。写回只动改过的地方：没改的，换过来再换回去一个字不差。
import { CANVAS_VERSION } from '@agent-learning/contracts';
import type { CanvasEdge, CanvasEditorState, CanvasGraph, DraftSolution, EditorGroup, FlowSpec, InputRef, NodeSpec } from '@agent-learning/contracts';
import { orderCards, restoredCard } from '../../../../../packages/levels/src/session-roles';

type Flow = DraftSolution['agents'][number]['flow'];
interface End { readonly nodeId: string; readonly port: string }
interface FoldedLoop { readonly reader: string; readonly init: string; readonly update: string; readonly empty: string | null }
const mainFlow = (solution: DraftSolution): Flow => solution.agents[0]!.flow;

/** 能折成一张的循环历史。几块之间的线不是编译出来那样的，不折，一块一块照原样画。 */
function foldedLoops(flow: Flow): FoldedLoop[] {
  const only = (id: string) => { const edges = flow.edges.filter(edge => edge.from === id); return edges.length === 1 && edges[0]!.exit === 'next' ? edges[0]!.to : null; };
  const written = (id: string) => flow.nodes.some(node => node.id === id && node.kind === 'state.write');
  return flow.nodes.filter(node => node.kind === 'history.read').flatMap(({ id: reader }) => {
    const init = `${reader}/init`, update = `${reader}/update`, empty = written(`${reader}/empty`) ? `${reader}/empty` : null, inner = empty ?? reader;
    return written(init) && written(update) && only(init) === inner && only(update) === inner && (!empty || only(empty) === reader) ? [{ reader, init, update, empty }] : [];
  });
}
/** 方案里的一块，画在哪张卡上。清空那一块算在“本轮新增上下文”上：运行时它一走，条数就变回 0。 */
export function cardOf(solution: DraftSolution): (nodeId: string) => string {
  const flow = mainFlow(solution), cards = new Map<string, string>(), round = flow.nodes.find(node => node.kind === 'round.context')?.id;
  for (const { reader, init, update, empty } of foldedLoops(flow)) { cards.set(init, reader); cards.set(update, reader); if (empty) cards.set(empty, round ?? reader); }
  return id => cards.get(id) ?? id;
}
/** 线的编号照两头算，不用随机数：同一根线，画多少次都是同一个编号，拐点和选中才跟得上。 */
export const wireId = (kind: CanvasEdge['kind'], from: End, to: End): string => `${kind}/${from.nodeId}:${from.port}/${to.nodeId}:${to.port}`;

/** 方案画成图。 */
export function foldSession(solution: DraftSolution): CanvasGraph {
  const flow = mainFlow(solution), loops = foldedLoops(flow), into = new Map<string, { nodeId: string; data: string; control: string }>(), inner = new Set<string>();
  for (const { reader, init, update, empty } of loops) {
    into.set(init, { nodeId: reader, data: 'initial', control: 'enter' }); into.set(update, { nodeId: reader, data: 'update', control: 'repeat' });
    for (const id of [init, update, ...(empty ? [empty] : [])]) inner.add(id);
  }
  const kindOf = (kind: string) => kind === 'history.read' ? 'history.loop' : kind === 'finish' ? 'output' : kind;
  const wire = (kind: CanvasEdge['kind'], from: End, to: End): CanvasEdge => ({ id: wireId(kind, from, to), kind, from, to });
  const data = flow.nodes.flatMap(node => Object.entries(node.inputs).flatMap(([port, ref]) => {
    if (ref.kind !== 'output' || inner.has(node.id) && !into.has(node.id)) return [];
    const loop = into.get(node.id), from = { nodeId: ref.nodeId, port: ref.port };
    // 出口有两个收东西的口，方案里是同一个：工具结果走一个，别的走“文本”。
    return [wire('data', from, loop ? { nodeId: loop.nodeId, port: loop.data } : { nodeId: node.id, port: node.kind === 'finish' ? ref.port === 'results' ? 'toolResults' : 'text' : port })];
  }));
  const control = flow.edges.flatMap(edge => {
    if (inner.has(edge.from)) return [];
    const loop = into.get(edge.to);
    return [wire('control', { nodeId: edge.from, port: edge.exit }, loop ? { nodeId: loop.nodeId, port: loop.control } : { nodeId: edge.to, port: 'enter' })];
  });
  return {
    version: CANVAS_VERSION, entryNodeId: null, bindings: structuredClone(solution.bindings) as CanvasGraph['bindings'],
    nodes: flow.nodes.filter(node => !inner.has(node.id)).map(node => ({ id: node.id, kind: kindOf(node.kind), version: CANVAS_VERSION, config: structuredClone(node.config) as CanvasGraph['nodes'][number]['config'] })),
    edges: [...data, ...control],
  };
}
/** 图写回方案。只改接线，和加、删卡；带来的组件的设置、模型连接、固定的值都不碰。 */
export function unfoldSession(solution: DraftSolution, graph: CanvasGraph): DraftSolution {
  const result = structuredClone(solution), flow = mainFlow(result), loops = foldedLoops(flow), drawn = foldSession(solution);
  const hidden = new Set(loops.flatMap(({ init, update, empty }) => [init, update, ...(empty ? [empty] : [])])), kept = new Set(graph.nodes.map(node => node.id));
  const gone = new Set(drawn.nodes.filter(node => !kept.has(node.id)).map(node => node.id));
  flow.nodes = flow.nodes.filter(node => !gone.has(node.id));
  // 从组件箱新拿一张 LLM Call，画布会顺手给它配一个新的连接编号。会话关里新的一张用主流程那张的模型，双击它再换：方案不认得的连接，不照着存。
  const bound = new Set<unknown>(solution.bindings.map(binding => binding.bindingId)), settings = (kind: string, config: NodeSpec['config']) => kind === 'llm.call' && !bound.has(config.bindingId) ? {} : config;
  for (const { id, kind, config } of graph.nodes) if (!flow.nodes.some(node => node.id === id)) flow.nodes.push(restoredCard(flow as { nodes: NodeSpec[] }, kind, id, settings(kind, config as NodeSpec['config'])));
  /** 画布上的一个口，在方案里是哪一块的哪个口。 */
  const inside = ({ nodeId, port }: End): End => {
    const loop = loops.find(item => item.reader === nodeId);
    if (loop && (port === 'initial' || port === 'enter')) return { nodeId: loop.init, port: 'value' };
    if (loop && (port === 'update' || port === 'repeat')) return { nodeId: loop.update, port: 'value' };
    return { nodeId, port: flow.nodes.find(node => node.id === nodeId)?.kind === 'finish' ? 'value' : port };
  };
  const wanted = new Map<string, InputRef>(), exits = new Map<string, string>(), key = (nodeId: string, port: string) => JSON.stringify([nodeId, port]);
  for (const edge of graph.edges) {
    const to = inside(edge.to);
    if (edge.kind === 'data') wanted.set(key(to.nodeId, to.port), { kind: 'output', nodeId: edge.from.nodeId, port: edge.from.port });
    else exits.set(key(edge.from.nodeId, edge.from.port), to.nodeId);
  }
  for (const node of flow.nodes) {
    // 清空那一块不画，也就没人动它。
    if (loops.some(loop => loop.empty === node.id)) continue;
    const inputs: Record<string, InputRef> = {};
    for (const [port, ref] of Object.entries(node.inputs)) { const next = wanted.get(key(node.id, port)); if (next) inputs[port] = next; else if (ref.kind !== 'output') inputs[port] = ref; }
    for (const [name, ref] of wanted) { const [nodeId, port] = JSON.parse(name) as [string, string]; if (nodeId === node.id) inputs[port] = ref; }
    node.inputs = inputs;
  }
  const before = JSON.stringify(flow.edges);
  flow.edges = flow.edges.filter(edge => hidden.has(edge.from) || exits.get(key(edge.from, edge.exit)) === edge.to);
  for (const [name, to] of exits) { const [from, exit] = JSON.parse(name) as [string, string]; if (!flow.edges.some(edge => edge.from === from && edge.exit === exit)) flow.edges.push({ from, exit, to }); }
  if (JSON.stringify(flow.edges) !== before || JSON.stringify(flow.nodes) !== JSON.stringify(mainFlow(solution).nodes)) orderCards(flow as FlowSpec);
  return result;
}

/** 学习者新拉的线是随机编号，写回再画一遍就换了编号。拐点和选中跟着换过去，别的样子不动。 */
export function rekeyWires(editor: CanvasEditorState, before: CanvasGraph, after: CanvasGraph): CanvasEditorState {
  const ends = (edge: CanvasEdge) => wireId(edge.kind, edge.from, edge.to), now = new Map(after.edges.map(edge => [ends(edge), edge.id])), renamed = new Map(before.edges.flatMap(edge => { const id = now.get(ends(edge)); return id ? [[edge.id, id] as const] : []; }));
  return {
    ...editor, edgeCurves: Object.fromEntries(Object.entries(editor.edgeCurves).flatMap(([id, points]) => { const next = renamed.get(id); return next ? [[next, points]] : []; })),
    selectedEdgeIds: editor.selectedEdgeIds.flatMap(id => renamed.get(id) ?? []),
  };
}
/** 画布上合的组，换成老接线页认的编号：一张“循环历史”展开成那几块。第六关还没换画布时，从第五关带组过去用它。 */
export function unfoldGroups(solution: DraftSolution, groups: readonly EditorGroup[]): EditorGroup[] {
  const loops = foldedLoops(mainFlow(solution));
  return groups.map(group => ({ ...group, nodeIds: group.nodeIds.flatMap(id => { const loop = loops.find(item => item.reader === id); return loop ? [loop.init, loop.update, ...(loop.empty ? [loop.empty] : []), loop.reader] : [id]; }) }));
}
