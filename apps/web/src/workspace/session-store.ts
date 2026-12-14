import { AgentSessionSchema, InputConsumptionSchema, SessionArchiveSchema, SessionCheckpointBundleSchema, SessionInputSchema, SessionMessageGroupSchema, SessionSubmissionResponseSchema, SESSION_CONTROL_VERSION } from '@agent-learning/contracts';
import type { AgentSession, ArchivedEvidence, ArchivedEvidenceEnvelope, InputConsumption, SaveCheckpoint, SessionArchive, SessionCheckpointBundle, SessionConfigurationSnapshot, SessionConnection, SessionInput, SessionRunResponse, SessionStore, SessionSubmissionResponse, StartSessionRunRequest } from '@agent-learning/contracts';
import { archiveConfigurations, compactSessionArchive, ConfigurationRegistry, expandArchiveEvidence, expandEvidence, isCompactEvidence, sameEvidenceEnvelope, sessionContentDigest } from "../../../../packages/authoring/src";
import type { IndexedWorkspace } from './store';
import { SESSION_TABLES } from './session-db';
import type { StoredCommand } from './session-db';
import { sessionInputState } from './session-input-state';

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
export const sameConnection = (a: SessionConnection, b: SessionConnection) => ['workspaceId', 'agentSessionId', 'runId', 'runChainId', 'runLeaseFence', 'configurationFingerprint', 'connectionGeneration'].every(key => Reflect.get(a, key) === Reflect.get(b, key));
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
export class IndexedSessionStore implements SessionStore {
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
      if (lease && !lease.ownerId && (lease.agentSessionId === agentSessionId || lease.lease?.agentSessionId === agentSessionId || lease.startRequest?.agentSessionId === agentSessionId)) await tx.objectStore('workspaceLeases').put({ workspaceId, fence: lease.fence, ownerId: null, agentSessionId: null, commandId: null, lease: null });
      const session = await tx.objectStore('agentSessions').get(agentSessionId);
      if (!session || session.workspaceId !== workspaceId || session.revision !== expectedRevision) throw new Error('SESSION_REVISION_CONFLICT');
      await tx.objectStore('agentSessions').delete(agentSessionId); await tx.objectStore('sessionHeads').delete(agentSessionId);
      for (const table of ['sessionInputs', 'sessionConsumptions', 'sessionCommands', 'sessionGroups'] as const) for (const row of await tx.objectStore(table).getAll()) if (row.agentSessionId === agentSessionId) {
        const key = 'inputId' in row ? row.inputId : 'consumptionId' in row ? row.consumptionId : 'messageGroupId' in row ? row.messageGroupId : row.commandId;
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
    const inputs = (await tx.objectStore('sessionInputs').getAll()).filter(i => scoped(i, session));
    const consumptions = (await tx.objectStore('sessionConsumptions').getAll()).filter(i => scoped(i, session));
    const reports = [...new Map([...(await tx.objectStore('sessionRuns').getAll()).filter(r => scoped(r.response.state.connection, session)).flatMap(r => r.response.report ? [r.response.report] : []), ...(head.reports ?? [])].map(report => [report.runId, report])).values()];
    await tx.done;
    // Rows written before the compact format are compacted here, before validation, so they cost the same.
    const archive = compactSessionArchive({ schemaVersion: SESSION_CONTROL_VERSION, session, history: { workspaceId, agentSessionId, revision: head.revision, groups, messages: groups.flatMap(g => g.messages), unverifiableGroupIds: head.unverifiableGroupIds }, inputs, consumptions, evidence, reports, configurations: [...configurations].map(([configurationFingerprint, configuration]) => ({ configurationFingerprint, configuration })) } as SessionArchive);
    return SessionArchiveSchema.parse(archive);
  }
  async persistInput(value: SessionInput, connection?: SessionConnection, preserveNewer = false): Promise<void> {
    const input = SessionInputSchema.parse(value); this.workspace.secrets.assertSafe(input);
    const tx = (await this.workspace.db).transaction(['sessionInputs', 'workspaceLeases'], 'readwrite'); void tx.done.catch(() => undefined);
    if (connection) { const row = await tx.objectStore('workspaceLeases').get(connection.workspaceId); if (!row?.lease || !sameConnection(row.lease, connection)) { await tx.done; throw new Error('SESSION_CONNECTION_STALE'); } }
    const inputs = tx.objectStore('sessionInputs'), prior = await inputs.get(input.inputId);
    // Command replies can trail a consumption or another tab's newer CAS result.
    if (preserveNewer && prior && scoped(prior, input) && (prior.revision > input.revision || (prior.state === 'consumed' && input.state !== 'consumed') || (prior.effectiveCallId && !input.effectiveCallId))) { await tx.done; return; }
    if (prior && (!scoped(prior, input) || prior.revision > input.revision || (prior.state === 'consumed' && input.state !== 'consumed') || (prior.effectiveCallId && prior.effectiveCallId !== input.effectiveCallId))) { await tx.done; throw new Error('SESSION_INPUT_CONSUMED'); }
    await inputs.put(input); await tx.done;
  }
  async persistConsumption(value: InputConsumption, connection?: SessionConnection): Promise<void> {
    const consumption = InputConsumptionSchema.parse(value); this.workspace.secrets.assertSafe(consumption);
    const { digest, ...material } = consumption;
    if (await sessionContentDigest(material) !== digest) throw new Error('SESSION_EVIDENCE_INVALID');
    const tx = (await this.workspace.db).transaction(['sessionConsumptions', 'sessionInputs', 'workspaceLeases'], 'readwrite'); void tx.done.catch(() => undefined);
    try {
      if (connection) { const row = await tx.objectStore('workspaceLeases').get(connection.workspaceId); if (!row?.lease || !sameConnection(row.lease, connection)) throw new Error('SESSION_CONNECTION_STALE'); }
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
  async persistCheckpoint(checkpoint: SaveCheckpoint, archive: SessionArchive): Promise<void> {
    SessionArchiveSchema.parse(archive);
    if (!scoped(checkpoint, archive.session)) throw new Error('SESSION_SCOPE');
    const evidence = expandArchiveEvidence(archive);
    await this.persistBundle({ checkpoint, evidence, archiveDigest: await sessionContentDigest({ checkpoint, evidence }) });
  }
  async persistBundle(value: SessionCheckpointBundle, connection?: SessionConnection): Promise<void> {
    const bundle = SessionCheckpointBundleSchema.parse(value); this.workspace.secrets.assertSafe(bundle);
    const { checkpoint, evidence, archiveDigest } = bundle, { digest, ...material } = checkpoint;
    if (await sessionContentDigest({ checkpoint, evidence }) !== archiveDigest || await sessionContentDigest(material) !== digest || await sessionContentDigest(checkpoint.group.messages) !== checkpoint.group.contentDigest) throw new Error('SESSION_EVIDENCE_INVALID');
    for (const item of evidence) if (!scoped(item.envelope.payload, checkpoint) || await sessionContentDigest(item.content) !== item.envelope.payload.contentDigest) throw new Error('SESSION_EVIDENCE_INVALID');
    for (const consumption of checkpoint.consumptions) { const { digest: hash, ...rest } = consumption; if (!scoped(consumption, checkpoint) || await sessionContentDigest(rest) !== hash) throw new Error('SESSION_EVIDENCE_INVALID'); }
    const groupDigest = await sessionContentDigest(checkpoint.group);
    const tx = (await this.workspace.db).transaction([...SESSION_TABLES], 'readwrite'); void tx.done.catch(() => undefined);
    try {
      if (connection) { const row = await tx.objectStore('workspaceLeases').get(connection.workspaceId); if (!row?.lease || !sameConnection(row.lease, connection) || !scoped(connection, checkpoint) || connection.runId !== checkpoint.runId || connection.runLeaseFence !== checkpoint.runLeaseFence) throw new Error('SESSION_CONNECTION_STALE'); }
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
  async command(value: StoredCommand): Promise<void> {
    this.workspace.secrets.assertSafe(value);
    const tx = (await this.workspace.db).transaction('sessionCommands', 'readwrite'); void tx.done.catch(() => undefined);
    const prior = await tx.store.get(value.commandId);
    if (prior && (prior.removed || !same(prior.request, value.request) || prior.operation !== value.operation || (prior.confirmation && !same(prior.confirmation, value.confirmation)))) { await tx.done; throw new Error('SESSION_COMMAND_CONFLICT'); }
    await tx.store.put(value); await tx.done;
  }
  async stageCommand(command: StoredCommand, value: SessionInput, replaceInputId?: string): Promise<void> {
    const input = SessionInputSchema.parse(value); this.workspace.secrets.assertSafe(command); this.workspace.secrets.assertSafe(input);
    if (command.commandId !== input.commandId || !scoped(command, input) || input.state !== 'pendingSubmit') throw new Error('SESSION_SCOPE');
    const tx = (await this.workspace.db).transaction(['sessionCommands', 'sessionInputs'], 'readwrite'); void tx.done.catch(() => undefined);
    try {
      if (replaceInputId) {
        const replaced = await tx.objectStore('sessionInputs').get(replaceInputId), commands = await tx.objectStore('sessionCommands').getAll();
        if (!replaced || !scoped(replaced, input) || !sessionInputState(replaced, commands).local) throw new Error('SESSION_INPUT_UNCONFIRMED');
        await tx.objectStore('sessionInputs').delete(replaceInputId);
        for (const old of commands.filter(c => c.request.inputId === replaceInputId)) await tx.objectStore('sessionCommands').put({ ...old, removed: true });
      }
      const prior = await tx.objectStore('sessionCommands').get(command.commandId), old = await tx.objectStore('sessionInputs').get(input.inputId);
      if ((prior && !same(prior.request, command.request)) || (old && !same(old, input))) throw new Error('SESSION_COMMAND_CONFLICT');
      await tx.objectStore('sessionCommands').put(command); await tx.objectStore('sessionInputs').put(input); await tx.done;
    } catch (error) { try { tx.abort(); } catch { /* finished */ } throw error; }
  }
  async commands(agentSessionId: string): Promise<StoredCommand[]> { return (await (await this.workspace.db).getAll('sessionCommands')).filter(c => c.agentSessionId === agentSessionId); }
  async dispatchCommand(command: StoredCommand): Promise<StoredCommand> {
    const tx = (await this.workspace.db).transaction('sessionCommands', 'readwrite'); void tx.done.catch(() => undefined);
    const prior = await tx.store.get(command.commandId);
    if (!prior || prior.removed || prior.dispatch !== 'unsent' || prior.result) { await tx.done; throw new Error('SESSION_INPUT_UNCONFIRMED'); }
    const next = { ...prior, dispatch: 'sent' as const }; await tx.store.put(next); await tx.done; return next;
  }
  async localDraft(workspaceId: string, agentSessionId: string, inputId: string, text?: string): Promise<void> {
    const tx = (await this.workspace.db).transaction(['sessionInputs', 'sessionCommands'], 'readwrite'); void tx.done.catch(() => undefined);
    try {
      const input = await tx.objectStore('sessionInputs').get(inputId), commands = await tx.objectStore('sessionCommands').getAll();
      if (!input || input.workspaceId !== workspaceId || input.agentSessionId !== agentSessionId || !sessionInputState(input, commands).local) throw new Error('SESSION_INPUT_UNCONFIRMED');
      if (text !== undefined) { const next = SessionInputSchema.parse({ ...input, text }); this.workspace.secrets.assertSafe(next); await tx.objectStore('sessionInputs').put(next); }
      else { await tx.objectStore('sessionInputs').delete(inputId); for (const command of commands.filter(c => c.request.inputId === inputId)) await tx.objectStore('sessionCommands').put({ ...command, removed: true }); }
      await tx.done;
    } catch (error) { try { tx.abort(); } catch { /* finished */ } throw error; }
  }
  async recoveryArchive(workspaceId: string, agentSessionId: string): Promise<SessionArchive> {
    const archive = await this.read(workspaceId, agentSessionId);
    // Unconfirmed/local text remains in IndexedDB, never promoted to a paused remote task by restore.
    const recorded = new Set([...archive.consumptions.flatMap(consumption => consumption.inputs.map(input => input.inputId)), ...archive.history.groups.flatMap(group => group.inputIds)]);
    return { ...archive, inputs: archive.inputs.filter(input => input.acceptedAt !== null || input.state === 'consumed' || input.state === 'withdrawn' || input.effectiveCallId !== null || recorded.has(input.inputId)) };
  }
  async saveRun(response: SessionRunResponse, request: StartSessionRunRequest | null = null): Promise<void> {
    this.workspace.secrets.assertSafe(response); if (request) this.workspace.secrets.assertSafe(request);
    const tx = (await this.workspace.db).transaction(['sessionRuns', 'workspaceLeases'], 'readwrite'); void tx.done.catch(() => undefined);
    const connection = response.state.connection, row = await tx.objectStore('workspaceLeases').get(connection.workspaceId);
    if (row?.lease && !sameConnection(row.lease, connection)) { await tx.done; throw new Error('SESSION_CONNECTION_STALE'); }
    const prior = await tx.objectStore('sessionRuns').get(connection.runId);
    if (prior && prior.response.state.connection.connectionGeneration > connection.connectionGeneration) { await tx.done; throw new Error('SESSION_CONNECTION_STALE'); }
    await tx.objectStore('sessionRuns').put({ runId: connection.runId, response, request: request ?? prior?.request ?? row?.startRequest ?? null }); await tx.done;
  }
  async readRun(runId: string) { return (await this.workspace.db).get('sessionRuns', runId); }
  async saveSubmission(value: SessionSubmissionResponse): Promise<void> {
    const submission = SessionSubmissionResponseSchema.parse(value); this.workspace.secrets.assertSafe(submission);
    const tx = (await this.workspace.db).transaction('sessionSubmissions', 'readwrite'); void tx.done.catch(() => undefined);
    const prior = await tx.store.get(submission.snapshot.submissionId);
    if (prior && !same(prior, submission)) { await tx.done; throw new Error('SESSION_SUBMISSION_IMMUTABLE'); }
    await tx.store.put(submission); await tx.done;
  }
  async submissions(workspaceId: string): Promise<SessionSubmissionResponse[]> { return (await (await this.workspace.db).getAll('sessionSubmissions')).filter(s => s.snapshot.workspaceId === workspaceId); }
  async reconcileRecovery(value: SessionArchive, connection?: SessionConnection, preserveNewerHead = false): Promise<void> {
    const archive = SessionArchiveSchema.parse(value); this.workspace.secrets.assertSafe(archive);
    const incoming = archiveConfigurations(archive);
    for (const item of archive.evidence) if (await sessionContentDigest(expandEvidence(item, incoming).content) !== item.envelope.payload.contentDigest) throw new Error('SESSION_EVIDENCE_INVALID');
    const tx = (await this.workspace.db).transaction(['agentSessions', 'sessionHeads', 'sessionInputs', 'workspaceLeases', 'sessionEvidence', 'sessionBlobs'], 'readwrite'); void tx.done.catch(() => undefined);
    try {
      if (connection) { const row = await tx.objectStore('workspaceLeases').get(connection.workspaceId); if (row?.lease && !sameConnection(row.lease, connection)) throw new Error('SESSION_CONNECTION_STALE'); }
      const head = await tx.objectStore('sessionHeads').get(archive.session.agentSessionId);
      const remoteIds = archive.history.groups.map(g => g.messageGroupId);
      if (!head || (!preserveNewerHead && head.revision > archive.history.revision) || !same(preserveNewerHead ? head.groupIds.slice(0, remoteIds.length) : head.groupIds, remoteIds)) throw new Error('SESSION_REVISION_CONFLICT');
      const reports = new Map((head.reports ?? []).map(report => [report.runId, report]));
      for (const report of archive.reports) { const prior = reports.get(report.runId); if (prior && !same(prior, report)) throw new Error('SESSION_EVIDENCE_INVALID'); reports.set(report.runId, report); }
      await putEvidence(tx, archive.evidence, incoming);
      if (archive.session.revision >= head.revision) await tx.objectStore('agentSessions').put(archive.session);
      await tx.objectStore('sessionHeads').put({ ...head, revision: Math.max(head.revision, archive.history.revision), reports: [...reports.values()], unverifiableGroupIds: archive.history.unverifiableGroupIds });
      for (const input of archive.inputs) {
        const old = await tx.objectStore('sessionInputs').get(input.inputId);
        if (!old || (old.revision <= input.revision && !(old.state === 'consumed' && input.state !== 'consumed'))) await tx.objectStore('sessionInputs').put(old?.effectiveCallId ? { ...input, effectiveCallId: old.effectiveCallId } : input);
      }
      await tx.done;
    } catch (error) { try { tx.abort(); } catch { /* finished */ } throw error; }
  }
}
