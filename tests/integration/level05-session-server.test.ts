import { afterEach, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { SessionArchiveSchema } from '@agent-learning/contracts';
import { sessionContentDigest } from '../../packages/authoring/src';
import type { SubmissionSnapshot } from '@agent-learning/contracts';
import { sessionKernelFixture } from '../../packages/authoring/fixtures/session';
import { buildLoopInput } from '../../packages/levels/src';
import { solvedBuildLoop } from '../fixtures/level04/application';
import { createArchiveAuthenticator } from '../../apps/server/src/agent-sessions/authentication';
import { sessionApplicationFixture } from '../fixtures/level05/application';

const fixtures: Awaited<ReturnType<typeof sessionApplicationFixture>>[] = [];
afterEach(async () => { for (const fixture of fixtures.splice(0)) await fixture.cleanup(); });
async function fixture(options: Parameters<typeof sessionApplicationFixture>[0] = {}) { const result = await sessionApplicationFixture(options); fixtures.push(result); return result; }
function gate() { let release!: () => void; const wait = new Promise<void>(resolve => { release = resolve; }); return { wait, release }; }
describe('actual session HTTP coordination', () => {
  it.each(['stop', 'rejectPersistence'] as const)('closes automatic continuation in the terminal-to-signature window: %s', async operation => {
    const signing = gate(), reached = gate(); const f = await fixture({ beforeTerminalArchive: async () => { reached.release(); await signing.wait; } });
    await f.create(); const initial = await f.add(); const first = await f.start(initial.inputId); await f.add('followUp', 'must remain paused', first.state.connection); await f.finish(first.state.connection); await reached.wait;
    const prefix = `/api/v1/agent-sessions/a/runs/${first.state.connection.runId}`;
    const response = await f.send(`${prefix}/${operation === 'stop' ? 'stop' : 'persistence-failure'}`, operation === 'stop' ? { ...f.base(), connection: first.state.connection } : { commandId: randomUUID(), connection: first.state.connection, checkpointId: null, consumptionId: null, reason: 'transaction' });
    expect(response.statusCode, response.body).toBe(200); expect(response.json().state.queuePaused).toBe(true);
    expect((await f.send('/api/v1/workspaces/workspace/session-run')).json().active.connection.runId).toBe(first.state.connection.runId); expect(f.requests).toHaveLength(1);
    signing.release(); await f.until(() => f.send('/api/v1/workspaces/workspace/session-run'), value => value.json().active === null);
    expect(f.requests).toHaveLength(1); expect((await f.send('/api/v1/agent-sessions/a?workspaceId=workspace')).json().archive.inputs.find((input: { kind: string }) => input.kind === 'followUp').state).toBe('paused');
  });
  it('returns and stops the real successor if the old terminal connection loses allocation race', async () => {
    const preparing = gate(), reached = gate(); let count = 0;
    const f = await fixture({ beforePrepared: async () => { if (++count === 2) { reached.release(); await preparing.wait; } } });
    await f.create(); const initial = await f.add(); const first = await f.start(initial.inputId); await f.add('followUp', 'successor', first.state.connection); await f.finish(first.state.connection); await reached.wait;
    const active = (await f.send('/api/v1/workspaces/workspace/session-run')).json().active.connection;
    const stopped = await f.send(`/api/v1/agent-sessions/a/runs/${first.state.connection.runId}/stop`, { ...f.base(), connection: first.state.connection });
    expect(stopped.statusCode, stopped.body).toBe(200); expect(stopped.json().state.connection.runId).toBe(active.runId); expect(stopped.json().state.status).toBe('cancelled');
    preparing.release(); await f.tick(); await f.tick(); expect(f.requests).toHaveLength(1); expect((await f.send('/api/v1/workspaces/workspace/session-run')).json().active).toBe(null);
  });
  it.each(['heartbeat', 'stop', 'reconnect'] as const)('controls a slowly preparing automatic successor through its exact starting identity: %s', async operation => {
    const prepared = gate(), reached = gate(); let count = 0, now = Date.now();
    const f = await fixture({ now: () => now, beforePrepared: async () => { if (++count === 2) { reached.release(); await prepared.wait; } } });
    await f.create(); const initial = await f.add(); const first = await f.start(initial.inputId); await f.add('followUp', 'next task', first.state.connection); await f.finish(first.state.connection); await reached.wait;
    let connection = (await f.send('/api/v1/workspaces/workspace/session-run')).json().active.connection;
    expect(connection.runId).toMatch(/^starting-/); expect(f.requests).toHaveLength(1);
    const prefix = `/api/v1/agent-sessions/a/runs/${connection.runId}`;
    if (operation === 'heartbeat') {
      now += 14_000; const heartbeat = await f.send(`${prefix}/heartbeat`, { ...f.base(), connection }); expect(heartbeat.statusCode, heartbeat.body).toBe(200);
      now += 14_000; f.sweepAgentSessions(); expect((await f.send('/api/v1/workspaces/workspace/session-run')).json().active.queuePaused).toBe(false);
    } else if (operation === 'reconnect') {
      const response = await f.send(`${prefix}/reconnect`, { ...f.base(), runId: connection.runId, runLeaseFence: connection.runLeaseFence, previousConnectionGeneration: connection.connectionGeneration, ownerId: 'fresh-tab' }); expect(response.statusCode, response.body).toBe(200);
      const old = connection; connection = response.json().state.connection; expect(connection.connectionGeneration).toBe(old.connectionGeneration + 1);
      expect((await f.send(`${prefix}/heartbeat`, { ...f.base(), connection: old })).json().error.code).toBe('SESSION_CONNECTION_STALE');
    }
    const stopped = await f.send(`${prefix}/stop`, { ...f.base(), connection }); expect(stopped.statusCode, stopped.body).toBe(200); expect(stopped.json().state.status).toBe('cancelled');
    prepared.release(); await f.tick(); await f.tick(); expect(f.requests).toHaveLength(1); expect((await f.send('/api/v1/workspaces/workspace/session-run')).json().active).toBe(null);
  });
  it('reports absent saved terminal material as not ready without calling a submission check or dispatching', async () => {
    let checks = 0; const f = await fixture({ submissionService: { check() { checks++; throw Error('must not reach incomplete snapshot'); } } });
    await f.create(); await f.create('b', 'conditionals');
    const response = await f.send('/api/v1/submissions', { schemaVersion: '1.0.0', commandId: randomUUID(), workspaceId: 'workspace', arithmetic: { agentSessionId: 'a', finalRunId: 'missing-a', exerciseRunId: 'missing-exercise-a' }, conditionals: { agentSessionId: 'b', finalRunId: 'missing-b', exerciseRunId: 'missing-exercise-b' }, configurationFingerprint: f.fingerprint });
    expect(response.statusCode).toBe(409); expect(response.json().error.code).toBe('SESSION_NOT_SAVED'); expect(checks).toBe(0); expect(f.requests).toHaveLength(0); expect(f.toolRequests).toHaveLength(0);
  });
  it('settles a preparing start cancellation without a placeholder handle and blocks its late dispatch', async () => {
    const prepared = gate(), reached = gate(); const f = await fixture({ beforePrepared: async () => { reached.release(); await prepared.wait; } });
    await f.create(); const input = await f.add(); const body = f.startBody(input.inputId), pending = f.send('/api/v1/agent-sessions/a/runs', body); await reached.wait;
    const cancelled = await f.send(`/api/v1/agent-sessions/a/start-commands/${body.commandId}/cancel`, { ...f.base(), startCommandId: body.commandId }); expect(cancelled.json()).toMatchObject({ state: null, settled: true });
    prepared.release(); const original = await pending; expect(original.json().error.code).toBe('SESSION_RUN_ENDED'); expect(f.requests).toHaveLength(0); expect((await f.send('/api/v1/workspaces/workspace/session-run')).json().active).toBe(null);
  });
  it('linearizes edit-before-consumption, rejects the old durable revision, and exposes command outcomes', async () => {
    const f = await fixture(); await f.create(); const initial = await f.add(); const started = await f.start(initial.inputId);
    await f.acknowledge(await f.until(() => f.status(started.state.connection), state => !!state.state.consumption));
    const checkpoint = await f.until(() => f.status(started.state.connection), state => !!state.state.checkpoint);
    const preparedBody = { ...f.base(), inputId: randomUUID(), kind: 'supplement', source: 'manual', text: 'old-text', connection: started.state.connection, locallyPersisted: true };
    const prepared = await f.send('/api/v1/agent-sessions/a/inputs', preparedBody); const input = prepared.json().input;
    const editBody = { ...f.base(), inputId: input.inputId, expectedRevision: 0, text: 'winning-edit', connection: started.state.connection };
    const edited = await f.send(`/api/v1/agent-sessions/a/inputs/${input.inputId}/edit`, editBody); expect(edited.json().input.revision).toBe(1);
    const stale = await f.send(`/api/v1/agent-sessions/a/inputs/${input.inputId}/confirm`, { ...f.base(), inputId: input.inputId, revision: 0, sequence: input.sequence, persisted: true }); expect(stale.json().error.code).toBe('SESSION_REVISION_CONFLICT');
    const confirmed = await f.send(`/api/v1/agent-sessions/a/inputs/${input.inputId}/confirm`, { ...f.base(), inputId: input.inputId, revision: 1, sequence: input.sequence, persisted: true }); expect(confirmed.statusCode).toBe(200);
    const replay = await f.send(`/api/v1/agent-sessions/a/inputs/${input.inputId}/edit`, editBody); expect(replay.statusCode).toBe(200);
    const conflict = await f.send(`/api/v1/agent-sessions/a/inputs/${input.inputId}/edit`, { ...editBody, text: 'other-body' }); expect(conflict.json().error.code).toBe('SESSION_COMMAND_CONFLICT');
    const command = await f.send(`/api/v1/agent-sessions/a/commands/${preparedBody.commandId}?schemaVersion=1.0.0&workspaceId=workspace`); expect(command.json().input.text).toBe('winning-edit');
    await f.acknowledge(checkpoint); await f.finish(started.state.connection); expect(f.requests[1]!.at(-1)!.content).toBe('winning-edit');
  });
  it('replays an identical save acknowledgement after its HTTP result was lost', async () => {
    const f = await fixture(); await f.create(); const input = await f.add(); const started = await f.start(input.inputId);
    await f.acknowledge(await f.until(() => f.status(started.state.connection), state => !!state.state.consumption));
    const state = await f.until(() => f.status(started.state.connection), state => !!state.state.checkpoint), cp = state.state.checkpoint!, connection = state.state.connection;
    const prefix = `/api/v1/agent-sessions/a/runs/${connection.runId}/checkpoints/${cp.checkpointId}`;
    const bundle = (await f.send(`${prefix}?workspaceId=workspace&runLeaseFence=1&connectionGeneration=1`)).json().bundle;
    const body = { commandId: randomUUID(), acknowledgement: { ...connection, checkpointId: cp.checkpointId, digest: cp.digest, revision: cp.nextRevision, persisted: true }, archiveDigest: bundle.archiveDigest };
    const first = await f.send(`${prefix}/confirm`, body); await f.finish(connection); const retry = await f.send(`${prefix}/confirm`, body); expect(retry.json()).toEqual(first.json()); expect(f.requests).toHaveLength(1);
  });
  it('pauses on disconnect, preserves the original Run on reconnect, and interrupts after grace without reviving it', async () => {
    let current = Date.now(); const f = await fixture({ now: () => current }); await f.create(); const input = await f.add(); const started = await f.start(input.inputId); await f.add('followUp', 'paused-on-disconnect', started.state.connection);
    current += 16_000; f.sweepAgentSessions();
    const paused = await f.status(started.state.connection); expect(paused.state.queuePaused).toBe(true); expect(f.requests).toHaveLength(0);
    const reconnect = await f.send(`/api/v1/agent-sessions/a/runs/${started.state.connection.runId}/reconnect`, { ...f.base(), runId: started.state.connection.runId, runLeaseFence: 1, previousConnectionGeneration: 1, ownerId: 'refreshed' }); expect(reconnect.statusCode).toBe(200); expect(reconnect.json().state.connection.runId).toBe(started.state.connection.runId);
    await f.finish(reconnect.json().state.connection); expect(f.requests).toHaveLength(1);
    await f.until(() => f.send('/api/v1/workspaces/workspace/session-run'), response => response.json().active === null);
    const secondInput = await f.add('initial', 'next-manual'); const second = await f.start(secondInput.inputId, 'a', 2, 1);
    current += 46_000; f.sweepAgentSessions(); await f.tick();
    const ended = await f.status(second.state.connection); expect(ended.report?.status).toBe('interrupted');
    const stale = await f.send(`/api/v1/agent-sessions/a/runs/${second.state.connection.runId}/reconnect`, { ...f.base(), runId: second.state.connection.runId, runLeaseFence: 2, previousConnectionGeneration: 1, ownerId: 'late' }); expect(stale.json().error.code).toBe('SESSION_RUN_ENDED'); expect(f.requests).toHaveLength(1);
  });
  it('fails a connected durable acknowledgement at its deadline and rejects expired credential sessions', async () => {
    let current = Date.now(); const f = await fixture({ now: () => current }); await f.create(); const input = await f.add(); const started = await f.start(input.inputId);
    await f.until(() => f.status(started.state.connection), state => !!state.state.consumption);
    for (let n = 0; n < 6; n++) { current += 5_000; const heartbeat = await f.send(`/api/v1/agent-sessions/a/runs/${started.state.connection.runId}/heartbeat`, { ...f.base(), connection: started.state.connection }); expect(heartbeat.statusCode, heartbeat.body).toBe(200); f.sweepAgentSessions(); }
    await f.tick(); const failed = await f.status(started.state.connection); expect(failed.report?.status).toBe('interrupted'); expect(failed.report?.diagnostics.some(item => item.code === 'SESSION_SAVE_TIMEOUT')).toBe(true); expect(f.requests).toHaveLength(0);
    current += 8 * 60 * 60_000; f.sweepSessions(); const expired = await f.send('/api/v1/agent-sessions/a?workspaceId=workspace'); expect(expired.statusCode).toBe(401);
  });
  it('restores canonical UTF-8 chunks and rejects changed chunk/whole digests with independent body limits', async () => {
    const f = await fixture(); await f.create(); const archive = SessionArchiveSchema.parse((await f.send('/api/v1/agent-sessions/a?workspaceId=workspace')).json().archive);
    const text = JSON.stringify(archive), uploadId = randomUUID(), base = { ...f.base(), uploadId, totalBytes: Buffer.byteLength(text), chunkCount: 2, digest: await sessionContentDigest(archive) };
    const begin = await f.send('/api/v1/agent-sessions/a/archive-uploads', base); expect(begin.statusCode).toBe(200);
    const chunks = [text.slice(0, text.length / 2), text.slice(text.length / 2)];
    for (let index = 0; index < chunks.length; index++) { const chunk = chunks[index]!; const response = await f.send(`/api/v1/agent-sessions/a/archive-uploads/${uploadId}/chunks/${index}`, { workspaceId: 'workspace', agentSessionId: 'a', uploadId, index, text: chunk, digest: await sessionContentDigest(chunk) }); expect(response.statusCode, response.body).toBe(200); }
    const conflict = await f.send(`/api/v1/agent-sessions/a/archive-uploads/${uploadId}/chunks/0`, { workspaceId: 'workspace', agentSessionId: 'a', uploadId, index: 0, text: 'changed', digest: await sessionContentDigest('changed') }); expect(conflict.json().error.code).toBe('SESSION_COMMAND_CONFLICT');
    const completed = await f.send(`/api/v1/agent-sessions/a/archive-uploads/${uploadId}/complete`, { workspaceId: 'workspace', agentSessionId: 'a', uploadId, commandId: randomUUID() }); expect(completed.statusCode, completed.body).toBe(200);
    const large = await f.send('/api/v1/agent-sessions/a/archive-uploads', { ...base, commandId: randomUUID(), uploadId: randomUUID(), extra: 'x'.repeat(600_000) }); expect(large.statusCode).toBe(400);
    const old = await f.send('/api/v1/compile', { protocolVersion: '1.0.0', levelId: 'build-loop', levelVersion: '1.0.0', solution: { padding: 'x'.repeat(600_000) } }); expect(old.statusCode).toBe(413);
  });
  it('submits only fixed authenticated selected works while retaining older history with its original fingerprint', async () => {
    const oldSolution = sessionKernelFixture(); const oldModel = oldSolution.bindings[0]!; if (oldModel.kind === 'model') oldModel.options.temperature = 0.1;
    const old = await fixture({ solution: oldSolution }); await old.create(); const initial = await old.add('initial', 'old-R2'); const oldRun = await old.start(initial.inputId); await old.finish(oldRun.state.connection);
    await old.until(() => old.send('/api/v1/workspaces/workspace/session-run'), response => response.json().active === null);
    const oldArchive = (await old.send('/api/v1/agent-sessions/a?workspaceId=workspace')).json().archive;
    const currentSolution = sessionKernelFixture(); const currentModel = currentSolution.bindings[0]!; if (currentModel.kind === 'model') currentModel.options.temperature = 0.7;
    const checked: Readonly<SubmissionSnapshot>[] = [];
    const f = await fixture({ directory: old.directory, solution: currentSolution, submissionService: { check(snapshot) { checked.push(snapshot); const result = (topic: 'arithmetic' | 'conditionals') => ({ topic, agentSessionId: snapshot[topic].agentSessionId, runId: snapshot[topic].finalRunId, status: 'incomplete' as const, diagnostics: [], freeTextSemanticsVerified: false as const }); return { report: { schemaVersion: '1.0.0', submissionId: snapshot.submissionId, reportId: 'pure-check', configurationFingerprint: snapshot.configurationFingerprint, status: 'incomplete', arithmetic: result('arithmetic'), conditionals: result('conditionals'), createdAt: new Date().toISOString() }, evaluationReport: null }; } } });
    expect((await f.send('/api/v1/agent-sessions/a/restore', { ...f.base(), archive: oldArchive })).statusCode).toBe(200); await f.create('b', 'conditionals');
    const run = async (id: string, fence: number, revision: number, text: string) => { const input = await f.add('initial', text, null, id); const started = await f.start(input.inputId, id, fence, revision); await f.finish(started.state.connection); await f.until(() => f.send('/api/v1/workspaces/workspace/session-run'), response => response.json().active === null); return started.state.connection.runId; };
    const arithmeticExercise = await run('a', 2, 1, 'exercise-A'), arithmeticFinal = await run('a', 3, 2, 'final-A');
    const conditionalsExercise = await run('b', 4, 0, 'exercise-B'), conditionalsFinal = await run('b', 5, 1, 'final-B');
    const request = { schemaVersion: '1.0.0', commandId: randomUUID(), workspaceId: 'workspace', arithmetic: { agentSessionId: 'a', finalRunId: arithmeticFinal, exerciseRunId: arithmeticExercise }, conditionals: { agentSessionId: 'b', finalRunId: conditionalsFinal, exerciseRunId: conditionalsExercise }, configurationFingerprint: f.fingerprint };
    const calls = f.requests.length;
    const submitted = await f.send('/api/v1/submissions', request); expect(submitted.statusCode, submitted.body).toBe(200); expect(checked).toHaveLength(1); expect(f.requests).toHaveLength(calls);
    expect(checked[0]!.arithmetic.evidence.some(item => item.envelope.payload.configurationFingerprint === old.fingerprint)).toBe(true);
    expect(checked[0]!.arithmetic.finalRequest.messages.some(message => message.role === 'user' && message.content === 'old-R2')).toBe(true);
    expect((await f.send('/api/v1/submissions', request)).json().snapshot.submissionId).toBe(submitted.json().snapshot.submissionId); expect(checked).toHaveLength(1);
    const wrong = await f.send('/api/v1/submissions', { ...request, commandId: randomUUID(), configurationFingerprint: old.fingerprint }); expect(wrong.json().error.code).toBe('SESSION_EVIDENCE_INVALID'); expect(checked).toHaveLength(1);
  });
  it('retains the workspace while a stopped actual adapter is still cleaning up and closes an unknown-start cancellation', async () => {
    const model = gate(); const f = await fixture({ beforeModel: () => model.wait }); await f.create(); const initial = await f.add(); const body = f.startBody(initial.inputId);
    const startedResponse = await f.send('/api/v1/agent-sessions/a/runs', body); const started = startedResponse.json();
    await f.acknowledge(await f.until(() => f.status(started.state.connection), state => !!state.state.consumption)); await f.until(async () => f.requests.length, count => count === 1);
    const cancel = await f.send(`/api/v1/agent-sessions/a/start-commands/${body.commandId}/cancel`, { ...f.base(), startCommandId: body.commandId }); expect(cancel.json().settled).toBe(false); expect(cancel.json().state.connection.runId).toBe(started.state.connection.runId);
    const pending = await f.send('/api/v1/workspaces/workspace/session-run'); expect(pending.json().active.lease.phase).toBe('stopping');
    const another = await f.send('/api/v1/agent-sessions/a/runs', { ...f.startBody(initial.inputId, 'a', 2), expectedRevision: 0 }); expect(another.json().error.code).toBe('SESSION_WORKSPACE_ACTIVE');
    model.release(); await f.until(() => f.send('/api/v1/workspaces/workspace/session-run'), response => response.json().active === null);
    const archive = (await f.send('/api/v1/agent-sessions/a?workspaceId=workspace')).json().archive;
    const restarted = await fixture({ directory: f.directory }); await restarted.send('/api/v1/agent-sessions/a/restore', { ...restarted.base(), archive });
    const late = await restarted.send('/api/v1/agent-sessions/a/runs', { ...body, bindingRefs: restarted.startBody(initial.inputId).bindingRefs, runLeaseFence: 2 }); expect(late.json().error.code).toBe('SESSION_RUN_ENDED'); expect(restarted.requests).toHaveLength(0);
  });
  it('does not allow an Agent start to bypass an active headerless legacy run even after legacy cancel', async () => {
    const model = gate(); const f = await fixture({ beforeModel: () => model.wait }); await f.create(); const initial = await f.add();
    const { 'x-agent-workspace-id': _workspace, ...headers } = f.headers;
    const oldBody = { protocolVersion: '1.0.0', requestId: randomUUID(), levelId: 'build-loop', levelVersion: '1.0.0', purpose: 'teaching', input: buildLoopInput(1), solution: solvedBuildLoop(1), bindingRefs: f.startBody(initial.inputId).bindingRefs.map(ref => ({ ...ref, bindingId: ref.bindingId === 'web' ? 'webpage' : ref.bindingId })) };
    const response = await f.app.inject({ method: 'POST', url: '/api/v1/runs', headers: { ...headers, 'content-type': 'application/json' }, payload: JSON.stringify(oldBody) }); expect(response.statusCode, response.body).toBe(200);
    await f.until(async () => f.requests.length, count => count === 1);
    const runId = response.json().handle.runId;
    let cancelled = false;
    const cancelling = f.send(`/api/v1/runs/${runId}/cancel`, { protocolVersion: '1.0.0', requestId: randomUUID() }).then(response => { cancelled = true; return response; });
    await f.tick(); expect(cancelled).toBe(false);
    const denied = await f.send('/api/v1/agent-sessions/a/runs', f.startBody(initial.inputId)); expect(denied.json().error.code).toBe('SESSION_WORKSPACE_ACTIVE');
    expect(cancelled).toBe(false); model.release(); expect((await cancelling).statusCode).toBe(200);
    const resumed = await f.start(initial.inputId); await f.finish(resumed.state.connection);
  });
  it('starts three independent follow-ups and pauses a fourth without resetting the chain counter', async () => {
    const f = await fixture(); await f.create(); const initial = await f.add(); let run = await f.start(initial.inputId);
    for (let n = 1; n <= 3; n++) await f.add('followUp', `task-${n}`, run.state.connection);
    const overflow = await f.send('/api/v1/agent-sessions/a/inputs', { ...f.base(), inputId: randomUUID(), kind: 'followUp', text: 'queue-overflow', source: 'manual', connection: run.state.connection, locallyPersisted: true }); expect(overflow.json().error.code).toBe('SESSION_QUEUE_FULL');
    const ids = [run.state.connection.runId];
    for (let n = 0; n < 4; n++) {
      await f.finish(run.state.connection);
      if (n < 3) {
        const active = await f.until(() => f.send('/api/v1/workspaces/workspace/session-run'), response => !!response.json().active && !response.json().active.connection.runId.startsWith('starting-') && response.json().active.connection.runId !== run.state.connection.runId);
        run = await f.status(active.json().active.connection); ids.push(run.state.connection.runId);
        if (n === 0) await f.add('followUp', 'fourth-follow-up', run.state.connection);
      }
    }
    await f.until(() => f.send('/api/v1/workspaces/workspace/session-run'), response => response.json().active === null);
    const archive = SessionArchiveSchema.parse((await f.send('/api/v1/agent-sessions/a?workspaceId=workspace')).json().archive);
    expect(new Set(ids).size).toBe(4); expect(archive.reports).toHaveLength(4); expect(archive.reports.map(report => report.budget.modelCalls)).toEqual([1, 1, 1, 1]); expect(f.requests).toHaveLength(4);
    expect(archive.inputs.find(input => input.text === 'fourth-follow-up')?.state).toBe('paused');
    expect(archive.inputs.filter(input => input.state === 'consumed')).toHaveLength(4);
  });
  it('consumes a confirmed supplement after the saved answer, preserves roles, and rejects an edit after consumption', async () => {
    const f = await fixture(); await f.create(); const input = await f.add(); const started = await f.start(input.inputId);
    await f.acknowledge(await f.until(() => f.status(started.state.connection), state => !!state.state.consumption));
    const checkpoint = await f.until(() => f.status(started.state.connection), state => !!state.state.checkpoint);
    const supplement = await f.add('supplement', 'extra-user', started.state.connection); await f.acknowledge(checkpoint);
    const consumed = await f.until(() => f.status(started.state.connection), state => !!state.state.consumption);
    const edit = await f.send(`/api/v1/agent-sessions/a/inputs/${supplement.inputId}/edit`, { ...f.base(), inputId: supplement.inputId, expectedRevision: 0, text: 'too-late', connection: started.state.connection }); expect(edit.json().error.code).toBe('SESSION_INPUT_CONSUMED');
    await f.acknowledge(consumed); await f.finish(started.state.connection);
    expect(f.requests).toHaveLength(2); expect(f.requests[1]!.slice(-2)).toEqual([{ role: 'assistant', content: 'answer-0' }, { role: 'user', content: 'extra-user' }]);
  });
  it('atomically closes only an ordinary empty supplement boundary before terminal/nextTask', async () => {
    const boundary = gate(), arrived = gate();
    const f = await fixture({ afterSupplementBoundary: async kind => { if (kind === 'ordinaryEmpty') { arrived.release(); await boundary.wait; } } });
    await f.create(); const input = await f.add(); const started = await f.start(input.inputId);
    await f.acknowledge(await f.until(() => f.status(started.state.connection), state => !!state.state.consumption));
    await f.acknowledge(await f.until(() => f.status(started.state.connection), state => !!state.state.checkpoint)); await arrived.wait;
    const response = await f.send('/api/v1/agent-sessions/a/inputs', { ...f.base(), inputId: randomUUID(), kind: 'supplement', source: 'manual', text: 'retained-not-submitted', connection: started.state.connection, locallyPersisted: true });
    expect(response.json().error.code).toBe('SESSION_RUN_ENDED'); expect(f.requests).toHaveLength(1); boundary.release(); await f.finish(started.state.connection);
  });
  it('keeps toolBatch empty boundaries open and saves recoverable tool errors as full groups', async () => {
    const boundary = gate(), arrived = gate();
    const f = await fixture({ toolStatus: 404, steps: [{ urls: ['https://docs.python.org/3/tutorial/introduction.html'] }, { text: 'recovered' }], afterSupplementBoundary: async kind => { if (kind === 'toolBatch') { arrived.release(); await boundary.wait; } } });
    await f.create(); const input = await f.add(); const started = await f.start(input.inputId);
    await f.acknowledge(await f.until(() => f.status(started.state.connection), state => !!state.state.consumption));
    await f.acknowledge(await f.until(() => f.status(started.state.connection), state => !!state.state.checkpoint)); await arrived.wait;
    await f.add('supplement', 'after-tool-empty', started.state.connection); boundary.release(); await f.finish(started.state.connection);
    expect(f.requests).toHaveLength(3);
    const archive = SessionArchiveSchema.parse((await f.send('/api/v1/agent-sessions/a?workspaceId=workspace')).json().archive);
    expect(archive.history.groups[0]!.kind).toBe('toolBatch'); expect(archive.history.groups[0]!.messages.at(-1)!.role).toBe('tool');
    expect(archive.evidence.some(item => item.envelope.payload.kind === 'call' && item.envelope.payload.callId === archive.history.groups[0]!.callId)).toBe(true);
  });
  it('requires durable consumption before send, atomically saves content, and recovers authenticated history after restart', async () => {
    const f = await fixture(); await f.create(); const input = await f.add(); const started = await f.start(input.inputId);
    const pending = await f.until(() => f.status(started.state.connection), state => !!state.state.consumption);
    expect(f.requests).toHaveLength(0); await f.acknowledge(pending);
    const checkpoint = await f.until(() => f.status(started.state.connection), state => !!state.state.checkpoint);
    expect(f.requests).toHaveLength(1); expect(checkpoint.state.checkpoint!.group.messages[0]).toEqual({ role: 'user', content: 'initial' });
    await f.acknowledge(checkpoint); const terminal = await f.finish(started.state.connection); expect(terminal.report?.status).toBe('completed');
    await f.until(() => f.send('/api/v1/workspaces/workspace/session-run'), response => response.json().active === null);
    const archive = SessionArchiveSchema.parse((await f.send('/api/v1/agent-sessions/a?workspaceId=workspace')).json().archive);
    expect(archive.inputs[0]!.effectiveCallId).toBe(terminal.report!.calls[0]!.callId);
    const fresh = await fixture({ directory: f.directory });
    const restored = await fresh.send('/api/v1/agent-sessions/a/restore', { ...fresh.base(), archive }); expect(restored.statusCode).toBe(200); expect(restored.json().unverifiableEnvelopeIds).toEqual([]);
    const old = await fresh.send(`/api/v1/agent-sessions/a/runs/${started.state.connection.runId}?workspaceId=workspace`); expect(old.json().error.code).toBe('SESSION_RUN_ENDED');
    const bad = structuredClone(archive); bad.evidence[0]!.content.changed = true;
    const rejected = await fresh.send('/api/v1/agent-sessions/a/restore', { ...fresh.base(), archive: bad }); expect(rejected.statusCode).toBe(200); expect(rejected.json().unverifiableEnvelopeIds.length).toBeGreaterThan(0); expect(rejected.json().archive.history.unverifiableGroupIds.length).toBeGreaterThan(0);
  });
  it('seals failed persistence before the next model dispatch and pauses pending tasks', async () => {
    const f = await fixture({ steps: [{ urls: ['https://docs.python.org/3/tutorial/introduction.html'] }, { text: 'after-tool' }] }); await f.create(); const initial = await f.add(); const started = await f.start(initial.inputId);
    await f.add('followUp', 'later', started.state.connection);
    const pending = await f.until(() => f.status(started.state.connection), state => !!state.state.consumption); await f.acknowledge(pending);
    const checkpoint = await f.until(() => f.status(started.state.connection), state => !!state.state.checkpoint);
    const result = await f.send(`/api/v1/agent-sessions/a/runs/${started.state.connection.runId}/persistence-failure`, { commandId: randomUUID(), connection: checkpoint.state.connection, checkpointId: checkpoint.state.checkpoint!.checkpointId, consumptionId: null, reason: 'quota' }); expect(result.statusCode).toBe(200);
    await f.until(() => f.status(started.state.connection), state => !['starting', 'running', 'stopping'].includes(state.state.status));
    expect(f.requests).toHaveLength(1); expect(f.toolRequests).toHaveLength(1);
    expect((await f.send('/api/v1/agent-sessions/a?workspaceId=workspace')).json().archive.inputs.find((input: { kind: string }) => input.kind === 'followUp').state).toBe('paused');
  });
  it('reconnects the same Run/fence with a new connection generation and never restores automatic permission', async () => {
    const f = await fixture(); await f.create(); const input = await f.add(); const started = await f.start(input.inputId); await f.add('followUp', 'queued', started.state.connection);
    const reconnected = await f.send(`/api/v1/agent-sessions/a/runs/${started.state.connection.runId}/reconnect`, { ...f.base(), runId: started.state.connection.runId, runLeaseFence: 1, previousConnectionGeneration: 1, ownerId: 'tab-two' });
    expect(reconnected.statusCode).toBe(200); const connection = reconnected.json().state.connection;
    expect(connection.runId).toBe(started.state.connection.runId); expect(connection.runLeaseFence).toBe(1); expect(connection.connectionGeneration).toBe(2); expect(reconnected.json().state.queuePaused).toBe(true);
    const stale = await f.send(`/api/v1/agent-sessions/a/runs/${connection.runId}/heartbeat`, { ...f.base(), connection: started.state.connection }); expect(stale.json().error.code).toBe('SESSION_CONNECTION_STALE');
    await f.finish(connection); expect(f.requests).toHaveLength(1);
  });
  it('rejects old /runs and /evaluations despite omitted or changed workspace headers', async () => {
    const f = await fixture(); await f.create(); const input = await f.add(); const started = await f.start(input.inputId);
    const oldBody = { protocolVersion: '1.0.0', requestId: randomUUID(), levelId: 'build-loop', levelVersion: '1.0.0', purpose: 'teaching', solution: f.solution, bindingRefs: [], input: { inputVersion: '1.0.0', task: {}, messages: [], conversationRevisionId: null, conversationGeneration: null } };
    for (const header of ['workspace', 'changed', null]) {
      for (const route of ['/api/v1/runs', '/api/v1/evaluations']) {
        const { 'x-agent-workspace-id': _workspace, ...headers } = f.headers;
        const response = await f.app.inject({ method: 'POST', url: route, headers: { ...headers, ...(header ? { 'x-agent-workspace-id': header } : {}), 'content-type': 'application/json' }, payload: JSON.stringify({ ...oldBody, requestId: randomUUID(), purpose: route.endsWith('evaluations') ? 'evaluation' : 'teaching' }) });
        expect(response.statusCode).toBe(409); expect(response.json().error.code).toBe('SESSION_WORKSPACE_ACTIVE');
      }
    }
    await f.send(`/api/v1/agent-sessions/a/runs/${started.state.connection.runId}/stop`, { ...f.base(), connection: started.state.connection });
  });
  it('linearizes an unseen start cancellation and refuses a late start using the target command', async () => {
    const f = await fixture(); await f.create(); const input = await f.add(); const body = f.startBody(input.inputId);
    const cancelled = await f.send(`/api/v1/agent-sessions/a/start-commands/${body.commandId}/cancel`, { ...f.base(), startCommandId: body.commandId }); expect(cancelled.json().settled).toBe(true); expect(cancelled.json().state).toBe(null);
    const late = await f.send('/api/v1/agent-sessions/a/runs', body); expect(late.json().error.code).toBe('SESSION_RUN_ENDED'); expect(f.requests).toHaveLength(0);
  });
  it('creates exactly one local key under concurrent startup', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'session-key-test-'));
    try { const keys = await Promise.all(Array.from({ length: 8 }, () => createArchiveAuthenticator(directory, 'test'))); expect(new Set(keys.map(key => key.keyId)).size).toBe(1); }
    finally { await rm(directory, { recursive: true, force: true }); }
  });
});
