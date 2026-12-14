import { RunEventSchema } from '@agent-learning/contracts';
import type { CanvasSourceMap, Diagnostic, DisplayEvent, ExecutionEvidence, RunEvent, RunStatus } from '@agent-learning/contracts';

/** Read-only presentation identity. Neither this projection nor its observer can start a Run. */
export interface RuntimeScope { workspaceId: string; documentId: string; sessionId: string; methodId: string }
export type RuntimeNodeState = 'idle' | 'running' | 'receiving' | 'completed' | 'failed' | 'interrupted' | 'unknown';
export interface RuntimeActivation { activationId: string; runtimeNodeId: string; state: Exclude<RuntimeNodeState, 'idle'> }
export interface RuntimeNode { state: RuntimeNodeState; activations: readonly RuntimeActivation[] }
export function activationState(activations: readonly RuntimeActivation[]): RuntimeNodeState {
  const priority: RuntimeNodeState[] = ['failed', 'receiving', 'running', 'unknown', 'interrupted', 'completed'];
  return priority.find(state => activations.some(a => a.state === state)) ?? 'idle';
}
export interface RuntimeProjection {
  scope: RuntimeScope; runId: string; source: 'live' | 'history'; status: RunStatus;
  cursor: number; continuity: 'continuous' | 'gap' | 'snapshot';
  connection: 'connecting' | 'connected' | 'recovering' | 'disconnected';
  nodes: Readonly<Record<string, RuntimeNode>>;
  pathEvidence: 'available' | 'unavailable';
  /** Confirmed user edges only. A producer finishing never lights an unused fan-out. */
  dataEdges: readonly string[]; controlEdges: readonly string[];
}
export const terminalRun = (status: string) => !['queued', 'running'].includes(status);
export const runtimeScopeKey = (scope: RuntimeScope) => JSON.stringify([scope.workspaceId, scope.documentId, scope.sessionId, scope.methodId]);
export const runtimeStateLabel: Record<RuntimeNodeState, string> = { idle: '本轮未执行', running: '执行中', receiving: '接收模型回复', completed: '已执行', failed: '执行失败', interrupted: '执行已停止', unknown: '观察待确认' };

/** Incremental, bounded facts: text deltas are never retained, rendered or written to a draft here. */
export class RuntimeProjector {
  private cursor = 0;
  private lostEvents = false;
  private continuity: RuntimeProjection['continuity'] = 'continuous';
  private connection: RuntimeProjection['connection'] = 'connecting';
  private status: RunStatus;
  private readonly pending = new Map<number, DisplayEvent | RunEvent>();
  private readonly activations = new Map<string, RuntimeActivation>();
  private readonly started = new Set<string>();
  private readonly mapped = new Map<string, string>();
  private readonly dataEdges = new Set<string>();
  private readonly controlEdges = new Set<string>();
  private readonly failedNodes = new Set<string>();
  private changed = true;
  private factsChanged = true;
  private pathEvidence: RuntimeProjection['pathEvidence'] = 'unavailable';
  private cached: RuntimeProjection | undefined;
  constructor(readonly scope: RuntimeScope, readonly runId: string, readonly map: CanvasSourceMap, status: RunStatus, readonly source: 'live' | 'history' = 'live') {
    this.status = status;
    for (const node of map.nodes) this.mapped.set(node.runtimeNodeId, node.userNodeId);
  }
  setConnection(connection: RuntimeProjection['connection']) { if (connection !== this.connection) { this.connection = connection; this.changed = this.factsChanged = true; } }
  setStatus(status: RunStatus) {
    if (terminalRun(this.status) || status === this.status) return;
    this.status = status; this.changed = this.factsChanged = true;
    if (terminalRun(status)) this.pending.clear();
  }
  markGap(lost = false) {
    this.continuity = 'gap'; this.changed = this.factsChanged = true;
    if (lost) {
      this.lostEvents = true;
      for (const [id, a] of this.activations) if (a.state === 'running' || a.state === 'receiving') this.activations.set(id, { ...a, state: 'unknown' });
    }
  }
  retainedGap(fromSeq: number, toSeq: number) {
    if (toSeq <= this.cursor) return;
    this.markGap(true);
    if (fromSeq <= this.cursor + 1) {
      this.cursor = toSeq;
      for (const seq of this.pending.keys()) if (seq <= this.cursor) this.pending.delete(seq);
    }
  }
  ingest(events: readonly (DisplayEvent | RunEvent)[]) {
    // A large *continuous* SSE batch has no queue cost. Only out-of-order waiting
    // events consume the bounded buffer, so terminal facts cannot be truncated.
    for (const event of events) {
      if (event.runId !== this.runId || event.seq <= this.cursor || this.pending.has(event.seq)) continue;
      if (event.seq === this.cursor + 1) {
        this.consume(event);
        while (this.pending.has(this.cursor + 1)) {
          const next = this.pending.get(this.cursor + 1)!; this.pending.delete(next.seq); this.consume(next);
        }
      } else if (this.pending.size < 512) this.pending.set(event.seq, event);
      else this.markGap(true);
    }
    if (this.pending.size) this.markGap();
    else if (this.continuity === 'gap' && !this.lostEvents) { this.continuity = 'continuous'; this.changed = this.factsChanged = true; }
  }
  private consume(event: DisplayEvent | RunEvent) {
    this.cursor = event.seq; this.changed = true;
    const parsed = RunEventSchema.safeParse(event);
    if (!parsed.success) { this.markGap(true); return; }
    const e = parsed.data;
    if (e.type === 'run.completed' || e.type === 'run.status') { this.setStatus(e.payload.status); return; }
    // Terminal is sticky. Late starts cannot revive activity, even with a greater sequence.
    if (terminalRun(this.status) || !e.activationId || !e.nodeId || !this.mapped.has(e.nodeId)) return;
    const old = this.activations.get(e.activationId);
    if (old && old.runtimeNodeId !== e.nodeId) return;
    if (!old && this.activations.size >= 256) { this.markGap(true); return; }
    if (e.type === 'node.started' && !old || e.type === 'node.completed' || e.type === 'model.delta' && old?.state === 'running' || e.type === 'diagnostic' && e.payload.severity === 'error' && e.payload.source !== 'configuration' && old) this.factsChanged = true;
    if (e.type === 'node.started' && !old) { this.started.add(e.activationId); this.activations.set(e.activationId, { activationId: e.activationId, runtimeNodeId: e.nodeId, state: 'running' }); }
    if (e.type === 'node.completed') this.activations.set(e.activationId, { activationId: e.activationId, runtimeNodeId: e.nodeId, state: 'completed' });
    if (e.type === 'model.delta' && old?.state === 'running') this.activations.set(e.activationId, { ...old, state: 'receiving' });
    if (e.type === 'diagnostic' && e.payload.severity === 'error' && e.payload.source !== 'configuration' && old) this.activations.set(e.activationId, { ...old, state: 'failed' });
  }
  /** A matching authoritative snapshot may bridge retained-event gaps; it does not invent starts. */
  reconcile(evidence: ExecutionEvidence | null, status: RunStatus, lastSeq?: number, diagnostics: readonly Diagnostic[] = []) {
    if (evidence && evidence.runId !== this.runId) return;
    this.setStatus(status);
    if (status === 'failed') for (const diagnostic of diagnostics) {
      const userNode = diagnostic.nodeId && this.mapped.get(diagnostic.nodeId);
      if (userNode && diagnostic.severity === 'error' && diagnostic.source !== 'configuration') { this.failedNodes.add(userNode); this.changed = this.factsChanged = true; }
    }
    if (evidence) {
      this.pathEvidence = 'available';
      const producers = new Map(evidence.activations.map(a => [a.activationId, a]));
      for (const a of evidence.activations) if (this.mapped.has(a.nodeId)) {
        const previous = this.activations.get(a.activationId);
        this.activations.set(a.activationId, { activationId: a.activationId, runtimeNodeId: a.nodeId, state: a.outputs !== null && a.exit !== null ? 'completed' : previous?.state === 'unknown' && this.started.has(a.activationId) && !terminalRun(status) ? 'running' : previous?.state ?? 'unknown' });
      }
      for (const edge of this.map.dataEdges) for (const consumer of evidence.activations) {
        if (consumer.nodeId !== edge.consumerNodeId) continue;
        const source = consumer.sources[edge.consumerPort];
        const producer = source?.producerActivationId ? producers.get(source.producerActivationId) : undefined;
        if (source?.ref.kind === 'output' && source.ref.nodeId === edge.producerNodeId && source.ref.port === edge.producerPort && producer?.nodeId === edge.producerNodeId && producer.outputs !== null && Object.hasOwn(producer.outputs, edge.producerPort)) this.dataEdges.add(edge.userEdgeId);
      }
      for (const passed of evidence.controlEdges) {
        const producer = producers.get(passed.fromActivationId);
        if (producer?.nodeId !== passed.from || producer.exit !== passed.exit) continue;
        for (const edge of this.map.edges) if (edge.role === 'control' && edge.userEdgeId !== null && edge.runtimeFrom === passed.from && edge.runtimeExit === passed.exit && edge.runtimeTo === passed.to) this.controlEdges.add(edge.userEdgeId);
      }
      if (lastSeq !== undefined && lastSeq >= this.cursor && this.continuity === 'gap') {
        this.cursor = lastSeq; this.continuity = 'snapshot'; this.lostEvents = false;
        for (const seq of this.pending.keys()) if (seq <= lastSeq) this.pending.delete(seq);
      }
      this.changed = this.factsChanged = true;
    }
  }
  snapshot(): RuntimeProjection {
    if (!this.changed && this.cached) return this.cached;
    if (!this.factsChanged && this.cached) {
      this.changed = false;
      return this.cached = { ...this.cached, cursor: this.cursor };
    }
    const groups: Record<string, RuntimeActivation[]> = {};
    for (const a of this.activations.values()) {
      const user = this.mapped.get(a.runtimeNodeId); if (!user) continue;
      let state = a.state;
      if (state === 'running' || state === 'receiving') {
        if (terminalRun(this.status)) state = 'interrupted';
        else if (this.source === 'history' || this.connection !== 'connected' || this.continuity === 'gap' && !this.lostEvents) state = 'unknown';
      }
      (groups[user] ??= []).push({ ...a, state });
    }
    const nodes: Record<string, RuntimeNode> = {};
    for (const [id, activations] of Object.entries(groups)) {
      const state = activationState(activations), previous = this.cached?.nodes[id];
      nodes[id] = previous?.state === state && previous.activations.length === activations.length && previous.activations.every((a, i) => a.activationId === activations[i]!.activationId && a.state === activations[i]!.state && a.runtimeNodeId === activations[i]!.runtimeNodeId) ? previous : { activations, state };
    }
    if (this.continuity === 'gap') for (const id of this.mapped.values()) if (!nodes[id]) nodes[id] = { state: 'unknown', activations: [] };
    for (const id of this.failedNodes) nodes[id] = { state: 'failed', activations: nodes[id]?.activations ?? [] };
    this.changed = this.factsChanged = false;
    return this.cached = { scope: this.scope, runId: this.runId, source: this.source, status: this.status, cursor: this.cursor, continuity: this.continuity, connection: this.connection, nodes, pathEvidence: this.pathEvidence, dataEdges: [...this.dataEdges], controlEdges: [...this.controlEdges] };
  }
}
