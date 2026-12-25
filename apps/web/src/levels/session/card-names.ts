// “卡住了”、运行设置里怎么叫一张卡。画布的卡上没有编号，同一种有好几张时说它在哪，学习者才对得上。
import type { CanvasGraph, EditorGroup, SolutionSpec } from '@agent-learning/contracts';
import { isContextCard } from '../../../../../packages/levels/src/context-management';
import { moduleHolding } from '../../../../../packages/levels/src/module-wires';
import { MODULES } from '../../../../../packages/levels/src/modules';
import { componentTitle } from '../../editor/sharedcanvas/visual-model';

/** 先说在哪个模块里、还是外面；同一层还有两张的，说它接在谁后面；实在分不清的，才用编号。names 是学习者起的名字，起过就用它。 */
export function cardNamer(graph: CanvasGraph, groups: readonly EditorGroup[], names: Readonly<Record<string, string>>): (nodeId: string, kind: string) => string {
  const layered = groups.some(group => group.module), place = (id: string) => moduleHolding(groups, id), kindOf = (id: string) => graph.nodes.find(node => node.id === id)!.kind;
  // 很旧的方案里有折不成一张的几块，组件箱里没有，也就没有名字。
  const called = (id: string) => { const kind = kindOf(id), title = names[id] || componentTitle(kind); return title === kind ? '别的卡' : `“${title}”`; };
  /** 执行线从哪接过来，照画布这一层看得见的说：从外面进来的是模块的“进入”，从模块出来的是那个模块。 */
  const before = (id: string): string => {
    const from = graph.edges.find(edge => edge.kind === 'control' && edge.to.nodeId === id)?.from.nodeId; if (from === undefined) return '前面还空着';
    const here = place(id), there = place(from);
    return `接在${here === there ? called(from) : `“${here ? '进入' : MODULES[there!].name}”`}后面`;
  };
  return (nodeId, kind) => {
    if (names[nodeId]) return names[nodeId];
    const title = componentTitle(kind), same = graph.nodes.filter(node => node.kind === kind).map(node => node.id); if (same.length < 2) return title;
    const here = place(nodeId), peers = same.filter(id => place(id) === here), where = !layered ? title : `${here ? `“${MODULES[here].name}”里的` : '外面的'}${/^\w/.test(title) ? ' ' : ''}${title}`;
    if (peers.length < 2) return where;
    const mine = before(nodeId), alike = peers.filter(id => before(id) === mine);
    return alike.length < 2 ? `${where}（${mine}）` : `${where} ${alike.indexOf(nodeId) + 1}`;
  };
}
/** 运行设置里列模型：两张 LLM Call，说哪张在回话、哪张写摘要。写摘要的不止一张，或者画布上没有写摘要的那一串，就说在哪。 */
export function modelNamer(solution: SolutionSpec, cardName: (nodeId: string) => string): (nodeId: string) => string {
  const flow = solution.agents[0]!.flow, calls = flow.nodes.filter(node => node.kind === 'llm.call'), summing = flow.nodes.some(node => ['context.split', 'context.update'].includes(node.kind)) ? calls.filter(node => isContextCard(flow, node)).map(node => node.id) : [];
  return nodeId => calls.length < 2 || !summing.length ? cardName(nodeId) : !summing.includes(nodeId) ? `${componentTitle('llm.call')}（回话）` : summing.length < 2 ? `${componentTitle('llm.call')}（写摘要）` : cardName(nodeId);
}
