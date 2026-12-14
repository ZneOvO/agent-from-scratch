import { InputConsumptionSchema, NextTaskIntentSchema, SaveAcknowledgementSchema, SaveCheckpointSchema, SessionHistorySchema, SessionInputSchema } from '@agent-learning/contracts';
import type { CallRecord, InputConsumption, ModelRequest, NextTaskIntent, SaveAcknowledgement, SaveCheckpoint, SessionExecutionIdentity, SessionHistory, SessionInput, SessionPort } from '@agent-learning/contracts';
import { abortable, fault } from '../src/fault';
import { sessionDigest } from '../src/session';

export interface MemorySessionPortOptions {
  identity: Omit<SessionExecutionIdentity, 'runId'>;
  initial: SessionInput;
  history?: SessionHistory;
  automaticTasksStarted?: number;
  autoAcknowledge?: boolean;
  autoConfirmConsumption?: boolean;
  confirmationTimeoutMs?: number;
  onCheckpoint?(checkpoint: SaveCheckpoint): void | Promise<void>;
}
interface Pending<T> { value: T; resolve(value: T): void; reject(error: unknown): void }
/** Deterministic protocol fake for downstream tests. No production network/model/signing authority.
 * Mutations linearize synchronously; returned persistence promises still model browser barriers.
 */
export class MemorySessionPort implements SessionPort {
  readonly identity;
  readonly requests: { call: CallRecord; request: ModelRequest; inputIds: string[]; groupIds: string[] }[] = [];
  readonly checkpoints: SaveCheckpoint[] = [];
  readonly consumptions: InputConsumption[] = [];
  readonly inputs = new Map<string, SessionInput>();
  readonly commands = new Map<string, { digest: string; inputId: string }>();
  private history: SessionHistory;
  private runId: string | undefined;
  private generation = 1;
  private connected = true;
  private sealed = false;
  private sealedCode = 'SESSION_SAVE_FAILED';
  private ended = false;
  private queuePaused = false;
  private sequence = 0;
  private pendingSaves = new Map<string, Pending<SaveAcknowledgement>>();
  private pendingConsumptions = new Map<string, Pending<InputConsumption>>();
  private connectionWaiters = new Set<() => void>();
  private saved = new Map<string, SaveAcknowledgement>();
  private savePromises = new Map<string, Promise<SaveAcknowledgement>>();
  private claimedIntent: NextTaskIntent | null = null;
  constructor(private readonly options: MemorySessionPortOptions) {
    this.identity = structuredClone(options.identity);
    const initial = SessionInputSchema.parse(options.initial);
    this.inputs.set(initial.inputId, initial);
    this.sequence = initial.sequence;
    this.history = SessionHistorySchema.parse(options.history ?? { workspaceId: this.identity.workspaceId, agentSessionId: this.identity.agentSessionId, revision: 0, groups: [], messages: [], unverifiableGroupIds: [] });
  }
  connection(runId: string) { return { ...this.identity, runId, connectionGeneration: this.generation }; }
  private assert(identity: SessionExecutionIdentity) {
    if (identity.runId !== this.runId || Object.keys(this.identity).some(key => Reflect.get(identity, key) !== Reflect.get(this.identity, key))) throw fault('SESSION_LEASE_STALE', 'Execution identity/fence is stale.', 'cancellation');
    if (this.sealed || this.ended) throw fault(this.sealed ? this.sealedCode : 'SESSION_RUN_ENDED', 'Run is sealed.', 'platform');
  }
  private async wait<T>(promise: Promise<T>, signal: AbortSignal, code: 'SESSION_SAVE_TIMEOUT' | 'SESSION_CONNECTION_TIMEOUT'): Promise<T> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<never>((_resolve, reject) => { timer = setTimeout(() => { this.failPersistence(code); reject(fault(code, 'Confirmation deadline elapsed.', 'platform')); }, this.options.confirmationTimeoutMs ?? 1000); });
    try { return await abortable(Promise.race([promise, timeout]), signal); } finally { clearTimeout(timer); }
  }
  async beforeDispatch(identity: SessionExecutionIdentity, signal: AbortSignal) {
    this.assert(identity);
    if (!this.connected) await this.wait(new Promise<void>(resolve => this.connectionWaiters.add(resolve)), signal, 'SESSION_CONNECTION_TIMEOUT');
    this.assert(identity); signal.throwIfAborted();
    if (this.pendingSaves.size || this.pendingConsumptions.size) throw fault('SESSION_NOT_SAVED', 'Persistence barrier is unresolved.', 'platform');
  }
  async prepareRun(runId: string, signal: AbortSignal) {
    if (this.runId && this.runId !== runId) throw fault('SESSION_WORKSPACE_ACTIVE', 'This port is bound to another Run.', 'configuration');
    this.runId = runId;
    return this.consume(`initial-${runId}`, [...this.inputs.values()].filter(input => input.inputId === this.options.initial.inputId && ['pending', 'paused'].includes(input.state)), signal);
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
      await this.wait(promise, signal, 'SESSION_SAVE_TIMEOUT');
    }
    return structuredClone(consumption);
  }
  confirmConsumption(consumptionId: string, digest: string, generation = this.generation) {
    if (generation !== this.generation) throw fault('SESSION_CONNECTION_STALE', 'Old connection cannot confirm consumption.', 'protocol');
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
    if (this.saved.has(checkpoint.checkpointId)) return { ...structuredClone(this.saved.get(checkpoint.checkpointId)!), connectionGeneration: this.generation };
    const waiting = this.savePromises.get(checkpoint.checkpointId);
    if (waiting) return abortable(waiting, signal);
    if (checkpoint.expectedRevision !== this.history.revision) throw fault('SESSION_REVISION_CONFLICT', 'Save revision conflict.', 'protocol');
    if (!previous) this.checkpoints.push(structuredClone(checkpoint));
    let pending!: Pending<SaveAcknowledgement>;
    const promise = new Promise<SaveAcknowledgement>((resolve, reject) => { pending = { value: { ...this.connection(checkpoint.runId), checkpointId: checkpoint.checkpointId, digest, revision: checkpoint.nextRevision, persisted: true }, resolve, reject }; });
    this.pendingSaves.set(checkpoint.checkpointId, pending);
    const confirmation = this.wait(promise, signal, 'SESSION_SAVE_TIMEOUT');
    void confirmation.catch(() => {}); // A callback can reject before the caller begins awaiting.
    this.savePromises.set(checkpoint.checkpointId, confirmation);
    try { await this.options.onCheckpoint?.(structuredClone(checkpoint)); } catch (error) { this.failPersistence('SESSION_SAVE_FAILED'); throw error; }
    if (this.options.autoAcknowledge !== false && this.connected) this.acknowledge(checkpoint.checkpointId);
    return confirmation;
  }
  acknowledge(checkpointId: string, generation = this.generation) {
    if (!this.connected || generation !== this.generation) throw fault('SESSION_CONNECTION_STALE', 'Old/disconnected connection cannot acknowledge save.', 'protocol');
    const pending = this.pendingSaves.get(checkpointId);
    const checkpoint = this.checkpoints.find(item => item.checkpointId === checkpointId);
    if (!pending || !checkpoint) throw fault('SESSION_SAVE_ACK', 'Unknown checkpoint.', 'protocol');
    this.assert(checkpoint);
    const acknowledgement = SaveAcknowledgementSchema.parse({ ...pending.value, connectionGeneration: generation });
    if (!this.history.groups.some(group => group.messageGroupId === checkpoint.group.messageGroupId)) this.history = SessionHistorySchema.parse({ ...this.history, revision: checkpoint.nextRevision, groups: [...this.history.groups, checkpoint.group], messages: [...this.history.messages, ...checkpoint.group.messages] });
    this.saved.set(checkpointId, acknowledgement); this.pendingSaves.delete(checkpointId); pending.resolve(acknowledgement);
  }
  async nextTask(identity: SessionExecutionIdentity, completedCallId: string, savedRevision: number, signal: AbortSignal) {
    this.assert(identity); signal.throwIfAborted();
    if (this.claimedIntent) return structuredClone(this.claimedIntent);
    if (!this.connected || this.queuePaused) return null;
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
  disconnect() { this.connected = false; this.pauseQueue(); }
  reconnect() { if (this.sealed || this.ended) throw fault('SESSION_RUN_ENDED', 'Cannot reconnect a sealed Run.', 'platform'); this.connected = true; this.generation++; this.pauseQueue(); this.connectionWaiters.forEach(resolve => resolve()); this.connectionWaiters.clear(); return this.connection(this.runId!); }
  failPersistence(code = 'SESSION_SAVE_FAILED') { this.sealed = true; this.sealedCode = code; this.pauseQueue(); for (const [id, input] of this.inputs) if (input.state === 'pending') this.inputs.set(id, { ...input, state: 'paused' }); const error = fault(code, 'Persistence failed.', 'platform'); this.pendingSaves.forEach(pending => pending.reject(error)); this.pendingConsumptions.forEach(pending => pending.reject(error)); this.pendingSaves.clear(); this.pendingConsumptions.clear(); this.connectionWaiters.forEach(resolve => resolve()); this.connectionWaiters.clear(); }
  readHistory() { return structuredClone(this.history); }
}
