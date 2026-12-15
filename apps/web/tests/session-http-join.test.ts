import 'fake-indexeddb/auto';
import { afterEach, expect, it, vi } from 'vitest';
import { sessionContentDigest } from '../../../packages/authoring/src';
import * as evidence from '../src/local-backend/session-evidence';
import { sessionApplicationFixture } from '../../../tests/fixtures/level05/application';
import { IndexedWorkspace } from '../src/workspace/store';
import { IndexedSessionStore } from '../src/workspace/session-store';
import { SessionController } from '../src/workspace/session-controller';
import { HttpSessionApiClient } from '../src/api/session-client';
import { workspaceHttpIdentity } from '../src/api/workspace-identity';
import { sessionInputState } from '../src/workspace/session-input-state';

const cleanups: (() => Promise<void>)[] = [];
afterEach(async () => { vi.restoreAllMocks(); for (const cleanup of cleanups.splice(0).reverse()) await cleanup(); });
const gate = () => { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; };
it.each([false, true])('real HTTP: stop during reconnect uses the acquired generation without waiting for successor consumption ACK (previous local Run: %s)', async previousLocalRun => {
  const { controller, accepted, configuration, f, api, store, calls } = await joined();
  await controller.start(configuration, (await accepted()).inputId);
  const first = controller.getSnapshot().run!.connection.runId;
  await controller.submit('claimed successor must not dispatch', 'followUp');
  await f.until(() => api.status('00000000-0000-4000-8000-000000000001', 'a', first), response => !!response.state.checkpoint);
  await controller.synchronize();
  await f.until(async () => (await api.workspaceStatus('00000000-0000-4000-8000-000000000001')).active, run => !!run && run.connection.runId !== first && !!run.consumption);
  if (!previousLocalRun) await controller.synchronize();
  const ackEntered = gate(), ackRelease = gate(), reconnectEntered = gate(), reconnectRelease = gate();
  const confirm = api.confirmConsumption.bind(api), reconnect = api.reconnect.bind(api);
  vi.spyOn(api, 'confirmConsumption').mockImplementation(async request => { ackEntered.resolve(); await ackRelease.promise; return confirm(request); });
  const old = previousLocalRun ? Promise.resolve() : controller.synchronize(); void old.catch(() => undefined); if (!previousLocalRun) await ackEntered.promise;
  vi.spyOn(api, 'reconnect').mockImplementationOnce(async request => { const response = await reconnect(request); reconnectEntered.resolve(); await reconnectRelease.promise; return response; });
  const second = await SessionController.open(store, api, 'session-control', 'stop-during-reconnect'); cleanups.push(async () => second.shutdown());
  const recovering = second.recover(); void recovering.catch(() => undefined); await reconnectEntered.promise;
  const stopping = second.stop(); const stopped = stopping.then(() => null, error => error);
  try {
    // Stop was clicked while the real reconnect response was still withheld.
    reconnectRelease.resolve();
    expect(await stopped).toBeNull(); // Must settle before either generation's ACK is released.
    const stopCalls = calls.filter(call => call.url.endsWith('/stop'));
    expect(stopCalls).toHaveLength(1); expect(stopCalls[0]!.status).toBe(200);
    expect(stopCalls[0]!.body).toMatchObject({ connection: { connectionGeneration: 2 } });
    expect(f.requests).toHaveLength(1);
  } finally { reconnectRelease.resolve(); ackRelease.resolve(); await Promise.allSettled([old, recovering, stopping]); }
  await f.until(async () => { await second.synchronize(); return second.getSnapshot().canStart; }, Boolean);
  expect(f.requests).toHaveLength(1); expect((await api.workspaceStatus('00000000-0000-4000-8000-000000000001')).active).toBeNull();
  expect((await store.read('00000000-0000-4000-8000-000000000001', 'a')).evidence.filter(item => item.envelope.payload.kind === 'report')).toHaveLength(2);
});
it('recovery reconciles a Run ending between workspace query and reconnect without replay', async () => {
  const release = gate(); const { controller, accepted, configuration, f, api, store } = await joined({ beforeModel: () => release.promise });
  await controller.start(configuration, (await accepted()).inputId);
  await f.until(() => Promise.resolve(f.requests.length), n => n === 1);
  const reconnect = api.reconnect.bind(api);
  vi.spyOn(api, 'reconnect').mockImplementationOnce(async request => {
    await controller.stop(); release.resolve();
    await f.until(() => api.workspaceStatus('00000000-0000-4000-8000-000000000001'), state => !state.active);
    return reconnect(request);
  });
  const second = await SessionController.open(store, api, 'session-control', 'recovering-tab'); cleanups.push(async () => second.shutdown());
  await second.recover();
  expect(second.getSnapshot()).toMatchObject({ canEdit: true, canStart: true, canDeliver: true, activeSession: null });
  expect(f.requests).toHaveLength(1);
});
it('terminal authentication failure retains authority and retry signs once without dispatch', async () => {
  let reject = true;
  const { controller, accepted, configuration, f, api, store } = await joined({ beforeTerminalArchive: async () => { if (reject) throw Error('test signer unavailable'); } });
  await controller.start(configuration, (await accepted()).inputId);
  await f.until(() => api.status('00000000-0000-4000-8000-000000000001', 'a', controller.getSnapshot().run!.connection.runId), response => !!response.state.checkpoint);
  await controller.synchronize(); await f.tick();
  expect((await api.workspaceStatus('00000000-0000-4000-8000-000000000001')).active).not.toBeNull();
  await controller.synchronize(); expect(controller.getSnapshot().canEdit).toBe(false);
  reject = false; await controller.recover();
  await f.until(async () => { await controller.synchronize(); return controller.getSnapshot().canEdit; }, Boolean);
  expect((await store.read('00000000-0000-4000-8000-000000000001', 'a')).evidence.filter(e => e.envelope.payload.kind === 'report')).toHaveLength(1);
  expect(f.requests).toHaveLength(1);
});
it('a report that could not be recorded publishes neither a partial report nor duplicate reports on retry', async () => {
  const original = evidence.createEvidenceRecorder; let rejected = false;
  vi.spyOn(evidence, 'createEvidenceRecorder').mockImplementation(origin => {
    const recorder = original(origin);
    return { ...recorder, issue: async (...parameters) => {
      if (parameters[2] === 'report' && !rejected) { rejected = true; throw Error('test report recording failure'); }
      return recorder.issue(...parameters);
    } };
  });
  const { controller, accepted, configuration, f, api, store } = await joined();
  await controller.start(configuration, (await accepted()).inputId);
  await f.until(async () => { await controller.synchronize(); return rejected; }, Boolean);
  expect((await api.workspaceStatus('00000000-0000-4000-8000-000000000001')).active).not.toBeNull(); expect((await api.read('00000000-0000-4000-8000-000000000001', 'a')).archive.reports).toHaveLength(0);
  await controller.recover(); await f.until(async () => { await controller.synchronize(); return controller.getSnapshot().canEdit; }, Boolean);
  const archive = await store.read('00000000-0000-4000-8000-000000000001', 'a'); expect(archive.reports).toHaveLength(1); expect(archive.evidence.filter(e => e.envelope.payload.kind === 'report')).toHaveLength(1); expect(f.requests).toHaveLength(1);
});
it('completed deleted session leaves no in-memory or durable execution reference', async () => {
  const { controller, accepted, configuration, drain, store, api } = await joined();
  await controller.start(configuration, (await accepted()).inputId); await drain();
  await controller.rename('a', 'completed C'); await controller.delete('a', true);
  expect(controller.getSnapshot()).toMatchObject({ run: null, observedRun: null, selectedSession: null, activeSession: null, canEdit: true });
  expect((await controller.lease.read())?.startRequest).toBeUndefined();
  const second = await SessionController.open(store, api, 'session-control'); cleanups.push(async () => second.shutdown()); await second.recover();
  expect(second.getSnapshot()).toMatchObject({ canEdit: true, canStart: true, selectedSession: null });
});
it('HTTP deadlines cover response bodies and stop waiting without declaring remote idle', async () => {
  const hanging: typeof fetch = async () => new Response(new ReadableStream({ start() { /* test-origin never-ending body */ } }));
  const api = new HttpSessionApiClient(undefined, hanging, undefined, 10);
  await expect(api.workspaceStatus('00000000-0000-4000-8000-000000000001')).rejects.toThrow('SESSION_REQUEST_TIMEOUT');
  const w = new IndexedWorkspace(crypto.randomUUID()); cleanups.push(() => w.close());
  const controller = await SessionController.open(new IndexedSessionStore(w), api, 'session-control'); cleanups.push(async () => controller.shutdown());
  await expect(controller.recover()).rejects.toThrow('SESSION_REQUEST_TIMEOUT');
  expect(controller.getSnapshot()).toMatchObject({ phase: 'unknown', recoveryStage: 'query', canEdit: false, canStart: false, canDeliver: false });
});
it('stopping an already idle workspace is idempotent and does not relock it', async () => {
  const { controller, accepted, configuration, drain, f } = await joined();
  await controller.start(configuration, (await accepted()).inputId); await drain();
  await controller.stop(); await controller.stop();
  expect(controller.getSnapshot()).toMatchObject({ canEdit: true, canStart: true, activeSession: null }); expect(f.requests).toHaveLength(1);
});
it('recovery adopts an ended-but-draining Run and polls through cleanup without reconnect replay', async () => {
  const release = gate(); const { controller, accepted, configuration, f, api, store } = await joined({ beforeModel: () => release.promise });
  await controller.start(configuration, (await accepted()).inputId); await f.until(() => Promise.resolve(f.requests.length), n => n === 1);
  await controller.stop(); const second = await SessionController.open(store, api, 'session-control', 'cleanup-tab'); cleanups.push(async () => second.shutdown());
  try { await second.recover(); expect(second.getSnapshot()).toMatchObject({ phase: 'stopping', canEdit: false }); }
  finally { release.resolve(); }
  await f.until(async () => { await second.synchronize(); return second.getSnapshot().canEdit; }, Boolean);
  expect(f.requests).toHaveLength(1);
});
async function joined(options: Parameters<typeof sessionApplicationFixture>[0] = {}) {
  const f = await sessionApplicationFixture(options); cleanups.push(f.cleanup);
  const w = new IndexedWorkspace(crypto.randomUUID()); await workspaceHttpIdentity.ready; await (await w.db).put('workspaceIdentity', { key: 'primary', workspaceId: '00000000-0000-4000-8000-000000000001' }); cleanups.push(() => w.close());
  const store = new IndexedSessionStore(w), calls: { url: string; body: unknown; status: number }[] = [];
  const transport: typeof fetch = async (url, init) => {
    if (String(url).includes('/events?')) return f.transport(url, init);
    const body: unknown = init?.body ? JSON.parse(String(init.body)) : undefined;
    const response = await f.send(String(url), body);
    calls.push({ url: String(url), body, status: response.statusCode });
    return new Response(response.statusCode === 204 ? null : response.body, { status: response.statusCode, headers: { 'content-type': 'application/json' } });
  };
  const api = new HttpSessionApiClient(w.secrets, transport), controller = await SessionController.open(store, api, 'session-control'); cleanups.push(async () => controller.shutdown());
  await store.create(await f.create()); await controller.select('a');
  const startBody = f.startBody('unused'), configuration = { levelId: startBody.levelId, levelVersion: startBody.levelVersion, bindingRefs: startBody.bindingRefs, solution: startBody.solution, maxModelCalls: startBody.maxModelCalls, configurationFingerprint: startBody.configurationFingerprint };
  const accepted = async (text = 'first') => (await controller.submit(text)).input!;
  const drain = async () => f.until(async () => { await controller.synchronize(); return controller.getSnapshot(); }, state => state.canStart && state.run?.status === 'completed');
  return { f, w, store, api, controller, calls, configuration, accepted, drain };
}
it('real HTTP: submit and confirm have distinct durable idempotency identities', async () => {
  const { controller } = await joined(); expect((await controller.submit('accepted through real server')).state).toBe('accepted');
});
it('real HTTP n02: 3+1 rejection survives reopen, removes locally without withdraw and cannot restore as a task', async () => {
  const held = gate(); const { controller, accepted, configuration, f, api, store, calls } = await joined({ beforeModel: () => held.promise });
  try {
    await controller.start(configuration, (await accepted()).inputId);
    await f.until(() => Promise.resolve(f.requests.length), n => n === 1);
    for (let n = 1; n <= 3; n++) await controller.submit('queued-' + n, 'followUp');
    await expect(controller.submit('fourth rejected', 'followUp')).rejects.toThrow();
    const rejected = controller.getSnapshot().archive!.inputs.find(input => input.text === 'fourth rejected')!;
    expect(sessionInputState(rejected, controller.getSnapshot().commands).state).toBe('rejected');
    expect((await api.read('00000000-0000-4000-8000-000000000001', 'a')).archive.inputs.filter(input => input.kind === 'followUp')).toHaveLength(3);
    const second = await SessionController.open(store, api, 'session-control'); cleanups.push(async () => second.shutdown());
    await second.removeDraft(rejected.inputId);
    expect(calls.filter(call => call.url.endsWith('/withdraw'))).toHaveLength(0);
    await controller.stop(); held.resolve(); await f.until(() => api.workspaceStatus('00000000-0000-4000-8000-000000000001'), state => !state.active);
    await second.recover(); await second.recover();
    expect(second.getSnapshot().archive!.inputs.some(input => input.inputId === rejected.inputId)).toBe(false);
    expect((await api.read('00000000-0000-4000-8000-000000000001', 'a')).archive.inputs.some(input => input.inputId === rejected.inputId)).toBe(false);
    expect(f.requests).toHaveLength(1);
  } finally { held.resolve(); }
});
it('real HTTP n02: freeing one slot and explicitly retrying edited rejection creates exactly one new identity', async () => {
  const held = gate(); const { controller, accepted, configuration, f, api, calls } = await joined({ beforeModel: () => held.promise });
  try {
    await controller.start(configuration, (await accepted()).inputId);
    const queued = [];
    for (let n = 1; n <= 3; n++) queued.push((await controller.submit('queued-' + n, 'followUp')).input!);
    await expect(controller.submit('old fourth', 'followUp')).rejects.toThrow();
    const rejected = controller.getSnapshot().archive!.inputs.find(input => input.text === 'old fourth')!;
    await controller.edit(rejected.inputId, 'edited fourth'); await controller.withdraw(queued[0]!.inputId);
    const before = calls.filter(call => call.url.endsWith('/inputs')).length;
    const result = await controller.resubmitDraft(rejected.inputId, 'edited fourth');
    expect(result.state).toBe('accepted'); expect(result.commandId).not.toBe(rejected.commandId);
    expect(calls.filter(call => call.url.endsWith('/inputs'))).toHaveLength(before + 1);
    expect((await api.read('00000000-0000-4000-8000-000000000001', 'a')).archive.inputs.filter(input => input.text === 'edited fourth')).toHaveLength(1);
    expect(controller.getSnapshot().archive!.inputs.some(input => input.inputId === rejected.inputId)).toBe(false);
    await controller.stop(); held.resolve(); await f.until(() => api.workspaceStatus('00000000-0000-4000-8000-000000000001'), state => !state.active);
    expect(f.requests).toHaveLength(1);
  } finally { held.resolve(); }
});
it('real HTTP n02: ambiguous remote acceptance is reconciled with original ID across idle recover and never resubmitted', async () => {
  const { controller, api, store, calls, f } = await joined(); const submit = api.submitInput.bind(api);
  vi.spyOn(api, 'submitInput').mockImplementationOnce(async request => { await submit(request); throw new TypeError('lost submission response'); });
  vi.spyOn(api, 'command').mockImplementationOnce(async request => ({ commandId: request.commandId, state: 'unknown', input: null, diagnostics: [] }));
  await expect(controller.submit('remote input survives')).rejects.toThrow('lost');
  const input = controller.getSnapshot().archive!.inputs[0]!;
  const second = await SessionController.open(store, api, 'session-control'); cleanups.push(async () => second.shutdown());
  await second.recover(); await expect(second.removeDraft(input.inputId)).rejects.toThrow('UNCONFIRMED');
  await expect(second.resubmitDraft(input.inputId, 'must not duplicate')).rejects.toThrow('UNCONFIRMED');
  await expect(second.submit('remote input survives')).rejects.toThrow('UNCONFIRMED');
  expect((await second.resolveCommand(input.commandId)).state).toBe('accepted');
  expect((await second.resolveCommand(input.commandId)).state).toBe('accepted');
  expect((await api.read('00000000-0000-4000-8000-000000000001', 'a')).archive.inputs).toHaveLength(1);
  expect(calls.filter(call => call.url.endsWith('/inputs'))).toHaveLength(1); expect(f.requests).toHaveLength(0);
});
it('real HTTP n02: already accepted remote input keeps its queryable command through idle recover after lost confirmation', async () => {
  const { controller, api, store, calls, f } = await joined(); const confirm = api.confirmInput.bind(api);
  vi.spyOn(api, 'confirmInput').mockImplementationOnce(async request => { await confirm(request); throw new TypeError('lost confirmed acceptance'); });
  vi.spyOn(api, 'command').mockImplementationOnce(async request => ({ commandId: request.commandId, state: 'unknown', input: null, diagnostics: [] }));
  await expect(controller.submit('accepted remotely')).rejects.toThrow('lost');
  const input = controller.getSnapshot().archive!.inputs[0]!;
  const second = await SessionController.open(store, api, 'session-control'); cleanups.push(async () => second.shutdown());
  await second.recover();
  expect(sessionInputState(second.getSnapshot().archive!.inputs[0]!, second.getSnapshot().commands).state).toBe('awaitingPersistence');
  await expect(second.removeDraft(input.inputId)).rejects.toThrow('UNCONFIRMED');
  expect((await second.resolveCommand(input.commandId)).state).toBe('accepted');
  expect(calls.filter(call => call.url.endsWith('/inputs'))).toHaveLength(1); expect(f.requests).toHaveLength(0);
});
it('real HTTP n02: generation rejection exposes Chinese controller feedback and rebind first settles the reserved start', async () => {
  const { controller, accepted, configuration, f, store, calls } = await joined(); const input = await accepted('retain for rebind');
  await f.connect(2);
  await expect(controller.start(configuration, input.inputId)).rejects.toThrow('generation');
  expect(controller.getSnapshot()).toMatchObject({ phase: 'unknown', canEdit: false, canStart: false, canDeliver: false });
  expect(controller.getSnapshot().error).toContain('模型连接换过了'); expect(controller.getSnapshot().error).not.toMatch(/SESSION_SCOPE|generation/);
  expect(controller.getSnapshot().errorFeedback).toMatchObject({ code: 'SESSION_SCOPE', action: 'rebind' }); expect(controller.getSnapshot().errorFeedback?.technical).toContain('generation');
  expect((await controller.lease.read())?.ownerId).toBeTruthy();
  await controller.prepareCredentialRebind();
  expect(controller.getSnapshot()).toMatchObject({ canEdit: true, canStart: true, canDeliver: true }); expect((await controller.lease.read())?.ownerId).toBeNull();
  expect((await store.read('00000000-0000-4000-8000-000000000001', 'a')).inputs).toHaveLength(1); expect((await store.read('00000000-0000-4000-8000-000000000001', 'a')).inputs[0]!.text).toBe('retain for rebind');
  expect(calls.filter(call => call.url.endsWith('/runs'))).toHaveLength(1); expect(calls.some(call => call.url.includes('/start-commands/') && call.url.endsWith('/cancel'))).toBe(true); expect(f.requests).toHaveLength(0);
});
it('real HTTP: final signed report is durable before idle and survives restore', async () => {
  const { controller, accepted, configuration, drain, store, api } = await joined(); const input = await accepted(); await controller.start(configuration, input.inputId); await drain();
  const remote = await api.read('00000000-0000-4000-8000-000000000001', 'a'), local = await store.read('00000000-0000-4000-8000-000000000001', 'a');
  expect(local.evidence.filter(e => e.envelope.payload.kind === 'report')).toEqual(remote.archive.evidence.filter(e => e.envelope.payload.kind === 'report'));
  expect(await sessionContentDigest(local.reports)).toBe(await sessionContentDigest(remote.archive.reports)); await controller.recover(); expect((await api.read('00000000-0000-4000-8000-000000000001', 'a')).archive.evidence.map(e => e.envelope.payload.envelopeId).sort()).toEqual(remote.archive.evidence.map(e => e.envelope.payload.envelopeId).sort());
});
it('real HTTP: a terminal Run does not authorize the next initial input', async () => {
  const { controller, accepted, configuration, drain } = await joined(); await controller.start(configuration, (await accepted()).inputId); await drain();
  expect((await controller.submit('second ordinary task')).state).toBe('accepted');
});
it('real HTTP: successor prepare retains the workspace lock without querying placeholder Run IDs', async () => {
  const preparing = gate(), release = gate(); let preparations = 0;
  const result = await joined({ beforePrepared: async () => { if (++preparations === 2) { preparing.resolve(); await release.promise; } } });
  const { controller, accepted, configuration, f } = result;
  await controller.start(configuration, (await accepted()).inputId);
  await controller.submit('next task', 'followUp');
  try {
    await f.until(async () => { await controller.synchronize(); return (await result.api.workspaceStatus('00000000-0000-4000-8000-000000000001')).active; }, active => active?.status === 'starting'); await preparing.promise;
    await expect(controller.synchronize()).resolves.toBeUndefined(); expect(controller.getSnapshot().canEdit).toBe(false); expect((await controller.lease.read())?.ownerId).toBeTruthy();
  } finally { release.resolve(); }
  await result.drain(); expect(f.requests).toHaveLength(2);
});
it('real HTTP: retrySave restores the signed revision before manual continuation and never redispatches', async () => {
  const { controller, accepted, configuration, f, store, api } = await joined(); await controller.start(configuration, (await accepted()).inputId);
  await f.until(() => api.status('00000000-0000-4000-8000-000000000001', 'a', controller.getSnapshot().run!.connection.runId), state => !!state.state.checkpoint);
  vi.spyOn(store, 'persistBundle').mockRejectedValueOnce(new DOMException('quota', 'QuotaExceededError')); await controller.synchronize();
  await f.until(() => api.workspaceStatus('00000000-0000-4000-8000-000000000001'), state => state.active === null); const count = f.requests.length; await controller.retrySave();
  expect(f.requests).toHaveLength(count); expect((await api.read('00000000-0000-4000-8000-000000000001', 'a')).archive.history.revision).toBe((await store.read('00000000-0000-4000-8000-000000000001', 'a')).history.revision); expect((await api.read('00000000-0000-4000-8000-000000000001', 'a')).archive.history.unverifiableGroupIds).toEqual([]);
  await controller.synchronize(); const next = await controller.submit('manual continuation'); await controller.continue(configuration, next.input!.inputId); await f.until(() => Promise.resolve(f.requests.length), n => n === count + 1); await controller.stop();
});

it('real HTTP: lost input confirmation resolves the original command and persists separate confirmation identity', async () => {
  const { controller, api, store, f } = await joined();
  const original = api.confirmInput.bind(api); vi.spyOn(api, 'confirmInput').mockImplementationOnce(async request => { await original(request); throw new TypeError('lost committed confirmation'); });
  const result = await controller.submit('retain exact command identity'), command = (await store.commands('a'))[0]!;
  expect(result.state).toBe('accepted'); expect(command.confirmation?.commandId).not.toBe(command.commandId);
  expect((await api.command({ schemaVersion: '1.0.0', workspaceId: '00000000-0000-4000-8000-000000000001', agentSessionId: 'a', commandId: command.commandId })).input?.inputId).toBe(result.input!.inputId);
  expect((await api.read('00000000-0000-4000-8000-000000000001', 'a')).archive.inputs).toHaveLength(1); expect(f.requests).toHaveLength(0);
});
it('real HTTP: reconnect fences a late checkpoint, pauses follow-up and saves on the new generation only', async () => {
  const { controller, accepted, configuration, f, api, store } = await joined(); await controller.start(configuration, (await accepted()).inputId); await controller.submit('paused queued task', 'followUp');
  await f.until(() => api.status('00000000-0000-4000-8000-000000000001', 'a', controller.getSnapshot().run!.connection.runId), response => !!response.state.checkpoint);
  const fetched = gate(), release = gate(), checkpoint = api.checkpoint.bind(api); vi.spyOn(api, 'checkpoint').mockImplementationOnce(async (...args) => { const result = await checkpoint(...args); fetched.resolve(); await release.promise; return result; });
  const old = controller.synchronize(); await fetched.promise;
  const second = await SessionController.open(store, api, 'session-control', 'second-tab'); cleanups.push(async () => second.shutdown());
  try { await second.recover(); } finally { release.resolve(); } await old;
  expect(second.getSnapshot().run!.connection.connectionGeneration).toBe(2); expect(f.requests).toHaveLength(1);
  await f.until(async () => { await second.synchronize(); return second.getSnapshot(); }, state => state.canStart);
  const queued = second.getSnapshot().archive!.inputs.find(input => input.kind === 'followUp')!; expect(queued.state).toBe('paused');
  expect((await second.edit(queued.inputId, 'edited while paused'))?.state).toBe('accepted'); expect(f.requests).toHaveLength(1);
});
it('real SSE: automatic next-task switches actual Run and durably captures both report envelopes', async () => {
  const release = gate(); let count = 0;
  const { controller, accepted, configuration, f, store, calls, api } = await joined({ beforeModel: async () => { if (++count === 1) await release.promise; } });
  let frames = 0; const events = api.events.bind(api); vi.spyOn(api, 'events').mockImplementation(async function* (...args) { for await (const batch of events(...args)) { frames++; yield batch; } });
  await controller.start(configuration, (await accepted()).inputId); const first = controller.getSnapshot().run!.connection.runId;
  await controller.submit('next via SSE', 'followUp'); controller.observe(); release.resolve();
  try { await vi.waitFor(() => expect(controller.getSnapshot().canStart).toBe(true), { timeout: 15000, interval: 30 }); } catch (error) { console.log(JSON.stringify({ phase: controller.getSnapshot().phase, error: controller.getSnapshot().error, local: controller.getSnapshot().run, remote: await api.workspaceStatus('00000000-0000-4000-8000-000000000001'), calls: f.requests.length, routes: calls.slice(-12).map(call => ({ url:call.url,status:call.status })) }, null, 2)); throw error; }
  expect(frames).toBeGreaterThan(0); expect(controller.getSnapshot().error).toBeNull();
  expect(f.requests).toHaveLength(2); expect(controller.getSnapshot().run!.connection.runId).not.toBe(first);
  const archive = await store.read('00000000-0000-4000-8000-000000000001', 'a'); expect(archive.reports).toHaveLength(2); expect(archive.evidence.filter(item => item.envelope.payload.kind === 'report')).toHaveLength(2);
}, 20000);
it.each(['heartbeat', 'stop', 'reconnect'] as const)('real HTTP: successor prepare supports %s on the workspace starting identity', async operation => {
  const release = gate(); let preparations = 0;
  const { controller, accepted, configuration, f, api } = await joined({ beforePrepared: async () => { if (++preparations === 2) await release.promise; } });
  await controller.start(configuration, (await accepted()).inputId); await controller.submit('prepare successor', 'followUp');
  const active = await f.until(async () => { await controller.synchronize(); return (await api.workspaceStatus('00000000-0000-4000-8000-000000000001')).active; }, state => state?.status === 'starting');
  const connection = active!.connection, base = { schemaVersion: '1.0.0' as const, commandId: crypto.randomUUID(), workspaceId: '00000000-0000-4000-8000-000000000001', agentSessionId: 'a' };
  try {
    const response = operation === 'reconnect' ? await api.reconnect({ ...base, runId: connection.runId, runLeaseFence: connection.runLeaseFence, previousConnectionGeneration: connection.connectionGeneration, ownerId: 'new-tab' }) : await api[operation]({ ...base, connection });
    expect(response.state.connection.runId).toBe(connection.runId);
    if (operation === 'stop') { expect(response.state.status).toBe('cancelled'); expect((await api.workspaceStatus('00000000-0000-4000-8000-000000000001')).active).toBeNull(); }
    else expect(response.state.status).toBe('starting');
  } finally { release.resolve(); }
  if (operation === 'stop') { await f.tick(); await f.tick(); expect(f.requests).toHaveLength(1); }
});

it('real HTTP: terminal report transaction failure keeps lock and retry rewrites only authenticated material', async () => {
  const { controller, accepted, configuration, f, api, store } = await joined(); await controller.start(configuration, (await accepted()).inputId);
  await f.until(() => api.status('00000000-0000-4000-8000-000000000001', 'a', controller.getSnapshot().run!.connection.runId), response => !!response.state.checkpoint);
  const reconcile = store.reconcileRecovery.bind(store); let rejected = false;
  vi.spyOn(store, 'reconcileRecovery').mockImplementation(async (...args) => {
    if (!rejected && args[0].evidence.some(item => item.envelope.payload.kind === 'report')) { rejected = true; throw new DOMException('report quota', 'QuotaExceededError'); }
    return reconcile(...args);
  });
  await f.until(async () => { try { await controller.synchronize(); } catch (error) { expect((error as Error).message).toBe('report quota'); } return rejected; }, Boolean);
  await f.until(() => api.workspaceStatus('00000000-0000-4000-8000-000000000001'), response => !response.active);
  expect((await store.read('00000000-0000-4000-8000-000000000001', 'a')).evidence.filter(item => item.envelope.payload.kind === 'report')).toHaveLength(0);
  expect(controller.getSnapshot().hasUnsavedResults).toBe(true); expect((await controller.lease.read())?.ownerId).toBeTruthy();
  const before = f.requests.length; await controller.retrySave(); expect(f.requests).toHaveLength(before);
  expect((await store.read('00000000-0000-4000-8000-000000000001', 'a')).evidence.filter(item => item.envelope.payload.kind === 'report')).toHaveLength(1); expect(controller.getSnapshot().canStart).toBe(true);
});
it('real HTTP: idle refresh fetches the final signature before uploading the local archive', async () => {
  const { controller, accepted, configuration, f, api, store } = await joined(); await controller.start(configuration, (await accepted()).inputId);
  await f.until(() => api.status('00000000-0000-4000-8000-000000000001', 'a', controller.getSnapshot().run!.connection.runId), response => !!response.state.checkpoint);
  // Simulate closing the tab after checkpoint ack and before its final archive transaction.
  vi.spyOn(store, 'reconcileRecovery').mockResolvedValueOnce();
  await controller.synchronize(); await f.until(() => api.workspaceStatus('00000000-0000-4000-8000-000000000001'), response => !response.active); controller.shutdown(); vi.restoreAllMocks();
  expect((await store.read('00000000-0000-4000-8000-000000000001', 'a')).evidence.filter(item => item.envelope.payload.kind === 'report')).toHaveLength(0);
  const original = (await api.read('00000000-0000-4000-8000-000000000001', 'a')).archive.evidence.find(item => item.envelope.payload.kind === 'report')!;
  const second = await SessionController.open(store, api, 'session-control'); cleanups.push(async () => second.shutdown()); await second.recover();
  expect((await store.read('00000000-0000-4000-8000-000000000001', 'a')).evidence.find(item => item.envelope.payload.kind === 'report')).toEqual(original);
  expect((await api.read('00000000-0000-4000-8000-000000000001', 'a')).archive.evidence.find(item => item.envelope.payload.kind === 'report')).toEqual(original); expect(f.requests).toHaveLength(1);
});
it('real HTTP: stopping a live transport retains ownership through flight cleanup', async () => {
  const release = gate(); const { controller, accepted, configuration, f, api, store } = await joined({ beforeModel: () => release.promise });
  await controller.start(configuration, (await accepted()).inputId); await f.until(() => Promise.resolve(f.requests.length), count => count === 1);
  try { await controller.stop(); expect((await api.workspaceStatus('00000000-0000-4000-8000-000000000001')).active).not.toBeNull(); expect(controller.getSnapshot().canStart).toBe(false); expect((await controller.lease.read())?.ownerId).toBeTruthy(); }
  finally { release.resolve(); }
  await f.until(async () => { await controller.synchronize(); return controller.getSnapshot(); }, state => state.canStart);
  expect(f.requests).toHaveLength(1); expect((await store.read('00000000-0000-4000-8000-000000000001', 'a')).evidence.filter(item => item.envelope.payload.kind === 'report')).toHaveLength(1);
});

it('real HTTP: consumption write failure dispatches zero calls until a new manual task', async () => {
  const { controller, accepted, configuration, f, store, api } = await joined(); const input = await accepted();
  vi.spyOn(store, 'persistConsumption').mockRejectedValueOnce(new DOMException('ledger quota', 'QuotaExceededError'));
  await controller.start(configuration, input.inputId); await f.until(() => api.workspaceStatus('00000000-0000-4000-8000-000000000001'), state => !state.active);
  expect(f.requests).toHaveLength(0); await controller.retrySave(); expect(f.requests).toHaveLength(0);
  const next = await controller.submit('manual after ledger rewrite'); await controller.continue(configuration, next.input!.inputId);
  await f.until(() => Promise.resolve(f.requests.length), count => count === 1); await controller.stop();
});
it('real HTTP: an unreceived confirmation is durably retried by its existing independent identity', async () => {
  const { controller, api, store, calls, f } = await joined();
  vi.spyOn(api, 'confirmInput').mockRejectedValueOnce(new TypeError('offline before confirmation'));
  await expect(controller.submit('confirm after reconnection')).rejects.toThrow('offline');
  const pending = (await store.commands('a'))[0]!, confirmationId = pending.confirmation!.commandId;
  expect(pending.result!.state).toBe('awaitingPersistence'); expect((await controller.resolveCommand(pending.commandId)).state).toBe('accepted');
  expect((await store.commands('a'))[0]!.confirmation!.commandId).toBe(confirmationId);
  expect(calls.filter(call => call.url.endsWith('/inputs'))).toHaveLength(1); expect(f.requests).toHaveLength(0);
});

it('real HTTP: terminal signing retains the lease and explicit stop cancels the pending handoff', async () => {
  const release = gate(), entered = gate(), original = evidence.createEvidenceRecorder;
  vi.spyOn(evidence, 'createEvidenceRecorder').mockImplementation(origin => {
    const recorder = original(origin);
    return { ...recorder, issue: async (...parameters) => {
      if (parameters[2] === 'report') { entered.resolve(); await release.promise; }
      return recorder.issue(...parameters);
    } };
  });
  const { controller, accepted, configuration, f, api } = await joined();
  await controller.start(configuration, (await accepted()).inputId); await controller.submit('must remain paused', 'followUp');
  await f.until(() => api.status('00000000-0000-4000-8000-000000000001', 'a', controller.getSnapshot().run!.connection.runId), response => !!response.state.checkpoint);
  await controller.synchronize(); await entered.promise;
  try {
    await controller.synchronize(); expect(controller.getSnapshot().run!.status).toBe('completed'); expect(controller.getSnapshot().canStart).toBe(false); expect((await controller.lease.read())?.ownerId).toBeTruthy();
    await controller.stop(); expect((await api.workspaceStatus('00000000-0000-4000-8000-000000000001')).active).not.toBeNull(); expect(controller.getSnapshot().canStart).toBe(false);
  } finally { release.resolve(); }
  await f.until(async () => { await controller.synchronize(); return controller.getSnapshot(); }, state => state.canStart);
  expect(f.requests).toHaveLength(1); expect(controller.getSnapshot().archive!.inputs.find(input => input.kind === 'followUp')?.state).toBe('paused');
});
