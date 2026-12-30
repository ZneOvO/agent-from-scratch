import type { IDBPTransaction } from 'idb';
import { AgentSessionSchema, CompactionRecordSchema, ContextUsageSchema, DraftSchema, InputConsumptionSchema, SessionArchiveSchema, SessionCheckpointBundleSchema, SessionInputSchema, SessionMessageGroupSchema, SessionSubmissionResponseSchema, SESSION_CONTROL_VERSION, upgradeSubmissionWorks } from '@agent-learning/contracts';
import type { AgentSession, ArchivedEvidence, ArchivedEvidenceEnvelope, CompactionRecord, ContextUsage, Draft, InputConsumption, RunReport, SessionArchive, SessionCheckpointBundle, SessionConfigurationSnapshot, SessionContextArchive, SessionExecutionIdentity, SessionInput, SessionSubmissionResponse } from '@agent-learning/contracts';
import { compactSessionArchive, ConfigurationRegistry, expandEvidence, isCompactEvidence, sameEvidenceEnvelope, sessionContentDigest } from '../../../../packages/authoring/src';
import type { IndexedWorkspace, WorkspaceDB } from './store';
import { withApplied, withUsage } from './session-context';
import { assertIdle, SESSION_TABLES } from './session-db';
import type { LeaseRow, StoredContext, StoredRun } from './session-db';

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const scoped = (a: { workspaceId: string; agentSessionId: string }, b: { workspaceId: string; agentSessionId: string }) => a.workspaceId === b.workspaceId && a.agentSessionId === b.agentSessionId;
/** Evidence is stored compact: each configuration once, as a blob under this key, and items without their copies. */
export const configurationBlobKey = (fingerprint: string) => `configuration:${fingerprint}`;
/** 一份压缩记录在 sessionBlobs 里的名字。 */
export const compactionBlobKey = (compactionId: string) => `compaction:${compactionId}`;
type Row<T> = { get(key: string): Promise<T | undefined>; put(value: T): Promise<unknown> };
type EvidenceTransaction = { objectStore(name: 'sessionEvidence'): Row<ArchivedEvidenceEnvelope>; objectStore(name: 'sessionBlobs'): Row<{ digest: string; content: unknown }> };
/** Writes full or compact items. A fingerprint keeps the configuration stored first; an item that differs from it is stored in full. */
async function putEvidence(tx: EvidenceTransaction, items: readonly ArchivedEvidence[], incoming: ReadonlyMap<string, SessionConfigurationSnapshot> = new Map()) {
  const registry = new ConfigurationRegistry(), checked = new Map<string, boolean>();
  for (const item of items) {
    const full = expandEvidence(item, incoming), fingerprint = full.envelope.payload.configurationFingerprint;
    if (!checked.has(fingerprint)) { const stored = await tx.objectStore('sessionBlobs').get(configurationBlobKey(fingerprint)); if (stored) registry.seed(fingerprint, stored.content as SessionConfigurationSnapshot); checked.set(fingerprint, Boolean(stored)); }
    const value = registry.compact(full), prior = await tx.objectStore('sessionEvidence').get(value.envelope.payload.envelopeId);
    if (prior && !sameEvidenceEnvelope(prior, value.envelope)) throw new Error('SESSION_EVIDENCE_INVALID');
    await tx.objectStore('sessionEvidence').put(value.envelope); await tx.objectStore('sessionBlobs').put({ digest: value.envelope.payload.contentDigest, content: value.content });
    if (isCompactEvidence(value) && !checked.get(fingerprint)) { await tx.objectStore('sessionBlobs').put({ digest: configurationBlobKey(fingerprint), content: registry.get(fingerprint) }); checked.set(fingerprint, true); }
  }
}
/** 压缩记录读不出来时，从它开始往后的都不用，上下文退回到更早的样子：原文都在，不会丢东西。 */
function contextArchive(stored: StoredContext | undefined, compactions: CompactionRecord[], rows: readonly StoredRun[]): SessionContextArchive | undefined {
  const runs = rows.flatMap(({ response: { state, report } }) => state.purpose && report ? [{ purpose: state.purpose, report }] : []).sort((a, b) => a.report.createdAt.localeCompare(b.report.createdAt));
  if (!stored && !runs.length) return undefined;
  const missing = stored?.applied.findIndex(id => !compactions.some(record => record.compactionId === id)) ?? -1;
  return { version: stored?.version ?? 0, applied: missing < 0 ? stored?.applied ?? [] : stored!.applied.slice(0, missing), compactions, usage: stored?.usage ?? null, runs };
}
/** 运行里的写入都要先确认：工作区还被这次运行占着。 */
type LeaseTransaction = { objectStore(name: 'workspaceLeases'): { get(key: string): Promise<LeaseRow | undefined> } };
async function assertHeld(tx: LeaseTransaction, identity: SessionExecutionIdentity) { const row = await tx.objectStore('workspaceLeases').get(identity.workspaceId); if (row?.lease?.runId !== identity.runId || row.fence !== identity.runLeaseFence) throw new Error('SESSION_WORKSPACE_ACTIVE'); }
/** 0.5.0 存下的成绩换成现在的形状。成绩里带着整份材料，所以只换形状，不重新校验。 */
function currentSubmission(saved: SessionSubmissionResponse): SessionSubmissionResponse {
  const evaluation = saved.evaluationReport, material = evaluation?.snapshot.sessionSubmission;
  return { ...saved, snapshot: upgradeSubmissionWorks(saved.snapshot) as SessionSubmissionResponse['snapshot'], report: upgradeSubmissionWorks(saved.report) as SessionSubmissionResponse['report'], evaluationReport: evaluation && material ? { ...evaluation, snapshot: { ...evaluation.snapshot, sessionSubmission: upgradeSubmissionWorks(material) as NonNullable<typeof material> } } : evaluation };
}
type DeletingTransaction = IDBPTransaction<WorkspaceDB, (typeof SESSION_TABLES[number] | 'drafts')[], 'readwrite'>;
/** 删掉这几个会话，连同它们的输入、对话、运行和记录。 */
async function dropSessions(tx: DeletingTransaction, ids: ReadonlySet<string>): Promise<void> {
  for (const id of ids) { await tx.objectStore('agentSessions').delete(id); await tx.objectStore('sessionHeads').delete(id); }
  for (const table of ['sessionInputs', 'sessionConsumptions', 'sessionGroups'] as const) for (const row of await tx.objectStore(table).getAll()) if (ids.has(row.agentSessionId)) {
    const key = 'inputId' in row ? row.inputId : 'consumptionId' in row ? row.consumptionId : row.messageGroupId;
    await tx.objectStore(table).delete(key);
  }
  for (const row of await tx.objectStore('sessionEvidence').getAll()) if (ids.has(row.payload.agentSessionId)) await tx.objectStore('sessionEvidence').delete(row.payload.envelopeId);
  for (const row of await tx.objectStore('sessionRuns').getAll()) if (ids.has(row.response.state.connection.agentSessionId)) await tx.objectStore('sessionRuns').delete(row.runId);
  for (const row of await tx.objectStore('sessionCheckpoints').getAll()) if (ids.has(row.checkpoint.agentSessionId)) await tx.objectStore('sessionCheckpoints').delete(row.checkpointId);
  // Submissions contain complete immutable evidence. Reclaim only blobs unreferenced by live sessions.
  const referenced = new Set((await tx.objectStore('sessionGroups').getAll()).map(row => row.digest));
  for (const envelope of await tx.objectStore('sessionEvidence').getAll()) { referenced.add(envelope.payload.contentDigest); referenced.add(configurationBlobKey(envelope.payload.configurationFingerprint)); }
  for (const head of await tx.objectStore('sessionHeads').getAll()) for (const id of head.context?.compactionIds ?? []) referenced.add(compactionBlobKey(id));
  for (const blob of await tx.objectStore('sessionBlobs').getAll()) if (!referenced.has(blob.digest)) await tx.objectStore('sessionBlobs').delete(blob.digest);
}
export class IndexedSessionStore {
  constructor(readonly workspace: IndexedWorkspace) {}
  async workspaceId(): Promise<string> {
    const tx = (await this.workspace.db).transaction('workspaceIdentity', 'readwrite');
    const row = await tx.store.get('primary') ?? { key: 'primary', workspaceId: crypto.randomUUID() };
    await tx.store.put(row); await tx.done; return row.workspaceId;
  }
  /** 这一关这一版的会话。关卡升了版，以前的会话还在库里，但不列出来。 */
  async list(workspaceId: string, level: { id: string; version: string }): Promise<AgentSession[]> { return (await (await this.workspace.db).getAll('agentSessions')).filter(s => s.workspaceId === workspaceId && s.levelId === level.id && s.levelVersion === level.version); }
  async create(value: AgentSession): Promise<AgentSession> {
    const session = AgentSessionSchema.parse(value); this.workspace.secrets.assertSafe(session);
    const tx = (await this.workspace.db).transaction(['agentSessions', 'sessionHeads'], 'readwrite'); void tx.done.catch(() => undefined);
    const prior = await tx.objectStore('agentSessions').get(session.agentSessionId);
    if (prior) { await tx.done; if (!same(prior, session)) throw new Error('SESSION_REVISION_CONFLICT'); return prior; }
    await tx.objectStore('agentSessions').add(session);
    await tx.objectStore('sessionHeads').add({ workspaceId: session.workspaceId, agentSessionId: session.agentSessionId, revision: session.revision, groupIds: [], unverifiableGroupIds: [] });
    await tx.done; return session;
  }
  async rename(workspaceId: string, agentSessionId: string, name: string, expectedRevision: number): Promise<AgentSession> {
    const tx = (await this.workspace.db).transaction(['agentSessions', 'sessionHeads'], 'readwrite'); void tx.done.catch(() => undefined);
    try {
      const prior = await tx.objectStore('agentSessions').get(agentSessionId);
      if (!prior || prior.workspaceId !== workspaceId || prior.revision !== expectedRevision) throw new Error('SESSION_REVISION_CONFLICT');
      const next = AgentSessionSchema.parse({ ...prior, name, revision: expectedRevision + 1, updatedAt: new Date().toISOString() }); this.workspace.secrets.assertSafe(next);
      const head = (await tx.objectStore('sessionHeads').get(agentSessionId))!;
      await tx.objectStore('agentSessions').put(next); await tx.objectStore('sessionHeads').put({ ...head, revision: next.revision }); await tx.done; return next;
    } catch (e) { try { tx.abort(); } catch { /* finished */ } throw e; }
  }
  async delete(workspaceId: string, agentSessionId: string, expectedRevision: number): Promise<void> {
    const tx: DeletingTransaction = (await this.workspace.db).transaction([...SESSION_TABLES, 'drafts'], 'readwrite'); void tx.done.catch(() => undefined);
    try {
      const lease = await tx.objectStore('workspaceLeases').get(workspaceId);
      if (lease?.ownerId && lease.agentSessionId === agentSessionId) throw new Error('SESSION_WORKSPACE_ACTIVE');
      const session = await tx.objectStore('agentSessions').get(agentSessionId);
      if (!session || session.workspaceId !== workspaceId || session.revision !== expectedRevision) throw new Error('SESSION_REVISION_CONFLICT');
      await dropSessions(tx, new Set([agentSessionId]));
      await tx.done;
    } catch (e) { try { tx.abort(); } catch { /* finished */ } throw e; }
  }
  /**
   * 重走这一关：这一版的会话、交付记录删掉，草稿换成 next 给的那一份，一次事务里做完，不会只清了一半。
   * next 拿到现在存着的草稿（没存过是 undefined），返回刚进来时的样子。通关快照在另一张表里，不动。
   */
  async restart(workspaceId: string, level: { id: string; version: string }, next: (stored: Draft | undefined) => Draft): Promise<Draft> {
    const tx: DeletingTransaction = (await this.workspace.db).transaction([...SESSION_TABLES, 'drafts'], 'readwrite'); void tx.done.catch(() => undefined);
    try {
      assertIdle(await tx.objectStore('workspaceLeases').getAll());
      const sessions = (await tx.objectStore('agentSessions').getAll()).filter(item => item.workspaceId === workspaceId && item.levelId === level.id && item.levelVersion === level.version);
      await dropSessions(tx, new Set(sessions.map(item => item.agentSessionId)));
      for (const { snapshot } of await tx.objectStore('sessionSubmissions').getAll()) if (snapshot.workspaceId === workspaceId && snapshot.levelId === level.id) await tx.objectStore('sessionSubmissions').delete(snapshot.submissionId);
      const stored = (await tx.objectStore('drafts').index('level').getAll([level.id, level.version])).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
      // 第几次存的接着数：别的标签页里还开着旧的那份，再存就会撞上，不会把它盖回来。
      const draft = DraftSchema.parse({ ...next(stored), revision: (stored?.revision ?? 0) + 1, updatedAt: new Date().toISOString() }); this.workspace.secrets.assertSafe(draft);
      await tx.objectStore('drafts').put(draft); await tx.done; return structuredClone(draft);
    } catch (e) { try { tx.abort(); } catch { /* finished */ } throw e; }
  }
  async read(workspaceId: string, agentSessionId: string): Promise<SessionArchive> {
    const tx = (await this.workspace.db).transaction([...SESSION_TABLES], 'readonly');
    const session = await tx.objectStore('agentSessions').get(agentSessionId), head = await tx.objectStore('sessionHeads').get(agentSessionId);
    if (!session || !head || session.workspaceId !== workspaceId) throw new Error('SESSION_SCOPE');
    const groups = [];
    for (const id of head.groupIds) { const row = await tx.objectStore('sessionGroups').get(id); const blob = row && await tx.objectStore('sessionBlobs').get(row.digest); groups.push(SessionMessageGroupSchema.parse(blob?.content)); }
    const evidence = [], configurations = new Map<string, SessionConfigurationSnapshot>();
    for (const envelope of await tx.objectStore('sessionEvidence').getAll()) if (scoped(envelope.payload, session)) {
      const blob = await tx.objectStore('sessionBlobs').get(envelope.payload.contentDigest); evidence.push({ envelope, content: blob?.content });
      const fingerprint = envelope.payload.configurationFingerprint;
      if (isCompactEvidence({ envelope }) && !configurations.has(fingerprint)) { const stored = await tx.objectStore('sessionBlobs').get(configurationBlobKey(fingerprint)); if (stored) configurations.set(fingerprint, stored.content as SessionConfigurationSnapshot); }
    }
    evidence.sort((a, b) => a.envelope.payload.issuedAt.localeCompare(b.envelope.payload.issuedAt));
    const inputs = (await tx.objectStore('sessionInputs').getAll()).filter(i => scoped(i, session));
    const consumptions = (await tx.objectStore('sessionConsumptions').getAll()).filter(i => scoped(i, session));
    const runs = (await tx.objectStore('sessionRuns').getAll()).filter(r => scoped(r.response.state.connection, session));
    // 库里照编号排，编号是随机的。读回来照开始的时间排好，后面谁要“最近一次”“上一次”都直接取，不用自己再排。
    const reports = [...new Map([...runs.flatMap(r => r.response.report && !r.response.state.purpose ? [r.response.report] : []), ...(head.reports ?? [])].map(report => [report.runId, report])).values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    const compactions: CompactionRecord[] = [];
    for (const id of head.context?.compactionIds ?? []) { const record = CompactionRecordSchema.safeParse((await tx.objectStore('sessionBlobs').get(compactionBlobKey(id)))?.content); if (record.success) compactions.push(record.data); }
    const context = contextArchive(head.context, compactions, runs);
    await tx.done;
    // Rows written before the compact format are compacted here, before validation, so they cost the same.
    const archive = compactSessionArchive({ schemaVersion: SESSION_CONTROL_VERSION, session, history: { workspaceId, agentSessionId, revision: head.revision, groups, messages: groups.flatMap(g => g.messages), unverifiableGroupIds: head.unverifiableGroupIds }, inputs, consumptions, evidence, reports, ...(context ? { context } : {}), configurations: [...configurations].map(([configurationFingerprint, configuration]) => ({ configurationFingerprint, configuration })) } as SessionArchive);
    return SessionArchiveSchema.parse(archive);
  }
  /** 存下几条输入的最新样子。 */
  async persistInputs(values: readonly SessionInput[]): Promise<void> {
    const inputs = values.map(value => SessionInputSchema.parse(value)); this.workspace.secrets.assertSafe(inputs);
    const tx = (await this.workspace.db).transaction('sessionInputs', 'readwrite'); void tx.done.catch(() => undefined);
    for (const input of inputs) await tx.store.put(input);
    await tx.done;
  }
  async removeInput(inputId: string): Promise<void> { await (await this.workspace.db).delete('sessionInputs', inputId); }
  async persistConsumption(value: InputConsumption): Promise<void> {
    const consumption = InputConsumptionSchema.parse(value); this.workspace.secrets.assertSafe(consumption);
    const tx = (await this.workspace.db).transaction(['sessionConsumptions', 'sessionInputs', 'workspaceLeases'], 'readwrite'); void tx.done.catch(() => undefined);
    try {
      await assertHeld(tx, consumption);
      const prior = await tx.objectStore('sessionConsumptions').get(consumption.consumptionId);
      if (prior && !same(prior, consumption)) throw new Error('SESSION_COMMAND_CONFLICT');
      for (const input of consumption.inputs) {
        if (!scoped(input, consumption) || input.state !== 'consumed' || input.consumedByRunId !== consumption.runId) throw new Error('SESSION_SCOPE');
        const old = await tx.objectStore('sessionInputs').get(input.inputId);
        if (old && (old.revision > input.revision || (old.consumedByRunId && old.consumedByRunId !== input.consumedByRunId))) throw new Error('SESSION_INPUT_CONSUMED');
        await tx.objectStore('sessionInputs').put(old?.effectiveCallId ? { ...input, effectiveCallId: old.effectiveCallId } : input);
      }
      await tx.objectStore('sessionConsumptions').put(consumption); await tx.done;
    } catch (e) { try { tx.abort(); } catch { /* finished */ } throw e; }
  }
  /** 一段完整的对话、它读到的输入和运行记录，一次事务里存下：要么都在，要么都不在。 */
  async persistBundle(value: SessionCheckpointBundle): Promise<void> {
    const bundle = SessionCheckpointBundleSchema.parse(value); this.workspace.secrets.assertSafe(bundle);
    const { checkpoint, evidence, archiveDigest } = bundle, { digest, ...material } = checkpoint;
    if (await sessionContentDigest({ checkpoint, evidence }) !== archiveDigest || await sessionContentDigest(material) !== digest || await sessionContentDigest(checkpoint.group.messages) !== checkpoint.group.contentDigest) throw new Error('SESSION_EVIDENCE_INVALID');
    for (const item of evidence) if (!scoped(item.envelope.payload, checkpoint) || await sessionContentDigest(item.content) !== item.envelope.payload.contentDigest) throw new Error('SESSION_EVIDENCE_INVALID');
    for (const consumption of checkpoint.consumptions) { const { digest: hash, ...rest } = consumption; if (!scoped(consumption, checkpoint) || await sessionContentDigest(rest) !== hash) throw new Error('SESSION_EVIDENCE_INVALID'); }
    const groupDigest = await sessionContentDigest(checkpoint.group);
    const tx = (await this.workspace.db).transaction([...SESSION_TABLES], 'readwrite'); void tx.done.catch(() => undefined);
    try {
      await assertHeld(tx, checkpoint);
      const prior = await tx.objectStore('sessionCheckpoints').get(checkpoint.checkpointId);
      if (prior) { if (prior.archiveDigest !== archiveDigest) throw new Error('SESSION_GROUP_CONFLICT'); await tx.done; return; }
      const session = await tx.objectStore('agentSessions').get(checkpoint.agentSessionId), head = await tx.objectStore('sessionHeads').get(checkpoint.agentSessionId);
      if (!session || !head || !scoped(session, checkpoint) || session.revision !== checkpoint.expectedRevision || head.revision !== checkpoint.expectedRevision) throw new Error('SESSION_REVISION_CONFLICT');
      if (head.groupIds.includes(checkpoint.group.messageGroupId)) throw new Error('SESSION_GROUP_CONFLICT');
      for (const id of head.groupIds) { const row = (await tx.objectStore('sessionGroups').get(id))!; const group = SessionMessageGroupSchema.parse((await tx.objectStore('sessionBlobs').get(row.digest))?.content); if (group.inputIds.some(id => checkpoint.group.inputIds.includes(id))) throw new Error('SESSION_INPUT_CONSUMED'); }
      for (const consumption of checkpoint.consumptions) {
        const priorConsumption = await tx.objectStore('sessionConsumptions').get(consumption.consumptionId);
        if (priorConsumption && !same(priorConsumption, consumption)) throw new Error('SESSION_COMMAND_CONFLICT');
        await tx.objectStore('sessionConsumptions').put(consumption);
        for (const input of consumption.inputs) { const old = await tx.objectStore('sessionInputs').get(input.inputId); if (!scoped(input, checkpoint) || input.state !== 'consumed' || (old?.consumedByRunId && old.consumedByRunId !== input.consumedByRunId)) throw new Error('SESSION_SCOPE'); await tx.objectStore('sessionInputs').put(old?.effectiveCallId ? { ...input, effectiveCallId: old.effectiveCallId } : input); }
      }
      for (const inputId of checkpoint.group.inputIds) {
        const input = await tx.objectStore('sessionInputs').get(inputId);
        if (!input || !scoped(input, checkpoint) || input.state !== 'consumed' || input.consumedByRunId !== checkpoint.runId) throw new Error('SESSION_INPUT_CONSUMED');
      }
      await putEvidence(tx, evidence);
      await tx.objectStore('sessionBlobs').put({ digest: groupDigest, content: checkpoint.group });
      await tx.objectStore('sessionGroups').add({ messageGroupId: checkpoint.group.messageGroupId, agentSessionId: checkpoint.agentSessionId, digest: groupDigest });
      await tx.objectStore('sessionHeads').put({ ...head, revision: checkpoint.nextRevision, groupIds: [...head.groupIds, checkpoint.group.messageGroupId] });
      await tx.objectStore('agentSessions').put({ ...session, revision: checkpoint.nextRevision, updatedAt: new Date().toISOString() });
      await tx.objectStore('sessionCheckpoints').add({ checkpointId: checkpoint.checkpointId, checkpoint, archiveDigest }); await tx.done;
    } catch (e) { try { tx.abort(); } catch { /* finished */ } throw e; }
  }
  /** 运行中的进度：状态和到目前为止的运行记录。页面这时关掉，下次打开还看得到跑到了哪里。 */
  async saveRun(run: StoredRun): Promise<void> { this.workspace.secrets.assertSafe(run); await (await this.workspace.db).put('sessionRuns', run); }
  async readRun(runId: string): Promise<StoredRun | undefined> { return (await this.workspace.db).get('sessionRuns', runId); }
  /** 一次运行结束：运行记录、它的存档记录和输入的最后状态，一次事务里存下。 */
  async persistRunEnd(run: StoredRun, report: RunReport, evidence: ArchivedEvidence, inputs: readonly SessionInput[]): Promise<void> {
    this.workspace.secrets.assertSafe({ run, evidence, inputs });
    const identity = run.response.state.connection;
    const tx = (await this.workspace.db).transaction(['agentSessions', 'sessionHeads', 'sessionRuns', 'sessionInputs', 'sessionEvidence', 'sessionBlobs', 'workspaceLeases'], 'readwrite'); void tx.done.catch(() => undefined);
    try {
      await assertHeld(tx, identity);
      const head = await tx.objectStore('sessionHeads').get(identity.agentSessionId), session = await tx.objectStore('agentSessions').get(identity.agentSessionId);
      if (!head || !session) throw new Error('SESSION_SCOPE');
      await putEvidence(tx, [evidence]);
      await tx.objectStore('sessionHeads').put({ ...head, reports: [...(head.reports ?? []).filter(item => item.runId !== report.runId), report] });
      await tx.objectStore('agentSessions').put({ ...session, updatedAt: new Date().toISOString() });
      await tx.objectStore('sessionRuns').put(run);
      for (const input of inputs) await tx.objectStore('sessionInputs').put(SessionInputSchema.parse(input));
      await tx.done;
    } catch (error) { try { tx.abort(); } catch { /* finished */ } throw error; }
  }
  /** 打开会话时核对存档的结果：哪几段对话的来源对不上，哪些输入要改成暂停。 */
  async persistVerification(agentSessionId: string, unverifiableGroupIds: string[], inputs: readonly SessionInput[]): Promise<void> {
    const tx = (await this.workspace.db).transaction(['sessionHeads', 'sessionInputs'], 'readwrite'); void tx.done.catch(() => undefined);
    const head = await tx.objectStore('sessionHeads').get(agentSessionId);
    if (head && !same(head.unverifiableGroupIds, unverifiableGroupIds)) await tx.objectStore('sessionHeads').put({ ...head, unverifiableGroupIds });
    for (const input of inputs) await tx.objectStore('sessionInputs').put(SessionInputSchema.parse(input));
    await tx.done;
  }
  /** 改会话的上下文，一次事务。identity：在运行里改，要确认工作区还被它占着；不写就是空闲时改，要确认没有运行在进行。 */
  private async changeContext(agentSessionId: string, identity: SessionExecutionIdentity | null, change: (context: StoredContext) => StoredContext, extra: { record?: CompactionRecord | null; run?: StoredRun } = {}): Promise<void> {
    this.workspace.secrets.assertSafe(extra);
    const tx = (await this.workspace.db).transaction(['sessionHeads', 'sessionBlobs', 'sessionRuns', 'workspaceLeases'], 'readwrite'); void tx.done.catch(() => undefined);
    try {
      if (identity) await assertHeld(tx, identity); else assertIdle(await tx.objectStore('workspaceLeases').getAll());
      const head = await tx.objectStore('sessionHeads').get(agentSessionId); if (!head) throw new Error('SESSION_SCOPE');
      const before = head.context ?? { version: 0, applied: [], compactionIds: [], usage: null }, after = change(before);
      if (after !== before) await tx.objectStore('sessionHeads').put({ ...head, context: after });
      if (extra.record) await tx.objectStore('sessionBlobs').put({ digest: compactionBlobKey(extra.record.compactionId), content: CompactionRecordSchema.parse(extra.record) });
      if (extra.run) await tx.objectStore('sessionRuns').put(extra.run);
      await tx.done;
    } catch (error) { try { tx.abort(); } catch { /* finished */ } throw error; }
  }
  /** 一次普通调用的真实用量。 */
  async persistUsage(identity: SessionExecutionIdentity, usage: ContextUsage): Promise<void> { const value = ContextUsageSchema.parse(usage); await this.changeContext(identity.agentSessionId, identity, context => withUsage(context, value)); }
  /** 一份压缩。record 和它的生效、run（单独的压缩运行才有）的结束记录同时存下：要么都在，要么都不在。 */
  async persistCompaction(identity: SessionExecutionIdentity, record: CompactionRecord | null, apply: boolean, run?: StoredRun): Promise<void> {
    if (record && !scoped(record, identity)) throw new Error('SESSION_SCOPE');
    await this.changeContext(identity.agentSessionId, identity, context => !record || context.compactionIds.includes(record.compactionId) ? context : withApplied({ ...context, compactionIds: [...context.compactionIds, record.compactionId] }, apply ? [...context.applied, record.compactionId] : context.applied), { record, ...(run ? { run } : {}) });
  }
  /** 撤销或选定。expectedVersion：别的标签页先改过了就不动。 */
  async changeApplied(agentSessionId: string, expectedVersion: number, applied: string[]): Promise<void> {
    await this.changeContext(agentSessionId, null, context => { if (context.version !== expectedVersion || applied.some(id => !context.compactionIds.includes(id))) throw new Error('SESSION_REVISION_CONFLICT'); return withApplied(context, applied); });
  }
  /** 每个会话的上下文改过几次。 */
  async contextVersions(workspaceId: string): Promise<Map<string, number>> { return new Map((await (await this.workspace.db).getAll('sessionHeads')).filter(head => head.workspaceId === workspaceId).map(head => [head.agentSessionId, head.context?.version ?? 0])); }
  async saveSubmission(value: SessionSubmissionResponse): Promise<void> {
    const submission = SessionSubmissionResponseSchema.parse(value); this.workspace.secrets.assertSafe(submission);
    const tx = (await this.workspace.db).transaction('sessionSubmissions', 'readwrite'); void tx.done.catch(() => undefined);
    const prior = await tx.store.get(submission.snapshot.submissionId);
    if (prior && !same(prior, submission)) { await tx.done; throw new Error('SESSION_SUBMISSION_IMMUTABLE'); }
    await tx.store.put(submission); await tx.done;
  }
  async submissions(workspaceId: string): Promise<SessionSubmissionResponse[]> { return (await (await this.workspace.db).getAll('sessionSubmissions')).map(currentSubmission).filter(s => s.snapshot.workspaceId === workspaceId); }
}
