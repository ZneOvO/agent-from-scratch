import 'fake-indexeddb/auto';
import { IDBObjectStore } from 'fake-indexeddb';
import { openDB } from 'idb';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as C from '@agent-learning/contracts';
import { finalRun } from '@agent-learning/contracts';
import { expandArchiveEvidence, sessionContentDigest } from '../../../packages/authoring/src';
import { stableJson } from '../../../packages/capabilities/src/schema';
import { fixtureProgram, fixtureRunReport, fixtureSolution } from '../../../packages/contracts/fixtures';
import { IndexedWorkspace } from '../src/workspace/store';
import { SessionLease } from '../src/workspace/session-lease';
import { compactionBlobKey, configurationBlobKey, IndexedSessionStore } from '../src/workspace/session-store';
import { level, passed } from './fixtures';
import { bundleFor, consumptionFor, fingerprint, makeIdentity, makeInput, makeSession, submissionFor } from './session-material';

const workspaces: IndexedWorkspace[] = [], leases: SessionLease[] = [];
const workspace = (name: string = crypto.randomUUID()) => { const w = new IndexedWorkspace(name); workspaces.push(w); return w; };
afterEach(async () => { vi.restoreAllMocks(); leases.splice(0).forEach(lease => lease.close()); await Promise.all(workspaces.splice(0).map(w => w.close())); });
/** 记下工作区正被这次运行占着：运行里的写入都要先过这一关。 */
async function hold(w: IndexedWorkspace, identity: C.SessionExecutionIdentity) { await (await w.db).put('workspaceLeases', { workspaceId: identity.workspaceId, fence: identity.runLeaseFence, ownerId: 'tab', agentSessionId: identity.agentSessionId, commandId: null, lease: identity }); }
const release = async (w: IndexedWorkspace) => { await (await w.db).clear('workspaceLeases'); };
async function stored() {
  const w = workspace(), store = new IndexedSessionStore(w), session = makeSession(), identity = makeIdentity(session), input = makeInput(session), consumption = await consumptionFor(identity, input), bundle = await bundleFor(identity, consumption);
  await store.create(session); await store.persistInputs([input]); await hold(w, identity); return { w, store, session, identity, input, consumption, bundle };
}
describe('session storage', () => {
  it.each([1, 2])('preserves populated v%i keys, drafts, traces and legacy conversation heads', async version => {
    const name = crypto.randomUUID(), old = await openDB(name, version, { upgrade(db) {
      const stores = { drafts: 'draftId', draftConflicts: 'conflictId', legacyDrafts: 'draftId', completionSnapshots: 'snapshotId', progress: 'levelId', conversationRevisions: 'revisionId', conversationHeads: 'draftId', teachingVisits: 'visitId', runs: 'runId', events: 'runId', reportSummaries: 'runId', evaluationViews: 'evaluationId', credentialFileHandles: 'id', ...(version === 2 ? { loopAttempts: 'attemptId' } : {}) };
      for (const [table, keyPath] of Object.entries(stores)) db.createObjectStore(table, { keyPath });
    } });
    await old.put('drafts', { draftId: 'old', original: 'v' + version }); await old.put('conversationHeads', { draftId: 'old', revisionId: 'old-head' }); old.close();
    const w = workspace(name), db = await w.db;
    expect(db.version).toBe(3); expect(await db.get('drafts', 'old')).toEqual({ draftId: 'old', original: 'v' + version });
    expect(await db.get('conversationHeads', 'old')).toEqual({ draftId: 'old', revisionId: 'old-head' }); expect(db.objectStoreNames.contains('agentSessions')).toBe(true);
  });
  it('refuses unknown newer versions without resetting their content', async () => {
    const name = crypto.randomUUID(), newer = await openDB(name, 8, { upgrade(db) { db.createObjectStore('future'); } }); await newer.put('future', 'keep', 'key'); newer.close();
    const w = new IndexedWorkspace(name); await expect(w.db).rejects.toMatchObject({ name: 'VersionError' });
    const retained = await openDB(name); expect(await retained.get('future', 'key')).toBe('keep'); retained.close();
    // Close the notification channel without awaiting the rejected database open.
    await w.close().catch(() => undefined);
  });
  it('generates one stable workspace across simultaneous tabs', async () => {
    const w = workspace(), other = workspace(w.name), a = new IndexedSessionStore(w), b = new IndexedSessionStore(other);
    const ids = await Promise.all([a.workspaceId(), b.workspaceId()]); expect(ids[0]).toBe(ids[1]);
  });
  it('commits complete group, archive, consumption and head together and deduplicates checkpoint', async () => {
    const { store, bundle, w } = await stored(); await store.persistBundle(bundle); await store.persistBundle(bundle);
    const archive = await store.read('workspace-a', 'session-a'); expect(archive.history.groups).toHaveLength(1); expect(archive.inputs[0]!.state).toBe('consumed'); expect(archive.inputs[0]!.effectiveCallId).toBeNull(); expect(archive.evidence[0]!.content.fullText).toBe('complete source text');
    const db = await w.db; expect(await db.count('sessionCheckpoints')).toBe(1); expect(await db.count('sessionBlobs')).toBe(2);
    await w.clearTrace('run-a'); expect((await store.read('workspace-a', 'session-a')).evidence).toEqual(archive.evidence);
  });
  it('aborts quota failure with no partial consumption/history/evidence then rewrites only same bundle', async () => {
    const { store, bundle } = await stored(), original = IDBObjectStore.prototype.put;
    const fault = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function (this: IDBObjectStore, ...args) { if (this.name === 'sessionBlobs') throw new DOMException('full', 'QuotaExceededError'); return original.apply(this, args); });
    await expect(store.persistBundle(bundle)).rejects.toMatchObject({ name: 'QuotaExceededError' }); fault.mockRestore();
    let archive = await store.read('workspace-a', 'session-a'); expect(archive.session.revision).toBe(0); expect(archive.history.groups).toHaveLength(0); expect(archive.consumptions).toHaveLength(0); expect(archive.inputs[0]!.state).toBe('pending');
    await store.persistBundle(bundle); archive = await store.read('workspace-a', 'session-a'); expect(archive.session.revision).toBe(1);
  });
  it('CAS has one winner, rejects wrong scope, digest corruption and partial tool batch', async () => {
    const { store, bundle } = await stored();
    const renamed = await store.rename('workspace-a', 'session-a', 'renamed', 0); expect(renamed.revision).toBe(1); await expect(store.persistBundle(bundle)).rejects.toThrow('REVISION');
    await expect(store.persistBundle({ ...bundle, archiveDigest: '0'.repeat(64) })).rejects.toThrow('EVIDENCE');
    const invalid = structuredClone(bundle); invalid.checkpoint.group.kind = 'toolBatch'; await expect(store.persistBundle(invalid)).rejects.toThrow();
    await expect(store.read('other-workspace', 'session-a')).rejects.toThrow('SCOPE');
  });
  it('CAS lease excludes two tabs and never expires by time; all old draft writes lock', async () => {
    const w = workspace(), other = workspace(w.name), store = new IndexedSessionStore(w), workspaceId = await store.workspaceId();
    const a = new SessionLease(store, workspaceId, 'a'), b = new SessionLease(new IndexedSessionStore(other), workspaceId, 'b'); leases.push(a, b);
    const draft = await w.openDraft(level, []), results = await Promise.allSettled([a.reserve('s'), b.reserve('s')]); expect(results.filter(r => r.status === 'fulfilled')).toHaveLength(1);
    const before = await w.openDraft(level, []); expect((await w.saveDraft(draft, 0)).status).toBe('failed'); expect(await w.openDraft(level, [])).toEqual(before);
    await expect(a.reserve('s')).rejects.toThrow('ACTIVE');
  });
  it('deleting session preserves earned self-contained completion snapshots and other sessions', async () => {
    const { store, w, bundle } = await stored(); await store.persistBundle(bundle); await store.create(makeSession('session-b')); await w.applyCompletion(passed, level.rewards);
    const snapshots = await w.snapshots(); await release(w); await store.delete('workspace-a', 'session-a', 1); expect(await w.snapshots()).toEqual(snapshots); expect((await store.read('workspace-a', 'session-b')).session.name).toBe('session-b'); await expect(store.read('workspace-a', 'session-a')).rejects.toThrow('SCOPE');
  });
  it('0.5.0 存下的成绩（两份作品各占一个字段）读出来就是现在的形状，库里那份不动', async () => {
    const { store, w, bundle } = await stored(); await store.persistBundle(bundle);
    const archive = await store.read('workspace-a', 'session-a'), other = { ...structuredClone(archive), session: { ...archive.session, agentSessionId: 'session-b', topic: 'timetable' } }, current = submissionFor(archive, other);
    const old = <T extends { works: unknown[] }>(value: T, work: (item: any) => unknown) => { const { works, ...rest } = value; return { ...rest, arithmetic: work(works[0]), conditionals: work(works[1]) }; }; // eslint-disable-line @typescript-eslint/no-explicit-any
    const snapshot = old(current.snapshot, ({ runs: [exercise, final], ...same }) => ({ ...same, exerciseRunId: exercise.runId, exerciseCallId: exercise.callId, exerciseOutput: exercise.output, exerciseReport: exercise.report, exerciseResponse: exercise.response, finalRunId: final.runId, finalCallId: final.callId, finalOutput: final.output, finalReport: final.report, finalRequest: final.request, finalResponse: final.response }));
    const saved = { ...structuredClone(current), snapshot, report: old(current.report, item => item), evaluationReport: { ...structuredClone(current.evaluationReport!), snapshot: { ...structuredClone(current.evaluationReport!.snapshot), sessionSubmission: snapshot } } };
    await (await w.db).put('sessionSubmissions', saved as never);
    expect(await store.submissions('workspace-a')).toEqual([current]); expect(C.SessionSubmissionResponseSchema.parse(saved)).toEqual(current);
    expect(await (await w.db).get('sessionSubmissions', current.snapshot.submissionId)).toEqual(saved);
  });
  it('session submission snapshot retains complete source bytes after session deletion and blob collection', async () => {
    const { store, w, bundle } = await stored(); await store.persistBundle(bundle);
    const bSession = { ...makeSession('session-b'), topic: 'timetable' as const }, bIdentity = { ...makeIdentity(bSession), runId: 'run-b' }, bInput = { ...makeInput(bSession), inputId: 'input-b', commandId: 'command-b' };
    await store.create(bSession); await store.persistInputs([bInput]); await hold(w, bIdentity); const bConsumption = await consumptionFor(bIdentity, bInput); await store.persistBundle(await bundleFor(bIdentity, bConsumption));
    const a = await store.read('workspace-a', 'session-a'), b = await store.read('workspace-a', 'session-b'), submission = submissionFor(a, b);
    await store.saveSubmission(submission); const applied = await w.applyCompletion(submission.evaluationReport!, level.rewards); expect(applied.ok).toBe(true);
    await release(w); await store.delete('workspace-a', 'session-a', 1); await store.delete('workspace-a', 'session-b', 1); await w.clearTrace('run-a'); await w.clearTrace('run-b');
    const db = await w.db; expect(await db.count('sessionBlobs')).toBe(0); expect((await db.get('sessionSubmissions', 'grade-a'))!.snapshot.works[0]!.evidence[0]!.content.fullText).toBe('complete source text');
    const completion = (await w.snapshots())[0]!.evaluationSnapshot.sessionSubmission!;
    expect(completion.works.map(work => finalRun(work).runId)).toEqual(['run-a', 'run-b']); expect(completion.works[1]!.evidence[0]!.content.fullText).toBe('complete source text');
    await w.applyCompletion(submission.evaluationReport!, level.rewards); expect(await w.snapshots()).toHaveLength(1);
    const changed = structuredClone(submission); changed.report.reportId = 'replacement'; await expect(store.saveSubmission(changed)).rejects.toThrow('IMMUTABLE');
  });
});

describe('上下文存档', () => {
  const record = (identity: C.SessionExecutionIdentity, id: string, trigger: C.CompactionRecord['trigger'] = 'manual'): C.CompactionRecord => ({ compactionId: id, workspaceId: identity.workspaceId, agentSessionId: identity.agentSessionId, runId: identity.runId, callId: `call-${id}`, settings: { keepRecentTokens: 600, keepUserMessages: false }, summary: `摘要 ${id}`, userMessages: [], summarizedGroupIds: ['group-a'], estimatedTokens: { before: 100, after: 10 }, request: { bindingId: 'model', messages: [{ role: 'user', content: '整理' }], maxOutputTokens: 100, tools: [], requiredCapabilities: [] }, usage: null, trigger, createdAt: '2026-12-15T00:00:00.000Z' });
  const usage = (identity: C.SessionExecutionIdentity, inputTokens: number): C.ContextUsage => ({ runId: identity.runId, callId: 'call', compactionId: null, inputTokens, outputTokens: 1, estimatedInputTokens: 5, at: '2026-12-15T00:00:00.000Z' });
  const context = async (store: IndexedSessionStore) => (await store.read('workspace-a', 'session-a')).context;
  it('以前存下的会话头没有这一项：照样读得出来，接着也能用；数据库不升级', async () => {
    const { w, store, identity, bundle } = await stored(); await store.persistBundle(bundle); expect((await w.db).version).toBe(3); expect(await (await w.db).get('sessionHeads', 'session-a')).not.toHaveProperty('context');
    const before = await store.read('workspace-a', 'session-a'); expect(before).not.toHaveProperty('context'); await store.persistUsage(identity, usage(identity, 500));
    const { context: added, ...same } = await store.read('workspace-a', 'session-a'); expect(same).toEqual(before); expect(added).toEqual({ version: 1, applied: [], compactions: [], usage: usage(identity, 500), runs: [] });
  });
  it('一份压缩和它的生效要么都在，要么都不在；同一份存两次只算一份；后面存对话不会弄丢它', async () => {
    const { store, identity, bundle } = await stored(), original = IDBObjectStore.prototype.put;
    const fault = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function (this: IDBObjectStore, ...args) { if (this.name === 'sessionBlobs') throw new DOMException('full', 'QuotaExceededError'); return original.apply(this, args); });
    await expect(store.persistCompaction(identity, record(identity, 'one'), true)).rejects.toMatchObject({ name: 'QuotaExceededError' }); fault.mockRestore(); expect(await context(store)).toBeUndefined();
    await store.persistCompaction(identity, record(identity, 'one'), true); await store.persistCompaction(identity, record(identity, 'one'), true); await store.persistCompaction(identity, record(identity, 'two', 'trial'), false); await store.persistBundle(bundle);
    expect(await context(store)).toMatchObject({ version: 2, applied: ['one'], compactions: [{ compactionId: 'one' }, { compactionId: 'two' }] });
  });
  it('撤销和选定：别的标签页先改过了就不动；有运行占着工作区也不动', async () => {
    const { w, store, identity } = await stored(); await store.persistCompaction(identity, record(identity, 'one'), true);
    await expect(store.changeApplied('session-a', 1, [])).rejects.toThrow('WORKSPACE_ACTIVE'); await release(w); await expect(store.persistUsage(identity, usage(identity, 1))).rejects.toThrow('WORKSPACE_ACTIVE'); await expect(store.persistCompaction(identity, record(identity, 'late'), true)).rejects.toThrow('WORKSPACE_ACTIVE');
    await expect(store.changeApplied('session-a', 0, [])).rejects.toThrow('REVISION_CONFLICT'); await expect(store.changeApplied('session-a', 1, ['unknown'])).rejects.toThrow('REVISION_CONFLICT');
    await store.changeApplied('session-a', 1, []); expect(await context(store)).toMatchObject({ version: 2, applied: [], compactions: [{ compactionId: 'one' }] }); expect(await store.contextVersions('workspace-a')).toEqual(new Map([['session-a', 2]]));
  });
  it('压缩记录读不出来：退回到它之前的上下文，会话照样能打开', async () => {
    const { w, store, identity } = await stored(); for (const id of ['one', 'two', 'three']) await store.persistCompaction(identity, record(identity, id), true);
    await (await w.db).delete('sessionBlobs', compactionBlobKey('two')); expect(await context(store)).toMatchObject({ applied: ['one'], compactions: [{ compactionId: 'one' }, { compactionId: 'three' }] });
  });
  it('删掉一个会话，只清它自己的压缩记录', async () => {
    const { w, store, identity } = await stored(), other = { ...identity, agentSessionId: 'session-b' }; await store.create(makeSession('session-b')); await store.persistCompaction(identity, record(identity, 'one'), true); await hold(w, other); await store.persistCompaction(other, record(other, 'other'), true);
    await release(w); await store.delete('workspace-a', 'session-a', 0); const db = await w.db; expect(await db.get('sessionBlobs', compactionBlobKey('one'))).toBeUndefined(); expect((await store.read('workspace-a', 'session-b')).context!.applied).toEqual(['other']);
  });
  it('压缩运行的记录单独放，不混进会话里的运行', async () => {
    const { store, identity } = await stored(), report: C.RunReport = { ...structuredClone(fixtureRunReport), runId: identity.runId };
    await store.persistCompaction(identity, null, true, { runId: identity.runId, response: { state: { connection: identity, status: 'failed', queuePaused: true, purpose: 'trial' }, report }, request: null });
    const archive = await store.read('workspace-a', 'session-a'); expect(archive.reports).toEqual([]); expect(archive.context).toEqual({ version: 0, applied: [], compactions: [], usage: null, runs: [{ purpose: 'trial', report }] });
  });
});

it('运行读回来按时间排：编号是随机的，谁先跑谁在前', async () => {
  const { store, identity, w } = await stored(), at = (runId: string, minute: number): C.RunReport => ({ ...structuredClone(fixtureRunReport), runId, createdAt: `2026-12-24T00:0${minute}:00.000Z` });
  const run = (report: C.RunReport) => ({ runId: report.runId, response: { state: { connection: { ...identity, runId: report.runId }, status: 'completed' as const, queuePaused: true }, report }, request: null });
  // 库里照编号排，正好和先后反着；会话头里另有一份更早的。
  for (const report of [at('run-c', 2), at('run-b', 3), at('run-a', 4)]) await store.saveRun(run(report));
  const db = await w.db, head = (await db.get('sessionHeads', 'session-a'))!; await db.put('sessionHeads', { ...head, reports: [at('run-z', 1), at('run-c', 2)] });
  expect((await store.read('workspace-a', 'session-a')).reports.map(report => report.runId)).toEqual(['run-z', 'run-c', 'run-b', 'run-a']);
});

it('a run that no longer holds the workspace cannot write', async () => {
  const { w, store, identity, consumption, bundle } = await stored();
  await hold(w, { ...identity, runId: 'another-run' });
  await expect(store.persistConsumption(consumption)).rejects.toThrow('WORKSPACE_ACTIVE'); await expect(store.persistBundle(bundle)).rejects.toThrow('WORKSPACE_ACTIVE');
  expect((await store.read('workspace-a', 'session-a')).history.groups).toHaveLength(0);
});

const configuration: C.SessionConfigurationSnapshot = { schemaVersion: '1.0.0', levelId: 'session-control', levelVersion: '2.0.0', solution: fixtureSolution, program: fixtureProgram, limits: C.sessionControlLimits() };
/** 两条记录共用同一份配置。 */
async function archived() {
  const { w, store, bundle: base } = await stored();
  const evidence = await Promise.all([0, 1].map(async index => {
    const item = base.evidence[0]!, content = C.NonSensitiveObjectSchema.parse({ ...item.content, fullText: `source ${index}`, configuration });
    return { content, envelope: { ...item.envelope, payload: { ...item.envelope.payload, envelopeId: `envelope-${index}`, contentDigest: await sessionContentDigest(content), program: configuration.program, bindings: configuration.solution.bindings, limits: configuration.limits } } };
  }));
  return { w, store, bundle: { ...base, evidence, archiveDigest: await sessionContentDigest({ checkpoint: base.checkpoint, evidence }) } };
}

it('stores each configuration once and reads back a compact archive that expands to the signed items', async () => {
  const { w, store, bundle } = await archived(); await store.persistBundle(bundle);
  const db = await w.db;
  for (const item of bundle.evidence) {
    expect((await db.get('sessionEvidence', item.envelope.payload.envelopeId))!.payload.program).toBeUndefined();
    expect((await db.get('sessionBlobs', item.envelope.payload.contentDigest))!.content).not.toHaveProperty('configuration');
  }
  expect((await db.get('sessionBlobs', configurationBlobKey(fingerprint)))!.content).toEqual(configuration);
  const archive = await store.read('workspace-a', 'session-a');
  expect(archive.configurations).toEqual([{ configurationFingerprint: fingerprint, configuration }]);
  expect(stableJson(expandArchiveEvidence(archive))).toBe(stableJson(bundle.evidence));
});

it('reads rows written before the compact format', async () => {
  const { w, store, bundle } = await archived(); await store.persistBundle(bundle);
  const db = await w.db;
  for (const item of bundle.evidence) { await db.put('sessionEvidence', item.envelope); await db.put('sessionBlobs', { digest: item.envelope.payload.contentDigest, content: item.content }); }
  await db.delete('sessionBlobs', configurationBlobKey(fingerprint));
  const archive = await store.read('workspace-a', 'session-a');
  expect(archive.configurations).toHaveLength(1); expect(archive.evidence.every(item => item.envelope.payload.program === undefined)).toBe(true);
  expect(stableJson(expandArchiveEvidence(await store.read('workspace-a', 'session-a')))).toBe(stableJson(bundle.evidence));
});

it('never re-points stored items: a different configuration under a stored fingerprint stays in full form', async () => {
  const { w, store, bundle } = await archived(), db = await w.db;
  const other = { ...configuration, limits: { ...configuration.limits, maxModelCalls: configuration.limits.maxModelCalls + 1 } };
  await db.put('sessionBlobs', { digest: configurationBlobKey(fingerprint), content: other });
  await store.persistBundle(bundle);
  expect((await db.get('sessionEvidence', 'envelope-0'))!.payload.program).toBeDefined();
  expect((await db.get('sessionBlobs', configurationBlobKey(fingerprint)))!.content).toEqual(other);
  expect(stableJson(expandArchiveEvidence(await store.read('workspace-a', 'session-a')))).toBe(stableJson(bundle.evidence));
});

it('reclaims a configuration blob with the last session that uses it', async () => {
  const { w, store, bundle } = await archived(); await store.persistBundle(bundle);
  const session = await store.read('workspace-a', 'session-a');
  await release(w); await store.delete('workspace-a', 'session-a', session.session.revision);
  expect(await (await w.db).get('sessionBlobs', configurationBlobKey(fingerprint))).toBeUndefined();
});
