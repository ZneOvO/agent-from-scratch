// 会话关卡的控制：会话、输入、启动、停止、补充、接着做下一任务、存盘、刷新后的恢复。
// 页面和它在同一个进程里，直接调用，没有接口和确认协议。
// - 先存盘，再往下走：一段对话或一次读取没存进浏览器之前，不会再调用模型。
// - 补充只在两次模型调用之间生效；补充和下一任务各有排队上限；自动接着做的次数有上限。
// - 页面一关运行就结束。下次打开时把那次运行记成"中断"，排队的输入暂停，不重发。
// - 存盘失败：这次运行到此为止，已经拿到的结果留在内存里，学习者点"重试保存"只重写它们，不会重新运行。
// - 压缩是单独一次运行：只运行压缩组件群，不读输入，不进对话。整次运行正常结束才生效，中途出错或停止什么都不改。
import { SkillSnapshotSchema } from '@agent-learning/contracts';
import type { MemoryAccess, MemoryBook, MemoryNote, PermissionQuestion, ProjectAccess, ProjectRunRecord, SkillSnapshot } from '@agent-learning/contracts';
import { isHelperAgent, ModelResponseSchema, SESSION_CONTROL_BOUNDS, SESSION_CONTROL_VERSION, sessionContextView, SessionCheckpointBundleSchema, SessionInputTextSchema, sha256Hex } from '@agent-learning/contracts';
import type { AgentSession, ArchivedEvidence, CompactionDraft, CompactionPurpose, CompactionRecord, CompactionTrigger, ContextUsage, Diagnostic, Draft, DraftSolution, EvidenceSource, InputConsumption, ModelRequest, NextTaskIntent, PreparedRun, RunReport, RuntimeDependencies, RuntimeService, SessionArchive, SessionCompilationRequest, SessionCompilationResponse, SessionConfigurationSnapshot, SessionDeliverySelection, SessionErrorCode, SessionExecutionIdentity, SessionInput, SessionPort, SessionRunState, SessionSubmissionResponse, SolutionSpec } from '@agent-learning/contracts';
import { appendArchiveEvidence } from '../../../../packages/authoring/src/session-archive';
import { stableJson } from '../../../../packages/capabilities/src/schema';
import { sessionFeedback } from '../api/session-feedback';
import type { SessionFeedback } from '../api/session-feedback';
import { activeCompaction, emptyContext, withApplied, withCompaction, withCompactionRun, withUsage } from '../workspace/session-context';
import type { LeaseRow, StartConfiguration, StoredRun } from '../workspace/session-db';
import { isTerminalSessionRun } from '../workspace/session-lease';
import type { SessionLease } from '../workspace/session-lease';
import type { SessionPresence } from '../workspace/session-presence';
import type { IndexedSessionStore } from '../workspace/session-store';
import type { SessionLevelDefinition } from '../../../../packages/levels/src/session-level';
import { compactionReason, contextStatus } from './context-status';
import type { CompactionAttempt, SessionContextStatus } from './context-status';
import type { PermissionPrompts } from './permission-prompt';
import type { SessionProjectService } from './session-project';
import { asContent } from './session-evidence';
import type { ArchiveContent, EvidenceRecorder } from './session-evidence';

export const digest = (value: unknown) => sha256Hex(stableJson(value));
export class SessionFault extends Error {
  readonly diagnostic: Diagnostic;
  constructor(readonly code: SessionErrorCode, readonly status = 409, message: string = code) {
    super(message); this.diagnostic = { code, message, severity: 'error', source: 'protocol', retryable: false, path: [] };
  }
}
export interface PreparedSession { prepared: PreparedRun; dependencies: RuntimeDependencies; evidence: EvidenceSource; snapshot: SessionConfigurationSnapshot }
/** 只给测试用：在几个节点上停一下，用来验证先后顺序。 */
export interface SessionHooks { beforePrepared?(): Promise<void>; afterSupplementBoundary?(kind: 'ordinaryEmpty' | 'ordinaryConsumed' | 'toolBatch', identity: SessionExecutionIdentity): Promise<void>; beforeTerminalArchive?(identity: SessionExecutionIdentity): Promise<void> }
/** 本地后端提供的东西，几个会话关卡共用。 */
export interface SessionHost {
  readonly runtime: RuntimeService & { interrupt(runId: string): unknown }; readonly recorder: EvidenceRecorder; readonly hooks: SessionHooks;
  /** input 是 null：只运行压缩组件群，不带任务。resources：memory 是用记忆的关卡才给的，三个记忆工具改它；project 是第九关的派件程序，五个项目工具读改它。 */
  prepare(configuration: StartConfiguration, topic: AgentSession['topic'], input: SessionInput | null, resources?: SessionRunResources): Promise<PreparedSession>;
  compile(request: SessionCompilationRequest): Promise<SessionCompilationResponse>;
  deliver(definition: SessionLevelDefinition, selection: SessionDeliverySelection, archives: readonly SessionArchive[], workspaceId: string, extras?: SessionDeliveryExtras): Promise<SessionSubmissionResponse>;
  noSecret(content: unknown): void;
  /** 画布关有运行或评测在进行。两边共用模型连接，所以这时不能启动。 */
  canvasActive(): boolean;
  closed(): boolean;
  now(): number;
}
/**
 * 用记忆的关卡给的东西。notes：现在有效的记录，“长期记忆”组件走到时读一次。
 * access：给一次运行用，message 是这次运行站长发的那条消息，三个记忆工具拿它核对原话。
 */
/** 一次运行用的东西：记忆（第八关起）、派件程序（第九关）。 */
export interface SessionRunResources { memory?: MemoryAccess; project?: ProjectAccess }
/** 交付时一起固定进快照的东西：记忆本子（第八关起）、这次运行前后的项目（第九关）。 */
export interface SessionDeliveryExtras { memory?: MemoryBook; project?: ProjectRunRecord }
/** topic：这次运行所在会话的主题。第十一关每份题一本小本子，按主题挑；别的关卡不看它。 */
export interface SessionMemoryService { notes(topic?: string): Promise<MemoryNote[]>; access(message: string, topic: string, agentSessionId: string): MemoryAccess; /** 整个本子，交付时固定进快照。 */ book(topic?: string): Promise<MemoryBook> }
/**
 * selectedSession：上次停在哪个会话。skills：用 Skill 的关卡才给，读现在的可用列表；每次启动读一次，存进这次运行。
 * memory：用记忆的关卡才给。记忆不存进运行，每次都读浏览器里现在的那一份。
 */
export interface SessionControlOptions { definition: SessionLevelDefinition; store: IndexedSessionStore; lease: SessionLease; presence?: SessionPresence | undefined; selectedSession?: string | undefined; skills?: (() => Promise<SkillSnapshot>) | undefined; memory?: SessionMemoryService | undefined; /** 第九关才给：门禁要问站长时，确认卡挂在这里。 */ permissions?: PermissionPrompts | undefined; /** 第九关才给：派件程序。 */ project?: SessionProjectService | undefined; /** 第十一关才给：这个主题的运行有没有人在旁边，没人时门禁的“先问”一律按拒绝。 */ unattended?: ((topic: string) => boolean) | undefined }

export type SessionPhase = 'loading' | 'idle' | 'starting' | 'running' | 'stopping' | 'confirming' | 'saveFailed' | 'paused' | 'unknown';
export interface SessionControlState {
  workspaceId: string; levelId: string;
  sessions: AgentSession[]; archives: SessionArchive[]; selectedSession: string | null; archive: SessionArchive | null;
  /** 占着工作区的会话。也可能是另一个标签页里的。 */
  activeSession: string | null;
  run: SessionRunState | null; configuration: StartConfiguration | null; phase: SessionPhase; queuePaused: boolean;
  submissions: SessionSubmissionResponse[];
  /** 这个页面里最近一次压缩怎么样了：手动、自动、试压缩都算。还没压缩过就没有这一项。 */
  compaction?: CompactionAttempt;
  canEdit: boolean; canStart: boolean; canDeliver: boolean; hasUnsavedResults: boolean;
  error: string | null; errorFeedback?: SessionFeedback;
  /** 另一个标签页正在运行，这个页面只能等它结束。 */
  otherTab: boolean;
}
interface ActiveRun {
  sessionId: string; configuration: StartConfiguration; inputId: string | null; tasks: number;
  /** 不带任务的运行是为了什么。普通运行不写。 */
  purpose: CompactionPurpose | null;
  /** 单独的压缩运行做好的压缩，等运行正常结束再存。 */
  draft: CompactionDraft | null; record: CompactionRecord | null;
  identity: SessionExecutionIdentity; status: SessionRunState['status']; prepared?: PreparedSession;
  /** 还没回来的模型调用、工具调用和存盘。都回来了才能收尾。 */
  flights: number;
  stopped: boolean; terminal: boolean; finishing: boolean;
  /** 这次运行结束后能不能自动接着做下一任务。 */
  auto: boolean;
  supplementClosed: boolean; intent: NextTaskIntent | null;
  requestProofs: Map<string, { request: ModelRequest; inputIds: string[]; groupIds: string[] }>;
}
const uuid = (): string => crypto.randomUUID();
const waiting = (input: SessionInput) => ['pendingSubmit', 'pending', 'paused'].includes(input.state);

export class SessionControl {
  private state: SessionControlState;
  private readonly listeners = new Set<() => void>();
  private readonly archives = new Map<string, SessionArchive>();
  private active: ActiveRun | null = null;
  /** 没存进浏览器的写入，按顺序留着，等"重试保存"。 */
  private readonly unsaved: (() => Promise<void>)[] = [];
  /** 压缩做好了但没存上：重试保存成功以后，再告诉页面结果。 */
  private afterRetry: (() => void) | null = null;
  private writes: Promise<unknown> = Promise.resolve();
  private recovering: Promise<void> | null = null;
  private lease: LeaseRow | undefined;
  /** 正在等哪个标签页关掉。 */
  private following: string | null = null;
  private stopped = false;
  private readonly unsubscribe: () => void;
  readonly store: IndexedSessionStore;
  readonly workspaceId: string;
  readonly levelId: string;
  readonly definition: SessionLevelDefinition;
  private constructor(private readonly host: SessionHost, private readonly options: SessionControlOptions) {
    this.store = options.store; this.definition = options.definition; this.levelId = options.definition.level.id; this.workspaceId = options.lease.workspaceId;
    this.state = { workspaceId: this.workspaceId, levelId: this.levelId, sessions: [], archives: [], selectedSession: null, archive: null, activeSession: null, run: null, configuration: null, phase: 'loading', queuePaused: true, submissions: [], canEdit: false, canStart: false, canDeliver: false, hasUnsavedResults: false, error: null, otherTab: false };
    this.unsubscribe = options.lease.subscribe(() => { void this.leaseChanged().catch(error => this.fail(error)); });
  }
  /**
   * 打开一关的会话。马上返回，存档在后台读：页面不用等它，读完之前状态是 loading，什么都不能改。
   * 读的时候会把上一个页面没收尾的运行记成中断。读不出来写在状态里，可以用 recover 重试。
   */
  static open(host: SessionHost, options: SessionControlOptions): SessionControl {
    const control = new SessionControl(host, options);
    void control.recover().catch(() => undefined); return control;
  }

  // ---- 给页面看的状态 ----
  get ownerId(): string { return this.options.lease.ownerId; }
  getSnapshot = (): SessionControlState => this.state;
  subscribe = (listener: () => void): (() => void) => { this.listeners.add(listener); return () => this.listeners.delete(listener); };
  private publish(patch: Partial<SessionControlState> = {}): void {
    const next = { ...this.state, ...patch };
    next.archives = [...this.archives.values()].sort((a, b) => a.session.createdAt.localeCompare(b.session.createdAt));
    next.sessions = next.archives.map(archive => archive.session);
    if (!next.sessions.some(session => session.agentSessionId === next.selectedSession)) next.selectedSession = next.sessions[0]?.agentSessionId ?? null;
    next.archive = next.selectedSession ? this.archives.get(next.selectedSession)! : null;
    next.activeSession = this.active?.sessionId ?? this.lease?.agentSessionId ?? null;
    next.hasUnsavedResults = this.unsaved.length > 0;
    next.otherTab = this.options.presence !== undefined && !!this.lease?.ownerId && this.lease.ownerId !== this.ownerId;
    const free = !this.active && !this.lease?.ownerId && !next.hasUnsavedResults && ['idle', 'paused'].includes(next.phase);
    next.canEdit = free; next.canStart = free; next.canDeliver = free;
    this.state = next; for (const listener of this.listeners) listener();
  }
  private publishRun(phase?: SessionPhase): void {
    const run = this.active; if (!run) return;
    this.publish({ run: this.runState(run), configuration: run.configuration, queuePaused: !run.auto, phase: this.unsaved.length ? 'saveFailed' : phase ?? (run.status === 'starting' ? 'starting' : run.stopped ? 'stopping' : 'running') });
  }
  private runState(run: ActiveRun): SessionRunState { return { connection: { ...run.identity }, status: run.status, queuePaused: !run.auto, ...(run.purpose ? { purpose: run.purpose } : {}) }; }
  private fail(error: unknown): void { const feedback = sessionFeedback(error); this.publish({ error: `${feedback.reason} ${feedback.next}`, errorFeedback: feedback }); }
  private clearError(): void { const { errorFeedback: _previous, ...rest } = this.state; this.state = { ...rest, error: null }; }
  /** 存档按新对象替换，页面靠它判断有没有变化。 */
  private change(sessionId: string, update: (archive: SessionArchive) => SessionArchive): void { this.archives.set(sessionId, update(this.archive(sessionId))); }
  private archive(sessionId: string): SessionArchive { const archive = this.archives.get(sessionId); if (!archive) throw new SessionFault('SESSION_SCOPE'); return archive; }
  private setInput(input: SessionInput): void { this.change(input.agentSessionId, archive => ({ ...archive, inputs: archive.inputs.some(item => item.inputId === input.inputId) ? archive.inputs.map(item => item.inputId === input.inputId ? input : item) : [...archive.inputs, input] })); }
  private findInput(inputId: string): SessionInput { const input = [...this.archives.values()].flatMap(archive => archive.inputs).find(item => item.inputId === inputId); if (!input) throw new SessionFault('SESSION_SCOPE'); return input; }

  // ---- 存盘 ----
  /** 所有写入排成一队，按发出的顺序落盘。 */
  private write<T>(operation: () => Promise<T>): Promise<T> {
    const result = this.writes.then(() => { if (this.host.closed() || this.stopped) throw new SessionFault('SESSION_RUN_ENDED'); return operation(); });
    this.writes = result.catch(() => undefined); return result;
  }
  /** 运行里必须存成功才能继续的写入。失败就留下来等重试，这次运行不再往下走。 */
  private async durable(run: ActiveRun, operation: () => Promise<void>): Promise<void> {
    run.flights++;
    try {
      if (this.unsaved.length) { this.unsaved.push(operation); throw new SessionFault('SESSION_SAVE_FAILED'); }
      try { await this.write(operation); }
      catch (error) {
        if (this.host.closed() || this.stopped) throw error;
        this.unsaved.push(operation); run.stopped = true; run.auto = false; this.fail(error instanceof Error && /^SESSION_/.test(error.message) ? error : new SessionFault('SESSION_SAVE_FAILED')); this.publishRun('saveFailed');
        throw new SessionFault('SESSION_SAVE_FAILED');
      }
    } finally { run.flights--; if (run.terminal) void this.finalize(run); }
  }
  /** 运行到哪一步了。只是给刷新以后看的，没存上不影响运行。 */
  private saveProgress(run: ActiveRun): void {
    void this.write(() => run.finishing ? Promise.resolve() : this.store.saveRun(this.storedRun(run, this.host.runtime.getReport(run.identity.runId) ?? null))).catch(() => undefined);
  }
  private storedRun(run: ActiveRun, report: RunReport | null): StoredRun { return { runId: run.identity.runId, response: { state: this.runState(run), report }, request: run.configuration }; }
  /** 关页面之前等着：正在写的写完。有没存上的结果就报错，让浏览器先问一句。 */
  async flush(): Promise<void> {
    await this.recovering?.catch(() => undefined); await this.writes;
    if (this.unsaved.length) throw new Error('会话关卡仍有未保存的结果。');
  }
  /** 只重写已经拿到的结果，不会重新运行。 */
  async retrySave(): Promise<void> {
    if (!this.unsaved.length) throw new SessionFault('SESSION_NOT_SAVED');
    if (this.active) throw new SessionFault('SESSION_WORKSPACE_ACTIVE');
    while (this.unsaved.length) { await this.write(this.unsaved[0]!); this.unsaved.shift(); }
    this.clearError(); this.afterRetry?.(); this.afterRetry = null; await this.settle();
  }

  // ---- 打开、刷新、两个标签页 ----
  /** 重新读浏览器里的存档。正在运行时什么都不做：状态本来就是新的。 */
  recover(): Promise<void> {
    if (this.recovering) return this.recovering;
    if (this.unsaved.length) return this.retrySave();
    if (this.active) return Promise.resolve();
    this.recovering = this.load().finally(() => { this.recovering = null; }); return this.recovering;
  }
  private async load(): Promise<void> {
    this.clearError(); this.publish({ phase: 'loading' });
    try {
      this.lease = await this.options.lease.read();
      if (this.lease?.ownerId && !this.active) {
        const other = this.lease.ownerId;
        if (other !== this.ownerId && this.options.presence && await this.options.presence.alive(other)) this.follow(other);
        else if (other !== this.ownerId) { await this.settleLostRun(this.lease); this.lease = await this.options.lease.read(); }
      }
      await this.readArchives(this.state.otherTab || !!this.lease?.ownerId);
      const submissions = (await this.store.submissions(this.workspaceId)).filter(item => this.currentSubmission(item)).sort((a, b) => a.snapshot.createdAt.localeCompare(b.snapshot.createdAt));
      const { interrupted } = this.options.lease, mine = interrupted && this.archives.has(interrupted.response.state.connection.agentSessionId) ? interrupted : null;
      if (mine) this.options.lease.interrupted = null;
      const kept = this.state.run && this.archives.has(this.state.run.connection.agentSessionId) ? this.state.run : null;
      this.publish({ submissions, selectedSession: this.state.selectedSession ?? this.options.selectedSession ?? null, phase: 'paused', queuePaused: true, run: mine?.response.state ?? kept, configuration: mine?.request ?? (kept ? this.state.configuration : null) });
    } catch (error) { this.publish({ phase: 'unknown' }); this.fail(error); throw error; }
  }
  /** 这一关这一版的交付。没出成绩单的认不出版本，看它用的会话还列不列得出来。 */
  private currentSubmission({ snapshot, evaluationReport }: SessionSubmissionResponse): boolean {
    if (snapshot.levelId !== this.levelId) return false;
    return evaluationReport ? evaluationReport.snapshot.levelVersion === this.definition.level.version : snapshot.works.some(work => this.archives.has(work.agentSessionId));
  }
  /** readOnly：别的标签页正在运行，只读不改。 */
  private async readArchives(readOnly: boolean): Promise<void> {
    const sessions = await this.store.list(this.workspaceId, this.definition.level), next = new Map<string, SessionArchive>();
    for (const session of sessions) {
      let archive = await this.store.read(this.workspaceId, session.agentSessionId);
      if (!readOnly) {
        const { unverifiableGroupIds } = await this.host.recorder.verify(archive), now = new Date(this.host.now()).toISOString();
        // 没有正在进行的运行，排着的输入就都要等学习者手动继续。
        const inputs = archive.inputs.map(input => ['pending', 'pendingSubmit'].includes(input.state) ? { ...input, state: 'paused' as const, acceptedAt: input.acceptedAt ?? now } : input);
        const changed = inputs.filter((input, index) => input !== archive.inputs[index]);
        if (changed.length || stableJson(unverifiableGroupIds) !== stableJson(archive.history.unverifiableGroupIds)) await this.write(() => this.store.persistVerification(session.agentSessionId, unverifiableGroupIds, changed));
        archive = { ...archive, inputs, history: { ...archive.history, unverifiableGroupIds } };
      }
      next.set(session.agentSessionId, archive);
    }
    this.archives.clear(); for (const [id, archive] of next) this.archives.set(id, archive);
  }
  /** 占着工作区的页面已经没了：把它的运行记成中断，放开占用。 */
  private async settleLostRun(lost: LeaseRow): Promise<void> {
    const saved = lost.lease ? await this.store.readRun(lost.lease.runId) : undefined;
    if (saved && !isTerminalSessionRun(saved.response.state)) {
      // 运行记录留下来：已经发出但没等到结果的调用保持"已发出"。
      const { state, report } = saved.response;
      const interrupted: StoredRun = { ...saved, response: { state: { connection: state.connection, status: 'interrupted', queuePaused: true, ...(state.purpose ? { purpose: state.purpose } : {}) }, report: report && { ...report, status: 'interrupted', endedAt: report.endedAt ?? new Date(this.host.now()).toISOString() } } };
      await this.write(() => this.store.saveRun(interrupted)); this.options.lease.interrupted = interrupted;
    }
    await this.options.lease.releaseLost(lost);
  }
  private async leaseChanged(): Promise<void> {
    if (this.stopped) return;
    const before = this.state.otherTab; this.lease = await this.options.lease.read(); this.publish();
    if (this.state.otherTab) this.follow(this.lease!.ownerId!);
    // 那个标签页的运行结束了，或者它改了会话：把它存下的东西读回来。
    else if (before || (!this.active && !this.recovering && !this.unsaved.length && this.state.phase !== 'unknown' && await this.storeMoved())) await this.recover();
  }
  /** 浏览器里的会话和内存里的还一样吗。 */
  private async storeMoved(): Promise<boolean> {
    const key = (sessions: readonly AgentSession[]) => sessions.map(session => `${session.agentSessionId}@${session.revision}@${session.name}`).sort().join('|');
    if (key(await this.store.list(this.workspaceId, this.definition.level)) !== key(this.state.sessions)) return true;
    // 压缩、撤销和选定不动会话原文，会话的版本号不变，要另外看。
    const versions = await this.store.contextVersions(this.workspaceId);
    return [...this.archives.values()].some(archive => (versions.get(archive.session.agentSessionId) ?? 0) !== (archive.context?.version ?? 0));
  }
  private follow(other: string): void {
    if (this.following === other || !this.options.presence) return;
    this.following = other;
    void this.options.presence.whenGone(other).then(async () => {
      if (this.following !== other || this.stopped) return; this.following = null;
      // 正在进行的恢复可能在它关掉之前就看过"还开着吗"，所以等它做完，再重新恢复一次。
      await this.recovering?.catch(() => undefined); if (!this.stopped) await this.recover();
    }).catch(error => this.fail(error));
  }
  /** 换模型连接之前：没有运行在进行，也没有没存上的结果。 */
  async prepareCredentialRebind(): Promise<void> {
    if (this.unsaved.length) throw new SessionFault('SESSION_SAVE_FAILED');
    if (!this.state.canEdit) await this.recover();
    if (!this.state.canEdit) throw new SessionFault('SESSION_WORKSPACE_ACTIVE');
  }

  // ---- 会话 ----
  private assertIdle(): void {
    if (this.state.otherTab) throw new SessionFault('SESSION_OTHER_TAB');
    if (this.unsaved.length) throw new SessionFault('SESSION_SAVE_FAILED');
    if (this.active || this.lease?.ownerId) throw new SessionFault('SESSION_WORKSPACE_ACTIVE');
  }
  async select(sessionId: string): Promise<void> { this.archive(sessionId); this.publish({ selectedSession: sessionId }); }
  async create(name: string, topic: AgentSession['topic']): Promise<AgentSession> {
    if (this.state.otherTab) throw new SessionFault('SESSION_OTHER_TAB');
    if (!this.definition.topics.some(item => item.id === topic)) throw new SessionFault('SESSION_SCOPE');
    this.host.noSecret({ name });
    const timestamp = new Date(this.host.now()).toISOString();
    const session: AgentSession = { schemaVersion: SESSION_CONTROL_VERSION, workspaceId: this.workspaceId, agentSessionId: uuid(), levelId: this.levelId, levelVersion: this.definition.level.version, name, topic, revision: 0, createdAt: timestamp, updatedAt: timestamp };
    await this.write(() => this.store.create(session));
    this.archives.set(session.agentSessionId, { schemaVersion: SESSION_CONTROL_VERSION, session, history: { workspaceId: this.workspaceId, agentSessionId: session.agentSessionId, revision: 0, groups: [], messages: [], unverifiableGroupIds: [] }, inputs: [], consumptions: [], evidence: [], reports: [] });
    this.publish({ selectedSession: session.agentSessionId }); this.options.lease.changed(); return session;
  }
  async rename(sessionId: string, name: string): Promise<void> {
    this.assertIdle(); this.host.noSecret({ name });
    const session = await this.write(() => this.store.rename(this.workspaceId, sessionId, name, this.archive(sessionId).session.revision));
    this.change(sessionId, archive => ({ ...archive, session, history: { ...archive.history, revision: session.revision } })); this.publish(); this.options.lease.changed();
  }
  async delete(sessionId: string, _confirmed: true): Promise<void> {
    this.assertIdle();
    await this.write(() => this.store.delete(this.workspaceId, sessionId, this.archive(sessionId).session.revision));
    this.archives.delete(sessionId);
    this.publish(this.state.run?.connection.agentSessionId === sessionId ? { run: null, configuration: null } : {}); this.options.lease.changed();
  }
  /** 重走这一关：会话、交付和方案一起换成刚进来时的样子，返回新的草稿。next 见 IndexedSessionStore.restart。有运行在进行、有结果没存上，都不行。 */
  async restart(next: (stored: Draft | undefined) => Draft): Promise<Draft> {
    await this.recovering?.catch(() => undefined); this.assertIdle();
    const draft = await this.write(() => this.store.restart(this.workspaceId, this.definition.level, next));
    this.archives.clear(); const { compaction: _old, ...rest } = this.state; this.state = rest;
    this.clearError(); this.publish({ submissions: [], selectedSession: null, run: null, configuration: null }); this.options.lease.changed();
    return draft;
  }

  // ---- 输入 ----
  submit(text: string, kind: SessionInput['kind'] = 'initial', source: SessionInput['source'] = 'manual'): Promise<SessionInput> { return this.submitFor(this.state.selectedSession!, text, kind, source); }
  /** 存下一条输入。没存下就抛错，什么都不留下，页面上的文字由页面自己留着。 */
  async submitFor(sessionId: string, text: string, kind: SessionInput['kind'] = 'initial', source: SessionInput['source'] = 'manual'): Promise<SessionInput> {
    if (this.state.otherTab) throw new SessionFault('SESSION_OTHER_TAB');
    if (this.unsaved.length) throw new SessionFault('SESSION_SAVE_FAILED');
    const run = this.runFor(sessionId, kind), inputs = this.archive(sessionId).inputs;
    if (!SessionInputTextSchema.safeParse(text).success) throw new SessionFault('SESSION_INPUT_LIMIT');
    this.host.noSecret({ text });
    const limit = kind === 'supplement' ? SESSION_CONTROL_BOUNDS.maxPendingSupplements : SESSION_CONTROL_BOUNDS.maxPendingTasks;
    if (kind !== 'initial' && inputs.filter(input => input.kind === kind && waiting(input)).length >= limit) throw new SessionFault('SESSION_QUEUE_FULL');
    const input: SessionInput = { inputId: uuid(), commandId: uuid(), workspaceId: this.workspaceId, agentSessionId: sessionId, kind, source, text, revision: 0, sequence: Math.max(0, ...inputs.map(item => item.sequence)) + 1, state: 'pendingSubmit', acceptedAt: null, runId: kind === 'supplement' ? run!.identity.runId : null, consumedByRunId: null, effectiveCallId: null };
    // 先占住排队的位置，存好以后才算收到。
    this.setInput(input); this.publish();
    const drop = () => { this.change(sessionId, archive => ({ ...archive, inputs: archive.inputs.filter(item => item.inputId !== input.inputId) })); this.publish(); };
    const acceptedAt = new Date(this.host.now()).toISOString();
    try { await this.write(() => this.store.persistInputs([{ ...input, state: 'pending', acceptedAt }])); } catch (error) { drop(); throw error; }
    // 存盘的时候运行可能刚好结束了：补充没有地方可用，收回来；下一任务留着，等手动继续。
    if (kind === 'supplement') try { this.runFor(sessionId, kind); } catch (error) { await this.write(() => this.store.removeInput(input.inputId)); drop(); throw error; }
    const accepted: SessionInput = { ...input, state: this.queuedState(input), acceptedAt };
    if (accepted.state !== 'pending') await this.write(() => this.store.persistInputs([accepted]));
    this.setInput(accepted); this.clearError(); this.publish(); return accepted;
  }
  /** 补充和下一任务只能加给正在这个会话里进行的运行。 */
  private runFor(sessionId: string, kind: SessionInput['kind']): ActiveRun | null {
    const run = this.active;
    if (kind === 'initial') return run;
    if (!run || run.sessionId !== sessionId || run.purpose || run.stopped || run.terminal || run.status !== 'running' || (kind === 'supplement' && run.supplementClosed)) throw new SessionFault('SESSION_RUN_ENDED');
    return run;
  }
  private queuedState(input: SessionInput): 'pending' | 'paused' {
    const run = this.active;
    return input.kind !== 'initial' && (!run || run.sessionId !== input.agentSessionId || run.purpose || run.stopped || run.terminal && !run.auto || input.kind === 'followUp' && !run.auto) ? 'paused' : 'pending';
  }
  edit(inputId: string, text: string): Promise<SessionInput> { if (!SessionInputTextSchema.safeParse(text).success) throw new SessionFault('SESSION_INPUT_LIMIT'); this.host.noSecret({ text }); return this.reviseInput(inputId, input => ({ ...input, text, state: this.queuedState(input) })); }
  withdraw(inputId: string): Promise<SessionInput> { return this.reviseInput(inputId, input => ({ ...input, state: 'withdrawn' })); }
  private async reviseInput(inputId: string, update: (input: SessionInput) => SessionInput): Promise<SessionInput> {
    if (this.state.otherTab) throw new SessionFault('SESSION_OTHER_TAB');
    if (this.unsaved.length) throw new SessionFault('SESSION_SAVE_FAILED');
    const before = this.findInput(inputId);
    if (!['pending', 'paused'].includes(before.state)) throw new SessionFault('SESSION_INPUT_CONSUMED');
    // 改的时候先收起来，运行不会读到改了一半的内容。
    this.setInput({ ...before, state: 'pendingSubmit', acceptedAt: null }); this.publish();
    try {
      const stored = await this.write(async () => { const next = { ...update(before), revision: before.revision + 1 }; await this.store.persistInputs([next]); return next; });
      const next = stored.state === 'withdrawn' ? stored : { ...stored, state: this.queuedState(stored) };
      if (next.state !== stored.state) await this.write(() => this.store.persistInputs([next]));
      this.setInput(next); this.publish(); return next;
    } catch (error) { this.setInput({ ...before, state: before.kind === 'initial' ? before.state : this.queuedState(before) }); this.publish(); throw error; }
  }
  /** 停止、出错或没有下一任务时，排着的都改成暂停。返回所有暂停着的，由调用方存盘：点停止那一刻改的，也在这里一起存。 */
  private pause(sessionId: string): SessionInput[] {
    for (const input of this.archive(sessionId).inputs) if (input.state === 'pending') this.setInput({ ...input, state: 'paused' });
    return this.archive(sessionId).inputs.filter(input => input.state === 'paused');
  }

  // ---- 运行 ----
  compile(request: Omit<SessionCompilationRequest, 'topic' | 'levelId'>): Promise<SessionCompilationResponse> { return this.host.compile({ ...request, levelId: this.levelId, topic: this.state.archive?.session.topic ?? this.definition.topics[0]!.id }); }
  async start(configuration: StartConfiguration, inputId: string, sessionId = this.state.selectedSession!): Promise<void> {
    this.assertIdle();
    if (!this.state.canStart || this.host.canvasActive() || configuration.levelId !== this.levelId) throw new SessionFault('SESSION_WORKSPACE_ACTIVE');
    const input = this.archive(sessionId).inputs.find(item => item.inputId === inputId);
    if (!input || !['pending', 'paused'].includes(input.state) || input.kind === 'supplement') throw new SessionFault('SESSION_INPUT_CONSUMED');
    await this.begin(this.allocate(sessionId, await this.withSkills(configuration), inputId, uuid(), 0), input);
  }
  /** 用 Skill 的关卡：启动时把现在的可用列表存一份进这次运行。页面传来的那一份不算数。接着排队的任务用同一份。 */
  private async withSkills(configuration: StartConfiguration): Promise<StartConfiguration> {
    const { skills: _fromPage, ...rest } = configuration;
    if (!this.options.skills) return rest;
    const skills = SkillSnapshotSchema.parse(await this.options.skills());
    // 读列表要等一下，等的时候别的启动可能已经占了工作区。
    this.assertIdle();
    return { ...rest, skills };
  }
  private async begin(run: ActiveRun, input: SessionInput | null): Promise<void> {
    this.clearError(); this.publishRun();
    try {
      run.identity.runLeaseFence = await this.options.lease.reserve(run.sessionId);
      await this.launch(run, input);
    } catch (error) {
      const stopped = run.stopped; await this.abandon(run);
      if (!stopped) { this.fail(error); throw error; }
    }
  }
  private allocate(sessionId: string, configuration: StartConfiguration, inputId: string | null, runChainId: string, tasks: number, runLeaseFence = 0, purpose: CompactionPurpose | null = null): ActiveRun {
    return this.active = { sessionId, configuration, inputId, tasks, purpose, draft: null, record: null, identity: { workspaceId: this.workspaceId, agentSessionId: sessionId, runChainId, runId: `starting-${uuid()}`, runLeaseFence, configurationFingerprint: configuration.configurationFingerprint }, status: 'starting', flights: 0, stopped: false, terminal: false, finishing: false, auto: !purpose, supplementClosed: false, intent: null, requestProofs: new Map() };
  }
  private async launch(run: ActiveRun, input: SessionInput | null): Promise<void> {
    // 站长这次发的那条消息：三个记忆工具只认这里面的原话。压缩不带任务，也就没有记忆工具和项目工具可用。
    const topic = this.archive(run.sessionId).session.topic;
    const memory = this.options.memory && input ? this.options.memory.access(input.text, topic, run.sessionId) : undefined, project = this.options.project && input ? this.options.project.access(topic) : undefined;
    const prepared = await this.host.prepare(run.configuration, topic, input, memory || project ? { ...(memory ? { memory } : {}), ...(project ? { project } : {}) } : undefined);
    if (run.stopped || this.host.closed()) throw new SessionFault('SESSION_RUN_ENDED');
    run.prepared = prepared;
    const flight = async <T>(invoke: () => Promise<T>): Promise<T> => { run.flights++; try { return await invoke(); } finally { run.flights--; if (run.terminal) void this.finalize(run); } };
    const dependencies: RuntimeDependencies = { ...prepared.dependencies, sessionPort: this.port(run),
      model: { ...prepared.dependencies.model, callModel: (binding, request, context) => flight(() => prepared.dependencies.model.callModel(binding, request, context)) },
      tools: { ...prepared.dependencies.tools, invokeTool: (binding, request, context) => flight(() => prepared.dependencies.tools.invokeTool(binding, request, context)) },
      // 等站长点确认卡不算一次外部调用：不进 flight，停止信号一到卡就撤掉。
      ...(this.options.permissions ? { askPermission: (question: PermissionQuestion, signal: AbortSignal) => this.options.permissions!.ask(question, signal) } : {}),
      // 第十一关：没人在旁边。确认卡不弹，要先问的请求直接拒绝。
      ...(this.options.unattended?.(topic) ? { unattended: true } : {}),
    };
    const started = this.host.runtime.start(prepared.prepared, dependencies);
    if (!started.ok) throw new SessionFault('SESSION_WORKSPACE_ACTIVE');
    const runId = started.value.runId;
    run.identity = { ...run.identity, runId }; run.status = 'running';
    // 排在这次运行的所有写入前面：之后每次存盘都要确认工作区还被这次运行占着。
    void this.durable(run, () => this.options.lease.hold(run.identity)).catch(() => undefined);
    if (run.purpose) this.publish({ compaction: { sessionId: run.sessionId, runId, trigger: run.purpose === 'trial' ? 'trial' : 'manual', status: 'running', compactionId: null, reason: null } });
    this.saveProgress(run); this.publishRun();
    void this.host.runtime.wait(runId).then(() => this.finalize(run)).catch(error => { this.fail(error); });
  }
  /** 没能启动：放开工作区，输入还留着。 */
  private async abandon(run: ActiveRun): Promise<void> {
    if (this.active !== run) return;
    run.auto = false; const paused = run.purpose ? [] : this.pause(run.sessionId);
    if (paused.length) await this.write(() => this.store.persistInputs(paused)).catch(() => undefined);
    await this.settle();
  }
  /** 工作区空下来了。 */
  private async settle(): Promise<void> {
    this.active = null;
    await this.options.lease.release(); this.lease = await this.options.lease.read();
    const run = this.state.run && !this.state.run.connection.runId.startsWith('starting-') ? { ...this.state.run, queuePaused: true } : null;
    this.publish({ phase: 'paused', queuePaused: true, run });
  }
  async stop(): Promise<void> {
    if (this.state.otherTab) throw new SessionFault('SESSION_OTHER_TAB');
    const run = this.active; if (!run) return;
    run.stopped = true; run.auto = false;
    if (!run.terminal) run.status = run.status === 'starting' ? 'starting' : 'stopping';
    if (!run.purpose) this.pause(run.sessionId);
    this.publishRun('stopping');
    if (!run.identity.runId.startsWith('starting-')) this.host.runtime.cancel(run.identity.runId);
  }
  private guard(run: ActiveRun, signal: AbortSignal): void {
    if (this.unsaved.length) throw new SessionFault('SESSION_SAVE_FAILED');
    if (run.stopped || run.terminal || this.active !== run || this.host.closed()) throw new SessionFault('SESSION_RUN_ENDED');
    signal.throwIfAborted();
  }
  /** 读取输入：存下"读了哪几条"以后，才把它们交给运行。 */
  private async consume(run: ActiveRun, inputs: readonly SessionInput[], boundaryId: string): Promise<InputConsumption> {
    const read = inputs.map(input => ({ ...input, state: 'consumed' as const, runId: run.identity.runId, consumedByRunId: run.identity.runId }));
    const body = { ...run.identity, consumptionId: uuid(), boundaryId, inputs: read, savedRevision: this.archive(run.sessionId).history.revision, persisted: true as const };
    const consumption: InputConsumption = { ...body, digest: digest(body) };
    if (!read.length) return consumption;
    for (const input of read) this.setInput(input);
    await this.durable(run, async () => {
      await this.store.persistConsumption(consumption);
      this.change(run.sessionId, archive => ({ ...archive, consumptions: [...archive.consumptions, consumption] }));
    });
    this.saveProgress(run); this.publishRun(); return structuredClone(consumption);
  }
  /** 运行时通过它读写会话。每一步都先确认这次运行没有被停掉。 */
  private port(run: ActiveRun): SessionPort {
    const { runId: _starting, ...identity } = run.identity, { recorder, hooks } = this.host;
    const callRecords = () => run.prepared!.evidence.getCallRecords(run.identity.runId);
    const scope = () => { const { workspaceId, agentSessionId, levelId, topic } = this.archive(run.sessionId).session; return { workspaceId, agentSessionId, levelId, topic }; };
    return {
      identity,
      prepareRun: async (runId, signal) => {
        if (runId !== run.identity.runId) throw new SessionFault('SESSION_SCOPE');
        this.guard(run, signal);
        // 不读输入，所以没有“读了哪条”可存。先存下这次运行本身，存好才往下走：刷新以后才知道有过这次压缩。
        if (run.inputId === null) { await this.durable(run, () => this.store.saveRun(this.storedRun(run, this.host.runtime.getReport(runId) ?? null))); this.guard(run, signal); return this.consume(run, [], `compaction-${runId}`); }
        const input = this.findInput(run.inputId); if (!['pending', 'paused'].includes(input.state)) throw new SessionFault('SESSION_INPUT_CONSUMED');
        // 第九关：开始碰程序之前，先存一份运行开始时的项目。“对照”和交付检查都看它。
        if (this.options.project) { await this.options.project.begin(runId, this.archive(run.sessionId).session.topic); this.guard(run, signal); }
        return this.consume(run, [input], `initial-${runId}`);
      },
      beforeDispatch: async (_identity, signal) => this.guard(run, signal),
      load: async (_identity, signal) => { this.guard(run, signal); return structuredClone(this.archive(run.sessionId).history); },
      ...(run.configuration.skills ? { skills: { list: async (_identity, signal) => { this.guard(run, signal); return structuredClone(run.configuration.skills!); } } } : {}),
      ...(this.options.memory ? { memory: { notes: async (_identity, signal) => { this.guard(run, signal); const notes = await this.options.memory!.notes(this.archive(run.sessionId).session.topic); this.guard(run, signal); return notes; } } } : {}),
      takeSupplements: async (_identity, boundaryId, signal) => {
        this.guard(run, signal);
        const call = callRecords().find(item => boundaryId === `boundary-${item.callId}` && item.kind === 'model');
        const response = call?.resultRef ? ModelResponseSchema.safeParse(run.prepared!.evidence.readContent(call.resultRef)) : null;
        if (!response?.success) throw new SessionFault('SESSION_EVIDENCE_INVALID');
        const toolBatch = !!response.data.message.tool_calls?.length;
        const inputs = this.archive(run.sessionId).inputs.filter(input => input.kind === 'supplement' && input.state === 'pending' && input.runId === run.identity.runId).sort((a, b) => a.sequence - b.sequence);
        if (!inputs.length && !toolBatch) run.supplementClosed = true;
        const consumption = this.consume(run, inputs, boundaryId);
        await hooks.afterSupplementBoundary?.(toolBatch ? 'toolBatch' : inputs.length ? 'ordinaryConsumed' : 'ordinaryEmpty', run.identity);
        return consumption;
      },
      save: async (checkpoint, signal) => {
        this.guard(run, signal);
        const archive = this.archive(run.sessionId), snapshot = run.prepared!.snapshot, evidence: ArchiveContent[] = [];
        if (checkpoint.expectedRevision !== archive.history.revision) throw new SessionFault('SESSION_REVISION_CONFLICT');
        const issue = (kind: 'call' | 'request' | 'group', content: object, association: Parameters<EvidenceRecorder['issue']>[4]) => recorder.issue(run.identity, snapshot, kind, asContent({ ...content, configuration: snapshot, session: scope() }), association).then(item => { evidence.push(item); return item.envelope.payload.envelopeId; });
        for (const callId of [checkpoint.group.callId, ...checkpoint.group.sourceCallIds]) {
          const record = callRecords().find(item => item.callId === callId);
          if (!record || (record.kind === 'model' && record.status !== 'completed') || !record.requestRef || !record.resultRef) throw new SessionFault('SESSION_EVIDENCE_INVALID');
          const request = run.prepared!.evidence.readContent(record.requestRef), response = run.prepared!.evidence.readContent(record.resultRef);
          if (request === undefined || response === undefined) throw new SessionFault('SESSION_EVIDENCE_INVALID');
          const parent = await issue('call', { record, request, response }, { callId }), proof = run.requestProofs.get(callId);
          if (proof) await issue('request', { record, ...proof }, { callId, groupIds: proof.groupIds, parents: [parent] });
        }
        const earlier = archive.evidence.filter(item => item.envelope.payload.kind === 'group' && checkpoint.group.parentGroupIds.includes(item.envelope.payload.messageGroupId ?? '')).map(item => item.envelope.payload.envelopeId);
        await issue('group', { group: checkpoint.group }, { groupId: checkpoint.group.messageGroupId, callId: checkpoint.group.callId, parents: [...evidence.map(item => item.envelope.payload.envelopeId), ...earlier] });
        // 第十关：帮手的电话和工具不进她的消息，跟这一组一起存下原样的请求和结果，会话页点帮手那一行时看。存过的不再存。
        for (const record of callRecords()) {
          if (!isHelperAgent(record.agentId) || !record.completedAt || !record.requestRef || archive.evidence.some(item => item.envelope.payload.kind === 'call' && item.envelope.payload.callId === record.callId)) continue;
          const request = run.prepared!.evidence.readContent(record.requestRef), response = record.resultRef ? run.prepared!.evidence.readContent(record.resultRef) : null;
          if (request === undefined || response === undefined) continue;
          await issue('call', { record, request, response }, { callId: record.callId });
        }
        this.guard(run, signal);
        const bundle = SessionCheckpointBundleSchema.parse({ checkpoint, evidence, archiveDigest: digest({ checkpoint, evidence }) });
        this.publishRun('confirming');
        await this.durable(run, async () => {
          await this.store.persistBundle(bundle);
          this.change(run.sessionId, current => {
            const groups = [...current.history.groups, checkpoint.group];
            return this.withEvidence({ ...current, session: { ...current.session, revision: checkpoint.nextRevision, updatedAt: new Date(this.host.now()).toISOString() }, history: { ...current.history, revision: checkpoint.nextRevision, groups, messages: groups.flatMap(group => group.messages) } }, evidence);
          });
        });
        this.saveProgress(run); this.publishRun();
        return { ...run.identity, connectionGeneration: 1, checkpointId: checkpoint.checkpointId, digest: checkpoint.digest, revision: checkpoint.nextRevision, persisted: true };
      },
      nextTask: async (_identity, completedCallId, savedRevision, signal) => {
        this.guard(run, signal);
        const archive = this.archive(run.sessionId);
        if (archive.inputs.some(input => input.kind === 'supplement' && input.state === 'pending' && input.runId === run.identity.runId)) throw new SessionFault('SESSION_PENDING_SUPPLEMENTS', 409, '客人还有补充没看，就去看下一任务了。先经过“读取补充”，走“无补充”那条路，再到“检查下一任务”。');
        const input = archive.inputs.filter(item => item.kind === 'followUp' && item.state === 'pending').sort((a, b) => a.sequence - b.sequence)[0];
        if (!input || !run.auto || run.tasks >= SESSION_CONTROL_BOUNDS.maxAutomaticTasks || savedRevision !== archive.history.revision) return null;
        return structuredClone(run.intent = { ...run.identity, intentId: uuid(), input, savedRevision, completedCallId, automaticTasksStarted: run.tasks });
      },
      recordRequest: (_identity, call, request, inputIds, groupIds) => {
        run.requestProofs.set(call.callId, { request: structuredClone(request), inputIds: [...inputIds], groupIds: [...groupIds] });
        const effective = this.archive(run.sessionId).inputs.filter(input => inputIds.includes(input.inputId) && input.consumedByRunId === run.identity.runId && input.effectiveCallId === null).map(input => ({ ...input, effectiveCallId: call.callId }));
        for (const input of effective) this.setInput(input);
        if (effective.length) void this.durable(run, () => this.store.persistInputs(effective)).catch(() => undefined);
        this.saveProgress(run); this.publishRun();
      },
      ...(this.windowTokens === null ? {} : { context: {
        read: async (_identity, signal) => { this.guard(run, signal); return structuredClone(sessionContextView(this.archive(run.sessionId))); },
        recordUsage: async (_identity, measured, signal) => {
          this.guard(run, signal);
          const usage: ContextUsage = { ...measured, runId: run.identity.runId, compactionId: activeCompaction(this.archive(run.sessionId).context), at: new Date(this.host.now()).toISOString() };
          await this.durable(run, async () => { await this.store.persistUsage(run.identity, usage); this.changeContext(run.sessionId, context => withUsage(context, usage)); });
        },
        update: async (_identity, draft, signal) => {
          this.guard(run, signal);
          // 单独的压缩运行：先留着，整次运行正常结束时和运行记录一起存。
          if (run.purpose) { run.draft = structuredClone(draft); return; }
          const record = this.compactionRecord(draft, 'automatic');
          await this.durable(run, async () => { await this.store.persistCompaction(run.identity, record, true); this.changeContext(run.sessionId, context => withCompaction(context, record, true)); });
          run.record = record; this.publish({ compaction: { sessionId: run.sessionId, runId: run.identity.runId, trigger: 'automatic', status: 'completed', compactionId: record.compactionId, reason: null } });
        },
      } }),
      end: (_identity, status) => { run.terminal = true; run.status = run.flights > 0 ? 'stopping' : status === 'queued' || status === 'running' ? 'failed' : status; },
    };
  }
  private withEvidence(archive: SessionArchive, items: readonly ArchivedEvidence[]): SessionArchive {
    const next = { ...archive, evidence: [...archive.evidence] }; appendArchiveEvidence(next, items); return next;
  }
  /** 运行结束：存下运行记录，然后接着做下一任务，或者把工作区空出来。 */
  private async finalize(run: ActiveRun): Promise<void> {
    if (run.finishing || run.flights > 0 || this.active !== run || this.host.closed() || this.stopped) return;
    const report = this.host.runtime.getReport(run.identity.runId);
    if (!report || ['queued', 'running'].includes(report.status)) return;
    run.finishing = true; run.terminal = true; run.status = report.status as SessionRunState['status'];
    this.publishRun('confirming');
    let item: ArchiveContent | undefined;
    const save = run.purpose ? () => this.saveCompactionRun(run, run.purpose!, report) : async () => {
      item ??= await this.host.recorder.issue(run.identity, run.prepared!.snapshot, 'report', asContent({ report, configuration: run.prepared!.snapshot, session: (({ workspaceId, agentSessionId, levelId, topic }) => ({ workspaceId, agentSessionId, levelId, topic }))(this.archive(run.sessionId).session) }));
      if (!this.continues(run, report)) run.auto = false;
      this.returnUnsentTask(run, report);
      const inputs = run.auto ? [] : this.pause(run.sessionId);
      // 第九关：运行结束时的项目，先于运行记录存下。重试保存时再存一遍也一样。
      await this.options.project?.end(run.identity.runId, this.archive(run.sessionId).session.topic);
      await this.store.persistRunEnd(this.storedRun(run, report), report, item, [...inputs, ...this.archive(run.sessionId).inputs.filter(input => input.consumedByRunId === run.identity.runId)]);
      this.change(run.sessionId, archive => this.withEvidence({ ...archive, reports: [...archive.reports.filter(old => old.runId !== report.runId), report] }, [item!]));
    };
    try { await this.host.hooks.beforeTerminalArchive?.(run.identity); await this.durable(run, save); }
    // 没存上：工作区先不放开，等重试保存。
    catch { if (this.host.closed() || this.stopped) return; this.active = null; this.afterRetry = () => this.reportCompaction(run, report); this.publish({ run: this.runState(run), phase: 'saveFailed', queuePaused: true }); return; }
    this.reportCompaction(run, report);
    const next = this.continues(run, report) ? this.findInput(run.intent!.input.inputId) : null;
    if (!next) {
      // 存盘的时候点了停止：刚才没暂停的现在暂停。
      const paused = run.purpose ? [] : this.pause(run.sessionId); if (paused.length) await this.write(() => this.store.persistInputs(paused)).catch(() => undefined);
      this.publishRun('confirming'); await this.settle(); return;
    }
    // 还占着工作区，接着做下一任务。它是新的一次运行，重新计数。
    const successor = this.allocate(run.sessionId, run.configuration, next.inputId, run.identity.runChainId, run.tasks + 1, run.identity.runLeaseFence);
    this.publishRun();
    try { await this.launch(successor, next); }
    catch (error) { const stopped = successor.stopped; await this.abandon(successor); if (!stopped) this.fail(error); }
  }
  private continues(run: ActiveRun, report: RunReport): boolean {
    if (report.status !== 'completed' || run.stopped || !run.auto || !run.intent || run.tasks >= SESSION_CONTROL_BOUNDS.maxAutomaticTasks || this.unsaved.length) return false;
    const archive = this.archive(run.sessionId);
    return run.intent.savedRevision === archive.history.revision && archive.inputs.some(input => input.inputId === run.intent!.input.inputId && input.state === 'pending');
  }

  // ---- 上下文和压缩 ----
  /** 这一关的教学窗口。没开上下文管理就是 null，下面的都不能用。 */
  get windowTokens(): number | null { return this.definition.limits(this.definition.modelCalls.default).contextWindowTokens ?? null; }
  /** 现在的上下文状态。solution：学习者现在的方案，阈值从里面的“检查用量”读。 */
  contextStatus(solution: SolutionSpec | DraftSolution, sessionId = this.state.selectedSession): SessionContextStatus | null {
    const archive = sessionId ? this.archives.get(sessionId) : undefined;
    return archive && this.windowTokens !== null ? contextStatus(archive, this.windowTokens, solution) : null;
  }
  /** 手动压缩。开始了就返回，和 start 一样；结果看状态里的 compaction。 */
  compact(configuration: StartConfiguration, sessionId = this.state.selectedSession!): Promise<void> { return this.startCompaction('compaction', configuration, sessionId); }
  /** 用 configuration 里的设置试压缩一次。结果存成一份试压缩记录，现在的上下文不变。 */
  tryCompaction(configuration: StartConfiguration, sessionId = this.state.selectedSession!): Promise<void> { return this.startCompaction('trial', configuration, sessionId); }
  private async startCompaction(purpose: CompactionPurpose, configuration: StartConfiguration, sessionId: string): Promise<void> {
    this.assertIdle();
    if (!this.state.canStart || this.host.canvasActive() || configuration.levelId !== this.levelId) throw new SessionFault('SESSION_WORKSPACE_ACTIVE');
    const archive = this.archive(sessionId);
    if (this.windowTokens === null) throw new SessionFault('SESSION_COMPACTION_UNWIRED', 409, '这一关没有上下文压缩。');
    if (!archive.history.groups.length) throw new SessionFault('SESSION_COMPACTION_NONE', 409, '这个会话还没有保存的对话，没有可以整理的内容。');
    await this.begin(this.allocate(sessionId, await this.withSkills(configuration), null, uuid(), 0, 0, purpose), null);
  }
  /** 撤销现在用的这份压缩，回到它之前的上下文。原文和压缩记录都在。 */
  async undoCompaction(sessionId = this.state.selectedSession!): Promise<void> {
    const applied = this.archive(sessionId).context?.applied ?? [];
    if (!applied.length) throw new SessionFault('SESSION_COMPACTION_NONE', 409, '现在的上下文没有压缩过，不用撤销。');
    await this.applyCompactions(sessionId, applied.slice(0, -1));
  }
  /** 选定一份压缩记录，它成为现在的上下文。撤销就回到选定之前。 */
  async chooseCompaction(compactionId: string, sessionId = this.state.selectedSession!): Promise<void> {
    const context = this.archive(sessionId).context;
    if (!context?.compactions.some(record => record.compactionId === compactionId)) throw new SessionFault('SESSION_COMPACTION_NONE', 409, '找不到这份压缩，请重新试一次。');
    this.assertIdle();
    if (activeCompaction(context) !== compactionId) await this.applyCompactions(sessionId, [...context.applied, compactionId]);
  }
  private async applyCompactions(sessionId: string, applied: string[]): Promise<void> {
    this.assertIdle();
    const { version } = this.archive(sessionId).context!;
    await this.write(() => this.store.changeApplied(sessionId, version, applied));
    this.changeContext(sessionId, context => withApplied(context, applied)); this.publish(); this.options.lease.changed();
  }
  private changeContext(sessionId: string, update: (context: NonNullable<SessionArchive['context']>) => NonNullable<SessionArchive['context']>): void { this.change(sessionId, archive => ({ ...archive, context: update(archive.context ?? emptyContext()) })); }
  private compactionRecord(draft: CompactionDraft, trigger: CompactionTrigger): CompactionRecord { return { ...draft, trigger, createdAt: new Date(this.host.now()).toISOString() }; }
  /** 单独的压缩运行结束了：压缩和运行记录一起存。没有正常结束，就只存运行记录。 */
  private async saveCompactionRun(run: ActiveRun, purpose: CompactionPurpose, report: RunReport): Promise<void> {
    if (report.status === 'completed' && run.draft) run.record ??= this.compactionRecord(run.draft, purpose === 'trial' ? 'trial' : 'manual');
    const { record } = run, apply = purpose === 'compaction';
    await this.store.persistCompaction(run.identity, record, apply, this.storedRun(run, report));
    this.changeContext(run.sessionId, context => withCompactionRun(record ? withCompaction(context, record, apply) : context, purpose, report));
  }
  /** 开了上下文管理的关卡，任务可能还没发给模型，运行就停在压缩那一步了。这时任务退回“已暂停”，可以手动继续，不用重写。 */
  private returnUnsentTask(run: ActiveRun, report: RunReport): void {
    const input = run.inputId === null || this.windowTokens === null || report.status === 'completed' ? undefined : this.archive(run.sessionId).inputs.find(item => item.inputId === run.inputId);
    if (input?.consumedByRunId === run.identity.runId && input.effectiveCallId === null) this.setInput({ ...input, state: 'paused', runId: null, consumedByRunId: null, revision: input.revision + 1 });
  }
  private reportCompaction(run: ActiveRun, report: RunReport): void {
    const result = (trigger: CompactionTrigger) => this.publish({ compaction: { sessionId: run.sessionId, runId: report.runId, trigger, status: run.record ? 'completed' : 'failed', compactionId: run.record?.compactionId ?? null, reason: run.record ? null : compactionReason(report.diagnostics.filter(item => item.severity === 'error').at(-1)) } });
    if (run.purpose) result(run.purpose === 'trial' ? 'trial' : 'manual');
    // 自动压缩没成：这次运行停在了压缩组件群里。
    else if (this.windowTokens !== null && report.status !== 'completed' && !run.record) {
      const last = this.host.runtime.getExecutionEvidence?.(report.runId)?.activations.at(-1)?.nodeId;
      if (last && run.prepared!.prepared.program.groups?.some(group => group.nodeIds.includes(last))) result('automatic');
    }
  }

  // ---- 交付 ----
  async deliver(selection: SessionDeliverySelection): Promise<SessionSubmissionResponse> {
    if (this.state.otherTab) throw new SessionFault('SESSION_OTHER_TAB');
    if (!this.state.canDeliver) throw new SessionFault('SESSION_WORKSPACE_ACTIVE');
    const topic = selection.works[0]?.topic, memory = this.options.memory ? await this.options.memory.book(topic) : undefined;
    // 第九关：成品那次运行前后的项目，配上原测试的结果。只有一个主题，成品是最后一种运行。
    const finalRole = this.definition.delivery.runs.at(-1)?.role, finalRun = finalRole ? selection.works[0]?.runs[finalRole] : undefined;
    const project = this.options.project && finalRun ? await this.options.project.record(finalRun, topic) : null;
    const submission = await this.host.deliver(this.definition, selection, this.state.archives, this.workspaceId, { ...(memory ? { memory } : {}), ...(project ? { project } : {}) });
    await this.write(() => this.store.saveSubmission(submission));
    this.publish({ submissions: [...this.state.submissions, submission] }); return submission;
  }
  running(): boolean { return this.active !== null; }
  /** 页面要关了：模型调用断开，不再写浏览器。没收尾的运行由下一个页面记成中断。 */
  shutdown(): void {
    if (this.stopped) return;
    this.stopped = true; this.following = null; this.unsubscribe(); this.listeners.clear();
    if (this.active && !this.active.identity.runId.startsWith('starting-')) this.host.runtime.interrupt(this.active.identity.runId);
  }
}
