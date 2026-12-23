import type { CanvasGraph, Diagnostic } from '@agent-learning/contracts';
import { CANVAS_COMPONENTS, TEACHING_COMPONENTS } from './teaching';

/** Authoring policy for the first four teaching canvases, not a graph/runtime invariant. */
export const TEACHING_SINGLETON_KINDS: readonly string[] = ['input.current', 'input.history', 'tools.define', 'round.context', 'output'];
/** 每种最多几张。会话关由关卡给，没写的就是带来的，一张也不能再加；第 1–4 关不给，照上面那张单子。 */
export type QuantityLimits = Readonly<Record<string, number>>;
export function teachingQuantity(graph: CanvasGraph, kind: string, limits?: QuantityLimits) {
  const nodeIds = graph.nodes.filter(node => node.kind === kind).map(node => node.id);
  if (limits) {
    const limit = limits[kind] ?? 0, title = CANVAS_COMPONENTS.find(component => component.kind === kind)?.title ?? kind, canAdd = nodeIds.length < limit;
    return { nodeIds, count: nodeIds.length, limit, singleton: limit === 1, canAdd, reason: canAdd ? '' : limit ? `“${title}”最多放 ${limit} 张，已经放满了。` : `这一关不用再放“${title}”。` };
  }
  const singleton = TEACHING_SINGLETON_KINDS.includes(kind);
  return { nodeIds, count: nodeIds.length, limit: singleton ? 1 : null, singleton, canAdd: !singleton || nodeIds.length === 0,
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
