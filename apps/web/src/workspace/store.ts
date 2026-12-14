import { SESSION_CURRENT_BUDGET } from '@agent-learning/contracts';
import { openDB } from 'idb';
import type { DBSchema, IDBPDatabase } from 'idb';
import { CompletionSnapshotSchema, ConversationRevisionSchema, DisplayEventSchema, DraftSchema, EvaluationReportSchema, EventGapSchema, PLATFORM_DEFAULTS, RunReportSchema, VERSIONS } from '@agent-learning/contracts';
import type { CompletionSnapshot, ConversationRevision, Diagnostic, DisplayEvent, Draft, EvaluationReport, EventGap, JsonObject, LevelManifest, MigrationRegistry, Progress, Result, RunReport, SaveDraftResult, TeachingVisit, WorkspaceNotification, WorkspaceStore } from '@agent-learning/contracts';
import { SecretGuard } from './privacy';
import { importBuildLoopToSession, importCallToolsToBuildLoop } from '../../../../packages/levels/src';
import type { LoopAttempt } from '../levels/loop-state';
import { SESSION_TABLES, assertIdle } from './session-db';
import type { SessionDB } from './session-db';
import { workspaceHttpIdentity } from '../api/workspace-identity';

export const STORAGE_TABLES = ['drafts', 'draftConflicts', 'legacyDrafts', 'completionSnapshots', 'progress', 'conversationRevisions', 'conversationHeads', 'teachingVisits', 'runs', 'events', 'reportSummaries', 'evaluationViews', 'credentialFileHandles', 'loopAttempts'] as const;
export interface LocalTrace { runId: string; events: DisplayEvent[]; gaps: EventGap[]; cursor: number; updatedAt: string }
export interface RequestedModel { bindingId: string; model: string; endpoint: string }
export interface RunSummary { runId: string; status: RunReport['status']; budget: RunReport['budget']; usage: RunReport['usage']; updatedAt: string; note: string; models: RequestedModel[] }
export interface DraftConflict { conflictId: string; local: Draft; stored: Draft; createdAt: string }
export interface WorkspaceDB extends DBSchema, SessionDB {
  loopAttempts: { key: string; value: LoopAttempt; indexes: { draft: string } };
  drafts: { key: string; value: Draft; indexes: { level: [string, string] } };
  draftConflicts: { key: string; value: DraftConflict };
  legacyDrafts: { key: string; value: JsonObject };
  completionSnapshots: { key: string; value: CompletionSnapshot; indexes: { evaluation: string } };
  progress: { key: string; value: Progress };
  conversationRevisions: { key: string; value: ConversationRevision };
  conversationHeads: { key: string; value: { draftId: string; revisionId: string; generation: number } };
  teachingVisits: { key: string; value: TeachingVisit };
  runs: { key: string; value: { runId: string; updatedAt: string; levelId: string; status: RunReport['status'] } };
  events: { key: string; value: LocalTrace };
  reportSummaries: { key: string; value: RunSummary };
  evaluationViews: { key: string; value: { evaluationId: string; levelId: string; status: 'pending' | 'completed' | 'incomplete' } };
  credentialFileHandles: { key: string; value: { id: string; handle: FileSystemFileHandle } };
}
const now = () => new Date().toISOString();
const problem = (code: string, message: string): Diagnostic[] => [{ code, message, source: 'platform', severity: 'error', path: [], retryable: true }];
const failure = (operation: string): Diagnostic[] => problem('LOCAL_STORAGE_FAILED', `${operation}未写入本地存储。请保留此页面，检查浏览器空间或权限后重试。`);
const copy = <T,>(value: T): T => structuredClone(value);
export class DraftUpgradeRequired extends Error {
  constructor(readonly draftId: string, readonly version: string) { super('此草稿版本需要副本迁移，原稿将保留。'); }
}

function starterDraft(level: LevelManifest, snapshots: readonly CompletionSnapshot[]): Draft {
  let solution = copy(level.starter.template);
  let baseSnapshotId: string | null = null;
  for (const rule of level.starter.imports) {
    const source = snapshots.filter(item => item.levelId === rule.fromLevelId).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
    if (!source) continue;
    baseSnapshotId = source.snapshotId;
    if (rule.select === 'modelBindings') {
      for (const target of solution.bindings) {
        const binding = source.evaluationSnapshot.bindings.find(item => item.bindingId === target.bindingId && item.kind === target.kind);
        if (target.kind === 'model' && binding?.kind === 'model') Object.assign(target, { endpoint: binding.endpoint, model: binding.model, options: copy(binding.options) });
      }
    }
    // Import configuration only into matching, registered starter nodes. Never import topology or practice messages.
    if (rule.select === 'messageStructure' || rule.select === 'capabilities') {
      for (const target of solution.agents[0]?.flow.nodes ?? []) {
        if (rule.select === 'capabilities' && !rule.capabilityRefs.some(ref => ref.id === target.kind && ref.version === target.version)) continue;
        if (rule.select === 'messageStructure' && !['messages.build', 'conversation.call'].includes(target.kind)) continue;
        const node = source.evaluationSnapshot.solution.agents[0]?.flow.nodes.find(item => item.kind === target.kind && item.version === target.version);
        if (!node) continue;
        for (const slot of level.authoring.rules.editableSlots.filter(item => item.nodeId === target.id && item.path.length === 2 && item.path[0] === 'config')) {
          const key = slot.path[1]!;
          if (!/system|history|messages|currentInput|prompt/i.test(key) && Object.hasOwn(node.config, key)) target.config[key] = copy(node.config[key]!);
        }
      }
    }
  }
  if (level.id === 'build-loop') {
    const source = snapshots.filter(s => s.levelId === 'call-tools').sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
    if (source) { solution = importCallToolsToBuildLoop(source.evaluationSnapshot.solution); baseSnapshotId = source.snapshotId; }
  }
  if (level.id === 'session-control') {
    const source = snapshots.filter(s => s.levelId === 'build-loop').sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
    if (!source) throw new Error('需要第四关实际通关快照，不能用参考模板替代。');
    solution = importBuildLoopToSession(source); baseSnapshotId = source.snapshotId;
  }
  return DraftSchema.parse({ storageVersion: VERSIONS.storage, draftId: `draft-${level.id}-${level.version}`, levelId: level.id, levelVersion: level.version, solution, editorState: { view: 'form', selectedNodeId: null, collapsedNodeIds: [], positions: {}, fieldValues: {}, autoHistoryEnabled: level.id === 'build-loop' && solution.agents[0]?.flow.nodes.find(n => n.id === 'messages')?.config.autoHistory === true }, revision: 0, baseSnapshotId, teachingStateRef: null, updatedAt: now() });
}

export class IndexedWorkspace implements WorkspaceStore {
  readonly db: Promise<IDBPDatabase<WorkspaceDB>>;
  private readonly channel: BroadcastChannel | undefined;
  private readonly listeners = new Set<(notification: WorkspaceNotification) => void>();
  constructor(readonly name = 'agent-learning-workspace', readonly secrets = new SecretGuard()) {
    this.db = openDB<WorkspaceDB>(name, 3, { upgrade(db, oldVersion) {
      if (oldVersion < 3) {
        const keys = ['key', 'agentSessionId', 'agentSessionId', 'messageGroupId', 'inputId', 'consumptionId', 'payload.envelopeId', 'digest', 'checkpointId', 'commandId', 'runId', 'snapshot.submissionId', 'workspaceId'];
        SESSION_TABLES.forEach((table, index) => db.createObjectStore(table, { keyPath: keys[index]! }));
      }
      if (oldVersion < 2) db.createObjectStore('loopAttempts', { keyPath: 'attemptId' }).createIndex('draft', 'draftId');
      if (oldVersion >= 1) return;
      db.createObjectStore('drafts', { keyPath: 'draftId' }).createIndex('level', ['levelId', 'levelVersion']);
      db.createObjectStore('draftConflicts', { keyPath: 'conflictId' });
      db.createObjectStore('legacyDrafts', { keyPath: 'draftId' });
      db.createObjectStore('completionSnapshots', { keyPath: 'snapshotId' }).createIndex('evaluation', 'evaluationId', { unique: true });
      db.createObjectStore('progress', { keyPath: 'levelId' });
      db.createObjectStore('conversationRevisions', { keyPath: 'revisionId' });
      db.createObjectStore('conversationHeads', { keyPath: 'draftId' });
      db.createObjectStore('teachingVisits', { keyPath: 'visitId' });
      db.createObjectStore('runs', { keyPath: 'runId' });
      db.createObjectStore('events', { keyPath: 'runId' });
      db.createObjectStore('reportSummaries', { keyPath: 'runId' });
      db.createObjectStore('evaluationViews', { keyPath: 'evaluationId' });
      db.createObjectStore('credentialFileHandles', { keyPath: 'id' });
    } });
    workspaceHttpIdentity.register(this.db.then(async db => {
      const tx = db.transaction('workspaceIdentity', 'readwrite');
      const row = await tx.store.get('primary') ?? { key: 'primary', workspaceId: crypto.randomUUID() };
      await tx.store.put(row); await tx.done; return row.workspaceId;
    }));
    this.channel = typeof BroadcastChannel === 'undefined' ? undefined : new BroadcastChannel(`${name}:drafts`);
    if (this.channel) this.channel.onmessage = event => {
      const data: unknown = event.data;
      if (data && typeof data === 'object' && 'draftId' in data && typeof data.draftId === 'string' && 'revision' in data && typeof data.revision === 'number') for (const listener of this.listeners) listener({ draftId: data.draftId, revision: data.revision });
    };
  }
  subscribe(listener: (notification: WorkspaceNotification) => void): () => void { this.listeners.add(listener); return () => this.listeners.delete(listener); }
  async close(): Promise<void> { this.channel?.close(); (await this.db).close(); }
  async openDraft(level: LevelManifest, snapshots: readonly CompletionSnapshot[], imported?: Draft): Promise<Draft> {
    const db = await this.db;
    const tx = db.transaction('drafts', 'readwrite'); void tx.done.catch(() => undefined);
    const drafts = await tx.store.index('level').getAll([level.id, level.version]);
    const existing = drafts.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).find(item => item.storageVersion === VERSIONS.storage) ?? drafts[0];
    if (existing) {
      await tx.done;
      if (existing.storageVersion !== VERSIONS.storage) throw new DraftUpgradeRequired(existing.draftId, existing.storageVersion);
      return DraftSchema.parse(existing);
    }
    const draft = imported ? DraftSchema.parse(imported) : starterDraft(level, snapshots);
    if (level.id === 'session-control' && !imported) draft.editorState.fieldValues.budgetPolicy = SESSION_CURRENT_BUDGET;
    this.secrets.assertSafe(draft);
    await tx.store.add(draft);
    await tx.done;
    return copy(draft);
  }
  async saveDraft(value: Draft, expectedRevision: number): Promise<SaveDraftResult> {
    try {
      this.secrets.assertSafe(value);
      const draft = DraftSchema.parse(value);
      const db = await this.db;
      const tx = db.transaction(['drafts', 'draftConflicts', 'workspaceLeases'], 'readwrite'); void tx.done.catch(() => undefined);
      assertIdle(await tx.objectStore('workspaceLeases').getAll());
      const stored = await tx.objectStore('drafts').get(draft.draftId);
      if (stored && stored.revision !== expectedRevision) {
        await tx.objectStore('draftConflicts').add({ conflictId: crypto.randomUUID(), local: draft, stored, createdAt: now() });
        await tx.done;
        return { status: 'conflict', local: copy(draft), stored };
      }
      if (!stored && expectedRevision !== 0) { await tx.done; return { status: 'failed', diagnostics: problem('DRAFT_MISSING', '原草稿已不存在，尚未保存。') }; }
      const saved = { ...draft, revision: expectedRevision + 1, updatedAt: now() };
      await tx.objectStore('drafts').put(saved);
      await tx.done;
      this.channel?.postMessage({ draftId: saved.draftId, revision: saved.revision });
      return { status: 'saved', draft: copy(saved) };
    } catch (error) { return { status: 'failed', diagnostics: error instanceof Error && error.message === 'SESSION_WORKSPACE_ACTIVE' ? problem('SESSION_WORKSPACE_ACTIVE', '工作区中仍有活动会话，确认停止后才能修改方案。') : failure('草稿') }; }
  }
  async listConflicts(): Promise<DraftConflict[]> { return (await this.db).getAll('draftConflicts'); }
  /** One transaction owns both heads. Abort/CAS failure leaves all old heads intact. */
  async saveLoopHead(value: Draft, conversationValue: ConversationRevision, expectedRevision: number, expectedHead: string | null, attempt?: LoopAttempt): Promise<{ draft: Draft; conversation: ConversationRevision }> {
    this.secrets.assertSafe(value); this.secrets.assertSafe(conversationValue); if (attempt) this.secrets.assertSafe(attempt);
    const draft = DraftSchema.parse(value), conversation = ConversationRevisionSchema.parse(conversationValue);
    if (draft.draftId !== conversation.draftId || draft.levelId !== 'build-loop') throw new Error('LOOP_HEAD_IDENTITY');
    const tx = (await this.db).transaction(['drafts', 'conversationHeads', 'conversationRevisions', 'loopAttempts', 'workspaceLeases'], 'readwrite'); void tx.done.catch(() => undefined);
    try {
      assertIdle(await tx.objectStore('workspaceLeases').getAll());
      const stored = await tx.objectStore('drafts').get(draft.draftId), head = await tx.objectStore('conversationHeads').get(draft.draftId);
      if (!stored || stored.revision !== expectedRevision || (head?.revisionId ?? null) !== expectedHead || (head && conversation.generation < head.generation)) throw new Error('LOOP_HEAD_CONFLICT：另一标签已更新图或会话，旧头保持不变。');
      const previous = await tx.objectStore('conversationRevisions').get(conversation.revisionId);
      if (previous && JSON.stringify(previous) !== JSON.stringify(conversation)) throw new Error('LOOP_REVISION_IMMUTABLE');
      const saved = { ...draft, revision: expectedRevision + 1, updatedAt: now() };
      await tx.objectStore('drafts').put(saved);
      if (!previous) await tx.objectStore('conversationRevisions').add(conversation);
      await tx.objectStore('conversationHeads').put({ draftId: draft.draftId, revisionId: conversation.revisionId, generation: conversation.generation });
      if (attempt) {
        if (attempt.draftId !== draft.draftId || attempt.before.conversation.generation !== conversation.generation) throw new Error('LOOP_ATTEMPT_IDENTITY');
        await tx.objectStore('loopAttempts').add(copy(attempt));
      }
      await tx.done;
      this.channel?.postMessage({ draftId: saved.draftId, revision: saved.revision });
      return { draft: copy(saved), conversation: copy(conversation) };
    } catch (error) { try { tx.abort(); } catch { /* already aborted */ } throw error; }
  }
  async loopAttempts(draftId: string): Promise<LoopAttempt[]> { return (await (await this.db).getAllFromIndex('loopAttempts', 'draft', draftId)).sort((a, b) => a.createdAt.localeCompare(b.createdAt)); }
  async updateLoopAttempt(attemptId: string, patch: Pick<LoopAttempt, 'runId' | 'evaluationId' | 'report' | 'evidence' | 'error'>): Promise<LoopAttempt> {
    this.secrets.assertSafe(patch);
    if (Object.keys(patch).some(key => !['runId', 'evaluationId', 'report', 'evidence', 'error'].includes(key))) throw new Error('LOOP_ATTEMPT_IMMUTABLE');
    if (patch.report) RunReportSchema.parse(patch.report);
    const tx = (await this.db).transaction('loopAttempts', 'readwrite'); void tx.done.catch(() => undefined);
    const prior = await tx.store.get(attemptId);
    if (!prior) { await tx.done; throw new Error('LOOP_ATTEMPT_MISSING'); }
    if ((patch.runId && prior.runId && patch.runId !== prior.runId) || (patch.evaluationId && prior.evaluationId && patch.evaluationId !== prior.evaluationId) || (patch.report && patch.report.runId !== (patch.runId ?? prior.runId))) { await tx.done; throw new Error('LOOP_ATTEMPT_IDENTITY'); }
    if (prior.report && !['running', 'queued'].includes(prior.report.status) && patch.report && JSON.stringify(prior.report) !== JSON.stringify(patch.report)) { await tx.done; throw new Error('LOOP_TERMINAL_IMMUTABLE'); }
    if (prior.evidence && patch.evidence && JSON.stringify(prior.evidence) !== JSON.stringify(patch.evidence)) { await tx.done; throw new Error('LOOP_EVIDENCE_IMMUTABLE'); }
    const next = { ...prior, ...copy(patch) }; await tx.store.put(next); await tx.done; return next;
  }
  async snapshots(): Promise<CompletionSnapshot[]> { return (await this.db).getAll('completionSnapshots'); }
  async progress(): Promise<Progress[]> { return (await this.db).getAll('progress'); }
  async applyCompletion(value: EvaluationReport, rewards: LevelManifest['rewards']): Promise<Result<CompletionSnapshot>> {
    try {
      this.secrets.assertSafe(value); this.secrets.assertSafe(rewards);
      const report = EvaluationReportSchema.parse(value);
      if (report.status !== 'completed' || report.conclusion !== 'passed') return { ok: false, diagnostics: problem('NO_COMPLETION', '只有后端完整通过报告可以保存通关。') };
      const db = await this.db;
      const tx = db.transaction(['completionSnapshots', 'progress'], 'readwrite'); void tx.done.catch(() => undefined);
      const prior = await tx.objectStore('completionSnapshots').index('evaluation').get(report.evaluationId);
      if (prior) { await tx.done; return { ok: true, value: prior }; }
      const snapshot = CompletionSnapshotSchema.parse({ snapshotId: `completion-${report.evaluationId}`, evaluationId: report.evaluationId, evaluationSnapshot: report.snapshot, levelId: report.snapshot.levelId, levelVersion: report.snapshot.levelVersion, passedEvidenceSummary: report.slots.map(slot => slot.acceptedResult!.summary).join('\n'), rewards, createdAt: now() });
      const progress = await tx.objectStore('progress').get(snapshot.levelId) ?? { levelId: snapshot.levelId, completedSnapshotIds: [], acceptedEvaluationIds: [], unlockedCapabilities: [], updatedAt: now() };
      progress.completedSnapshotIds.push(snapshot.snapshotId);
      progress.acceptedEvaluationIds.push(report.evaluationId);
      for (const reward of rewards) if (!progress.unlockedCapabilities.some(item => item.id === reward.id && item.version === reward.version)) progress.unlockedCapabilities.push(reward);
      progress.updatedAt = now();
      await tx.objectStore('completionSnapshots').add(snapshot);
      await tx.objectStore('progress').put(progress);
      await tx.done;
      return { ok: true, value: copy(snapshot) };
    } catch { return { ok: false, diagnostics: failure('通关快照与进度') }; }
  }
  async appendEvents(runId: string, values: readonly DisplayEvent[], gap?: EventGap): Promise<Result<number>> {
    try {
      this.secrets.assertSafe(values); if (gap) { this.secrets.assertSafe(gap); EventGapSchema.parse(gap); if (gap.toSeq < gap.fromSeq) throw new Error('INVALID_GAP'); }
      const events = values.map(value => DisplayEventSchema.parse(value));
      if (events.some(event => event.runId !== runId)) return { ok: false, diagnostics: problem('EVENT_IDENTITY', '事件不属于此运行。') };
      const db = await this.db;
      const tx = db.transaction('events', 'readwrite'); void tx.done.catch(() => undefined);
      const trace = await tx.store.get(runId) ?? { runId, events: [], gaps: [], cursor: 0, updatedAt: now() };
      const ids = new Map(trace.events.map(event => [event.eventId, event]));
      const seqs = new Map(trace.events.map(event => [event.seq, event.eventId]));
      for (const event of events) {
        const prior = ids.get(event.eventId);
        if ((prior && JSON.stringify(prior) !== JSON.stringify(event)) || (seqs.has(event.seq) && seqs.get(event.seq) !== event.eventId)) { await tx.done; return { ok: false, diagnostics: problem('EVENT_COLLISION', '事件标识或序号冲突，已保存轨迹未覆盖。') }; }
        if (!prior && event.seq <= trace.cursor) continue;
        if (!prior) { ids.set(event.eventId, event); seqs.set(event.seq, event.eventId); }
      }
      trace.events = [...ids.values()].sort((a, b) => a.seq - b.seq);
      if (gap && !trace.gaps.some(item => JSON.stringify(item) === JSON.stringify(gap))) trace.gaps.push(copy(gap));
      for (;;) {
        const coveredGap = trace.gaps.find(item => item.fromSeq <= trace.cursor + 1 && item.toSeq >= trace.cursor + 1);
        if (coveredGap) trace.cursor = coveredGap.toSeq;
        else if (seqs.has(trace.cursor + 1)) trace.cursor++;
        else break;
      }
      let bytes = new TextEncoder().encode(JSON.stringify(trace.events)).length;
      const removed: DisplayEvent[] = [];
      while (bytes > PLATFORM_DEFAULTS.localTraceBytes && trace.events.length) {
        const event = trace.events.shift()!; removed.push(event); bytes -= new TextEncoder().encode(JSON.stringify(event)).length + 1;
      }
      if (removed.length) trace.gaps.push({ fromSeq: removed[0]!.seq, toSeq: removed.at(-1)!.seq, reason: 'local_trim', summary: '本地详细轨迹超过 5 MiB，较早片段已缩减；摘要与通关证据保留。' });
      trace.updatedAt = now();
      await tx.store.put(trace); await tx.done;
      await this.trimTraces();
      return { ok: true, value: trace.cursor };
    } catch { return { ok: false, diagnostics: failure('运行轨迹') }; }
  }
  async trace(runId: string): Promise<LocalTrace> { return await (await this.db).get('events', runId) ?? { runId, events: [], gaps: [], cursor: 0, updatedAt: now() }; }
  async saveRun(report: RunReport, levelId: string, models?: RequestedModel[]): Promise<void> {
    this.secrets.assertSafe(report); RunReportSchema.parse(report);
    if (models) this.secrets.assertSafe(models);
    const tx = (await this.db).transaction(['runs', 'reportSummaries'], 'readwrite'); void tx.done.catch(() => undefined);
    await tx.objectStore('runs').put({ runId: report.runId, updatedAt: now(), levelId, status: report.status });
    const prior = await tx.objectStore('reportSummaries').get(report.runId);
    await tx.objectStore('reportSummaries').put({ runId: report.runId, status: report.status, budget: report.budget, usage: report.usage, updatedAt: now(), note: report.diagnostics.map(item => item.message).join('\n'), models: models ?? prior?.models ?? [] });
    await tx.done;
  }
  async summaries(): Promise<RunSummary[]> { return (await (await this.db).getAll('reportSummaries')).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)); }
  async saveEvaluationView(evaluationId: string, levelId: string, status: 'pending' | 'completed' | 'incomplete'): Promise<void> { await (await this.db).put('evaluationViews', { evaluationId, levelId, status }); }
  async evaluationViews(levelId: string): Promise<WorkspaceDB['evaluationViews']['value'][]> { return (await (await this.db).getAll('evaluationViews')).filter(item => item.levelId === levelId); }
  async clearTrace(runId: string): Promise<void> {
    const trace = await this.trace(runId);
    await (await this.db).put('events', { ...trace, events: [], gaps: trace.cursor > 0 ? [{ fromSeq: 1, toSeq: trace.cursor, reason: 'local_trim', summary: '用户清理了详细轨迹；草稿、摘要与通关快照保留。' }] : trace.gaps });
  }
  private async trimTraces(): Promise<void> {
    const db = await this.db;
    const traces = (await db.getAll('events')).filter(item => item.events.length).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    for (const trace of traces.slice(PLATFORM_DEFAULTS.localTraceCount)) await this.clearTrace(trace.runId);
  }
  async saveConversation(value: ConversationRevision, expectedHead: string | null): Promise<boolean> {
    this.secrets.assertSafe(value);
    const revision = ConversationRevisionSchema.parse(value);
    const tx = (await this.db).transaction(['conversationRevisions', 'conversationHeads'], 'readwrite'); void tx.done.catch(() => undefined);
    const head = await tx.objectStore('conversationHeads').get(revision.draftId);
    if ((head?.revisionId ?? null) !== expectedHead || (head && revision.generation < head.generation)) { await tx.done; return false; }
    const existing = await tx.objectStore('conversationRevisions').get(revision.revisionId);
    if (existing && JSON.stringify(existing) !== JSON.stringify(revision)) { await tx.done; return false; }
    if (!existing) await tx.objectStore('conversationRevisions').add(revision);
    await tx.objectStore('conversationHeads').put({ draftId: revision.draftId, revisionId: revision.revisionId, generation: revision.generation });
    await tx.done; return true;
  }
  async conversation(draftId: string): Promise<ConversationRevision | undefined> {
    const db = await this.db; const head = await db.get('conversationHeads', draftId);
    return head ? db.get('conversationRevisions', head.revisionId) : undefined;
  }
  async saveTeachingVisit(visit: TeachingVisit): Promise<void> { this.secrets.assertSafe(visit); await (await this.db).put('teachingVisits', visit); }
  async teachingVisit(draftId: string, contentId: string): Promise<TeachingVisit | undefined> { return (await this.db).get('teachingVisits', `${draftId}/${contentId}`); }
  async migrateDraftCopy(draftId: string, registry: MigrationRegistry<Draft>): Promise<Result<Draft>> {
    try {
      const db = await this.db;
      const source = await db.get('drafts', draftId);
      if (!source) return { ok: false, diagnostics: problem('DRAFT_MISSING', '原草稿不存在。') };
      const migration = registry.get('draft', source.storageVersion, VERSIONS.storage);
      if (!migration) return { ok: false, diagnostics: problem('MIGRATION_UNSUPPORTED', '当前版本没有此迁移路径；原稿保持不变。') };
      const migrated = migration.migrate(copy(source) as unknown as JsonObject);
      if (!migrated.ok) return migrated;
      const draft = DraftSchema.parse({ ...migrated.value, draftId: `${draftId}-copy-${VERSIONS.storage}`, revision: 0, updatedAt: now() });
      this.secrets.assertSafe(draft);
      const tx = db.transaction(['drafts', 'legacyDrafts', 'workspaceLeases'], 'readwrite'); void tx.done.catch(() => undefined);
      assertIdle(await tx.objectStore('workspaceLeases').getAll());
      const existing = await tx.objectStore('drafts').get(draft.draftId);
      if (!existing) { await tx.objectStore('legacyDrafts').put(copy(source) as unknown as JsonObject); await tx.objectStore('drafts').add(draft); }
      await tx.done;
      return { ok: true, value: existing ?? draft };
    } catch { return { ok: false, diagnostics: failure('迁移副本') }; }
  }
}
