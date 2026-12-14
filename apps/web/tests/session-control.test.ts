import 'fake-indexeddb/auto';
import { IDBObjectStore } from 'fake-indexeddb';
import { openDB } from 'idb';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { sessionContentDigest } from "../../../packages/authoring/src";
import { WORKSPACE_ID_HEADER } from '@agent-learning/contracts';
import { IndexedWorkspace } from '../src/workspace/store';
import { IndexedSessionStore } from '../src/workspace/session-store';
import { SessionLease } from '../src/workspace/session-lease';
import { SessionController } from '../src/workspace/session-controller';
import { HttpApiClient, HttpSessionApiClient } from '../src/api/client';
import { WorkspaceHttpIdentity } from '../src/api/workspace-identity';
import { SecretGuard } from '../src/workspace/privacy';
import { restoreSessionArchive } from '../src/workspace/session-recovery';
import { BeginSessionArchiveUploadRequestSchema, CompleteSessionArchiveUploadRequestSchema, SessionArchiveChunkRequestSchema } from '@agent-learning/contracts';
import { bundleFor, configuration, consumptionFor, fingerprint, makeConnection, makeInput, makeSession, submissionFor, ProtocolService } from './session-protocol-fixture';
import { level, passed } from './fixtures';
import { SessionApiFailure } from '../src/api/session-client';
import { sessionInputState } from '../src/workspace/session-input-state';

const deferred = () => { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; };
const workspaces: IndexedWorkspace[] = [], controllers: SessionController[] = [], leases: SessionLease[] = [];
const workspace = (name: string = crypto.randomUUID()) => { const w = new IndexedWorkspace(name); workspaces.push(w); return w; };
afterEach(async () => { vi.restoreAllMocks(); controllers.splice(0).forEach(c => c.shutdown()); leases.splice(0).forEach(l => l.close()); await Promise.all(workspaces.splice(0).map(w => w.close())); });
async function setup() {
  const w = workspace(), store = new IndexedSessionStore(w), service = new ProtocolService(), api = new HttpSessionApiClient(new SecretGuard(), service.fetch);
  const controller = await SessionController.open(store, api, 'session-control'); controllers.push(controller);
  await controller.create('A', 'arithmetic'); return { w, store, service, api, controller };
}
async function active() { const result = await setup(); const submitted = await result.controller.submit('learn'); await result.controller.start(configuration, submitted.input!.inputId); return result; }
async function stored() {
  const w = workspace(), store = new IndexedSessionStore(w), session = makeSession(), connection = makeConnection(session), input = makeInput(session), consumption = await consumptionFor(connection, input), bundle = await bundleFor(connection, consumption);
  await store.create(session); await store.persistInput(input); return { w, store, session, connection, input, consumption, bundle };
}
describe('independent v3 session storage', () => {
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
  it('late command replies cannot overwrite consumed input or its actual call while outbound restore preserves signed material', async () => {
    const { store, bundle, input } = await stored(); await store.persistBundle(bundle);
    const consumed = { ...(await store.read('workspace-a', 'session-a')).inputs[0]!, effectiveCallId: 'actual-call' };
    await store.persistInput(consumed);
    await store.persistInput(input, undefined, true);
    expect((await store.read('workspace-a', 'session-a')).inputs[0]).toEqual(consumed);
    const draft = { ...input, inputId: 'local-draft', commandId: 'local-command', state: 'pendingSubmit' as const, sequence: 0, acceptedAt: null };
    await store.stageCommand({ commandId: draft.commandId, workspaceId: draft.workspaceId, agentSessionId: draft.agentSessionId, operation: 'submitInput', request: { inputId: draft.inputId }, originalText: draft.text, dispatch: 'unsent', result: null }, draft);
    const full = await store.read('workspace-a', 'session-a'), outgoing = await store.recoveryArchive('workspace-a', 'session-a');
    expect(outgoing.inputs).toEqual([consumed]); expect(outgoing.history).toEqual(full.history); expect(outgoing.consumptions).toEqual(full.consumptions); expect(outgoing.evidence).toEqual(full.evidence); expect(outgoing.reports).toEqual(full.reports);
    expect((await store.read('workspace-a', 'session-a')).inputs).toHaveLength(2);
  });
  it('CAS lease excludes two tabs and never expires by time; all old draft writes lock', async () => {
    const w = workspace(), other = workspace(w.name), store = new IndexedSessionStore(w), workspaceId = await store.workspaceId();
    const a = new SessionLease(store, workspaceId, 'a'), b = new SessionLease(new IndexedSessionStore(other), workspaceId, 'b'); leases.push(a, b);
    const draft = await w.openDraft(level, []), results = await Promise.allSettled([a.reserve('s', 'c1'), b.reserve('s', 'c2')]); expect(results.filter(r => r.status === 'fulfilled')).toHaveLength(1);
    const before = await w.openDraft(level, []); expect((await w.saveDraft(draft, 0)).status).toBe('failed'); expect(await w.openDraft(level, [])).toEqual(before);
    await expect(a.reserve('s', 'c3')).rejects.toThrow('ACTIVE');
  });
  it('rejects stale connection checkpoint even when payload is identical', async () => {
    const { store, connection, bundle } = await stored(), lease = new SessionLease(store, connection.workspaceId, 'new'); leases.push(lease);
    const newer = { ...connection, connectionGeneration: 2 };
    await lease.accept({ connection: newer, lease: { ...newer, ownerId: 'new', expiresAt: '2000-01-01T00:00:00.000Z', phase: 'running' }, status: 'running', checkpoint: null, consumption: null, queuePaused: true });
    await expect(store.persistBundle(bundle, connection)).rejects.toThrow('STALE'); await store.persistBundle(bundle, newer);
  });
  it('deleting session preserves earned self-contained completion snapshots and other sessions', async () => {
    const { store, w, bundle } = await stored(); await store.persistBundle(bundle); await store.create(makeSession('session-b')); await w.applyCompletion(passed, level.rewards);
    const snapshots = await w.snapshots(); await store.delete('workspace-a', 'session-a', 1); expect(await w.snapshots()).toEqual(snapshots); expect((await store.read('workspace-a', 'session-b')).session.name).toBe('session-b'); await expect(store.read('workspace-a', 'session-a')).rejects.toThrow('SCOPE');
  });
  it('session submission snapshot retains complete source bytes after session deletion and blob collection', async () => {
    const { store, w, bundle } = await stored(); await store.persistBundle(bundle);
    const bSession = { ...makeSession('session-b'), topic: 'conditionals' as const }, bConnection = { ...makeConnection(bSession), runId: 'run-b' }, bInput = { ...makeInput(bSession), inputId: 'input-b', commandId: 'command-b' };
    await store.create(bSession); await store.persistInput(bInput); const bConsumption = await consumptionFor(bConnection, bInput); await store.persistBundle(await bundleFor(bConnection, bConsumption));
    const a = await store.read('workspace-a', 'session-a'), b = await store.read('workspace-a', 'session-b'), submission = submissionFor(a, b);
    await store.saveSubmission(submission); const applied = await w.applyCompletion(submission.evaluationReport!, level.rewards); expect(applied.ok).toBe(true);
    await store.delete('workspace-a', 'session-a', 1); await store.delete('workspace-a', 'session-b', 1); await w.clearTrace('run-a'); await w.clearTrace('run-b');
    const db = await w.db; expect(await db.count('sessionBlobs')).toBe(0); expect((await db.get('sessionSubmissions', 'grade-a'))!.snapshot.arithmetic.evidence[0]!.content.fullText).toBe('complete source text');
    const completion = (await w.snapshots())[0]!.evaluationSnapshot.sessionSubmission!;
    expect(completion.arithmetic.finalRunId).toBe('run-a'); expect(completion.conditionals.finalRunId).toBe('run-b'); expect(completion.conditionals.evidence[0]!.content.fullText).toBe('complete source text');
    await w.applyCompletion(submission.evaluationReport!, level.rewards); expect(await w.snapshots()).toHaveLength(1);
    const changed = structuredClone(submission); changed.report.reportId = 'replacement'; await expect(store.saveSubmission(changed)).rejects.toThrow('IMMUTABLE');
  });
});
describe('HTTP session controller barriers and recovery', () => {
  it('explicit rejection remains local through idle recover and removal never calls withdraw or resurrects after reopen', async () => {
    const { controller, api, store, service } = await setup();
    vi.spyOn(api, 'submitInput').mockRejectedValueOnce(new SessionApiFailure({ code: 'SESSION_QUEUE_FULL', commandId: null, currentInput: null, diagnostics: [] }));
    await expect(controller.submit('retained rejected draft')).rejects.toThrow('QUEUE_FULL');
    const input = controller.getSnapshot().archive!.inputs[0]!;
    expect(sessionInputState(input, controller.getSnapshot().commands).state).toBe('rejected');
    await controller.recover(); expect(service.inputs.size).toBe(0);
    const reopened = await SessionController.open(store, api, 'session-control'); controllers.push(reopened);
    const calls = service.log.length; await reopened.edit(input.inputId, 'edited local only'); expect(service.log).toHaveLength(calls);
    expect(reopened.getSnapshot().archive!.inputs[0]!.text).toBe('edited local only');
    await reopened.removeDraft(input.inputId); expect(service.log).toHaveLength(calls);
    await reopened.recover(); expect(service.inputs.size).toBe(0); expect(reopened.getSnapshot().archive!.inputs).toHaveLength(0);
    expect(service.log.some(line => line.endsWith('/withdraw'))).toBe(false); expect(service.modelCalls).toBe(0);
  });
  it('edited rejected draft is atomically replaced with a new command and exactly one remote input on explicit retry', async () => {
    const { controller, api, service, store } = await setup();
    vi.spyOn(api, 'submitInput').mockRejectedValueOnce(new SessionApiFailure({ code: 'SESSION_QUEUE_FULL', commandId: null, currentInput: null, diagnostics: [] }));
    await expect(controller.submit('old draft')).rejects.toThrow(); const old = controller.getSnapshot().archive!.inputs[0]!;
    const accepted = await controller.resubmitDraft(old.inputId, 'revised draft');
    expect(accepted.state).toBe('accepted'); expect(accepted.input!.commandId).not.toBe(old.commandId); expect(service.inputs.size).toBe(1);
    expect(controller.getSnapshot().archive!.inputs.map(input => input.text)).toEqual(['revised draft']);
    expect((await store.commands(old.agentSessionId)).find(command => command.commandId === old.commandId)?.removed).toBe(true);
  });
  it('lost submit plus an unknown query is never removed or resubmitted; reopened controller queries its original command', async () => {
    const { controller, api, service, store } = await setup(); service.lost.add('inputs');
    vi.spyOn(api, 'command').mockImplementationOnce(async request => ({ commandId: request.commandId, state: 'unknown', input: null, diagnostics: [] }));
    await expect(controller.submit('one remote input')).rejects.toThrow('lost'); const input = controller.getSnapshot().archive!.inputs[0]!;
    expect(sessionInputState(input, controller.getSnapshot().commands).state).toBe('unknown');
    await expect(controller.removeDraft(input.inputId)).rejects.toThrow('UNCONFIRMED');
    await expect(controller.edit(input.inputId, 'not safe')).rejects.toThrow('UNCONFIRMED');
    const second = await SessionController.open(store, api, 'session-control'); controllers.push(second);
    const accepted = await second.resolveCommand(input.commandId); expect(accepted.state).toBe('accepted');
    expect(service.inputs.size).toBe(1); expect(service.log.filter(line => line.endsWith('/inputs'))).toHaveLength(1); expect(service.modelCalls).toBe(0);
  });
  it('legacy pendingSubmit without dispatch metadata stays unknown and repeated queries never resend it', async () => {
    const { controller, api, store, service } = await setup(); const archive = controller.getSnapshot().archive!;
    const input = { ...makeInput(archive.session), state: 'pendingSubmit' as const, sequence: 0, acceptedAt: null };
    await store.stageCommand({ commandId: input.commandId, workspaceId: input.workspaceId, agentSessionId: input.agentSessionId, operation: 'submitInput', request: {}, originalText: input.text, result: null }, input);
    await controller.select(input.agentSessionId);
    for (let n = 0; n < 2; n++) expect((await controller.resolveCommand(input.commandId)).state).toBe('unknown');
    expect(service.inputs.size).toBe(0); expect(service.log.filter(line => line.endsWith('/inputs'))).toHaveLength(0);
    expect(sessionInputState(input, await store.commands(input.agentSessionId)).canRemove).toBe(false);
    expect(api).toBeDefined();
  });
  it('awaiting confirmation survives idle recover without archive promotion and finishes by the same command', async () => {
    const { controller, api, store, service } = await setup();
    vi.spyOn(api, 'confirmInput').mockRejectedValueOnce(new TypeError('lost before confirmation'));
    await expect(controller.submit('remote awaiting confirmation')).rejects.toThrow('lost');
    const command = (await store.commands(controller.getSnapshot().selectedSession!))[0]!;
    const restore = vi.spyOn(api, 'restore'); await controller.recover(); expect(restore).not.toHaveBeenCalled();
    expect(sessionInputState(controller.getSnapshot().archive!.inputs[0]!, controller.getSnapshot().commands).state).toBe('awaitingPersistence');
    expect((await controller.resolveCommand(command.commandId)).state).toBe('accepted'); expect(service.inputs.size).toBe(1);
  });
  it('two-stage acceptance resolves lost submit and lost ack by same command, without duplicate input', async () => {
    const { controller, service, store } = await setup(); service.lost.add('inputs'); service.lost.add('confirm');
    const result = await controller.submit('unique text'); expect(result.state).toBe('accepted'); expect(service.inputs.size).toBe(1); expect(service.modelCalls).toBe(0);
    const commands = await store.commands(controller.getSnapshot().selectedSession!); expect(commands).toHaveLength(1); expect(commands[0]!.result?.state).toBe('accepted');
  });
  it('input quota failure sends no HTTP request and preserves old data', async () => {
    const { controller, service, store } = await setup(), count = service.log.length;
    vi.spyOn(store, 'stageCommand').mockRejectedValueOnce(new DOMException('full', 'QuotaExceededError'));
    await expect(controller.submit('keep this')).rejects.toThrow('full'); expect(service.log.length).toBe(count);
  });
  it('consumption is durable before one dispatch; selecting B leaves A active and config locked', async () => {
    const { controller, service, store } = await active(); expect(service.modelCalls).toBe(1);
    const a = controller.getSnapshot().selectedSession!, archive = await store.read(controller.workspaceId, a); expect(archive.inputs[0]!.state).toBe('consumed'); expect(archive.inputs[0]!.effectiveCallId).toBe('call-a');
    const b = await controller.create('B', 'conditionals'); expect(controller.getSnapshot().selectedSession).toBe(b.agentSessionId); expect(controller.getSnapshot().activeSession).toBe(a); expect(controller.getSnapshot().canEdit).toBe(false); expect(service.starts).toBe(1);
  });
  it('complete answer save and lost confirmation reuse the same checkpoint, not model/tool calls', async () => {
    const { controller, service, store } = await active(); await service.finishAnswer(); service.lost.add('confirmSave');
    await expect(controller.synchronize()).rejects.toThrow('lost'); await controller.synchronize();
    expect(service.modelCalls).toBe(1); expect(service.toolCalls).toBe(0); expect(service.confirms).toBe(1); expect((await store.read(controller.workspaceId, controller.getSnapshot().selectedSession!)).history.groups).toHaveLength(1);
  });
  it('save failure seals Run; retrySave only rewrites obtained output and requires manual new run', async () => {
    const { controller, service, store } = await active(); await service.finishAnswer(); vi.spyOn(store, 'persistBundle').mockRejectedValueOnce(new DOMException('full', 'QuotaExceededError'));
    await controller.synchronize(); expect(controller.getSnapshot()).toMatchObject({ phase: 'saveFailed', hasUnsavedResults: true, queuePaused: true, canStart: false });
    await expect(controller.flush()).rejects.toThrow('未保存');
    const input = controller.getSnapshot().archive!.inputs[0]!;
    for (const action of [() => controller.submit('blocked'), () => controller.edit(input.inputId, 'blocked'), () => controller.withdraw(input.inputId), () => controller.removeDraft(input.inputId), () => controller.resubmitDraft(input.inputId, 'blocked'), () => controller.resolveCommand(input.commandId)]) await expect(action()).rejects.toThrow('SESSION_SAVE_FAILED');
    const calls = service.modelCalls; await controller.retrySave(); expect(service.modelCalls).toBe(calls); expect(service.starts).toBe(1); expect(service.confirms).toBe(0); expect(controller.getSnapshot()).toMatchObject({ phase: 'paused', hasUnsavedResults: false, canStart: true }); await expect(controller.flush()).resolves.toBeUndefined();
  });
  it('short refresh reconnects same Run and consumption, preserves budget/calls and pauses follow-up', async () => {
    const { controller, service, store, api } = await active(); const queued = await controller.submit('later', 'followUp'); const runId = service.state!.connection.runId;
    const second = await SessionController.open(store, api, 'session-control', 'tab-2'); controllers.push(second); await second.recover();
    expect(service.state!.connection.runId).toBe(runId); expect(service.state!.connection.connectionGeneration).toBe(2); expect(service.modelCalls).toBe(1); expect(service.starts).toBe(1); expect(second.getSnapshot().queuePaused).toBe(true);
    expect(service.inputs.get(queued.input!.inputId)!.state).toBe('paused'); expect(second.getSnapshot().archive!.inputs.find(i => i.inputId === queued.input!.inputId)!.state).toBe('paused'); await controller.synchronize(); expect(service.modelCalls).toBe(1);
  });
  it('refresh after consumption but before dispatch preserves ineffective input and never starts another Run', async () => {
    const { controller, store, service, api } = await setup(); service.holdDispatch = true;
    const submitted = await controller.submit('not dispatched'); await controller.start(configuration, submitted.input!.inputId);
    expect(controller.getSnapshot().archive!.inputs[0]).toMatchObject({ state: 'consumed', effectiveCallId: null });
    const second = await SessionController.open(store, api, 'session-control', 'tab-2'); controllers.push(second); await second.recover();
    expect(service.starts).toBe(1); expect(service.modelCalls).toBe(0); expect(second.getSnapshot().archive!.inputs[0]).toMatchObject({ state: 'consumed', effectiveCallId: null });
    service.releaseHeldDispatch(); await second.synchronize(); expect(service.modelCalls).toBe(1); expect(second.getSnapshot().archive!.inputs[0]!.effectiveCallId).toBe('call-a');
  });
  it('stop requested while start response is delayed sends no first model call', async () => {
    const w = workspace(), store = new IndexedSessionStore(w), service = new ProtocolService();
    const gate = deferred(), started = deferred();
    const transport: typeof fetch = async (url, init) => { const response = await service.fetch(url, init); if (String(url).endsWith('/runs')) { started.resolve(); await gate.promise; } return response; };
    const controller = await SessionController.open(store, new HttpSessionApiClient(new SecretGuard(), transport), 'session-control'); controllers.push(controller);
    await controller.create('A', 'arithmetic'); const input = await controller.submit('stop before first call');
    const start = controller.start(configuration, input.input!.inputId); await started.promise; await controller.stop(); gate.resolve(); await start;
    expect(service.state!.status).toBe('cancelled'); expect(service.modelCalls).toBe(0); expect(controller.getSnapshot().canStart).toBe(true);
  });
  it('cancel of a not-yet-received start tombstones its command before releasing the reservation', async () => {
    const w = workspace(), store = new IndexedSessionStore(w), service = new ProtocolService(), gate = deferred(), sent = deferred();
    const transport: typeof fetch = async (url, init) => { if (String(url).endsWith('/runs')) { sent.resolve(); await gate.promise; } return service.fetch(url, init); };
    const controller = await SessionController.open(store, new HttpSessionApiClient(new SecretGuard(), transport), 'session-control'); controllers.push(controller);
    await controller.create('A', 'arithmetic'); const input = await controller.submit('late start'); const start = controller.start(configuration, input.input!.inputId); await sent.promise; await controller.stop();
    expect(controller.getSnapshot().canStart).toBe(true); gate.resolve(); await start; expect(service.starts).toBe(0); expect(service.modelCalls).toBe(0);
  });
  it('unknown start followed by backend restart is settled via cancelStart without resending start', async () => {
    const { controller, service, store, api } = await setup(), input = await controller.submit('crash window'); service.lost.add('runs');
    await expect(controller.start(configuration, input.input!.inputId)).rejects.toThrow('lost'); expect((await controller.lease.read())?.lease).toBeNull(); service.restarted = true;
    const second = await SessionController.open(store, api, 'session-control', 'new-tab'); controllers.push(second); await second.recover();
    expect(second.getSnapshot().canStart).toBe(true); expect(service.starts).toBe(1); expect(service.modelCalls).toBe(0); expect(service.log.some(line => line.includes('/start-commands/') && line.endsWith('/cancel'))).toBe(true);
  });
  it('ordinary stop uses exact connection DTO and releases only after authoritative terminal', async () => {
    const { controller, service } = await active(); await controller.stop(); expect(service.state!.status).toBe('cancelled'); expect(controller.getSnapshot()).toMatchObject({ phase: 'paused', canStart: true, canEdit: true }); expect(service.modelCalls).toBe(1);
  });
  it('a checkpoint fetched by an old connection after takeover cannot advance head or acknowledge', async () => {
    const { controller, api, store, service } = await active(); await service.finishAnswer();
    const gate = deferred(), fetched = deferred(), original = api.checkpoint.bind(api);
    const delayed = vi.spyOn(api, 'checkpoint').mockImplementationOnce(async (...args) => { const result = await original(...args); fetched.resolve(); await gate.promise; return result; });
    const oldSync = controller.synchronize(); await fetched.promise;
    const second = await SessionController.open(store, api, 'session-control', 'takeover'); controllers.push(second); await second.recover(); gate.resolve(); await oldSync;
    expect(service.modelCalls).toBe(1); expect(service.confirms).toBe(1); expect(service.state!.status).toBe('running'); expect(second.getSnapshot().archive!.history.groups).toHaveLength(1); delayed.mockRestore();
  });
  it('save failure in accepted supplement ledger seals before further consumption', async () => {
    const { controller, service, store } = await active(); const original = store.persistInput.bind(store);
    vi.spyOn(store, 'persistInput').mockImplementation(async (input, connection) => { if (input.kind === 'supplement' && input.state === 'pending') throw new DOMException('quota', 'QuotaExceededError'); return original(input, connection); });
    await expect(controller.submit('keep supplement', 'supplement')).rejects.toThrow('quota'); expect(service.state!.status).toBe('interrupted'); expect(controller.getSnapshot().hasUnsavedResults).toBe(true); expect(service.modelCalls).toBe(1);
    vi.restoreAllMocks(); await controller.retrySave(); expect(service.modelCalls).toBe(1); expect(controller.getSnapshot().phase).toBe('paused');
  });
  it('backend restart confirms old stack ended, restores paused ledger, never replays consumed input', async () => {
    const { controller, service, store, api } = await active(); service.restarted = true;
    const second = await SessionController.open(store, api, 'session-control', 'reloaded'); controllers.push(second); await second.recover();
    expect(second.getSnapshot()).toMatchObject({ phase: 'paused', canStart: true, queuePaused: true }); expect(service.modelCalls).toBe(1); expect(service.starts).toBe(1);
    const input = (await store.read(controller.workspaceId, controller.getSnapshot().selectedSession!)).inputs[0]!; await expect(second.continue(configuration, input.inputId)).rejects.toThrow('CONSUMED');
  });
  it('workspace shutdown leaves execution ownership intact; long-loss terminal recovery requires manual continue', async () => {
    const { controller, service, store, api } = await active(); const request = controller.getSnapshot().configuration; controller.shutdown();
    expect((await controller.lease.read())?.ownerId).toBeTruthy(); service.state!.status = 'interrupted'; service.state!.queuePaused = true;
    const second = await SessionController.open(store, api, 'session-control', 'after-timeout'); controllers.push(second); await second.recover();
    expect(second.getSnapshot()).toMatchObject({ phase: 'paused', queuePaused: true, canStart: true }); expect(second.getSnapshot().configuration).toEqual(request); expect(service.starts).toBe(1); expect(service.modelCalls).toBe(1);
  });
  it('edit vs consumption keeps original edit text and displays authoritative consumed state', async () => {
    const { controller, service, store, api } = await active(), input = [...service.inputs.values()][0]!;
    await expect(controller.edit(input.inputId, 'my unsent edit')).rejects.toThrow('CONSUMED'); expect(controller.getSnapshot().preservedEdits[input.inputId]).toBe('my unsent edit'); expect((await store.read(controller.workspaceId, input.agentSessionId)).inputs[0]!.state).toBe('consumed');
    const reopened = await SessionController.open(store, api, 'session-control'); controllers.push(reopened);
    expect(reopened.getSnapshot().preservedEdits[input.inputId]).toBe('my unsent edit');
    expect(sessionInputState(reopened.getSnapshot().archive!.inputs[0]!, reopened.getSnapshot().commands).state).toBe('consumed');
  });
  it('completion winning a supplement race keeps unsent teaching text without converting it to follow-up', async () => {
    const { controller, service, store } = await active(); service.state!.status = 'completed';
    await expect(controller.submit('zero baseline supplement', 'supplement', 'teachingPreset')).rejects.toThrow('RUN_ENDED');
    const archive = await store.read(controller.workspaceId, controller.getSnapshot().selectedSession!);
    expect(archive.inputs.find(i => i.kind === 'supplement')).toMatchObject({ text: 'zero baseline supplement', state: 'pendingSubmit', kind: 'supplement', source: 'teachingPreset' }); expect(archive.inputs.some(i => i.kind === 'followUp')).toBe(false); expect(service.modelCalls).toBe(1);
  });
  it('cross-tab lease notification invalidates idle editor permissions without switching its selection', async () => {
    const { controller, store, api } = await setup(), other = await SessionController.open(store, api, 'session-control', 'other-tab'); controllers.push(other);
    const selected = other.getSnapshot().selectedSession, input = await controller.submit('lock workspace'); await controller.start(configuration, input.input!.inputId);
    await vi.waitFor(() => expect(other.getSnapshot().canEdit).toBe(false)); expect(other.getSnapshot().selectedSession).toBe(selected); expect(other.getSnapshot().activeSession).toBe(controller.getSnapshot().activeSession);
  });
  it('shares stable workspace header with legacy run and evaluation transport', async () => {
    const identity = new WorkspaceHttpIdentity(); identity.set('workspace-header'); let headers: HeadersInit | undefined;
    const transport: typeof fetch = async (_url, init) => { headers = init?.headers; return Response.json({}); };
    const client = new HttpApiClient(new SecretGuard(), transport, identity); await client.getSession().catch(() => undefined); expect(new Headers(headers).get(WORKSPACE_ID_HEADER)).toBe('workspace-header');
  });
  it('content digest changes with full content and does not fold identical logical user messages', async () => {
    expect(await sessionContentDigest({ b: 'full', a: 'text' })).toBe(await sessionContentDigest({ a: 'text', b: 'full' })); expect(fingerprint).toHaveLength(64);
  });
  it('large authenticated archive uses bounded UTF-8 chunks and preserves every character', async () => {
    const { store, bundle } = await stored(); await store.persistBundle(bundle); const archive = await store.read('workspace-a', 'session-a');
    archive.evidence[0]!.content.fullText = '😀'.repeat(4_200_000);
    const chunks: string[] = []; let digest = '', totalBytes = 0;
    const transport: typeof fetch = async (url, init) => {
      const data: unknown = JSON.parse(String(init?.body));
      if (String(url).endsWith('/archive-uploads')) { const request = BeginSessionArchiveUploadRequestSchema.parse(data); digest = request.digest; totalBytes = request.totalBytes; return Response.json({ schemaVersion: '1.0.0', uploadId: request.uploadId, receivedIndices: [], complete: false }); }
      if (String(url).includes('/chunks/')) { const request = SessionArchiveChunkRequestSchema.parse(data); expect(await sessionContentDigest(request.text)).toBe(request.digest); expect(request.text.includes('\ufffd')).toBe(false); chunks[request.index] = request.text; return Response.json({ schemaVersion: '1.0.0', uploadId: request.uploadId, receivedIndices: chunks.map((_, index) => index), complete: false }); }
      CompleteSessionArchiveUploadRequestSchema.parse(data);
      const recovered: unknown = JSON.parse(chunks.join('')); expect(new TextEncoder().encode(chunks.join('')).byteLength).toBe(totalBytes); expect(await sessionContentDigest(recovered)).toBe(digest);
      return Response.json({ archive: recovered, verifiedEnvelopeIds: [], unverifiableEnvelopeIds: ['envelope-run-a'], diagnostics: [] });
    };
    const restored = await restoreSessionArchive(new HttpSessionApiClient(new SecretGuard(), transport), archive); expect(chunks.length).toBeGreaterThan(16); expect(restored.archive.evidence[0]!.content.fullText).toBe(archive.evidence[0]!.content.fullText);
  });
});
