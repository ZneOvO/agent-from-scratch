import { CANVAS_VERSION, CanvasEditorStateSchema, CanvasGraphSchema, CANVAS_CURRENT_BUDGET, CanvasBudgetPolicySchema, NEW_MODEL_OUTPUT_TOKENS, type CanvasBudgetPolicy } from '@agent-learning/contracts';
import { connectCanvasEdge, teachingQuantity } from '../../../../../packages/capabilities/src';
import type { ConnectOptions, QuantityLimits } from '../../../../../packages/capabilities/src';
import type { CanvasEditorState, CanvasEdge, CanvasGraph, CanvasNode, CanvasSourceMap, ExecutionEvidence } from '@agent-learning/contracts';
import { ConnectionSelectionsSchema, connectionOptions, modelBinding, newBindingId } from '../../credentials/connection-metadata';
import type { ConnectionSelections } from '../../credentials/connection-metadata';
import { officialConnection, unsetConnection } from '../../credentials/connection-controller';

export interface CanvasDocument { graph: CanvasGraph; editorState: CanvasEditorState; budgetPolicy?: CanvasBudgetPolicy; connectionSelections?: ConnectionSelections }
export const emptyCanvas = (): CanvasDocument => ({ budgetPolicy: CANVAS_CURRENT_BUDGET, graph: { version: CANVAS_VERSION, nodes: [], edges: [], entryNodeId: null, bindings: [] }, editorState: { version: CANVAS_VERSION, positions: {}, viewport: { x: 0, y: 0, zoom: 1 }, edgeCurves: {}, selectedNodeIds: [], selectedEdgeIds: [], displayNames: {} } });
export function parseCanvasDocument(value: unknown): CanvasDocument {
  const object = value as CanvasDocument;
  return { graph: CanvasGraphSchema.parse(object.graph), editorState: CanvasEditorStateSchema.parse(object.editorState), ...(object.budgetPolicy !== undefined ? { budgetPolicy: CanvasBudgetPolicySchema.parse(object.budgetPolicy) } : {}), ...(object.connectionSelections ? { connectionSelections: ConnectionSelectionsSchema.parse(object.connectionSelections) } : {}) };
}
export function defaultConfig(kind: string, bindingId = 'model'): CanvasNode['config'] {
  if (kind === 'llm.call') return { bindingId, maxOutputTokens: NEW_MODEL_OUTPUT_TOKENS, tools: [], requiredCapabilities: [] };
  if (kind === 'system.prompt') return { text: '' };
  if (kind === 'tools.define') return { tools: [] };
  if (kind === 'tools.execute') return { bindings: [] };
  return {};
}
export function removeElements(value: CanvasDocument, nodeIds: readonly string[], edgeIds: readonly string[]): CanvasDocument {
  const graph = { ...value.graph, nodes: value.graph.nodes.filter(n => !nodeIds.includes(n.id)), edges: value.graph.edges.filter(e => !nodeIds.includes(e.from.nodeId) && !nodeIds.includes(e.to.nodeId) && !edgeIds.includes(e.id)), entryNodeId: nodeIds.includes(value.graph.entryNodeId ?? '') ? null : value.graph.entryNodeId };
  const retained = new Set(graph.edges.map(e => e.id));
  const editorState = { ...value.editorState, positions: Object.fromEntries(Object.entries(value.editorState.positions).filter(([id]) => !nodeIds.includes(id))), displayNames: Object.fromEntries(Object.entries(value.editorState.displayNames).filter(([id]) => !nodeIds.includes(id))), edgeCurves: Object.fromEntries(Object.entries(value.editorState.edgeCurves).filter(([id]) => retained.has(id))), selectedNodeIds: [], selectedEdgeIds: [] };
  // Only bindings orphaned by THIS deletion are removed; historical orphans remain intact.
  const removed = new Set(value.graph.nodes.filter(node => nodeIds.includes(node.id) && node.kind === 'llm.call').map(node => node.config.bindingId));
  const orphaned = new Set([...removed].filter(id => !graph.nodes.some(node => node.kind === 'llm.call' && node.config.bindingId === id)));
  graph.bindings = graph.bindings.filter(binding => !orphaned.has(binding.bindingId));
  return { ...value, graph, editorState, ...(value.connectionSelections ? { connectionSelections: Object.fromEntries(Object.entries(value.connectionSelections).filter(([id]) => !orphaned.has(id))) } : {}) };
}
/** Called only inside add/duplicate, after the stable node id has been allocated. */
export function addIndependentNode(value: CanvasDocument, source: CanvasNode, operation: 'new' | 'copy' = 'copy', limits?: QuantityLimits): CanvasDocument {
  const quantity = teachingQuantity(value.graph, source.kind, limits);
  if (!quantity.canAdd) throw new Error(quantity.reason);
  if (source.kind !== 'llm.call') return { ...value, graph: { ...value.graph, nodes: [...value.graph.nodes, source] } };
  const bindingId = newBindingId();
  const old = value.graph.bindings.find(binding => binding.kind === 'model' && binding.bindingId === source.config.bindingId);
  const previous = typeof source.config.bindingId === 'string' ? value.connectionSelections?.[source.config.bindingId] : undefined;
  const connection = previous?.connection ?? (old?.kind === 'model' ? { ...officialConnection(bindingId), endpoint: old.endpoint, model: old.model, options: connectionOptions(old.options) } : unsetConnection(bindingId));
  const selection = ConnectionSelectionsSchema.parse({ [bindingId]: previous ?? { connection, preference: { savedConnectionId: null, autoRestore: false } } });
  return { ...value, ...(operation === 'new' ? { budgetPolicy: CANVAS_CURRENT_BUDGET } : {}), graph: { ...value.graph, nodes: [...value.graph.nodes, { ...source, config: { ...source.config, bindingId, ...(operation === 'new' ? { maxOutputTokens: NEW_MODEL_OUTPUT_TOKENS } : {}) } }], bindings: [...value.graph.bindings, modelBinding(bindingId, connection)] }, connectionSelections: { ...value.connectionSelections, ...selection } };
}
/** Atomically replace wiring, retaining the current edge's points and removing orphan metadata. */
export function connectDocument(value: CanvasDocument, edge: CanvasEdge, replacing?: string, options?: ConnectOptions): CanvasDocument {
  const graph = connectCanvasEdge(value.graph, edge, replacing, options);
  if (graph.edges.length > 512) throw new Error('EDGE_LIMIT');
  const retained = new Set(graph.edges.map(e => e.id));
  // Reconnecting keeps this edge's authored constraints. Only removed/replaced
  // edges lose layout metadata; the user can explicitly reset a conflicted route.
  return { ...value, graph, editorState: { ...value.editorState, edgeCurves: Object.fromEntries(Object.entries(value.editorState.edgeCurves).filter(([id]) => retained.has(id))), selectedEdgeIds: value.editorState.selectedEdgeIds.filter(id => retained.has(id)) } };
}
export interface CanvasObservation { runId: string; status: string; sourceMap: CanvasSourceMap; evidence: ExecutionEvidence }
/** Never join activations from another selected Run. Multiple loop activations remain distinct. */
export function nodeObservations(observation: CanvasObservation | undefined, nodeId: string) {
  if (!observation || observation.runId !== observation.evidence.runId) return [];
  const runtimeIds = new Set(observation.sourceMap.nodes.filter(n => n.userNodeId === nodeId).map(n => n.runtimeNodeId));
  return observation.evidence.activations.filter(a => runtimeIds.has(a.nodeId)).map(a => ({ ...a, ports: observation.sourceMap.ports.filter(p => p.runtimeNodeId === a.nodeId), modelCalls: observation.evidence.modelCalls.filter(c => c.activationId === a.activationId), toolCalls: observation.evidence.toolCalls.filter(c => c.activationId === a.activationId) }));
}
/** Small, atomic snapshot history. A drag is one transaction; selection/viewport do not add steps. */
export class CanvasHistory {
  /** 外面那一层的视野，是学习者自己挪的、缩放的（true），还是画布替他摆的（false）。和撤销记录放在一起：切到别的页再回来，画布重新装一遍，也还认得。刚刷新、还没动过是 undefined。 */
  viewTouched: boolean | undefined;
  private past: CanvasDocument[] = [];
  private future: CanvasDocument[] = [];
  private gesture: CanvasDocument | undefined;
  get canUndo() { return this.past.length > 0; }
  get canRedo() { return this.future.length > 0; }
  begin(value: CanvasDocument) { this.gesture ??= structuredClone(value); }
  record(before: CanvasDocument, after: CanvasDocument) {
    if (this.gesture || JSON.stringify(before) === JSON.stringify(after)) return;
    this.past.push(structuredClone(before)); this.past = this.past.slice(-80); this.future = [];
  }
  end(value: CanvasDocument) { const before = this.gesture; this.gesture = undefined; if (before) this.record(before, value); }
  cancel(value: CanvasDocument) { const before = this.gesture; this.gesture = undefined; return before ?? value; }
  undo(value: CanvasDocument) { const previous = this.past.pop(); if (!previous) return value; this.future.push(structuredClone(value)); return structuredClone(previous); }
  redo(value: CanvasDocument) { const next = this.future.pop(); if (!next) return value; this.past.push(structuredClone(value)); return structuredClone(next); }
  clear() { this.past = []; this.future = []; this.gesture = undefined; }
}
