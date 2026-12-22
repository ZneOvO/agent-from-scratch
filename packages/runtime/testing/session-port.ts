import { InputConsumptionSchema, NextTaskIntentSchema, SaveAcknowledgementSchema, SaveCheckpointSchema, sessionContextView, SessionHistorySchema, SessionInputSchema } from '@agent-learning/contracts';
import type { CallRecord, CompactionDraft, InputConsumption, MeasuredUsage, ModelRequest, NextTaskIntent, SaveAcknowledgement, SaveCheckpoint, SessionContextArchive, SessionContextPort, SessionExecutionIdentity, SessionHistory, SessionInput, SessionMemoryPort, SessionPort, SessionSkillsPort, SkillSnapshot, MemoryNote } from '@agent-learning/contracts';
import { abortable, fault } from '../src/fault';
import { sessionDigest } from '../src/session';

export interface MemorySessionPortOptions {
  identity: Omit<SessionExecutionIdentity, 'runId'>;
  /** 不写就是不带任务的压缩运行。 */
  initial?: SessionInput;
  /** 写了才有上下文管理。 */
  context?: SessionContextArchive;
  history?: SessionHistory;
  /** 写了才有 Skill 可用列表。每次 list 都照现在的内容返回，测试可以中途改它。 */
  skills?: SkillSnapshot;
  /** 写了才有记忆。每次 notes 都照现在的内容返回，测试可以中途改它。 */
  memory?: MemoryNote[];
  automaticTasksStarted?: number;
  autoAcknowledge?: boolean;
  autoConfirmConsumption?: boolean;
  onCheckpoint?(checkpoint: SaveCheckpoint): void | Promise<void>;
}
interface Pending<T> { value: T; resolve(value: T): void; reject(error: unknown): void }
/** 测试用的会话端口：只在内存里。存盘默认马上完成，也可以让它停在"还没存好"，验证运行确实在等。 */
export class MemorySessionPort implements SessionPort {
  readonly identity;
  readonly requests: { call: CallRecord; request: ModelRequest; inputIds: string[]; groupIds: string[] }[] = [];
  readonly checkpoints: SaveCheckpoint[] = [];
  readonly consumptions: InputConsumption[] = [];
  readonly inputs = new Map<string, SessionInput>();
  readonly commands = new Map<string, { digest: string; inputId: string }>();
  private history: SessionHistory;
  private runId: string | undefined;
  private sealed = false;
  private sealedCode = 'SESSION_SAVE_FAILED';
  private ended = false;
  private queuePaused = false;
  private sequence = 0;
  private pendingSaves = new Map<string, Pending<SaveAcknowledgement>>();
  private pendingConsumptions = new Map<string, Pending<InputConsumption>>();
  private saved = new Map<string, SaveAcknowledgement>();
  private savePromises = new Map<string, Promise<SaveAcknowledgement>>();
  private claimedIntent: NextTaskIntent | null = null;
  readonly usages: MeasuredUsage[] = [];
  readonly compactions: CompactionDraft[] = [];
  readonly context?: SessionContextPort;
  readonly skills?: SessionSkillsPort;
  /** 运行问了几次可用列表。 */
  skillReads = 0;
  readonly memory?: SessionMemoryPort;
  /** 运行取了几次记忆。 */
  memoryReads = 0;
  constructor(private readonly options: MemorySessionPortOptions) {
    this.identity = structuredClone(options.identity);
    if (options.initial) {
      const initial = SessionInputSchema.parse(options.initial);
      this.inputs.set(initial.inputId, initial);
      this.sequence = initial.sequence;
    }
    if (options.skills) this.skills = { list: async identity => { this.assert(identity); this.skillReads++; return structuredClone(options.skills!); } };
    if (options.memory) this.memory = { notes: async identity => { this.assert(identity); this.memoryReads++; return structuredClone(options.memory!); } };
    let context = options.context;
    if (context) this.context = {
      read: async identity => { this.assert(identity); return structuredClone(sessionContextView({ session: this.identity, history: this.history, context })); },
      // 和正式的存储一样：记下来的用量就是“上一次的用量”，同一次运行里后面的“检查用量”读得到。
      recordUsage: async (identity, usage) => { this.assert(identity); this.usages.push(usage); context = { ...context!, usage: { ...usage, runId: identity.runId, compactionId: context!.applied.at(-1) ?? null, at: '2026-12-15T00:00:00.000Z' } }; },
      update: async (identity, draft) => { this.assert(identity); this.compactions.push(draft); context = { ...context!, applied: [...context!.applied, draft.compactionId], compactions: [...context!.compactions, { ...draft, trigger: 'automatic', createdAt: '2026-12-15T00:00:00.000Z' }] }; },
    };
    this.history = SessionHistorySchema.parse(options.history ?? { workspaceId: this.identity.workspaceId, agentSessionId: this.identity.agentSessionId, revision: 0, groups: [], messages: [], unverifiableGroupIds: [] });
  }
  private assert(identity: SessionExecutionIdentity) {
    if (identity.runId !== this.runId || Object.keys(this.identity).some(key => Reflect.get(identity, key) !== Reflect.get(this.identity, key))) throw fault('SESSION_WORKSPACE_ACTIVE', 'Execution identity/fence is stale.', 'cancellation');
    if (this.sealed || this.ended) throw fault(this.sealed ? this.sealedCode : 'SESSION_RUN_ENDED', 'Run is sealed.', 'platform');
  }
  async beforeDispatch(identity: SessionExecutionIdentity, signal: AbortSignal) {
    this.assert(identity);
    this.assert(identity); signal.throwIfAborted();
    if (this.pendingSaves.size || this.pendingConsumptions.size) throw fault('SESSION_NOT_SAVED', 'Persistence barrier is unresolved.', 'platform');
  }
  async prepareRun(runId: string, signal: AbortSignal) {
    if (this.runId && this.runId !== runId) throw fault('SESSION_WORKSPACE_ACTIVE', 'This port is bound to another Run.', 'configuration');
    this.runId = runId;
    return this.consume(`initial-${runId}`, [...this.inputs.values()].filter(input => input.inputId === this.options.initial?.inputId && ['pending', 'paused'].includes(input.state)), signal);
  }
  private async consume(boundaryId: string, pending: SessionInput[], signal: AbortSignal) {
    const identity = { ...this.identity, runId: this.runId! };
    this.assert(identity);
    const old = this.consumptions.find(item => item.boundaryId === boundaryId);
    if (old) return structuredClone(old);
    const inputs = pending.sort((a, b) => a.sequence - b.sequence).map(input => ({ ...input, state: 'consumed' as const, consumedByRunId: this.runId! }));
    const body = { ...identity, consumptionId: `consumption-${boundaryId}`, boundaryId, inputs, savedRevision: this.history.revision, persisted: true as const };
    const consumption = InputConsumptionSchema.parse({ ...body, digest: sessionDigest(body) });
    inputs.forEach(input => this.inputs.set(input.inputId, input));
    this.consumptions.push(consumption);
    if (this.options.autoConfirmConsumption === false) {
      let pendingConfirmation!: Pending<InputConsumption>;
      const promise = new Promise<InputConsumption>((resolve, reject) => { pendingConfirmation = { value: consumption, resolve, reject }; });
      this.pendingConsumptions.set(consumption.consumptionId, pendingConfirmation);
      await abortable(promise, signal);
    }
    return structuredClone(consumption);
  }
  confirmConsumption(consumptionId: string, digest: string) {
    const pending = this.pendingConsumptions.get(consumptionId);
    if (!pending || pending.value.digest !== digest) throw fault('SESSION_SAVE_ACK', 'Consumption confirmation does not match.', 'protocol');
    this.pendingConsumptions.delete(consumptionId); pending.resolve(structuredClone(pending.value));
  }
  async load(identity: SessionExecutionIdentity, signal: AbortSignal) { this.assert(identity); signal.throwIfAborted(); return structuredClone(this.history); }
  async takeSupplements(identity: SessionExecutionIdentity, boundaryId: string, signal: AbortSignal) {
    this.assert(identity);
    return this.consume(boundaryId, [...this.inputs.values()].filter(input => input.kind === 'supplement' && input.runId === identity.runId && input.state === 'pending'), signal);
  }
  async save(raw: SaveCheckpoint, signal: AbortSignal) {
    const checkpoint = SaveCheckpointSchema.parse(raw); this.assert(checkpoint);
    const previous = this.checkpoints.find(item => item.checkpointId === checkpoint.checkpointId);
    if (previous && sessionDigest(previous) !== sessionDigest(checkpoint)) throw fault('SESSION_GROUP_CONFLICT', 'Same checkpoint has different content.', 'protocol');
    const { digest, ...body } = checkpoint;
    if (digest !== sessionDigest(body) || checkpoint.group.contentDigest !== sessionDigest(checkpoint.group.messages)) throw fault('SESSION_GROUP_INVALID', 'Complete checkpoint digest is invalid.', 'protocol');
    if (this.saved.has(checkpoint.checkpointId)) return structuredClone(this.saved.get(checkpoint.checkpointId)!);
    const waiting = this.savePromises.get(checkpoint.checkpointId);
    if (waiting) return abortable(waiting, signal);
    if (checkpoint.expectedRevision !== this.history.revision) throw fault('SESSION_REVISION_CONFLICT', 'Save revision conflict.', 'protocol');
    if (!previous) this.checkpoints.push(structuredClone(checkpoint));
    let pending!: Pending<SaveAcknowledgement>;
    const promise = new Promise<SaveAcknowledgement>((resolve, reject) => { pending = { value: { ...this.identity, runId: checkpoint.runId, connectionGeneration: 1, checkpointId: checkpoint.checkpointId, digest, revision: checkpoint.nextRevision, persisted: true }, resolve, reject }; });
    this.pendingSaves.set(checkpoint.checkpointId, pending);
    const confirmation = abortable(promise, signal);
    void confirmation.catch(() => {}); // A callback can reject before the caller begins awaiting.
    this.savePromises.set(checkpoint.checkpointId, confirmation);
    try { await this.options.onCheckpoint?.(structuredClone(checkpoint)); } catch (error) { this.failPersistence('SESSION_SAVE_FAILED'); throw error; }
    if (this.options.autoAcknowledge !== false) this.acknowledge(checkpoint.checkpointId);
    return confirmation;
  }
  /** 存好了。 */
  acknowledge(checkpointId: string) {
    const pending = this.pendingSaves.get(checkpointId);
    const checkpoint = this.checkpoints.find(item => item.checkpointId === checkpointId);
    if (!pending || !checkpoint) throw fault('SESSION_SAVE_ACK', 'Unknown checkpoint.', 'protocol');
    this.assert(checkpoint);
    const acknowledgement = SaveAcknowledgementSchema.parse(pending.value);
    if (!this.history.groups.some(group => group.messageGroupId === checkpoint.group.messageGroupId)) this.history = SessionHistorySchema.parse({ ...this.history, revision: checkpoint.nextRevision, groups: [...this.history.groups, checkpoint.group], messages: [...this.history.messages, ...checkpoint.group.messages] });
    this.saved.set(checkpointId, acknowledgement); this.pendingSaves.delete(checkpointId); pending.resolve(acknowledgement);
  }
  async nextTask(identity: SessionExecutionIdentity, completedCallId: string, savedRevision: number, signal: AbortSignal) {
    this.assert(identity); signal.throwIfAborted();
    if (this.claimedIntent) return structuredClone(this.claimedIntent);
    if (this.queuePaused) return null;
    if ([...this.inputs.values()].some(input => input.kind === 'supplement' && input.state === 'pending' && input.runId === identity.runId)) throw fault('SESSION_PENDING_SUPPLEMENTS', 'Supplement won the finish race.', 'configuration');
    if (this.history.revision !== savedRevision) throw fault('SESSION_NOT_SAVED', 'Head must be durably saved.', 'protocol');
    if ((this.options.automaticTasksStarted ?? 0) >= 3) { this.pauseQueue(); return null; }
    const input = [...this.inputs.values()].filter(input => input.kind === 'followUp' && input.state === 'pending').sort((a, b) => a.sequence - b.sequence)[0];
    if (!input) return null;
    this.claimedIntent = NextTaskIntentSchema.parse({ ...identity, intentId: `intent-${input.inputId}`, input, savedRevision, completedCallId, automaticTasksStarted: this.options.automaticTasksStarted ?? 0 });
    return structuredClone(this.claimedIntent);
  }
  recordRequest(identity: SessionExecutionIdentity, call: CallRecord, request: ModelRequest, inputIds: readonly string[], groupIds: readonly string[]) {
    this.assert(identity);
    this.requests.push({ call: structuredClone(call), request: structuredClone(request), inputIds: [...inputIds], groupIds: [...groupIds] });
    inputIds.forEach(id => { const input = this.inputs.get(id); if (input && !input.effectiveCallId) this.inputs.set(id, { ...input, effectiveCallId: call.callId }); });
  }
  end(identity: SessionExecutionIdentity, status: string) { if (identity.runId !== this.runId) return; this.ended = true; if (status !== 'completed') this.pauseQueue(); for (const [id, input] of this.inputs) if (input.kind === 'supplement' && input.state === 'pending') this.inputs.set(id, { ...input, state: 'paused' }); }
  submit(input: SessionInput, confirm = true): SessionInput {
    const parsed = SessionInputSchema.parse(input);
    if (parsed.workspaceId !== this.identity.workspaceId || parsed.agentSessionId !== this.identity.agentSessionId) throw fault('SESSION_SCOPE', 'Wrong input session.', 'protocol');
    const digest = sessionDigest({ text: parsed.text, kind: parsed.kind, inputId: parsed.inputId, runId: parsed.runId });
    const previous = this.commands.get(parsed.commandId);
    if (previous) { if (previous.digest !== digest) throw fault('SESSION_COMMAND_CONFLICT', 'Command identity changed body.', 'protocol'); return structuredClone(this.inputs.get(previous.inputId)!); }
    if (this.inputs.has(parsed.inputId)) throw fault('SESSION_COMMAND_CONFLICT', 'Input identity already exists.', 'protocol');
    if (parsed.kind === 'supplement' && (this.ended || parsed.runId !== this.runId)) throw fault('SESSION_RUN_ENDED', 'Supplement arrived after finish or for another Run.', 'configuration');
    if ([...this.inputs.values()].filter(item => item.kind === parsed.kind && ['pending', 'paused', 'pendingSubmit'].includes(item.state)).length >= 3) throw fault('SESSION_QUEUE_FULL', 'Queue already contains three inputs.', 'limit');
    const accepted = { ...parsed, sequence: ++this.sequence, state: confirm ? (this.queuePaused && parsed.kind === 'followUp' ? 'paused' as const : 'pending' as const) : 'pendingSubmit' as const, acceptedAt: confirm ? new Date().toISOString() : null };
    this.inputs.set(accepted.inputId, accepted); this.commands.set(accepted.commandId, { digest, inputId: accepted.inputId }); return structuredClone(accepted);
  }
  confirmInput(inputId: string) { const input = this.inputs.get(inputId)!; if (input.state === 'pendingSubmit') this.inputs.set(inputId, { ...input, state: this.queuePaused && input.kind === 'followUp' ? 'paused' : 'pending', acceptedAt: new Date().toISOString() }); }
  edit(inputId: string, expectedRevision: number, text: string) { const input = this.mutable(inputId, expectedRevision); const next = SessionInputSchema.parse({ ...input, text, revision: input.revision + 1 }); this.inputs.set(inputId, next); return structuredClone(next); }
  withdraw(inputId: string, expectedRevision: number) { const input = this.mutable(inputId, expectedRevision); this.inputs.set(inputId, { ...input, revision: input.revision + 1, state: 'withdrawn' }); }
  private mutable(inputId: string, expectedRevision: number) { const input = this.inputs.get(inputId); if (!input || input.revision !== expectedRevision) throw fault('SESSION_REVISION_CONFLICT', 'Input revision conflict.', 'protocol'); if (!['pending', 'paused'].includes(input.state)) throw fault('SESSION_INPUT_CONSUMED', 'Input can no longer be edited/withdrawn.', 'configuration'); return input; }
  private pauseQueue() { this.queuePaused = true; this.claimedIntent = null; for (const [id, input] of this.inputs) if (input.kind === 'followUp' && input.state === 'pending') this.inputs.set(id, { ...input, state: 'paused' }); }
  failPersistence(code = 'SESSION_SAVE_FAILED') { this.sealed = true; this.sealedCode = code; this.pauseQueue(); for (const [id, input] of this.inputs) if (input.state === 'pending') this.inputs.set(id, { ...input, state: 'paused' }); const error = fault(code, 'Persistence failed.', 'platform'); this.pendingSaves.forEach(pending => pending.reject(error)); this.pendingConsumptions.forEach(pending => pending.reject(error)); this.pendingSaves.clear(); this.pendingConsumptions.clear(); }
  readHistory() { return structuredClone(this.history); }
}
