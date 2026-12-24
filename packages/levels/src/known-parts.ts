// 方案里的每一样，现在还认不认得。组件改过一轮以后，浏览器里存着的旧方案可能用着已经没有了的组件、已经没有了的口；照着它画，整页都会没掉。
// 打开草稿、认通关记录、看以前那次用的方案，都先问这里。认不得的就当没有这一份（旧进度可以作废，见 docs/architecture.md）。
import type { DraftSolution } from '@agent-learning/contracts';
import { createCapabilityRegistry } from '../../capabilities/src';

const registry = createCapabilityRegistry();
/** 组件都还在，线接的口也都还在。只看认不认得，不管接没接对。 */
export function recognised(solution: DraftSolution): boolean {
  return solution.agents.every(({ flow }) => {
    const known = new Map(flow.nodes.map(node => [node.id, registry.getDefinition(node.kind, node.version)]));
    /** 线的那一头：那张卡不在，是没接完，不算认不得。 */
    const has = (id: string, side: 'outputs' | 'exits', port: string) => !known.has(id) || !!known.get(id)?.[side].some((item: string | { name: string }) => (typeof item === 'string' ? item : item.name) === port);
    return flow.nodes.every(node => { const definition = known.get(node.id); return !!definition && Object.entries(node.inputs).every(([port, ref]) => definition.inputs.some(item => item.name === port) && (ref.kind !== 'output' || has(ref.nodeId, 'outputs', ref.port))); })
      && flow.edges.every(edge => has(edge.from, 'exits', edge.exit));
  });
}
