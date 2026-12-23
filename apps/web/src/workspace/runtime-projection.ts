import { MAX_RUN_STEPS, RunEventSchema } from '@agent-learning/contracts';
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
/** 一次激活，带着它属于画布上哪个组件。 */
export interface RuntimeStep { activationId: string; nodeId: string; state: RuntimeActivation['state']; /** 做完这一次，“本轮新增上下文”里有几条。改它的那几次才有。 */ roundCount?: number }
export interface RuntimeProjection {
  scope: RuntimeScope; runId: string; source: 'live' | 'history'; status: RunStatus;
  cursor: number; continuity: 'continuous' | 'gap' | 'snapshot';
  connection: 'connecting' | 'connected' | 'recovering' | 'disconnected';
  nodes: Readonly<Record<string, RuntimeNode>>;
  pathEvidence: 'available' | 'unavailable';
  /** Confirmed user edges only. A producer finishing never lights an unused fan-out. */
  dataEdges: readonly string[]; controlEdges: readonly string[];
  /** 这次运行到现在的每次激活，按开始的先后。nodes 是按组件归好的，看不出先后。 */
  steps: readonly RuntimeStep[];
  /** “本轮新增上下文”里现在有几条：更新一次多一次，循环历史收走就变回 0。 */
  roundCount: number;
  /** 每根走过的线是哪次激活走通的：数据线记收到它的那次，执行线记从它出去的那次。 */
  edgeSteps: Readonly<Record<string, string>>;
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
  private readonly edgeSteps = new Map<string, string>();
  private readonly failedNodes = new Set<string>();
  private readonly roundCounts = new Map<string, number>();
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
    // 走一步就是一次激活，走不过步数上限：再长的运行也记得下，不会当成断线。
    if (!old && this.activations.size >= MAX_RUN_STEPS) { this.markGap(true); return; }
    if (e.type === 'node.started' && !old || e.type === 'node.completed' || e.type === 'model.delta' && old?.state === 'running' || e.type === 'diagnostic' && e.payload.severity === 'error' && e.payload.source !== 'configuration' && old) this.factsChanged = true;
    if (e.type === 'node.started' && !old) { this.started.add(e.activationId); this.activations.set(e.activationId, { activationId: e.activationId, runtimeNodeId: e.nodeId, state: 'running' }); }
    if (e.type === 'node.completed') { this.activations.set(e.activationId, { activationId: e.activationId, runtimeNodeId: e.nodeId, state: 'completed' }); this.countRound(e.activationId, e.nodeId, e.payload.outputs); }
    if (e.type === 'model.delta' && old?.state === 'running') this.activations.set(e.activationId, { ...old, state: 'receiving' });
    if (e.type === 'diagnostic' && e.payload.severity === 'error' && e.payload.source !== 'configuration' && old) this.activations.set(e.activationId, { ...old, state: 'failed' });
  }
  /** “更新本轮上下文”交出加完以后有几条；循环历史清空它的那一步，编译时记着是哪一块。 */
  private countRound(activationId: string, nodeId: string, outputs: Readonly<Record<string, unknown>>) {
    if (typeof outputs.count === 'number') this.roundCounts.set(activationId, outputs.count);
    else if (this.map.nodes.some(node => node.runtimeNodeId === nodeId && node.role === 'round-empty')) this.roundCounts.set(activationId, 0);
  }
  /** 这份记录全不全：看着它开始的每次激活，里面都有。跑到一半取的那份，后面的还没有。 */
  covers(evidence: ExecutionEvidence) { const recorded = new Set(evidence.activations.map(item => item.activationId)); return [...this.started].every(id => recorded.has(id)); }
  private passed(edges: Set<string>, edgeId: string, activationId: string) {
    edges.add(edgeId);
    if (!this.edgeSteps.has(edgeId)) this.edgeSteps.set(edgeId, activationId);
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
        if (a.outputs) this.countRound(a.activationId, a.nodeId, a.outputs);
        this.activations.set(a.activationId, { activationId: a.activationId, runtimeNodeId: a.nodeId, state: a.outputs !== null && a.exit !== null ? 'completed' : previous?.state === 'unknown' && this.started.has(a.activationId) && !terminalRun(status) ? 'running' : previous?.state ?? 'unknown' });
      }
      for (const edge of this.map.dataEdges) for (const consumer of evidence.activations) {
        if (consumer.nodeId !== edge.consumerNodeId) continue;
        const source = consumer.sources[edge.consumerPort];
        const producer = source?.producerActivationId ? producers.get(source.producerActivationId) : undefined;
        if (source?.ref.kind === 'output' && source.ref.nodeId === edge.producerNodeId && source.ref.port === edge.producerPort && producer?.nodeId === edge.producerNodeId && producer.outputs !== null && Object.hasOwn(producer.outputs, edge.producerPort)) this.passed(this.dataEdges, edge.userEdgeId, consumer.activationId);
      }
      for (const passed of evidence.controlEdges) {
        const producer = producers.get(passed.fromActivationId);
        if (producer?.nodeId !== passed.from || producer.exit !== passed.exit) continue;
        for (const edge of this.map.edges) if (edge.role === 'control' && edge.userEdgeId !== null && edge.runtimeFrom === passed.from && edge.runtimeExit === passed.exit && edge.runtimeTo === passed.to) this.passed(this.controlEdges, edge.userEdgeId, passed.fromActivationId);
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
    const groups: Record<string, RuntimeActivation[]> = {}, steps: RuntimeStep[] = [];
    for (const a of this.activations.values()) {
      const user = this.mapped.get(a.runtimeNodeId); if (!user) continue;
      let state = a.state;
      if (state === 'running' || state === 'receiving') {
        if (terminalRun(this.status)) state = 'interrupted';
        else if (this.source === 'history' || this.connection !== 'connected' || this.continuity === 'gap' && !this.lostEvents) state = 'unknown';
      }
      (groups[user] ??= []).push({ ...a, state });
      const roundCount = this.roundCounts.get(a.activationId);
      steps.push({ activationId: a.activationId, nodeId: user, state, ...(roundCount === undefined ? {} : { roundCount }) });
    }
    const nodes: Record<string, RuntimeNode> = {};
    for (const [id, activations] of Object.entries(groups)) {
      const state = activationState(activations), previous = this.cached?.nodes[id];
      nodes[id] = previous?.state === state && previous.activations.length === activations.length && previous.activations.every((a, i) => a.activationId === activations[i]!.activationId && a.state === activations[i]!.state && a.runtimeNodeId === activations[i]!.runtimeNodeId) ? previous : { activations, state };
    }
    if (this.continuity === 'gap') for (const id of this.mapped.values()) if (!nodes[id]) nodes[id] = { state: 'unknown', activations: [] };
    for (const id of this.failedNodes) nodes[id] = { state: 'failed', activations: nodes[id]?.activations ?? [] };
    this.changed = this.factsChanged = false;
    return this.cached = { scope: this.scope, runId: this.runId, source: this.source, status: this.status, cursor: this.cursor, continuity: this.continuity, connection: this.connection, nodes, pathEvidence: this.pathEvidence, dataEdges: [...this.dataEdges], controlEdges: [...this.controlEdges], steps, roundCount: roundCountAt(steps), edgeSteps: Object.fromEntries(this.edgeSteps) };
  }
}

/** 做完这几次，“本轮新增上下文”里有几条。 */
const roundCountAt = (steps: readonly RuntimeStep[]) => steps.findLast(step => step.roundCount !== undefined)?.roundCount ?? 0;
/** 画布上一个做事的组件，每次轮到至少亮多久（experience-interview.md 第十节第 17 条）。 */
export const TURN_MS = 300;
/**
 * 画布放到第几步。真正的运行常常一眨眼就过了几个组件，画面照先后一个一个放。
 * shown 是已经开始放的有几次；held 是最后那次还没亮够时间。只管画面，不碰运行。
 */
export interface RuntimePlayback { readonly runId: string | null; readonly shown: number; readonly since: number; readonly held: boolean }
/** 做事的组件轮到一次。循环历史一次里先存后取，是挨着的两次激活，算同一次。 */
interface RuntimeTurn { nodeId: string; from: number; to: number; active: boolean }
const activeState = (state: RuntimeNodeState) => state === 'running' || state === 'receiving';
function runtimeTurns(runtime: RuntimeProjection, acts: ReadonlySet<string>): RuntimeTurn[] {
  const turns: RuntimeTurn[] = [];
  runtime.steps.forEach((step, at) => {
    if (!acts.has(step.nodeId)) return;
    const last = turns.at(-1);
    if (last?.nodeId === step.nodeId) { last.to = at; last.active ||= activeState(step.state); }
    else turns.push({ nodeId: step.nodeId, from: at, to: at, active: activeState(step.state) });
  });
  return turns;
}
/** 停止、出错、断线、翻看旧记录：画面马上照实显示，不排队。 */
const playable = (runtime: RuntimeProjection) => runtime.source === 'live' && ['queued', 'running', 'completed'].includes(runtime.status)
  && Object.values(runtime.nodes).every(node => node.state !== 'failed' && node.state !== 'interrupted' && node.state !== 'unknown');
const playbackAt = (playback: RuntimePlayback, runId: string): RuntimePlayback => playback.runId === runId ? playback : { runId, shown: 0, since: 0, held: false };
/** 画布刚打开时已经有的都算放过了，不从头再放一遍。 */
export function seenPlayback(runtime: RuntimeProjection | undefined, acts: ReadonlySet<string>): RuntimePlayback {
  return { runId: runtime?.runId ?? null, shown: runtime ? runtimeTurns(runtime, acts).length : 0, since: 0, held: false };
}
/** 到 now 该放到哪一步。没有变化就还回原来那个；wait 是过多少毫秒再来看，不用看就是 null。 */
export function advancePlayback(playback: RuntimePlayback, runtime: RuntimeProjection | undefined, acts: ReadonlySet<string>, now: number): { playback: RuntimePlayback; wait: number | null } {
  if (!runtime) return { playback, wait: null };
  const turns = runtimeTurns(runtime, acts), at = playbackAt(playback, runtime.runId);
  const settle = (shown: number): RuntimePlayback => at.shown === shown && !at.held ? at : { ...at, shown, held: false };
  if (!playable(runtime)) return { playback: settle(turns.length), wait: null };
  const left = at.held ? at.since + TURN_MS - now : 0;
  if (left > 0) return { playback: at, wait: left };
  // 这个真的还没做完就等它，做完时运行会再告诉画布一次。
  if (turns[at.shown - 1]?.active || at.shown >= turns.length) return { playback: settle(at.shown), wait: null };
  return { playback: { runId: at.runId, shown: at.shown + 1, since: now, held: true }, wait: TURN_MS };
}
/** 画布该照着画的运行情况：放到哪一步就只有到那一步为止的事。都放完了就是原来那个。 */
export function playbackView(playback: RuntimePlayback, runtime: RuntimeProjection, acts: ReadonlySet<string>): RuntimeProjection {
  if (!playable(runtime)) return runtime;
  const turns = runtimeTurns(runtime, acts), at = playbackAt(playback, runtime.runId);
  const current = turns[at.shown - 1], busy = current && (at.held || current.active) ? current : null;
  if (!busy && at.shown >= turns.length) return runtime;
  // 正亮着的，画到它为止；它亮完了，后面只给数据的跟着显示，画到下一个做事的之前。
  const until = busy ? busy.to : turns[at.shown]!.from - 1;
  const order = new Map(runtime.steps.map((step, index) => [step.activationId, index]));
  const passed = (edgeId: string, before: number) => { const index = order.get(runtime.edgeSteps[edgeId] ?? ''); return index === undefined || index <= before; };
  const nodes = Object.fromEntries(Object.entries(runtime.nodes).flatMap(([id, node]): [string, RuntimeNode][] => {
    const activations = node.activations.filter(activation => order.get(activation.activationId)! <= until);
    if (busy && id === busy.nodeId) {
      const now = activationState(activations.filter(activation => order.get(activation.activationId)! >= busy.from));
      return [[id, { activations, state: activeState(now) ? now : 'running' }]];
    }
    if (!activations.length) return [];
    return [[id, activations.length === node.activations.length ? node : { activations, state: activationState(activations) }]];
  }));
  return { ...runtime, nodes, roundCount: roundCountAt(runtime.steps.slice(0, until + 1)), dataEdges: runtime.dataEdges.filter(id => passed(id, until)), controlEdges: runtime.controlEdges.filter(id => passed(id, busy ? busy.from - 1 : until)) };
}
