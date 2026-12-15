import { AgentSessionSchema, InputConsumptionSchema, SessionArchiveSchema, SessionCheckpointBundleSchema, SessionInputSchema, SessionMessageGroupSchema, SessionSubmissionResponseSchema, SESSION_CONTROL_VERSION, upgradeSubmissionWorks } from '@agent-learning/contracts';
import type { AgentSession, ArchivedEvidence, ArchivedEvidenceEnvelope, InputConsumption, RunReport, SessionArchive, SessionCheckpointBundle, SessionConfigurationSnapshot, SessionExecutionIdentity, SessionInput, SessionSubmissionResponse } from '@agent-learning/contracts';
import { compactSessionArchive, ConfigurationRegistry, expandEvidence, isCompactEvidence, sameEvidenceEnvelope, sessionContentDigest } from '../../../../packages/authoring/src';
import type { IndexedWorkspace } from './store';
import { SESSION_TABLES } from './session-db';
import type { LeaseRow, StoredRun } from './session-db';

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const scoped = (a: { workspaceId: string; agentSessionId: string }, b: { workspaceId: string; agentSessionId: string }) => a.workspaceId === b.workspaceId && a.agentSessionId === b.agentSessionId;
/** Evidence is stored compact: each configuration once, as a blob under this key, and items without their copies. */
export const configurationBlobKey = (fingerprint: string) => `configuration:${fingerprint}`;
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
/** 运行里的写入都要先确认：工作区还被这次运行占着。 */
type LeaseTransaction = { objectStore(name: 'workspaceLeases'): { get(key: string): Promise<LeaseRow | undefined> } };
async function assertHeld(tx: LeaseTransaction, identity: SessionExecutionIdentity) { const row = await tx.objectStore('workspaceLeases').get(identity.workspaceId); if (row?.lease?.runId !== identity.runId || row.fence !== identity.runLeaseFence) throw new Error('SESSION_WORKSPACE_ACTIVE'); }
/** 0.5.0 存下的成绩换成现在的形状。成绩里带着整份材料，所以只换形状，不重新校验。 */
function currentSubmission(saved: SessionSubmissionResponse): SessionSubmissionResponse {
  const evaluation = saved.evaluationReport, material = evaluation?.snapshot.sessionSubmission;
  return { ...saved, snapshot: upgradeSubmissionWorks(saved.snapshot) as SessionSubmissionResponse['snapshot'], report: upgradeSubmissionWorks(saved.report) as SessionSubmissionResponse['report'], evaluationReport: evaluation && material ? { ...evaluation, snapshot: { ...evaluation.snapshot, sessionSubmission: upgradeSubmissionWorks(material) as NonNullable<typeof material> } } : evaluation };
}
export class IndexedSessionStore {
  constructor(readonly workspace: IndexedWorkspace) {}
  async workspaceId(): Promise<string> {
    const tx = (await this.workspace.db).transaction('workspaceIdentity', 'readwrite');
    const row = await tx.store.get('primary') ?? { key: 'primary', workspaceId: crypto.randomUUID() };
    await tx.store.put(row); await tx.done; return row.workspaceId;
  }
  async list(workspaceId: string, levelId: string): Promise<AgentSession[]> { return (await (await this.workspace.db).getAll('agentSessions')).filter(s => s.workspaceId === workspaceId && s.levelId === levelId); }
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
    const tx = (await this.workspace.db).transaction([...SESSION_TABLES], 'readwrite'); void tx.done.catch(() => undefined);
    try {
      const lease = await tx.objectStore('workspaceLeases').get(workspaceId);
      if (lease?.ownerId && lease.agentSessionId === agentSessionId) throw new Error('SESSION_WORKSPACE_ACTIVE');
      const session = await tx.objectStore('agentSessions').get(agentSessionId);
      if (!session || session.workspaceId !== workspaceId || session.revision !== expectedRevision) throw new Error('SESSION_REVISION_CONFLICT');
      await tx.objectStore('agentSessions').delete(agentSessionId); await tx.objectStore('sessionHeads').delete(agentSessionId);
      for (const table of ['sessionInputs', 'sessionConsumptions', 'sessionGroups'] as const) for (const row of await tx.objectStore(table).getAll()) if (row.agentSessionId === agentSessionId) {
        const key = 'inputId' in row ? row.inputId : 'consumptionId' in row ? row.consumptionId : row.messageGroupId;
        await tx.objectStore(table).delete(key);
      }
      for (const row of await tx.objectStore('sessionEvidence').getAll()) if (row.payload.agentSessionId === agentSessionId) await tx.objectStore('sessionEvidence').delete(row.payload.envelopeId);
      for (const row of await tx.objectStore('sessionRuns').getAll()) if (row.response.state.connection.agentSessionId === agentSessionId) await tx.objectStore('sessionRuns').delete(row.runId);
      for (const row of await tx.objectStore('sessionCheckpoints').getAll()) if (row.checkpoint.agentSessionId === agentSessionId) await tx.objectStore('sessionCheckpoints').delete(row.checkpointId);
      // Submissions contain complete immutable evidence. Reclaim only blobs unreferenced by live sessions.
      const referenced = new Set((await tx.objectStore('sessionGroups').getAll()).map(row => row.digest));
      for (const envelope of await tx.objectStore('sessionEvidence').getAll()) { referenced.add(envelope.payload.contentDigest); referenced.add(configurationBlobKey(envelope.payload.configurationFingerprint)); }
      for (const blob of await tx.objectStore('sessionBlobs').getAll()) if (!referenced.has(blob.digest)) await tx.objectStore('sessionBlobs').delete(blob.digest);
      await tx.done;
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
    const reports = [...new Map([...(await tx.objectStore('sessionRuns').getAll()).filter(r => scoped(r.response.state.connection, session)).flatMap(r => r.response.report ? [r.response.report] : []), ...(head.reports ?? [])].map(report => [report.runId, report])).values()];
    await tx.done;
    // Rows written before the compact format are compacted here, before validation, so they cost the same.
    const archive = compactSessionArchive({ schemaVersion: SESSION_CONTROL_VERSION, session, history: { workspaceId, agentSessionId, revision: head.revision, groups, messages: groups.flatMap(g => g.messages), unverifiableGroupIds: head.unverifiableGroupIds }, inputs, consumptions, evidence, reports, configurations: [...configurations].map(([configurationFingerprint, configuration]) => ({ configurationFingerprint, configuration })) } as SessionArchive);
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
  async saveSubmission(value: SessionSubmissionResponse): Promise<void> {
    const submission = SessionSubmissionResponseSchema.parse(value); this.workspace.secrets.assertSafe(submission);
    const tx = (await this.workspace.db).transaction('sessionSubmissions', 'readwrite'); void tx.done.catch(() => undefined);
    const prior = await tx.store.get(submission.snapshot.submissionId);
    if (prior && !same(prior, submission)) { await tx.done; throw new Error('SESSION_SUBMISSION_IMMUTABLE'); }
    await tx.store.put(submission); await tx.done;
  }
  async submissions(workspaceId: string): Promise<SessionSubmissionResponse[]> { return (await (await this.workspace.db).getAll('sessionSubmissions')).map(currentSubmission).filter(s => s.snapshot.workspaceId === workspaceId); }
}
