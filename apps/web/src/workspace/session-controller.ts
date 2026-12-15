import { SESSION_CONTROL_VERSION, SessionConnectionSchema, SessionInputSchema } from '@agent-learning/contracts';
import type { AgentSession, CreateAgentSessionRequest, InputConsumption, JsonObject, SessionApiClient, SessionArchive, SessionCheckpointBundle, SessionCommandResult, SessionConnection, SessionInput, SessionRunResponse, SessionRunState, SessionSubmissionResponse, StartSessionRunRequest, SubmitSessionWorksRequest } from '@agent-learning/contracts';
import { IndexedSessionStore, sameConnection } from './session-store';
import { isTerminalSessionRun, SessionLease } from './session-lease';
import type { StoredCommand } from './session-db';
import { SESSION_TABLES } from './session-db';
import { SessionApiFailure } from '../api/session-client';
import { workspaceHttpIdentity } from '../api/workspace-identity';
import { restoreSessionArchive } from './session-recovery';
import { archiveConfigurations, expandEvidence } from '../../../../packages/authoring/src';
import { sessionInputState } from './session-input-state';
import { sessionFeedback } from '../api/session-feedback';
import type { SessionPresence } from './session-presence';
import type { SessionFeedback } from '../api/session-feedback';

export type SessionControllerPhase = 'idle' | 'starting' | 'running' | 'stopping' | 'confirming' | 'reconnecting' | 'saveFailed' | 'paused' | 'unknown';
export interface SessionControllerState {
  workspaceId: string; selectedSession: string | null; activeSession: string | null; observedRun: string | null;
  sessions: AgentSession[]; archive: SessionArchive | null; run: SessionRunState | null; phase: SessionControllerPhase;
  commands: StoredCommand[];
  configuration: StartConfiguration | null;
  submissions: SessionSubmissionResponse[];
  canEdit: boolean; canStart: boolean; canDeliver: boolean; queuePaused: boolean; hasUnsavedResults: boolean;
  error: string | null; preservedEdits: Record<string, string>;
  errorFeedback?: SessionFeedback;
  recoveryStage?: 'query' | 'reconnect' | 'archive' | 'settle' | undefined;
  /** 只在纯网页版里出现：另一个标签页正在运行第五关的任务，这个页面只能等它结束。 */
  otherTab?: boolean;
}
/** 只在纯网页版里传：后端在页面里，页面刷新后运行不会接着跑，别的标签页的运行这里也查不到。 */
export interface SessionControllerOptions { presence?: SessionPresence | undefined }
export type StartConfiguration = Pick<StartSessionRunRequest, 'levelId' | 'levelVersion' | 'bindingRefs' | 'solution' | 'maxModelCalls' | 'budgetPolicy' | 'configurationFingerprint'>;
const id = (): string => crypto.randomUUID();
type HeartbeatScope = Pick<SessionConnection, 'agentSessionId' | 'runChainId' | 'runLeaseFence' | 'connectionGeneration'>;
const sameHeartbeatScope = (a: HeartbeatScope, b: HeartbeatScope): boolean => a.agentSessionId === b.agentSessionId && a.runChainId === b.runChainId && a.runLeaseFence === b.runLeaseFence && a.connectionGeneration === b.connectionGeneration;
/** Workspace-owned service. Views subscribe/unsubscribe; only explicit shutdown closes transport. */
export class SessionController {
  private state: SessionControllerState;
  private readonly listeners = new Set<() => void>();
  private epoch = 0;
  private selectionEpoch = 0;
  private stopRequested = false;
  private failedBundle: SessionCheckpointBundle | null = null;
  private failedConsumption: InputConsumption | null = null;
  private failedCommand: StoredCommand | null = null;
  private sealed = false;
  private needsReconnect = false;
  private failedArchive: SessionArchive | null = null;
  private stream: AbortController | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private cursor = 0;
  private observingConnection: SessionConnection | null = null;
  private heartbeatFlight: Promise<void> | null = null;
  private synchronizing: Promise<void> | null = null;
  private recovering: Promise<void> | null = null;
  private reconnecting: Promise<SessionRunResponse> | null = null;
  private submissionsLoaded = false;
  /** 正在等哪个标签页关掉（它的 ownerId）。 */
  private following: string | null = null;
  readonly lease: SessionLease;
  private readonly unsubscribeLease: () => void;
  private constructor(readonly store: IndexedSessionStore, readonly api: SessionApiClient, readonly workspaceId: string, readonly levelId: string, readonly ownerId: string, private readonly presence?: SessionPresence) {
    this.lease = new SessionLease(store, workspaceId, ownerId);
    this.state = { workspaceId, selectedSession: null, activeSession: null, observedRun: null, sessions: [], archive: null, commands: [], configuration: null, submissions: [], run: null, phase: 'idle', canEdit: false, canStart: false, canDeliver: false, queuePaused: true, hasUnsavedResults: false, error: null, preservedEdits: {} };
    this.unsubscribeLease = this.lease.subscribe(() => { void this.leaseChanged().catch(error => this.fail(error)); });
  }
  static async open(store: IndexedSessionStore, api: SessionApiClient, levelId: string, ownerId = id(), options: SessionControllerOptions = {}): Promise<SessionController> {
    const workspaceId = await store.workspaceId(); workspaceHttpIdentity.set(workspaceId);
    const controller = new SessionController(store, api, workspaceId, levelId, ownerId, options.presence);
    options.presence?.announce(ownerId);
    await controller.reload(); await controller.refreshPermissions(); return controller;
  }
  /** 占着工作区的是不是别的标签页。返回它的 ownerId。 */
  private async otherOwner(): Promise<string | null> { const row = await this.lease.read(); return row?.ownerId && row.ownerId !== this.ownerId ? row.ownerId : null; }
  private async leaseChanged(): Promise<void> {
    await this.refreshPermissions();
    if (!this.presence) return;
    const other = await this.otherOwner();
    if (other) { if (!this.state.otherTab) this.publish({ otherTab: true }); this.follow(other); }
    // 那个标签页的运行结束了：把它存进浏览器的结果读回来，这个页面才能接着用。
    else if (this.state.otherTab) await this.recover();
  }
  /** 那个标签页关掉或刷新以后，由这个页面来收尾。 */
  private follow(other: string): void {
    if (this.following === other || !this.presence) return;
    this.following = other;
    void this.presence.whenGone(other).then(async () => { if (this.following !== other) return; this.following = null; await this.recover(); }).catch(error => this.fail(error));
  }
  /** 纯网页版：占着工作区的另一个标签页还开着时，这里什么都不动，只等它结束。 */
  private async yieldToOtherTab(): Promise<boolean> {
    if (!this.presence) return false;
    const other = await this.otherOwner();
    if (!other || !await this.presence.alive(other)) return false;
    this.follow(other); await this.reload(true);
    this.publish({ run: null, observedRun: null, phase: 'paused', queuePaused: true, recoveryStage: undefined, otherTab: true });
    await this.refreshPermissions(); return true;
  }
  private assertThisTab(): void { if (this.state.otherTab) throw new Error('SESSION_OTHER_TAB'); }
  /** 纯网页版：页面刷新或关掉以后，那次运行不可能接着跑。把它在本地记成"中断"，不重发任务。 */
  private async markInterrupted(connection: SessionConnection): Promise<SessionRunState | null> {
    const saved = await this.store.readRun(connection.runId);
    if (!saved || isTerminalSessionRun(saved.response.state)) return null;
    const state: SessionRunState = { ...saved.response.state, status: 'interrupted', checkpoint: null, consumption: null, queuePaused: true };
    // 运行记录留下来，状态写成"中断"：已经发出但没等到结果的调用保持"已发出"。
    const report = saved.response.report && { ...saved.response.report, status: 'interrupted' as const, endedAt: saved.response.report.endedAt ?? new Date().toISOString() };
    await this.store.saveRun({ ...saved.response, state, report });
    return state;
  }
  /** 纯网页版：后端和页面同生共死。后端不认识本地记着的那次运行，说明它随上一个页面一起没了。 */
  private async settleLostRun(): Promise<SessionRunState | null> {
    const local = (await this.lease.read())?.lease;
    if (!this.presence || !local) return null;
    try { await this.api.status(this.workspaceId, local.agentSessionId, local.runId); return null; }
    catch (error) {
      if (!(error instanceof SessionApiFailure) || !['SESSION_RUN_ENDED', 'SESSION_SCOPE'].includes(error.detail.code)) throw error;
      return this.markInterrupted(local);
    }
  }
  getSnapshot = (): SessionControllerState => this.state;
  /** Native close waits the actual reconciliation and IndexedDB transaction barrier. */
  async flush(): Promise<void> {
    for (;;) {
      const pending = [this.synchronizing, this.recovering, this.reconnecting, this.heartbeatFlight];
      await Promise.all(pending);
      const tx = (await this.store.workspace.db).transaction([...SESSION_TABLES], 'readwrite');
      await tx.done;
      if (pending.every((value, index) => value === [this.synchronizing, this.recovering, this.reconnecting, this.heartbeatFlight][index])) break;
    }
    if (this.state.hasUnsavedResults || this.failedBundle || this.failedConsumption || this.failedCommand || this.failedArchive) throw new Error('第五关仍有未保存的会话结果。');
  }
  subscribe = (listener: () => void): (() => void) => { this.listeners.add(listener); return () => this.listeners.delete(listener); };
  private publish(patch: Partial<SessionControllerState>): void { this.state = { ...this.state, ...patch }; for (const listener of this.listeners) listener(); }
  private fail(error: unknown): void { const feedback = sessionFeedback(error); this.publish({ error: `${feedback.reason} ${feedback.next}`, errorFeedback: feedback }); }
  private base(agentSessionId = this.state.selectedSession!, commandId = id()) { if (!agentSessionId) throw new Error('SESSION_SCOPE'); return { schemaVersion: SESSION_CONTROL_VERSION, workspaceId: this.workspaceId, agentSessionId, commandId } as const; }
  private inputConnection(agentSessionId: string): SessionConnection | null { const run = this.state.run; return run && !isTerminalSessionRun(run) && run.connection.agentSessionId === agentSessionId ? run.connection : null; }
  private async reload(refreshSubmissions = false): Promise<void> {
    const selectionEpoch = this.selectionEpoch;
    const sessions = await this.store.list(this.workspaceId, this.levelId);
    const selectedSession = sessions.some(session => session.agentSessionId === this.state.selectedSession) ? this.state.selectedSession : sessions[0]?.agentSessionId ?? null;
    const archive = selectedSession ? await this.store.read(this.workspaceId, selectedSession) : null;
    const commands = selectedSession ? await this.store.commands(selectedSession) : [];
    const submissions = !this.submissionsLoaded || refreshSubmissions ? (await this.store.submissions(this.workspaceId)).sort((a, b) => a.snapshot.createdAt.localeCompare(b.snapshot.createdAt)) : this.state.submissions;
    this.submissionsLoaded = true;
    const preservedEdits = { ...this.state.preservedEdits };
    for (const command of commands) if (!command.removed && command.operation !== 'submitInput' && command.result?.state !== 'accepted' && typeof command.request.inputId === 'string') preservedEdits[command.request.inputId] = command.originalText;
    this.publish(selectionEpoch === this.selectionEpoch ? { sessions, selectedSession, archive, commands, preservedEdits, submissions } : { sessions, submissions });
  }
  private async refreshPermissions(): Promise<void> {
    const row = await this.lease.read(), locked = !!row?.ownerId;
    const blocked = ['starting', 'stopping', 'reconnecting', 'confirming', 'saveFailed', 'unknown'].includes(this.state.phase);
    this.publish({ activeSession: locked ? row!.agentSessionId : null, canEdit: !locked && !blocked, canStart: !locked && !blocked && !this.state.hasUnsavedResults, canDeliver: !locked && !blocked && !this.state.hasUnsavedResults });
  }
  async select(agentSessionId: string): Promise<void> { const selectionEpoch = ++this.selectionEpoch; const archive = await this.store.read(this.workspaceId, agentSessionId), commands = await this.store.commands(agentSessionId); if (selectionEpoch === this.selectionEpoch) this.publish({ selectedSession: agentSessionId, archive, commands }); }
  async create(name: string, topic: CreateAgentSessionRequest['topic']): Promise<AgentSession> {
    this.assertThisTab();
    const request = { ...this.base(id()), levelId: this.levelId, name, topic };
    const session = await this.api.create(request); await this.store.create(session); await this.reload(); await this.select(session.agentSessionId); return session;
  }
  async rename(agentSessionId: string, name: string): Promise<void> {
    this.assertThisTab();
    const row = await this.lease.read(); if (row?.ownerId && row.agentSessionId === agentSessionId) throw new Error('SESSION_WORKSPACE_ACTIVE');
    const archive = await this.store.read(this.workspaceId, agentSessionId), expectedRevision = archive.session.revision;
    const session = await this.api.rename({ ...this.base(agentSessionId), name, expectedRevision });
    await this.store.rename(this.workspaceId, agentSessionId, session.name, expectedRevision); await this.reload();
  }
  async delete(agentSessionId: string, confirmed: true): Promise<void> {
    this.assertThisTab();
    const row = await this.lease.read(); if (row?.ownerId && row.agentSessionId === agentSessionId) throw new Error('SESSION_WORKSPACE_ACTIVE');
    const archive = await this.store.read(this.workspaceId, agentSessionId);
    await this.api.delete({ ...this.base(agentSessionId), expectedRevision: archive.session.revision, confirmed });
    await this.store.delete(this.workspaceId, agentSessionId, archive.session.revision);
    if (this.state.run?.connection.agentSessionId === agentSessionId) {
      this.epoch++; this.stream?.abort(); this.observingConnection = null; this.cursor = 0;
      this.publish({ run: null, observedRun: null, configuration: null });
    }
    if (this.state.selectedSession === agentSessionId) this.publish({ selectedSession: null }); await this.reload(); await this.refreshPermissions();
  }
  async submit(text: string, kind: SessionInput['kind'] = 'initial', source: SessionInput['source'] = 'manual'): Promise<SessionCommandResult> {
    return this.submitFor(this.state.selectedSession!, text, kind, source);
  }
  /** Explicit target for a prepared input while the user views another session. */
  async submitFor(agentSessionId: string, text: string, kind: SessionInput['kind'] = 'initial', source: SessionInput['source'] = 'manual', replaceInputId?: string): Promise<SessionCommandResult> {
    this.assertThisTab();
    if (this.state.hasUnsavedResults) throw new Error('SESSION_SAVE_FAILED');
    const archive = await this.store.read(this.workspaceId, agentSessionId), commands = await this.store.commands(agentSessionId);
    if (archive.inputs.some(input => input.kind === kind && input.text === text && ['unknown', 'awaitingPersistence'].includes(sessionInputState(input, commands).state))) throw new Error('SESSION_INPUT_UNCONFIRMED');
    const base = this.base(agentSessionId), connection = this.inputConnection(base.agentSessionId), inputId = id();
    this.publish({ preservedEdits: { ...this.state.preservedEdits, [inputId]: text } });
    if (kind !== 'initial' && (!connection || connection.agentSessionId !== base.agentSessionId || isTerminalSessionRun(this.state.run!))) throw new Error('SESSION_RUN_ENDED');
    const input = SessionInputSchema.parse({ workspaceId: base.workspaceId, agentSessionId: base.agentSessionId, commandId: base.commandId, inputId, kind, source, text, revision: 0, sequence: 0, state: 'pendingSubmit', acceptedAt: null, runId: kind === 'supplement' ? connection!.runId : null, consumedByRunId: null, effectiveCallId: null });
    const request = { ...base, inputId: input.inputId, kind, source, text, connection, locallyPersisted: true as const };
    const command: StoredCommand = { ...base, operation: 'submitInput', request: request as unknown as JsonObject, result: null, originalText: text, dispatch: 'unsent' };
    await this.store.stageCommand(command, input, replaceInputId); return this.sendCommand(command);
  }
  private async inputOperation(inputId: string) {
    if (this.state.hasUnsavedResults) throw new Error('SESSION_SAVE_FAILED');
    const agentSessionId = this.state.selectedSession!;
    const archive = await this.store.read(this.workspaceId, agentSessionId), input = archive.inputs.find(input => input.inputId === inputId);
    if (!input) throw new Error('SESSION_SCOPE');
    return { input, operation: sessionInputState(input, await this.store.commands(agentSessionId)) };
  }
  async removeDraft(inputId: string): Promise<void> {
    if (this.state.hasUnsavedResults) throw new Error('SESSION_SAVE_FAILED');
    await this.store.localDraft(this.workspaceId, this.state.selectedSession!, inputId);
    const preservedEdits = { ...this.state.preservedEdits }; delete preservedEdits[inputId]; this.publish({ preservedEdits, error: null }); await this.reload();
  }
  async resubmitDraft(inputId: string, text: string): Promise<SessionCommandResult> {
    const { input, operation } = await this.inputOperation(inputId);
    if (!operation.canResubmit) throw new Error('SESSION_INPUT_UNCONFIRMED');
    return this.submitFor(input.agentSessionId, text, input.kind, input.source, inputId);
  }
  async edit(inputId: string, text: string): Promise<SessionCommandResult | void> {
    const { operation } = await this.inputOperation(inputId);
    if (operation.local) { await this.store.localDraft(this.workspaceId, this.state.selectedSession!, inputId, text); this.publish({ error: null }); await this.reload(); return; }
    return this.changeInput(inputId, text);
  }
  async withdraw(inputId: string): Promise<SessionCommandResult | void> {
    if ((await this.inputOperation(inputId)).operation.local) return this.removeDraft(inputId);
    return this.changeInput(inputId);
  }
  private async changeInput(inputId: string, text?: string): Promise<SessionCommandResult> {
    const base = this.base();
    const archive = await this.store.read(this.workspaceId, base.agentSessionId), input = archive.inputs.find(i => i.inputId === inputId);
    if (!input) throw new Error('SESSION_SCOPE');
    const operation = sessionInputState(input, await this.store.commands(base.agentSessionId));
    if (operation.state === 'unknown' || operation.local) throw new Error('SESSION_INPUT_UNCONFIRMED');
    const request = { ...base, inputId, expectedRevision: input.revision, connection: this.inputConnection(base.agentSessionId), ...(text === undefined ? {} : { text }) };
    const command: StoredCommand = { ...base, operation: text === undefined ? 'withdrawInput' : 'editInput', request: request as unknown as JsonObject, result: null, originalText: text ?? input.text, dispatch: 'unsent' };
    this.publish({ preservedEdits: { ...this.state.preservedEdits, [inputId]: command.originalText } });
    await this.store.command(command); return this.sendCommand(command);
  }
  private async sendCommand(command: StoredCommand, queryOnly = false): Promise<SessionCommandResult> {
    const connection = this.inputConnection(command.agentSessionId) ?? undefined, epoch = this.epoch;
    let dispatched = false, explicitlyRejected = false;
    try {
      let result: SessionCommandResult;
      try {
        if (queryOnly || command.dispatch !== 'unsent' || command.result || command.confirmation) result = await this.api.command(this.base(command.agentSessionId, command.commandId));
        else {
          command = await this.store.dispatchCommand(command);
          dispatched = true;
          if (command.operation === 'submitInput') result = await this.api.submitInput(command.request as unknown as Parameters<SessionApiClient['submitInput']>[0]);
          else if (command.operation === 'editInput') result = await this.api.editInput(command.request as unknown as Parameters<SessionApiClient['editInput']>[0]);
          else result = await this.api.withdrawInput(command.request as unknown as Parameters<SessionApiClient['withdrawInput']>[0]);
        }
      } catch (error) {
        if (error instanceof SessionApiFailure) { explicitlyRejected = dispatched && error.status >= 400 && error.status < 500; throw error; }
        result = await this.api.command(this.base(command.agentSessionId, command.commandId));
        if (result.state === 'unknown') { this.publish({ phase: 'unknown' }); throw error; }
      }
      if (connection && !this.current(connection, epoch)) throw new Error('SESSION_CONNECTION_STALE');
      try { if (result.input) await this.store.persistInput(result.input, connection, true); await this.store.command({ ...command, result }); }
      catch (error) { if (connection) { this.failedCommand = { ...command, result }; await this.persistenceFailed(error, connection); } throw error; }
      command = { ...command, result };
      if (result.state === 'awaitingPersistence' && result.input) {
        const input = result.input;
        const confirmation = command.confirmation ?? { ...this.base(command.agentSessionId), inputId: input.inputId, revision: input.revision, sequence: input.sequence, persisted: true as const };
        command = { ...command, confirmation };
        try { await this.store.command({ ...command, result }); }
        catch (error) { if (connection) { this.failedCommand = { ...command, result }; await this.persistenceFailed(error, connection); } throw error; }
        try { result = await this.api.confirmInput(confirmation); }
        catch (error) { const known = await this.api.command(this.base(command.agentSessionId, command.commandId)); if (known.state !== 'accepted') throw error; result = known; }
        if (connection && !this.current(connection, epoch)) throw new Error('SESSION_CONNECTION_STALE');
        try { if (result.input) await this.store.persistInput(result.input, connection, true); await this.store.command({ ...command, result }); }
        catch (error) { if (connection) { this.failedCommand = { ...command, result }; await this.persistenceFailed(error, connection); } throw error; }
      }
      if (result.state === 'accepted' && result.input) { const preservedEdits = { ...this.state.preservedEdits }; delete preservedEdits[result.input.inputId]; this.publish({ preservedEdits, error: null }); if (this.state.phase === 'unknown') this.publish({ phase: this.state.run && !isTerminalSessionRun(this.state.run) ? 'running' : 'paused' }); }
      if (result.state === 'unknown') this.fail(new Error('SESSION_INPUT_UNCONFIRMED：原操作结果仍未知，请继续查询；不会重复提交。'));
      await this.reload(); await this.refreshPermissions(); return result;
    } catch (error) {
      if (error instanceof SessionApiFailure && error.detail.currentInput && (!connection || this.current(connection, epoch))) await this.store.persistInput(error.detail.currentInput, connection, true);
      if (error instanceof SessionApiFailure && (explicitlyRejected || command.result?.input)) await this.store.command({ ...command, result: { commandId: command.commandId, state: 'rejected', input: error.detail.currentInput ?? command.result?.input ?? null, diagnostics: error.detail.diagnostics } });
      this.fail(error); await this.reload(); await this.refreshPermissions(); throw error;
    }
  }
  async resolveCommand(commandId: string): Promise<SessionCommandResult> {
    if (this.state.hasUnsavedResults) throw new Error('SESSION_SAVE_FAILED');
    const command = (await this.store.commands(this.state.selectedSession!)).find(c => c.commandId === commandId);
    if (!command || command.removed) throw new Error('SESSION_SCOPE'); return this.sendCommand(command, true);
  }
  /** Navigation may expose credentials only after the existing lifecycle authority settles. */
  async prepareCredentialRebind(): Promise<void> {
    if (this.state.hasUnsavedResults) throw new Error('SESSION_SAVE_FAILED');
    if (!this.state.canEdit) await this.recover();
    if (!this.state.canEdit) throw new Error('SESSION_WORKSPACE_ACTIVE');
  }
  async start(configuration: StartConfiguration, inputId: string, agentSessionId = this.state.selectedSession!): Promise<void> {
    this.assertThisTab();
    if (!this.state.canStart) throw new Error('SESSION_WORKSPACE_ACTIVE');
    const archive = await this.store.read(this.workspaceId, agentSessionId), input = archive.inputs.find(i => i.inputId === inputId);
    if (!input || !['pending', 'paused'].includes(input.state)) throw new Error('SESSION_INPUT_CONSUMED');
    const command = (await this.store.commands(archive.session.agentSessionId)).find(c => c.commandId === input.commandId);
    if (command && command.result?.state !== 'accepted') throw new Error('SESSION_INPUT_UNCONFIRMED');
    const base = this.base(agentSessionId), fence = await this.lease.reserve(base.agentSessionId, base.commandId);
    const request: StartSessionRunRequest = { ...base, ...configuration, purpose: 'session', inputId, ownerId: this.ownerId, runChainId: id(), runLeaseFence: fence, connectionGeneration: 1, expectedRevision: archive.session.revision };
    this.epoch++; this.stopRequested = false; this.sealed = false; this.cursor = 0; this.publish({ phase: 'starting', canStart: false, canEdit: false, canDeliver: false, error: null });
    try {
      await this.lease.saveStart(request);
      const response = await this.api.start(request);
      if (this.stopRequested) { await this.cancelPendingStart(); return; }
      await this.lease.accept(response.state); await this.store.saveRun(response, request); await this.applyResponse(response);
      if (this.stopRequested) await this.stop(); else await this.synchronize();
    } catch (error) { if (this.stopRequested) { await this.cancelPendingStart(); return; } this.publish({ phase: 'unknown' }); this.fail(error); throw error; }
    finally { await this.refreshPermissions(); }
  }
  /** Manual action only. An already consumed input cannot be selected again. */
  async continue(configuration: StartConfiguration, selectedInputId: string, agentSessionId = this.state.selectedSession!): Promise<void> { await this.start(configuration, selectedInputId, agentSessionId); }
  async stop(): Promise<void> {
    this.assertThisTab();
    this.stopRequested = true;
    // Wait only for the connection handoff, never recovery/synchronize: either
    // can be waiting on a consumption ACK that this stop must cancel.
    await this.reconnecting;
    const row = await this.lease.read();
    if (!row?.ownerId) { await this.recover(); return; }
    this.stopRequested = true; this.publish({ phase: 'stopping', canStart: false, canEdit: false, canDeliver: false, queuePaused: true });
    const lease = row.lease; if (!lease) { await this.cancelPendingStart(); return; }
    const connection = SessionConnectionSchema.strip().parse(lease);
    const response = await this.api.stop({ ...this.base(connection.agentSessionId), connection });
    await this.applyResponse(response, connection);
  }
  private async cancelPendingStart(): Promise<void> {
    const row = await this.lease.read();
    if (!row?.commandId || !row.agentSessionId) return;
    const result = await this.api.cancelStart({ ...this.base(row.agentSessionId), startCommandId: row.commandId });
    if (result.state) {
      await this.applyResponse({ schemaVersion: SESSION_CONTROL_VERSION, state: result.state, report: null });
      if (!isTerminalSessionRun(result.state)) await this.stop();
    } else if (result.settled) {
      await this.lease.releaseReservation(row.commandId); this.publish({ phase: 'paused', queuePaused: true }); await this.refreshPermissions();
    }
  }
  private current(connection: SessionConnection, epoch = this.epoch): boolean { return epoch === this.epoch && !!this.state.run && sameConnection(this.state.run.connection, connection); }
  private async captureArchive(connection: SessionConnection, preserveNewerHead = false): Promise<void> {
    const archive = (await this.api.read(this.workspaceId, connection.agentSessionId)).archive;
    if (!this.current(connection)) return;
    this.failedArchive = archive;
    try { await this.store.reconcileRecovery(archive, connection, preserveNewerHead); this.failedArchive = null; }
    catch (error) { if (error instanceof Error && error.message === 'SESSION_CONNECTION_STALE') { this.failedArchive = null; return; } await this.persistenceFailed(error, connection); throw error; }
  }
  private async adoptActive(active: SessionRunState, previous?: SessionConnection): Promise<void> {
    await this.lease.accept(active, previous);
    if (active.status === 'starting' && !this.needsReconnect) {
      this.publish({ run: active, phase: 'starting', queuePaused: active.queuePaused }); await this.refreshPermissions(); return;
    }
    let response: SessionRunResponse;
    try {
      response = this.needsReconnect
        ? await this.reconnect(active.connection)
        : await this.api.status(this.workspaceId, active.connection.agentSessionId, active.connection.runId);
    } catch (error) {
      if (!(error instanceof SessionApiFailure) || error.detail.code !== 'SESSION_RUN_ENDED') throw error;
      // reconnect can lose to terminal cleanup after workspaceStatus. Query the
      // exact Run, then let applyResponse confirm authority and durable archive.
      response = await this.api.status(this.workspaceId, active.connection.agentSessionId, active.connection.runId);
      if (!isTerminalSessionRun(response.state) && response.state.status !== 'stopping') throw error;
    }
    this.needsReconnect = false; await this.applyResponse(response);
  }
  private async reconnect(connection: SessionConnection): Promise<SessionRunResponse> {
    const flight = this.api.reconnect({ ...this.base(connection.agentSessionId, `reconnect-${this.ownerId}-${connection.runId}-${connection.runLeaseFence}-${connection.connectionGeneration}`), runId: connection.runId, runLeaseFence: connection.runLeaseFence, previousConnectionGeneration: connection.connectionGeneration, ownerId: this.ownerId }).then(async response => {
      const previous = (await this.lease.read())?.lease;
      await this.lease.accept(response.state, previous ?? undefined); return response;
    });
    this.reconnecting = flight;
    try { return await flight; }
    finally { if (this.reconnecting === flight) this.reconnecting = null; }
  }
  private async applyResponse(response: SessionRunResponse, previous?: SessionConnection): Promise<void> {
    await this.lease.accept(response.state, previous); await this.store.saveRun(response);
    const record = await this.store.readRun(response.state.connection.runId);
    this.publish({ configuration: record?.request ?? this.state.configuration });
    const terminal = isTerminalSessionRun(response.state);
    this.publish({ run: response.state, observedRun: response.state.connection.runId, phase: this.sealed ? (this.state.hasUnsavedResults ? 'saveFailed' : 'paused') : terminal ? 'confirming' : response.state.status === 'starting' ? 'starting' : response.state.status === 'stopping' ? 'stopping' : 'running', queuePaused: response.state.queuePaused });
    if (terminal) {
      const workspace = await this.api.workspaceStatus(this.workspaceId);
      if (!this.state.hasUnsavedResults) await this.captureArchive(response.state.connection);
      if (workspace.active) {
        if (!sameConnection(workspace.active.connection, response.state.connection)) await this.adoptActive(workspace.active, response.state.connection);
        // A terminal status during final authentication is not an idle workspace.
      } else if (!this.state.hasUnsavedResults) {
        await this.lease.releaseConfirmed(response.state); this.publish({ phase: 'paused', queuePaused: true });
      }
    }
    await this.reload(); await this.refreshPermissions(); this.ensureStream();
  }
  /** Refresh restores only durable content. No start call and no automatic task selection. */
  recover(): Promise<void> {
    if (this.recovering) return this.recovering;
    this.recovering = (this.state.hasUnsavedResults ? this.retrySave() : this.recoverCurrent()).finally(() => { this.recovering = null; }); return this.recovering;
  }
  private async recoverCurrent(): Promise<void> {
    this.epoch++; this.stream?.abort(); this.observingConnection = null;
    this.publish({ phase: 'reconnecting', recoveryStage: 'query', error: null, canEdit: false, canStart: false, canDeliver: false });
    try {
      // Let an already-started local save settle before taking a new generation.
      await this.synchronizing?.catch(() => undefined);
      if (await this.yieldToOtherTab()) return;
      if (this.state.otherTab) this.publish({ otherTab: false });
      this.following = null;
      let interrupted: SessionRunState | null = null;
      await this.reload();
      let remote = await this.api.workspaceStatus(this.workspaceId);
      if (remote.active) {
        const active = remote.active;
        this.publish({ recoveryStage: 'reconnect' });
        try {
          const response = isTerminalSessionRun(active)
            ? await this.api.stop({ ...this.base(active.connection.agentSessionId), connection: active.connection })
            : await this.reconnect(active.connection);
          const previous = (await this.lease.read())?.lease; await this.lease.accept(response.state, previous ?? undefined);
          await this.applyResponse(response); await this.synchronize();
        } catch (error) {
          if (!(error instanceof SessionApiFailure) || error.detail.code !== 'SESSION_RUN_ENDED') throw error;
          this.publish({ recoveryStage: 'settle' });
          remote = await this.api.workspaceStatus(this.workspaceId);
          if (remote.active) {
            // A successor or terminal signing still owns the workspace. No loop
            // and no guessed unlock; later polling/recovery can advance it.
            this.needsReconnect = remote.active.connection.runId !== active.connection.runId && !isTerminalSessionRun(remote.active);
            await this.adoptActive(remote.active, (await this.lease.read())?.lease ?? undefined);
          }
        }
      }
      if (!remote.active) {
        // 先把丢掉的运行记成中断，再恢复存档：这样本地和后端拿到的是同一份运行记录。
        interrupted = await this.settleLostRun();
        this.publish({ recoveryStage: 'archive' });
        for (const session of this.state.sessions) {
          let remoteArchive: SessionArchive | undefined;
          // A refresh may arrive after server signing but before the old view copied the report.
          try { remoteArchive = (await this.api.read(this.workspaceId, session.agentSessionId)).archive; await this.store.reconcileRecovery(remoteArchive, undefined, true); }
          catch (error) { if (!(error instanceof SessionApiFailure) || error.detail.code !== 'SESSION_SCOPE' || error.status !== 404) throw error; }
          // Keep the live remote command available for query/confirmation. Archive restore
          // must not turn an unconfirmed input into a paused, apparently accepted task.
          const commands = await this.store.commands(session.agentSessionId);
          if (remoteArchive?.inputs.some(input => ['unknown', 'awaitingPersistence'].includes(sessionInputState(input, commands).state))) continue;
          const result = await restoreSessionArchive(this.api, await this.store.recoveryArchive(this.workspaceId, session.agentSessionId));
          await this.store.reconcileRecovery(result.archive);
        }
        // 恢复存档期间，另一个标签页可能已经开始了新的运行。
        if (await this.yieldToOtherTab()) return;
        const local = await this.lease.read();
        if (local?.ownerId && local.startRequest) this.publish({ configuration: local.startRequest });
        if (local?.lease) {
          try {
            const response = await this.api.status(this.workspaceId, local.lease.agentSessionId, local.lease.runId);
            if (!isTerminalSessionRun(response.state)) throw new Error('SESSION_WORKSPACE_ACTIVE');
            await this.applyResponse(response);
          } catch (error) {
            if (!(error instanceof SessionApiFailure) || !(error.detail.code === 'SESSION_RUN_ENDED' || (error.detail.code === 'SESSION_SCOPE' && error.status === 404 && !this.state.sessions.some(session => session.agentSessionId === local.lease!.agentSessionId)))) throw error;
            if (this.presence) interrupted = await this.markInterrupted(local.lease) ?? interrupted;
            await this.lease.releaseMissingRun(local.lease);
          }
        } else if (local?.commandId) await this.cancelPendingStart();
        if (!(await this.lease.read())?.ownerId) {
          await this.lease.clearReleasedReferences();
          this.publish({ run: interrupted, observedRun: interrupted?.connection.runId ?? null, phase: 'paused', queuePaused: true });
        }
      }
      this.publish({ recoveryStage: undefined });
      await this.reload(true); await this.refreshPermissions();
    } catch (error) { this.publish({ phase: this.state.hasUnsavedResults ? 'saveFailed' : 'unknown' }); this.fail(error); await this.refreshPermissions(); throw error; }
  }
  synchronize(): Promise<void> {
    if (this.synchronizing) return this.synchronizing;
    this.synchronizing = this.synchronizeCurrent().finally(() => { this.synchronizing = null; }); return this.synchronizing;
  }
  private async synchronizeCurrent(): Promise<void> {
    const connection = this.state.run?.connection, epoch = this.epoch;
    if (!connection || (isTerminalSessionRun(this.state.run!) && !(await this.lease.read())?.ownerId)) return;
    if (this.state.run?.status === 'starting') {
      const workspace = await this.api.workspaceStatus(this.workspaceId);
      if (workspace.active) await this.adoptActive(workspace.active, connection);
      else {
        try { await this.api.status(this.workspaceId, connection.agentSessionId, connection.runId); }
        catch (error) {
          if (!(error instanceof SessionApiFailure) || error.detail.code !== 'SESSION_RUN_ENDED') throw error;
          await this.captureArchive(connection); await this.lease.releaseMissingRun(connection);
          this.publish({ run: null, phase: 'paused', queuePaused: true }); await this.refreshPermissions();
        }
      }
      return;
    }
    const response = await this.api.status(this.workspaceId, connection.agentSessionId, connection.runId);
    if (!this.current(connection, epoch) || !sameConnection(response.state.connection, connection)) return;
    await this.applyResponse(response);
    if (this.sealed || isTerminalSessionRun(response.state)) return;
    if (response.state.consumption) await this.saveConsumption(response.state.consumption, connection, epoch);
    if (!this.sealed && response.state.checkpoint && this.current(connection, epoch)) {
      const result = await this.api.checkpoint(connection, response.state.checkpoint.checkpointId);
      if (this.current(connection, epoch) && sameConnection(result.connection, connection)) await this.saveBundle(result.bundle, connection, epoch);
    }
    if (this.current(connection, epoch)) {
      const owner = await this.lease.read(); if (owner?.lease && !sameConnection(owner.lease, connection)) return;
      await this.captureArchive(connection); await this.reload();
    }
  }
  private async persistenceFailed(error: unknown, connection: SessionConnection): Promise<void> {
    this.sealed = true; this.publish({ phase: 'saveFailed', hasUnsavedResults: true, canStart: false, canEdit: false, canDeliver: false, queuePaused: true }); this.fail(error);
    try {
      const active = (await this.api.workspaceStatus(this.workspaceId)).active;
      // Final report signing can already have allocated a successor; seal that exact active stack.
      if (active && !sameConnection(active.connection, connection)) {
        await this.lease.accept(active, connection); this.publish({ run: active, observedRun: active.connection.runId });
      }
      if (!active) return;
      const target = active.connection;
      const response = await this.api.rejectPersistence({ commandId: id(), connection: target, checkpointId: sameConnection(target, connection) ? this.failedBundle?.checkpoint.checkpointId ?? null : null, consumptionId: sameConnection(target, connection) ? this.failedConsumption?.consumptionId ?? null : null, reason: error instanceof DOMException && error.name === 'QuotaExceededError' ? 'quota' : 'transaction' });
      if (this.current(target)) await this.applyResponse(response, target);
    } catch (rejectError) { this.fail(rejectError); }
  }
  private async saveConsumption(consumption: InputConsumption, connection: SessionConnection, epoch: number): Promise<void> {
    this.failedConsumption = consumption;
    try { await this.store.persistConsumption(consumption, connection); }
    catch (error) { if (error instanceof Error && error.message === 'SESSION_CONNECTION_STALE') { this.failedConsumption = null; return; } await this.persistenceFailed(error, connection); return; }
    if (!this.current(connection, epoch) || this.stopRequested) return;
    await this.api.confirmConsumption({ commandId: `confirm-${consumption.consumptionId}-${connection.connectionGeneration}`, connection, consumptionId: consumption.consumptionId, digest: consumption.digest, persisted: true });
    this.failedConsumption = null; await this.reload();
  }
  private async saveBundle(bundle: SessionCheckpointBundle, connection: SessionConnection, epoch: number): Promise<void> {
    this.failedBundle = bundle; this.publish({ phase: 'confirming' });
    try { await this.store.persistBundle(bundle, connection); }
    catch (error) { if (error instanceof Error && error.message === 'SESSION_CONNECTION_STALE') { this.failedBundle = null; return; } await this.persistenceFailed(error, connection); return; }
    if (!this.current(connection, epoch)) return;
    await this.api.confirmSave({ commandId: `confirm-${bundle.checkpoint.checkpointId}-${connection.connectionGeneration}`, acknowledgement: { ...connection, checkpointId: bundle.checkpoint.checkpointId, digest: bundle.checkpoint.digest, revision: bundle.checkpoint.nextRevision, persisted: true }, archiveDigest: bundle.archiveDigest });
    this.failedBundle = null; this.publish({ phase: 'running', hasUnsavedResults: false }); await this.reload();
  }
  /** Retry has no dispatch/start/confirm path: a failed Run stays permanently sealed. */
  async retrySave(): Promise<void> {
    if (!this.sealed) throw new Error('SESSION_NOT_SAVED');
    if (this.failedCommand) { if (this.failedCommand.result?.input) await this.store.persistInput(this.failedCommand.result.input); await this.store.command(this.failedCommand); }
    if (this.failedConsumption) await this.store.persistConsumption(this.failedConsumption);
    if (this.failedBundle) await this.store.persistBundle(this.failedBundle);
    if (this.failedArchive) await this.store.reconcileRecovery(this.failedArchive, undefined, true);
    const connection = this.state.run?.connection;
    if (!connection || (await this.api.workspaceStatus(this.workspaceId)).active) throw new Error('SESSION_WORKSPACE_ACTIVE');
    let terminal: SessionRunResponse;
    try { terminal = await this.api.status(this.workspaceId, connection.agentSessionId, connection.runId); }
    catch (error) {
      const saved = await this.store.readRun(connection.runId);
      if (!(error instanceof SessionApiFailure) || error.detail.code !== 'SESSION_RUN_ENDED' || !saved || !isTerminalSessionRun(saved.response.state)) throw error;
      terminal = saved.response;
    }
    if (!isTerminalSessionRun(terminal.state)) throw new Error('SESSION_WORKSPACE_ACTIVE');
    await this.store.saveRun(terminal);
    const archive = (await this.api.read(this.workspaceId, connection.agentSessionId)).archive;
    await this.store.reconcileRecovery(archive, connection, true);
    const commands = await this.store.commands(connection.agentSessionId);
    if (!archive.inputs.some(input => ['unknown', 'awaitingPersistence'].includes(sessionInputState(input, commands).state))) {
      const restored = await restoreSessionArchive(this.api, await this.store.recoveryArchive(this.workspaceId, connection.agentSessionId));
      await this.store.reconcileRecovery(restored.archive, connection);
    }
    await this.lease.releaseConfirmed(terminal.state);
    this.failedConsumption = null; this.failedBundle = null; this.failedCommand = null; this.failedArchive = null;
    this.publish({ run: null, hasUnsavedResults: false, phase: 'paused', queuePaused: true }); await this.reload(); await this.refreshPermissions();
  }
  /** Start once at workspace lifetime, never on tab/route/session selection. */
  observe(): void {
    if (this.timer) return;
    this.timer = setInterval(() => {
      // Archive reads and IDB transactions can be slow. They must not block the
      // liveness signal, which never acknowledges persistence or changes locks.
      void this.keepAlive();
      // A confirmed barrier can immediately publish its next state. Retain the
      // second serial poll without putting heartbeat behind either poll.
      void this.synchronize().then(() => this.synchronize()).catch(error => this.fail(error));
    }, 5000);
    this.ensureStream();
  }
  private keepAlive(): Promise<void> {
    if (this.heartbeatFlight) return this.heartbeatFlight;
    const epoch = this.epoch;
    let expected: HeartbeatScope | null = null;
    const stillOwner = async () => {
      const row = await this.lease.read().catch(() => null), current = row?.lease ?? row?.startRequest;
      return !!this.timer && epoch === this.epoch && row?.ownerId === this.ownerId && !!current && !!expected && sameHeartbeatScope(current, expected);
    };
    this.heartbeatFlight = (async () => {
      const row = await this.lease.read(); expected = row?.lease ?? row?.startRequest ?? null;
      if (!this.timer || !expected || row?.ownerId !== this.ownerId) return;
      const active = (await this.api.workspaceStatus(this.workspaceId)).active;
      if (!active || epoch !== this.epoch || !this.timer || active.lease.ownerId !== this.ownerId) return;
      const connection = active.connection;
      if (connection.agentSessionId !== expected.agentSessionId || connection.runChainId !== expected.runChainId || connection.runLeaseFence !== expected.runLeaseFence || connection.connectionGeneration !== expected.connectionGeneration) return;
      // The current workspace identity also covers a successor still preparing.
      // Synchronization, not this response, remains the sole state/IDB writer.
      await this.api.heartbeat({ ...this.base(connection.agentSessionId), connection });
    })().catch(async error => {
      // A different tab can fence this owner without changing this instance's
      // epoch. Old liveness failures must not overwrite the new owner's view.
      if (!expected || !(await stillOwner())) return;
      try {
        const active = (await this.api.workspaceStatus(this.workspaceId)).active;
        if (!active || active.lease.ownerId !== this.ownerId || !sameHeartbeatScope(active.connection, expected)) return;
      } catch { /* A current owner's transport failure remains visible. */ }
      if (await stillOwner()) this.fail(error);
    }).finally(() => { this.heartbeatFlight = null; });
    return this.heartbeatFlight;
  }
  private ensureStream(): void {
    const connection = this.state.run?.connection;
    if (!this.timer || !connection || isTerminalSessionRun(this.state.run!) || (this.observingConnection && sameConnection(this.observingConnection, connection))) return;
    this.stream?.abort(); this.observingConnection = connection;
    const epoch = this.epoch, stream = new AbortController(); this.stream = stream;
    void (async () => {
      for await (const batch of this.api.events(this.workspaceId, connection.agentSessionId, this.cursor, stream.signal)) {
        if (!this.current(connection, epoch)) return;
        for (const event of batch.events) {
          if (!sameConnection(event.identity, connection) || event.sequence <= this.cursor) continue;
          this.cursor = event.sequence;
        }
        await this.synchronize();
        this.cursor = Math.max(this.cursor, batch.nextSequence);
      }
    })().catch(error => { if (!stream.signal.aborted) this.fail(error); }).finally(() => { if (this.stream === stream) this.observingConnection = null; });
  }
  async inspectActualRequest(callId: string): Promise<JsonObject | null> {
    const archive = await this.store.read(this.workspaceId, this.state.selectedSession!);
    const item = archive.evidence.find(e => e.envelope.payload.kind === 'request' && e.envelope.payload.callId === callId);
    return item ? expandEvidence(item, archiveConfigurations(archive)).content : null;
  }
  async prepareDelivery(request: Omit<SubmitSessionWorksRequest, 'schemaVersion' | 'workspaceId' | 'commandId'>) {
    this.assertThisTab();
    if (!this.state.canDeliver) throw new Error('SESSION_WORKSPACE_ACTIVE');
    const submission = await this.api.submitWorks({ ...request, schemaVersion: SESSION_CONTROL_VERSION, workspaceId: this.workspaceId, commandId: id() }); await this.store.saveSubmission(submission); await this.reload(true); return submission;
  }
  shutdown(): void { this.following = null; this.epoch++; this.stream?.abort(); if (this.timer) clearInterval(this.timer); this.timer = null; this.unsubscribeLease(); this.lease.close(); this.listeners.clear(); }
}
