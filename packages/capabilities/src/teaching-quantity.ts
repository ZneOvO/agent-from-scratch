import type { CanvasGraph, Diagnostic } from '@agent-learning/contracts';
import { TEACHING_COMPONENTS } from './teaching';

/** Authoring policy for the first four teaching canvases, not a graph/runtime invariant. */
export const TEACHING_SINGLETON_KINDS: readonly string[] = ['input.current', 'input.history', 'tools.define', 'round.context', 'output'];
export function teachingQuantity(graph: CanvasGraph, kind: string) {
  const nodeIds = graph.nodes.filter(node => node.kind === kind).map(node => node.id);
  const singleton = TEACHING_SINGLETON_KINDS.includes(kind);
  return { nodeIds, count: nodeIds.length, singleton, canAdd: !singleton || nodeIds.length === 0,
    reason: singleton && nodeIds.length ? `本关仅允许一个 ${TEACHING_COMPONENTS.find(component => component.kind === kind)?.title ?? kind}；可定位已有组件。` : '' };
}
export function teachingQuantityDiagnostics(graph: CanvasGraph): Diagnostic[] {
  return TEACHING_SINGLETON_KINDS.flatMap(kind => {
    const quantity = teachingQuantity(graph, kind);
    return quantity.count <= 1 ? [] : quantity.nodeIds.map(nodeId => ({
      code: 'TEACHING_SINGLETON', source: 'configuration' as const, severity: 'error' as const,
      message: `本关仅允许一个 ${TEACHING_COMPONENTS.find(component => component.kind === kind)?.title ?? kind}；现有 ${quantity.count} 个，请手动修复。`,
      nodeId, path: ['nodes', nodeId], retryable: false,
    }));
  });
}
