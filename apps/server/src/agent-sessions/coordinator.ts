import { createHash, randomUUID } from 'node:crypto';
import type { AgentSession, ConfirmConsumptionRequest, ConfirmSessionInputRequest, ConfirmSessionSaveRequest, CreateAgentSessionRequest, Diagnostic, EditSessionInputRequest, EvidenceSource, InputConsumption, JsonObject, ModelRequest, NextTaskIntent, PreparedRun, RuntimeDependencies, RuntimeService, SaveAcknowledgement, SessionArchive, SessionCheckpointBundle, SessionCommandResult, SessionConfigurationSnapshot, SessionConnection, SessionErrorCode, SessionExecutionIdentity, SessionInput, SessionPort, SessionProtocolEvent, SessionRunResponse, SessionRunState, StartSessionRunRequest, SubmitSessionInputRequest, WithdrawSessionInputRequest, WorkspaceRunLease } from '@agent-learning/contracts';
import { ModelResponseSchema, SessionArchiveSchema, SessionCheckpointBundleSchema } from '@agent-learning/contracts';
import { stableJson } from '../../../../packages/capabilities/src/schema';
import { appendArchiveEvidence } from '../../../../packages/authoring/src/session-archive';
import { asContent } from './authentication';
import type { ArchiveAuthenticator, ArchiveContent } from './authentication';

export const SESSION_TIMING = Object.freeze({ heartbeatMs: 5_000, disconnectAfterMs: 15_000, reconnectGraceMs: 30_000, persistenceTimeoutMs: 30_000 });
export type SessionTiming = { [K in keyof typeof SESSION_TIMING]: number };
export const digest = (value: unknown) => createHash('sha256').update(stableJson(value)).digest('hex');
export class SessionFault extends Error {
  readonly diagnostic: Diagnostic;
  constructor(readonly code: SessionErrorCode, readonly status = 409, readonly currentInput: SessionInput | null = null, message: string = code) {
    super(message); this.diagnostic = { code, message, severity: 'error', source: 'protocol', retryable: false, path: [] };
  }
}
function deferred<T>() {
  let resolve!: (value: T) => void, reject!: (error: unknown) => void;
  const promise = new Promise<T>((a, b) => { resolve = a; reject = b; });
  // A barrier may be rejected between two awaited runtime steps. Keep the rejection observed.
  void promise.catch(() => {});
  return { promise, resolve, reject };
}
interface Barrier<T> { value: T; wait: ReturnType<typeof deferred<T>>; deadline: number }
export interface PreparedSession { prepared: PreparedRun; dependencies: RuntimeDependencies; evidence: EvidenceSource; snapshot: SessionConfigurationSnapshot }
export interface CoordinatorOptions {
  runtime: RuntimeService; authenticate(): Promise<ArchiveAuthenticator>;
  prepare(principal: string, request: StartSessionRunRequest, input: SessionInput): Promise<PreparedSession>;
  validPrincipal(principal: string): boolean; legacyActive(principal: string, workspaceId: string): boolean;
  now?: () => number; timing?: SessionTiming;
  interrupt?(runId: string): void;
  afterSupplementBoundary?(kind: 'ordinaryEmpty' | 'ordinaryConsumed' | 'toolBatch', identity: SessionExecutionIdentity): Promise<void>;
  beforeTerminalArchive?(identity: SessionExecutionIdentity): Promise<void>;
}
interface RecordState {
  principal: string; archive: SessionArchive; commands: Map<string, { digest: string; result: Promise<unknown>; state: 'pending' | 'accepted' | 'rejected'; diagnostics: Diagnostic[] }>;
  inputCommands: Map<string, string>; events: SessionProtocolEvent[]; sequence: number; runs: Map<string, RunState>; lastRun: RunState | undefined;
  inputGenerations: Map<string, number>;
}
interface RunState {
  session: RecordState; principal: string; request: StartSessionRunRequest; connection: SessionConnection; lease: WorkspaceRunLease;
  status: SessionRunState['status']; prepared?: PreparedSession; flights: number; stopped: boolean; terminal: boolean; finishing: boolean;
  auto: boolean; tasks: number; lastSeen: number; disconnectedAt: number | null; connected: ReturnType<typeof deferred<void>>;
  consumption: Barrier<InputConsumption> | null; checkpoint: Barrier<SaveAcknowledgement> | null; bundle: SessionCheckpointBundle | null;
  intent: NextTaskIntent | null; requestProofs: Map<string, { request: ModelRequest; inputIds: string[]; groupIds: string[] }>;
  supplementClosed: boolean;
}

/** Single-process command linearization: each mutation reserves its winner before any await. */
export class AgentSessionCoordinator {
  private readonly records = new Map<string, RecordState>();
  private readonly deleted = new Map<string, RecordState>();
  private readonly restores = new Map<string, { digest: string; result: Promise<Awaited<ReturnType<AgentSessionCoordinator['verifyAndRestore']>>> }>();
  private readonly workspaces = new Map<string, RunState>();
  private readonly fences = new Map<string, number>();
  private readonly cookieWorkspaces = new Map<string, Set<string>>();
  private readonly legacy = new Map<string, Map<string, number>>();
  private readonly cancelledStarts = new Set<string>();
  private readonly now: () => number;
  private readonly timing: SessionTiming;
  private readonly chains = new Set<string>();
  constructor(private readonly options: CoordinatorOptions) { this.now = options.now ?? Date.now; this.timing = options.timing ?? SESSION_TIMING; }
  bindWorkspace(principal: string, workspaceId: string) {
    const owned = this.cookieWorkspaces.get(principal) ?? new Set<string>(); owned.add(workspaceId); this.cookieWorkspaces.set(principal, owned);
  }
  legacyEnter(principal: string, workspaceId?: string) {
    // Previous explicit bindings remain authoritative when an old client omits or changes its header.
    const previous = this.cookieWorkspaces.get(principal) ?? new Set<string>();
    if ([...previous].some(id => this.workspaces.has(id)) || (workspaceId && this.workspaces.has(workspaceId))) throw new SessionFault('SESSION_WORKSPACE_ACTIVE');
    if (workspaceId) this.bindWorkspace(principal, workspaceId);
    const key = workspaceId ?? '*', map = this.legacy.get(principal) ?? new Map<string, number>();
    map.set(key, (map.get(key) ?? 0) + 1); this.legacy.set(principal, map);
    let released = false;
    return () => { if (released) return; released = true; map.set(key, Math.max(0, (map.get(key) ?? 1) - 1)); };
  }
  private hasLegacy(principal: string, workspaceId: string) {
    return [...(this.legacy.get(principal)?.values() ?? [])].some(count => count > 0) || [...this.legacy.values()].some(map => (map.get(workspaceId) ?? 0) > 0) || this.options.legacyActive(principal, workspaceId);
  }
  own(principal: string, workspaceId: string, agentSessionId: string): RecordState {
    const record = this.records.get(agentSessionId);
    if (!record || record.principal !== principal || record.archive.session.workspaceId !== workspaceId) throw new SessionFault('SESSION_SCOPE', 404);
    return record;
  }
  command<T>(record: RecordState, commandId: string, body: unknown, action: () => T | Promise<T>): Promise<T> {
    const fingerprint = digest(body), prior = record.commands.get(commandId);
    if (prior) { if (prior.digest !== fingerprint) throw new SessionFault('SESSION_COMMAND_CONFLICT'); return prior.result as Promise<T>; }
    if (record.commands.size >= 4096) throw new SessionFault('SESSION_QUEUE_FULL', 429);
    // Invoke synchronously: edit/withdraw/consume and stop/continue cannot cross an async scheduling gap.
    let result: Promise<T>;
    try { result = Promise.resolve(action()); } catch (error) { result = Promise.reject(error); }
    const entry = { digest: fingerprint, result, state: 'pending' as 'pending' | 'accepted' | 'rejected', diagnostics: [] as Diagnostic[] };
    void result.then(() => { entry.state = 'accepted'; }, error => { entry.state = 'rejected'; entry.diagnostics = error instanceof SessionFault ? [error.diagnostic] : []; });
    record.commands.set(commandId, entry); return result;
  }
  create(principal: string, body: CreateAgentSessionRequest): Promise<AgentSession> {
    if (this.deleted.has(body.agentSessionId)) throw new SessionFault('SESSION_COMMAND_CONFLICT');
    const existing = this.records.get(body.agentSessionId);
    if (existing) return this.command(this.own(principal, body.workspaceId, body.agentSessionId), body.commandId, body, () => { throw new SessionFault('SESSION_COMMAND_CONFLICT'); });
    this.bindWorkspace(principal, body.workspaceId);
    const timestamp = new Date(this.now()).toISOString();
    const session: AgentSession = { schemaVersion: '1.0.0', workspaceId: body.workspaceId, agentSessionId: body.agentSessionId, levelId: body.levelId, name: body.name, topic: body.topic, revision: 0, createdAt: timestamp, updatedAt: timestamp };
    const record: RecordState = { principal, archive: { schemaVersion: '1.0.0', session, history: { workspaceId: body.workspaceId, agentSessionId: body.agentSessionId, revision: 0, groups: [], messages: [], unverifiableGroupIds: [] }, inputs: [], consumptions: [], evidence: [], reports: [] }, commands: new Map(), inputCommands: new Map(), inputGenerations: new Map(), events: [], sequence: 0, runs: new Map(), lastRun: undefined };
    this.records.set(body.agentSessionId, record); return this.command(record, body.commandId, body, () => structuredClone(session));
  }
  list(principal: string, workspaceId: string, levelId: string) { return { schemaVersion: '1.0.0', sessions: [...this.records.values()].filter(record => record.principal === principal && record.archive.session.workspaceId === workspaceId && record.archive.session.levelId === levelId).map(record => structuredClone(record.archive.session)) }; }
  read(principal: string, workspaceId: string, id: string) { return { schemaVersion: '1.0.0', archive: structuredClone(this.own(principal, workspaceId, id).archive) }; }
  rename(principal: string, body: { workspaceId: string; agentSessionId: string; commandId: string; expectedRevision: number; name: string }) {
    const record = this.own(principal, body.workspaceId, body.agentSessionId);
    return this.command(record, body.commandId, body, () => { this.assertIdle(record); this.revision(record, body.expectedRevision); record.archive.session.name = body.name; record.archive.session.revision++; record.archive.history.revision++; this.touch(record); return structuredClone(record.archive.session); });
  }
  delete(principal: string, body: { workspaceId: string; agentSessionId: string; commandId: string; expectedRevision: number }) {
    const record = this.deleted.get(body.agentSessionId) ?? this.own(principal, body.workspaceId, body.agentSessionId);
    if (record.principal !== principal || record.archive.session.workspaceId !== body.workspaceId) throw new SessionFault('SESSION_SCOPE');
    return this.command(record, body.commandId, body, () => { this.assertIdle(record); this.revision(record, body.expectedRevision); this.deleted.set(body.agentSessionId, record); this.records.delete(body.agentSessionId); });
  }
  private revision(record: RecordState, revision: number) { if (record.archive.session.revision !== revision) throw new SessionFault('SESSION_REVISION_CONFLICT'); }
  private touch(record: RecordState) { record.archive.session.updatedAt = new Date(this.now()).toISOString(); }
  private assertIdle(record: RecordState) { if (this.workspaces.has(record.archive.session.workspaceId)) throw new SessionFault('SESSION_WORKSPACE_ACTIVE'); }
  private input(record: RecordState, id: string) { const input = record.archive.inputs.find(input => input.inputId === id); if (!input) throw new SessionFault('SESSION_SCOPE', 404); return input; }
  private event(run: RunState, type: SessionProtocolEvent['type'], payload: JsonObject = {}, inputId: string | null = null, callId: string | null = null) {
    const record = run.session;
    record.events.push({ schemaVersion: '1.0.0', eventId: randomUUID(), sequence: ++record.sequence, identity: structuredClone(run.connection), activationId: null, type, inputId, callId, checkpointId: run.bundle?.checkpoint.checkpointId ?? null, payload });
    if (record.events.length > 256) record.events.shift();
  }
  private check(run: RunState, connection: SessionConnection, allowTerminal = false) {
    if (Object.keys(run.connection).some(key => key !== 'connectionGeneration' && Reflect.get(connection, key) !== Reflect.get(run.connection, key))) throw new SessionFault('SESSION_LEASE_STALE');
    if (connection.connectionGeneration !== run.connection.connectionGeneration) throw new SessionFault('SESSION_CONNECTION_STALE');
    if (!allowTerminal && (run.terminal || run.stopped || this.workspaces.get(connection.workspaceId) !== run)) throw new SessionFault('SESSION_RUN_ENDED');
  }
  private commandConnection(record: RecordState, connection: SessionConnection | null) {
    const run = this.workspaces.get(record.archive.session.workspaceId);
    if (run) { if (!connection || run.session !== record) throw new SessionFault('SESSION_CONNECTION_STALE'); this.check(run, connection); }
    else if (connection) { const saved = record.runs.get(connection.runId); if (!saved) throw new SessionFault('SESSION_RUN_ENDED'); this.check(saved, connection); }
    return run;
  }
  submit(principal: string, body: SubmitSessionInputRequest) {
    const record = this.own(principal, body.workspaceId, body.agentSessionId);
    return this.command(record, body.commandId, body, () => {
      const run = this.commandConnection(record, body.connection);
      if (record.archive.inputs.some(input => input.inputId === body.inputId)) throw new SessionFault('SESSION_COMMAND_CONFLICT');
      if (body.kind !== 'initial' && !run) throw new SessionFault('SESSION_RUN_ENDED');
      if (body.kind === 'supplement' && run?.supplementClosed) throw new SessionFault('SESSION_RUN_ENDED');
      if (body.kind !== 'initial' && record.archive.inputs.filter(input => input.kind === body.kind && ['pendingSubmit', 'pending', 'paused'].includes(input.state)).length >= 3) throw new SessionFault('SESSION_QUEUE_FULL');
      const input: SessionInput = { inputId: body.inputId, commandId: body.commandId, workspaceId: body.workspaceId, agentSessionId: body.agentSessionId, kind: body.kind, source: body.source, text: body.text, revision: 0, sequence: Math.max(0, ...record.archive.inputs.map(input => input.sequence)) + 1, state: 'pendingSubmit', acceptedAt: null, runId: body.kind === 'supplement' ? run!.connection.runId : null, consumedByRunId: null, effectiveCallId: null };
      record.archive.inputs.push(input); record.inputCommands.set(body.commandId, input.inputId);
      if (run) record.inputGenerations.set(input.inputId, run.connection.connectionGeneration);
      return this.inputResult(body.commandId, input);
    });
  }
  private inputResult(commandId: string, input: SessionInput): SessionCommandResult { return { commandId, state: input.state === 'pendingSubmit' ? 'awaitingPersistence' : 'accepted', input: structuredClone(input), diagnostics: [] }; }
  confirmInput(principal: string, body: ConfirmSessionInputRequest) {
    const record = this.own(principal, body.workspaceId, body.agentSessionId);
    return this.command(record, body.commandId, body, () => {
      const input = this.input(record, body.inputId);
      if (input.revision !== body.revision || input.sequence !== body.sequence) throw new SessionFault('SESSION_REVISION_CONFLICT', 409, structuredClone(input));
      if (input.state === 'pendingSubmit') {
        const run = this.workspaces.get(body.workspaceId);
        if (run && record.inputGenerations.has(input.inputId) && record.inputGenerations.get(input.inputId) !== run.connection.connectionGeneration) throw new SessionFault('SESSION_CONNECTION_STALE', 409, structuredClone(input));
        if (input.kind === 'supplement' && (!run || run.session !== record || run.supplementClosed)) throw new SessionFault('SESSION_RUN_ENDED', 409, structuredClone(input));
        input.state = input.kind !== 'initial' && (!run || run.session !== record || run.stopped || run.terminal || (input.kind === 'followUp' && !run.auto)) ? 'paused' : 'pending';
        input.acceptedAt = new Date(this.now()).toISOString();
        if (run?.session === record) this.event(run, 'input.accepted', asContent({ input }), input.inputId);
      }
      return this.inputResult(body.commandId, input);
    });
  }
  edit(principal: string, body: EditSessionInputRequest | WithdrawSessionInputRequest, withdraw: boolean) {
    const record = this.own(principal, body.workspaceId, body.agentSessionId);
    return this.command(record, body.commandId, body, () => {
      const run = this.commandConnection(record, body.connection); const input = this.input(record, body.inputId);
      if (input.state === 'consumed') throw new SessionFault('SESSION_INPUT_CONSUMED', 409, structuredClone(input));
      if (input.revision !== body.expectedRevision) throw new SessionFault('SESSION_REVISION_CONFLICT', 409, structuredClone(input));
      if (input.state === 'withdrawn') throw new SessionFault('SESSION_INPUT_CONSUMED', 409, structuredClone(input));
      input.revision++; input.commandId = body.commandId;
      if (withdraw) input.state = 'withdrawn';
      else { input.text = (body as EditSessionInputRequest).text; input.state = 'pendingSubmit'; input.acceptedAt = null; }
      if (run) record.inputGenerations.set(input.inputId, run.connection.connectionGeneration);
      record.inputCommands.set(body.commandId, input.inputId); return this.inputResult(body.commandId, input);
    });
  }
  queryCommand(principal: string, workspaceId: string, id: string, commandId: string): SessionCommandResult {
    const record = this.own(principal, workspaceId, id), inputId = record.inputCommands.get(commandId);
    const entry = record.commands.get(commandId);
    if (entry?.state === 'rejected') return { commandId, state: 'rejected', input: inputId ? structuredClone(this.input(record, inputId)) : null, diagnostics: structuredClone(entry.diagnostics) };
    return inputId ? this.inputResult(commandId, this.input(record, inputId)) : { commandId, state: record.commands.has(commandId) ? 'accepted' : 'unknown', input: null, diagnostics: [] };
  }
  start(principal: string, body: StartSessionRunRequest) {
    const record = this.own(principal, body.workspaceId, body.agentSessionId);
    if (this.cancelledStarts.has(`${body.workspaceId}/${body.agentSessionId}/${body.commandId}`)) throw new SessionFault('SESSION_RUN_ENDED');
    return this.command(record, body.commandId, body, async () => {
      if ((await this.options.authenticate()).isCancelledStart(`${body.workspaceId}/${body.agentSessionId}/${body.commandId}`)) throw new SessionFault('SESSION_RUN_ENDED');
      this.assertIdle(record); this.revision(record, body.expectedRevision);
      if (record.archive.session.levelId !== body.levelId || this.hasLegacy(principal, body.workspaceId)) throw new SessionFault('SESSION_WORKSPACE_ACTIVE');
      const input = this.input(record, body.inputId);
      if (!['pending', 'paused'].includes(input.state) || input.kind === 'supplement' || input.acceptedAt === null) throw new SessionFault('SESSION_INPUT_CONSUMED', 409, structuredClone(input));
      const lastFence = this.fences.get(body.workspaceId) ?? 0;
      if (body.runLeaseFence <= lastFence) throw new SessionFault('SESSION_LEASE_STALE');
      if (this.chains.has(body.runChainId)) throw new SessionFault('SESSION_CHAIN_LIMIT');
      this.chains.add(body.runChainId);
      this.fences.set(body.workspaceId, body.runLeaseFence); this.bindWorkspace(principal, body.workspaceId);
      const run = this.allocate(record, principal, body, 0);
      record.inputCommands.set(body.commandId, input.inputId);
      return this.launch(run, input).then(() => this.response(run)).catch(error => { this.stopRun(run, 'failed'); throw error; });
    });
  }
  cancelStart(principal: string, body: { workspaceId: string; agentSessionId: string; commandId: string; startCommandId: string }) {
    const record = this.own(principal, body.workspaceId, body.agentSessionId);
    return this.command<{ schemaVersion: string; commandId: string; state: SessionRunState | null; settled: boolean }>(record, body.commandId, body, () => {
      const cancelledIdentity = `${body.workspaceId}/${body.agentSessionId}/${body.startCommandId}`;
      this.cancelledStarts.add(cancelledIdentity);
      const active = this.workspaces.get(body.workspaceId);
      const run = [...record.runs.values()].find(run => run.request.commandId === body.startCommandId) ?? (active?.session === record && active.request.commandId === body.startCommandId ? active : undefined);
      if (!run || run.connection.runId.startsWith('starting-')) {
        if (run) this.stopRun(run, 'cancelled');
        return this.options.authenticate().then(async authentication => { await authentication.rememberCancelledStart(cancelledIdentity); return { schemaVersion: '1.0.0', commandId: body.commandId, state: null, settled: true }; });
      }
      this.stopRun(run, 'cancelled');
      const response = { schemaVersion: '1.0.0', commandId: body.commandId, state: this.state(run), settled: this.workspaces.get(body.workspaceId) !== run && run.flights === 0 };
      return this.options.authenticate().then(async authentication => { await authentication.rememberCancelledStart(cancelledIdentity); return response; });
    });
  }
  private allocate(record: RecordState, principal: string, body: StartSessionRunRequest, tasks: number): RunState {
    const connection: SessionConnection = { workspaceId: body.workspaceId, agentSessionId: body.agentSessionId, runChainId: body.runChainId, runId: `starting-${randomUUID()}`, runLeaseFence: body.runLeaseFence, connectionGeneration: body.connectionGeneration, configurationFingerprint: body.configurationFingerprint };
    const run: RunState = { session: record, principal, request: body, connection, lease: { ...connection, ownerId: body.ownerId, phase: 'starting', expiresAt: new Date(this.now() + this.timing.disconnectAfterMs + this.timing.reconnectGraceMs).toISOString() }, status: 'starting', flights: 0, stopped: false, terminal: false, finishing: false, auto: true, tasks, lastSeen: this.now(), disconnectedAt: null, connected: deferred<void>(), consumption: null, checkpoint: null, bundle: null, intent: null, requestProofs: new Map(), supplementClosed: false };
    run.connected.resolve(); this.workspaces.set(body.workspaceId, run); record.lastRun = run; return run;
  }
  private async launch(run: RunState, input: SessionInput) {
    const prepared = await this.options.prepare(run.principal, run.request, structuredClone(input));
    if ((await this.options.authenticate()).isCancelledStart(`${run.connection.workspaceId}/${run.connection.agentSessionId}/${run.request.commandId}`)) { this.stopRun(run, 'cancelled'); throw new SessionFault('SESSION_RUN_ENDED'); }
    if (run.stopped || !this.options.validPrincipal(run.principal)) throw new SessionFault('SESSION_RUN_ENDED');
    run.prepared = prepared;
    const flight = async <T>(invoke: () => Promise<T>): Promise<T> => { run.flights++; try { return await invoke(); } finally { run.flights--; if (run.terminal) void this.finalize(run); } };
    const dependencies: RuntimeDependencies = { ...prepared.dependencies, sessionPort: this.port(run),
      model: { ...prepared.dependencies.model, callModel: (binding, request, context) => flight(() => prepared.dependencies.model.callModel(binding, request, context)) },
      tools: { ...prepared.dependencies.tools, invokeTool: (binding, request, context) => flight(() => prepared.dependencies.tools.invokeTool(binding, request, context)) },
    };
    const started = this.options.runtime.start(prepared.prepared, dependencies);
    if (!started.ok) throw new SessionFault('SESSION_WORKSPACE_ACTIVE');
    run.connection.runId = started.value.runId; run.lease.runId = started.value.runId; run.status = 'running'; run.lease.phase = 'running';
    input.runId = started.value.runId; input.state = 'pending'; run.session.runs.set(started.value.runId, run);
    this.event(run, 'session.connection', asContent({ ownerId: run.lease.ownerId, modelWindow: prepared.dependencies.validateModelContext ? 'registeredPreflight' : 'unknown', diagnostics: prepared.dependencies.validateModelContext ? [] : [{ code: 'SESSION_WINDOW_UNVERIFIED', message: 'The actual model token window has not been verified; Unicode wire limits remain enforced.', severity: 'warning', source: 'unsupported_capability', path: [], retryable: false }] }));
    void this.options.runtime.wait(started.value.runId).then(() => this.finalize(run)).catch(() => this.stopRun(run, 'failed'));
  }
  private state(run: RunState): SessionRunState { return { connection: structuredClone(run.connection), lease: structuredClone(run.lease), status: run.status, checkpoint: run.bundle ? structuredClone(run.bundle.checkpoint) : null, consumption: run.consumption ? structuredClone(run.consumption.value) : null, queuePaused: !run.auto }; }
  private response(run: RunState): SessionRunResponse { return { schemaVersion: '1.0.0', state: this.state(run), report: this.options.runtime.getReport(run.connection.runId) ?? null }; }
  run(principal: string, workspaceId: string, id: string, runId: string) {
    const record = this.own(principal, workspaceId, id), active = this.workspaces.get(workspaceId);
    // Preparing successors already own the workspace, before a real runtime Run is allocated.
    // Exact object/identity matching preserves ownership; a caller cannot nominate a placeholder.
    const run = record.runs.get(runId) ?? (active?.principal === principal && active.session === record && active.connection.runId === runId ? active : undefined);
    if (!run) throw new SessionFault('SESSION_RUN_ENDED', 404); return run;
  }
  status(principal: string, workspaceId: string, id: string, runId: string) { return this.response(this.run(principal, workspaceId, id, runId)); }
  workspaceStatus(principal: string, workspaceId: string) {
    const run = this.workspaces.get(workspaceId);
    if (run && run.principal !== principal) throw new SessionFault('SESSION_SCOPE', 403);
    return { schemaVersion: '1.0.0', workspaceId, active: run ? this.state(run) : null };
  }
  heartbeat(principal: string, connection: SessionConnection) { const run = this.run(principal, connection.workspaceId, connection.agentSessionId, connection.runId); this.check(run, connection, true); if (!run.terminal && run.disconnectedAt === null) this.seen(run); return this.response(run); }
  private seen(run: RunState) { run.lastSeen = this.now(); run.lease.expiresAt = new Date(this.now() + this.timing.disconnectAfterMs + this.timing.reconnectGraceMs).toISOString(); }
  reconnect(principal: string, body: { workspaceId: string; agentSessionId: string; runId: string; runLeaseFence: number; previousConnectionGeneration: number; ownerId: string; commandId: string }) {
    const run = this.run(principal, body.workspaceId, body.agentSessionId, body.runId);
    return this.command(run.session, body.commandId, body, () => {
      this.sweep(); if (run.stopped || run.terminal) throw new SessionFault('SESSION_RUN_ENDED');
      if (body.runLeaseFence !== run.connection.runLeaseFence) throw new SessionFault('SESSION_LEASE_STALE');
      if (body.previousConnectionGeneration !== run.connection.connectionGeneration) throw new SessionFault('SESSION_CONNECTION_STALE');
      this.pause(run, false); run.connection.connectionGeneration++; run.lease.connectionGeneration = run.connection.connectionGeneration; run.lease.ownerId = body.ownerId;
      run.disconnectedAt = null; this.seen(run); run.connected.resolve(); this.event(run, 'session.connection', asContent({ ownerId: body.ownerId })); return this.response(run);
    });
  }
  private controlTarget(principal: string, connection: SessionConnection) {
    const run = this.run(principal, connection.workspaceId, connection.agentSessionId, connection.runId); this.check(run, connection, true);
    const active = this.workspaces.get(connection.workspaceId);
    if (!active || active === run) return run;
    if (active.principal !== principal || active.session !== run.session || active.connection.runChainId !== connection.runChainId || active.connection.runLeaseFence !== connection.runLeaseFence) throw new SessionFault('SESSION_RUN_ENDED');
    if (active.connection.connectionGeneration !== connection.connectionGeneration) throw new SessionFault('SESSION_CONNECTION_STALE');
    return active;
  }
  stop(principal: string, connection: SessionConnection) { const run = this.controlTarget(principal, connection); this.stopRun(run, 'cancelled'); if (run.terminal && !run.finishing && this.workspaces.get(connection.workspaceId) === run) void this.finalize(run); return this.response(run); }
  private pause(run: RunState, all: boolean) {
    run.auto = false;
    for (const input of run.session.archive.inputs) if (['pending', 'pendingSubmit'].includes(input.state) && (all || input.kind === 'followUp')) input.state = 'paused';
    this.event(run, 'session.queuePaused', asContent({ all }));
  }
  private stopRun(run: RunState, status: 'failed' | 'cancelled' | 'interrupted', reason?: SessionErrorCode) {
    if (run.terminal) {
      // Runtime completion precedes signing and successor allocation. Stop still closes that gate.
      if (this.workspaces.get(run.connection.workspaceId) === run) { run.stopped = true; run.lease.phase = 'stopping'; this.pause(run, true); }
      return;
    }
    run.stopped = true; run.status = 'stopping'; run.lease.phase = 'stopping'; this.pause(run, true);
    const error = new SessionFault(reason ?? (status === 'interrupted' ? 'SESSION_CONNECTION_TIMEOUT' : 'SESSION_SAVE_FAILED'));
    run.connected.reject(error); run.consumption?.wait.reject(error); run.checkpoint?.wait.reject(error);
    if (run.connection.runId.startsWith('starting-')) { run.terminal = true; run.status = status; if (this.workspaces.get(run.connection.workspaceId) === run) this.workspaces.delete(run.connection.workspaceId); }
    else if (status === 'failed' && (run.consumption || run.checkpoint)) { /* The rejected durable barrier ends the runtime as failed. */ }
    else if (status === 'interrupted' && this.options.interrupt) this.options.interrupt(run.connection.runId);
    else this.options.runtime.cancel(run.connection.runId);
  }
  sweep() {
    for (const run of this.workspaces.values()) {
      if (!this.options.validPrincipal(run.principal)) { this.stopRun(run, 'interrupted'); continue; }
      if (!run.terminal && run.disconnectedAt === null && this.now() - run.lastSeen >= this.timing.disconnectAfterMs) { run.disconnectedAt = run.lastSeen + this.timing.disconnectAfterMs; run.connected = deferred<void>(); this.pause(run, false); }
      if (run.disconnectedAt !== null && this.now() - run.disconnectedAt >= this.timing.reconnectGraceMs) this.stopRun(run, 'interrupted');
      if ((run.consumption && this.now() >= run.consumption.deadline) || (run.checkpoint && this.now() >= run.checkpoint.deadline)) this.stopRun(run, 'failed', 'SESSION_SAVE_TIMEOUT');
    }
  }
  closePrincipal(principal: string) { for (const run of this.workspaces.values()) if (run.principal === principal) this.stopRun(run, 'interrupted'); }
  close() { for (const run of this.workspaces.values()) this.stopRun(run, 'interrupted'); }
  /** Desktop shutdown must include transport and final authenticated archive work. */
  hasActiveWork() { return this.workspaces.size > 0 || [...this.records.values()].some(record => [...record.commands.values()].some(command => command.state === 'pending')); }
  async drain() {
    const deadline = Date.now() + 14_000;
    while (this.hasActiveWork()) {
      if (Date.now() >= deadline) throw new Error('Session archive or transport has not drained.');
      await new Promise(resolve => setTimeout(resolve, 10));
    }
  }
  private async wait<T>(run: RunState, pending: Promise<T>, signal: AbortSignal): Promise<T> {
    if (signal.aborted) throw signal.reason;
    return new Promise<T>((resolve, reject) => {
      const abort = () => { signal.removeEventListener('abort', abort); reject(signal.reason); };
      signal.addEventListener('abort', abort, { once: true });
      pending.then(value => { signal.removeEventListener('abort', abort); resolve(value); }, error => { signal.removeEventListener('abort', abort); reject(error); });
    });
  }
  private async guard(run: RunState, signal: AbortSignal) {
    this.sweep(); if (run.stopped || run.terminal || this.workspaces.get(run.connection.workspaceId) !== run) throw new SessionFault('SESSION_RUN_ENDED');
    await this.wait(run, run.connected.promise, signal); signal.throwIfAborted();
    if (!this.options.validPrincipal(run.principal) || run.stopped || run.terminal) throw new SessionFault('SESSION_RUN_ENDED');
  }
  private consume(run: RunState, inputs: SessionInput[], boundaryId: string, signal: AbortSignal): Promise<InputConsumption> {
    if (!inputs.length) { const body = { ...this.identity(run), consumptionId: randomUUID(), boundaryId, inputs: [], savedRevision: run.session.archive.history.revision, persisted: true as const }; return Promise.resolve({ ...body, digest: digest(body) }); }
    if (run.consumption) throw new SessionFault('SESSION_COMMAND_CONFLICT');
    for (const input of inputs) { if (input.state !== 'pending') throw new SessionFault('SESSION_INPUT_CONSUMED'); input.state = 'consumed'; input.consumedByRunId = run.connection.runId; }
    const body = { ...this.identity(run), consumptionId: randomUUID(), boundaryId, inputs: structuredClone(inputs), savedRevision: run.session.archive.history.revision, persisted: true as const };
    const value: InputConsumption = { ...body, digest: digest(body) };
    run.consumption = { value, wait: deferred<InputConsumption>(), deadline: this.now() + this.timing.persistenceTimeoutMs }; run.lease.phase = 'confirming';
    this.event(run, 'input.consumption', asContent({ consumption: value })); return this.wait(run, run.consumption.wait.promise, signal);
  }
  private identity(run: RunState): SessionExecutionIdentity { const { connectionGeneration: _generation, ...identity } = run.connection; return identity; }
  private scope(record: RecordState) { const { workspaceId, agentSessionId, levelId, topic } = record.archive.session; return { workspaceId, agentSessionId, levelId, topic }; }
  private port(run: RunState): SessionPort {
    const { runId: _runId, ...identity } = this.identity(run);
    return {
      identity,
      connection: runId => { if (runId !== run.connection.runId) throw new SessionFault('SESSION_SCOPE'); return structuredClone(run.connection); },
      prepareRun: async (runId, signal) => { if (runId !== run.connection.runId) throw new SessionFault('SESSION_SCOPE'); await this.guard(run, signal); return this.consume(run, [this.input(run.session, run.request.inputId)], `initial-${runId}`, signal); },
      beforeDispatch: (_identity, signal) => this.guard(run, signal),
      load: async (_identity, signal) => { await this.guard(run, signal); return structuredClone(run.session.archive.history); },
      takeSupplements: async (_identity, boundaryId, signal) => {
        await this.guard(run, signal);
        const call = run.prepared!.evidence.getCallRecords(run.connection.runId).find(call => boundaryId === `boundary-${call.callId}` && call.kind === 'model');
        const response = call?.resultRef ? ModelResponseSchema.safeParse(run.prepared!.evidence.readContent(call.resultRef)) : null;
        if (!response?.success) throw new SessionFault('SESSION_EVIDENCE_INVALID');
        const inputs = run.session.archive.inputs.filter(input => input.kind === 'supplement' && input.state === 'pending' && input.runId === run.connection.runId).sort((a, b) => a.sequence - b.sequence);
        if (!inputs.length && !response.data.message.tool_calls?.length) run.supplementClosed = true;
        const consumption = this.consume(run, inputs, boundaryId, signal);
        await this.options.afterSupplementBoundary?.(response.data.message.tool_calls?.length ? 'toolBatch' : inputs.length ? 'ordinaryConsumed' : 'ordinaryEmpty', this.identity(run));
        return consumption;
      },
      save: async (checkpoint, signal) => {
        await this.guard(run, signal);
        if (checkpoint.expectedRevision !== run.session.archive.history.revision) throw new SessionFault('SESSION_REVISION_CONFLICT');
        if (run.bundle) throw new SessionFault('SESSION_GROUP_CONFLICT');
        const authenticate = await this.options.authenticate(), snapshot = run.prepared!.snapshot, evidence: ArchiveContent[] = [];
        for (const callId of [checkpoint.group.callId, ...checkpoint.group.sourceCallIds]) {
          const record = run.prepared!.evidence.getCallRecords(run.connection.runId).find(call => call.callId === callId);
          if (!record || (record.kind === 'model' && record.status !== 'completed') || !record.requestRef || !record.resultRef) throw new SessionFault('SESSION_EVIDENCE_INVALID');
          const request = run.prepared!.evidence.readContent(record.requestRef), response = run.prepared!.evidence.readContent(record.resultRef);
          if (request === undefined || response === undefined) throw new SessionFault('SESSION_EVIDENCE_INVALID');
          evidence.push(await authenticate.issue(this.identity(run), snapshot, 'call', asContent({ record, request, response, configuration: snapshot, session: this.scope(run.session) }), { callId }));
          const proof = run.requestProofs.get(callId);
          if (proof) evidence.push(await authenticate.issue(this.identity(run), snapshot, 'request', asContent({ record, ...proof, configuration: snapshot, session: this.scope(run.session) }), { callId, groupIds: proof.groupIds, parents: [evidence.at(-1)!.envelope.payload.envelopeId] }));
        }
        const priorGroupParents = run.session.archive.evidence.filter(item => item.envelope.payload.kind === 'group' && checkpoint.group.parentGroupIds.includes(item.envelope.payload.messageGroupId ?? '')).map(item => item.envelope.payload.envelopeId);
        evidence.push(await authenticate.issue(this.identity(run), snapshot, 'group', asContent({ group: checkpoint.group, configuration: snapshot, session: this.scope(run.session) }), { groupId: checkpoint.group.messageGroupId, callId: checkpoint.group.callId, parents: [...evidence.map(item => item.envelope.payload.envelopeId), ...priorGroupParents] }));
        // Takeover may happen while HMAC/digest awaits. This checkpoint stays tied to the immutable Run/fence.
        if (run.stopped || run.terminal) throw new SessionFault('SESSION_RUN_ENDED');
        const archiveDigest = digest({ checkpoint, evidence });
        run.bundle = SessionCheckpointBundleSchema.parse({ checkpoint, evidence, archiveDigest });
        const acknowledgement: SaveAcknowledgement = { ...run.connection, checkpointId: checkpoint.checkpointId, digest: checkpoint.digest, revision: checkpoint.nextRevision, persisted: true };
        run.checkpoint = { value: acknowledgement, wait: deferred<SaveAcknowledgement>(), deadline: this.now() + this.timing.persistenceTimeoutMs }; run.lease.phase = 'confirming';
        this.event(run, 'session.checkpoint', asContent({ archiveDigest })); return this.wait(run, run.checkpoint.wait.promise, signal);
      },
      nextTask: async (_identity, completedCallId, savedRevision, signal) => {
        await this.guard(run, signal);
        if (run.session.archive.inputs.some(input => input.kind === 'supplement' && input.state === 'pending' && input.runId === run.connection.runId)) throw new SessionFault('SESSION_PENDING_SUPPLEMENTS');
        if (!run.auto || run.stopped || run.tasks >= 3 || savedRevision !== run.session.archive.history.revision) return null;
        const input = run.session.archive.inputs.find(input => input.kind === 'followUp' && input.state === 'pending');
        if (!input) return null;
        run.intent = { ...this.identity(run), intentId: randomUUID(), input: structuredClone(input), savedRevision, completedCallId, automaticTasksStarted: run.tasks }; return structuredClone(run.intent);
      },
      recordRequest: (_identity, call, request, inputIds, groupIds) => {
        run.requestProofs.set(call.callId, { request: structuredClone(request), inputIds: [...inputIds], groupIds: [...groupIds] });
        for (const id of inputIds) { const input = this.input(run.session, id); if (input.consumedByRunId === run.connection.runId && input.effectiveCallId === null) { input.effectiveCallId = call.callId; this.event(run, 'input.effective', asContent({ input }), id, call.callId); } }
      },
      end: (_identity, status) => { run.terminal = true; run.status = status === 'queued' || status === 'running' ? 'failed' : status; if (run.flights > 0) { run.status = 'stopping'; run.lease.phase = 'stopping'; } },
    };
  }
  confirmConsumption(principal: string, body: ConfirmConsumptionRequest) {
    const run = this.run(principal, body.connection.workspaceId, body.connection.agentSessionId, body.connection.runId);
    return this.command(run.session, body.commandId, body, () => {
      this.check(run, body.connection); const pending = run.consumption;
      if (!pending || pending.value.consumptionId !== body.consumptionId || pending.value.digest !== body.digest) throw new SessionFault('SESSION_SAVE_ACK');
      run.session.archive.consumptions.push(structuredClone(pending.value)); run.consumption = null; run.lease.phase = 'running'; pending.wait.resolve(structuredClone(pending.value)); return structuredClone(pending.value);
    });
  }
  checkpoint(principal: string, connection: SessionConnection, checkpointId: string) {
    const run = this.run(principal, connection.workspaceId, connection.agentSessionId, connection.runId); this.check(run, connection);
    if (!run.bundle || run.bundle.checkpoint.checkpointId !== checkpointId) throw new SessionFault('SESSION_SCOPE', 404);
    return { schemaVersion: '1.0.0', connection: structuredClone(run.connection), bundle: structuredClone(run.bundle) };
  }
  confirmSave(principal: string, body: ConfirmSessionSaveRequest) {
    const ack = body.acknowledgement, run = this.run(principal, ack.workspaceId, ack.agentSessionId, ack.runId);
    return this.command(run.session, body.commandId, body, () => {
      this.check(run, ack); const pending = run.checkpoint, bundle = run.bundle;
      if (!pending || !bundle || bundle.archiveDigest !== body.archiveDigest || ack.checkpointId !== bundle.checkpoint.checkpointId || ack.digest !== bundle.checkpoint.digest || ack.revision !== bundle.checkpoint.nextRevision) throw new SessionFault('SESSION_SAVE_ACK');
      const archive = run.session.archive;
      archive.history.groups.push(structuredClone(bundle.checkpoint.group)); archive.history.messages = archive.history.groups.flatMap(group => group.messages); archive.history.revision = ack.revision; archive.session.revision = ack.revision;
      appendArchiveEvidence(archive, structuredClone(bundle.evidence)); this.touch(run.session);
      run.checkpoint = null; run.bundle = null; run.lease.phase = 'running'; const acknowledged = { ...ack }; pending.wait.resolve(acknowledged); this.event(run, 'session.saved', asContent({ revision: ack.revision })); return acknowledged;
    });
  }
  rejectPersistence(principal: string, connection: SessionConnection) { const run = this.controlTarget(principal, connection); this.stopRun(run, 'failed'); return this.response(run); }
  private async finalize(run: RunState) {
    if (run.finishing || run.flights > 0) return;
    const report = this.options.runtime.getReport(run.connection.runId);
    if (!report || ['queued', 'running'].includes(report.status)) return;
    run.finishing = true;
    try {
      run.status = report.status === 'queued' || report.status === 'running' ? 'failed' : report.status; run.terminal = true;
      await this.options.beforeTerminalArchive?.(this.identity(run));
      const authenticator = await this.options.authenticate();
      const signed = await authenticator.issue(this.identity(run), run.prepared!.snapshot, 'report', asContent({ report, configuration: run.prepared!.snapshot, session: this.scope(run.session) }));
      // Publish report and signature together. A retry never appends an unsigned report.
      run.session.archive.reports.push(structuredClone(report));
      appendArchiveEvidence(run.session.archive, [signed]);
      this.event(run, 'session.saved', asContent({ terminal: true, reportId: report.reportId, reportEnvelopeId: run.session.archive.evidence.at(-1)!.envelope.payload.envelopeId }));
      const input = run.intent ? run.session.archive.inputs.find(input => input.inputId === run.intent!.input.inputId) : undefined;
      if (report.status === 'completed' && !run.stopped && run.auto && run.disconnectedAt === null && this.now() - run.lastSeen < this.timing.disconnectAfterMs && run.tasks < 3 && input?.state === 'pending' && this.workspaces.get(run.connection.workspaceId) === run && run.intent!.savedRevision === run.session.archive.history.revision) {
        // Claim the next task synchronously under the old workspace lease before compilation awaits.
        const next = this.allocate(run.session, run.principal, { ...run.request, commandId: randomUUID(), inputId: input.inputId, expectedRevision: run.session.archive.session.revision }, run.tasks + 1);
        next.lease.phase = 'continuing';
        try { await this.launch(next, input); this.event(next, 'session.nextTask', asContent({ inputId: input.inputId, connection: next.connection })); } catch { this.stopRun(next, 'failed'); }
      } else {
        this.pause(run, true); if (this.workspaces.get(run.connection.workspaceId) === run) this.workspaces.delete(run.connection.workspaceId);
      }
    } catch {
      // Runtime completion is not durable completion. Keep authority until an explicit
      // recovery/stop retries this final archive; never launch or redispatch the Run.
      this.pause(run, true); run.stopped = true; run.finishing = false; run.lease.phase = 'confirming';
    }
  }
  events(principal: string, workspaceId: string, id: string, afterSequence: number) {
    const record = this.own(principal, workspaceId, id), first = record.events[0]?.sequence ?? record.sequence + 1;
    return { schemaVersion: '1.0.0', events: structuredClone(record.events.filter(event => event.sequence > afterSequence)), nextSequence: record.sequence, gap: afterSequence < first - 1, state: record.lastRun ? this.state(record.lastRun) : null };
  }
  restore(principal: string, workspaceId: string, id: string, archive: SessionArchive, commandId: string) {
    const key = `${principal}/${workspaceId}/${id}/${commandId}`, fingerprint = digest(archive), previous = this.restores.get(key);
    if (previous) { if (previous.digest !== fingerprint) throw new SessionFault('SESSION_COMMAND_CONFLICT'); return previous.result; }
    const result = this.verifyAndRestore(principal, workspaceId, id, archive); void result.catch(() => {}); this.restores.set(key, { digest: fingerprint, result }); return result;
  }
  private async verifyAndRestore(principal: string, workspaceId: string, id: string, archive: SessionArchive) {
    if (archive.session.workspaceId !== workspaceId || archive.session.agentSessionId !== id) throw new SessionFault('SESSION_SCOPE');
    if (this.workspaces.has(workspaceId)) throw new SessionFault('SESSION_WORKSPACE_ACTIVE');
    const current = this.records.get(id); if (current && current.principal !== principal && this.options.validPrincipal(current.principal)) throw new SessionFault('SESSION_SCOPE', 403);
    const verified = await (await this.options.authenticate()).verify(SessionArchiveSchema.parse(archive));
    if (this.workspaces.has(workspaceId)) throw new SessionFault('SESSION_WORKSPACE_ACTIVE');
    const latest = this.records.get(id);
    if (latest && latest.principal !== principal && this.options.validPrincipal(latest.principal)) throw new SessionFault('SESSION_SCOPE', 403);
    if (latest && latest.archive.history.revision > archive.history.revision) throw new SessionFault('SESSION_REVISION_CONFLICT');
    if (latest && latest.archive.history.revision === archive.history.revision && digest(latest.archive.history.groups) !== digest(archive.history.groups)) throw new SessionFault('SESSION_GROUP_CONFLICT');
    this.records.set(id, { principal, archive: verified.archive, commands: current?.commands ?? new Map(), inputCommands: new Map(), inputGenerations: new Map(), events: [], sequence: 0, runs: new Map(), lastRun: undefined }); this.bindWorkspace(principal, workspaceId);
    const trusted = new Set(verified.verifiedEnvelopeIds);
    const fence = Math.max(this.fences.get(workspaceId) ?? 0, ...archive.evidence.filter(item => trusted.has(item.envelope.payload.envelopeId)).map(item => item.envelope.payload.runLeaseFence));
    if (fence) this.fences.set(workspaceId, fence);
    const { source: _source, ...result } = verified; return result;
  }
}
