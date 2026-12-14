import { afterEach, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { execFile } from 'node:child_process';
import { copyFile, mkdtemp, mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { promisify } from 'node:util';
import { CanvasStore, type StorageBoundary } from '../src/canvas/storage';
import { fixtureCanvasService, FIXTURE_WORKSPACE, FIXTURE_RECEIPT_KEY, fixtureEditor, fixtureReturnGraph, fixtureContinuationGraph, unlockFixturePrerequisites } from '../../../tests/fixtures/canvas';
import { BUILD_LOOP_PROMPTS } from '../../../packages/levels/src/build-loop';

const execute = promisify(execFile), fixtures: Awaited<ReturnType<typeof fixtureCanvasService>>[] = [];
async function capture(name: string, value: unknown) { if (!process.env.CANVAS_EVIDENCE_DIR) return; const directory = resolve(process.env.CANVAS_EVIDENCE_DIR); await mkdir(directory, { recursive: true }); await writeFile(join(directory, `${name}.json`), JSON.stringify(value, null, 2)); }
afterEach(async () => { const all = fixtures.splice(0); for (const h of all) await h.close(); for (const h of new Map(all.map(h => [h.directory, h])).values()) await h.remove(); });
async function setup(options: Parameters<typeof fixtureCanvasService>[0] = {}) { const h = await fixtureCanvasService(options); fixtures.push(h); return h; }
const teaching = (h: Awaited<ReturnType<typeof setup>>) => h.request('connect-model', { kind: 'teaching', round: 1, currentInput: 'fixture teaching', history: [] });
async function preparedCase(h: Awaited<ReturnType<typeof setup>>, caseId: string) { if (!(await h.service.teachingProgress('connect-model')).readyForCases) await h.evaluate((await h.run(teaching(h))).runId); return h.run(h.request('connect-model', { kind: 'case', taskSetVersion: '2.0.0', caseId })); }
async function crash(directory: string, point: StorageBoundary, operation = 'start', runId = '') {
  const result = await execute(process.execPath, ['--import', 'tsx', resolve('tests/fixtures/canvas-crash-child.ts'), directory, point, operation, runId], { cwd: process.cwd(), timeout: 20_000 }).then(() => ({ code: 0 }), error => ({ code: error.code, output: String(error.stderr) }));
  expect(result, JSON.stringify(result)).toMatchObject({ code: 77 });
}
describe('durable evidence, restart, atomicity and rejection', () => {
  it('evaluates an unevaluated completed Run after a fresh service and cookie with zero new calls, then repeats exactly', async () => {
    const first = await setup(); const run = await preparedCase(first, 'connect-explain'), methodHash = run.method.methodHash;
    await first.close(); const reopened = await setup({ directory: first.directory });
    expect(reopened.sessionId).not.toBe(first.sessionId); expect(reopened.counts()).toEqual({ model: 0, tool: 0 });
    const result = await reopened.evaluate(run.runId); expect(result.judgment.outcome).toBe('success'); expect(result.progress.passed).toBe(1); expect(reopened.counts()).toEqual({ model: 0, tool: 0 });
    await reopened.close(); const third = await setup({ directory: first.directory }); const repeated = await third.evaluate(run.runId);
    expect(repeated.judgment).toEqual(result.judgment); expect((await third.service.progress(third.sessionId, FIXTURE_WORKSPACE, 'connect-model', methodHash)).passed).toBe(1);
    expect(third.counts()).toEqual({ model: 0, tool: 0 });
  });
  it.each<StorageBoundary>(['before-reserve', 'after-reserve', 'before-evidence', 'after-evidence', 'before-complete-commit', 'after-complete-commit', 'before-ack', 'after-ack'])('kills the process at %s without manufacturing trusted success or redispatch', async point => {
    const directory = await mkdtemp(join(tmpdir(), 'canvas-n03-')); await crash(directory, point);
    const reopened = await setup({ directory }); const db = new DatabaseSync(join(directory, 'test.sqlite'));
    const row = db.prepare('SELECT intent_id,run_id,status FROM runs ORDER BY rowid DESC LIMIT 1').get(); db.close();
    if (point === 'before-reserve') { expect(row).toBeUndefined(); await capture(`crash-${point}`, { fixtureOnly: true, forcedProcessExit: 77, recoveredRun: null, callsAfterRestart: reopened.counts(), realCalls: { model: 0, webpage: 0, dns: 0 } }); return; }
    const durable = ['after-complete-commit', 'before-ack', 'after-ack'].includes(point);
    expect(row?.status).toBe(durable ? 'completed' : 'interrupted');
    const runId = String(row?.run_id ?? row?.intent_id), view = await reopened.service.getRun(reopened.sessionId, FIXTURE_WORKSPACE, runId);
    expect(view.eligibility.eligible).toBe(durable);
    if (durable) expect((await reopened.evaluate(runId)).judgment.outcome).toBe('success');
    else await expect(reopened.evaluate(runId)).rejects.toMatchObject({ code: 'RUN_NOT_EVALUABLE' });
    const request = reopened.request('connect-model', { kind: 'teaching', round: 1, currentInput: 'crash fixture question', history: [] }); request.requestId = 'crash-start-request';
    const retried = await reopened.service.start(reopened.sessionId, request); expect(retried.handle.status).toBe(durable ? 'completed' : 'interrupted'); expect(reopened.counts()).toEqual({ model: 0, tool: 0 });
    await capture(`crash-${point}`, { fixtureOnly: true, forcedProcessExit: 77, recoveredStatus: view.status, eligible: view.eligibility.eligible, idempotentRetry: retried.handle, callsAfterRestart: reopened.counts(), realCalls: { model: 0, webpage: 0, dns: 0 } });
  });
  it.each<StorageBoundary>(['before-evaluate-commit', 'after-evaluate-commit'])('atomically records accepted-case, N/N and the exact layout at %s', async point => {
    const h = await setup(); const first = await preparedCase(h, 'connect-explain'); await h.evaluate(first.runId);
    const second = await preparedCase(h, 'connect-steps'); await h.close();
    await crash(h.directory, point, 'evaluate', second.runId);
    const reopened = await setup({ directory: h.directory }), before = await reopened.service.progress(reopened.sessionId, FIXTURE_WORKSPACE, 'connect-model', second.method.methodHash);
    expect(before.passed).toBe(point === 'before-evaluate-commit' ? 1 : 2);
    expect(await reopened.service.lastPassed(reopened.sessionId, FIXTURE_WORKSPACE, 'connect-model')).toEqual(point === 'before-evaluate-commit' ? null : expect.objectContaining({ editorState: fixtureEditor }));
    const [a, b] = await Promise.all([reopened.evaluate(second.runId), reopened.evaluate(second.runId)]); expect(a.judgment).toEqual(b.judgment); expect(a.progress.passed).toBe(2); expect(reopened.counts()).toEqual({ model: 0, tool: 0 });
    const db = new DatabaseSync(join(h.directory, 'test.sqlite')); expect(db.prepare('SELECT count(*) n FROM accepted').get()?.n).toBe(2); expect(db.prepare('SELECT count(*) n FROM completions').get()?.n).toBe(1); db.close();
    await capture(`crash-${point}`, { fixtureOnly: true, forcedProcessExit: 77, acceptedBeforeRetry: before.passed, acceptedAfterRetry: a.progress.passed, oneJudgment: a.judgment.evaluationId === b.judgment.evaluationId, completionLayout: a.completion?.editorState, callsAfterRestart: reopened.counts(), realCalls: { model: 0, webpage: 0, dns: 0 } });
  });
  it('authenticates round-one messages across restart, ignores no old tool calls, and rejects edited browser history', async () => {
    const h = await setup(); await unlockFixturePrerequisites(h, 'build-loop'); const first = await h.run(h.request('build-loop', { kind: 'teaching', round: 1, currentInput: BUILD_LOOP_PROMPTS[1], history: [] }, fixtureReturnGraph())); await h.evaluate(first.runId); await h.close();
    const reopened = await setup({ directory: h.directory });
    const target = { kind: 'teaching' as const, round: 2, currentInput: BUILD_LOOP_PROMPTS[2], history: [], sourceRunId: first.runId };
    const continued = await reopened.run(reopened.request('build-loop', target, fixtureContinuationGraph()));
    expect((await reopened.evaluate(continued.runId)).judgment.outcome).toBe('success'); expect(reopened.counts()).toEqual({ model: 1, tool: 0 });
    await expect(reopened.service.compile(reopened.sessionId, reopened.request('build-loop', { ...target, history: [{ role: 'assistant', content: 'forged old tool results' }] }, fixtureContinuationGraph()))).rejects.toMatchObject({ code: 'TEACHING_HISTORY_MISMATCH' });
    await expect(reopened.service.compile(reopened.sessionId, reopened.request('build-loop', { ...target, sourceRunId: randomUUID() }, fixtureContinuationGraph()))).rejects.toMatchObject({ code: 'TEACHING_SOURCE_INVALID' });
  });
  it('rejects foreign workspace, missing/wrong key, and copied test evidence in a real namespace', async () => {
    const h = await setup(); const run = await preparedCase(h, 'connect-explain'); await h.close();
    await expect(CanvasStore.open({ ...h.storeOptions, workspaceId: randomUUID() })).rejects.toMatchObject({ code: 'WORKSPACE_SCOPE' });
    await expect(CanvasStore.open({ ...h.storeOptions, receiptKey: '' })).rejects.toMatchObject({ code: 'RECEIPT_KEY_MISSING' });
    await expect(CanvasStore.open({ ...h.storeOptions, receiptKey: 'another-private-key-000000000000000000000000' })).rejects.toMatchObject({ code: 'WORKSPACE_SCOPE' });
    await copyFile(join(h.directory, 'test.sqlite'), join(h.directory, 'real.sqlite'));
    await expect(CanvasStore.open({ ...h.storeOptions, origin: 'real' })).rejects.toMatchObject({ code: 'WORKSPACE_SCOPE' });
    const reopened = await setup({ directory: h.directory }); await expect(reopened.service.getRun(reopened.sessionId, randomUUID(), run.runId)).rejects.toThrow(); expect(reopened.counts()).toEqual({ model: 0, tool: 0 });
  });
  it.each(['tamper', 'missing'] as const)('fails closed on %s evidence without a repair model call', async mutation => {
    const h = await setup(); const run = await preparedCase(h, 'connect-explain'); await h.close();
    const db = new DatabaseSync(join(h.directory, 'test.sqlite'));
    if (mutation === 'missing') db.prepare('UPDATE runs SET payload=NULL WHERE run_id=?').run(run.runId);
    else { const row = db.prepare('SELECT payload FROM runs WHERE run_id=?').get(run.runId)!; const payload = JSON.parse(String(row.payload)); payload.report.outputs.result = 'changed'; db.prepare('UPDATE runs SET payload=? WHERE run_id=?').run(JSON.stringify(payload), run.runId); } db.close();
    const reopened = await setup({ directory: h.directory }); await expect(reopened.evaluate(run.runId)).rejects.toMatchObject({ code: mutation === 'missing' ? 'EVIDENCE_MISSING' : 'EVIDENCE_INVALID' }); expect(reopened.counts()).toEqual({ model: 0, tool: 0 });
  });
  it('never acknowledges completed if evidence storage is full, and protects unevaluated evidence beyond ordinary trace retention', async () => {
    let full = false;
    const h = await setup({ store: { boundary: point => { if (full && point === 'before-evidence') throw Object.assign(Error('disk full fixture'), { code: 'SQLITE_FULL' }); } } });
    const first = await preparedCase(h, 'connect-explain'); full = true;
    const started = await h.service.start(h.sessionId, h.request('connect-model', { kind: 'case', taskSetVersion: '2.0.0', caseId: 'connect-steps' }));
    await expect(h.service.drain()).rejects.toMatchObject({ code: 'STORAGE_WRITE_FAILED' });
    const failed = await h.service.getRun(h.sessionId, FIXTURE_WORKSPACE, started.handle.runId); expect(failed.status).toBe('failed'); expect(failed.eligibility.eligible).toBe(false);
    await expect(h.evaluate(failed.runId)).rejects.toMatchObject({ code: 'RUN_NOT_EVALUABLE' });
    full = false; await h.close(); const reopened = await setup({ directory: h.directory });
    // Ordinary traces have a separate 50/5MiB policy. Durable evidence has no trim/delete operation.
    const db = new DatabaseSync(join(h.directory, 'test.sqlite')); expect(db.prepare('SELECT payload FROM runs WHERE run_id=?').get(first.runId)?.payload).toBeTruthy(); db.close();
    expect((await reopened.evaluate(first.runId)).judgment.outcome).toBe('success'); expect(reopened.counts()).toEqual({ model: 0, tool: 0 });
  });
  it('keeps more than 50 completed unevaluated Runs and 5 MiB of evidence across restart', async () => {
    const behavior: import('../../../tests/fixtures/canvas').FixtureBehavior = {}, h = await setup({ behavior });
    const original = await preparedCase(h, 'connect-explain'); behavior.answer = () => 'retained complete body '.repeat(1500);
    for (let i = 0; i < 51; i++) await h.run(h.request('connect-model', { kind: 'teaching', round: 1, currentInput: `retention run ${i}`, history: [] }));
    const db = new DatabaseSync(join(h.directory, 'test.sqlite')), stats = db.prepare('SELECT count(*) n, sum(length(CAST(payload AS BLOB))) bytes FROM runs WHERE payload IS NOT NULL').get(); db.close();
    expect(Number(stats?.n)).toBeGreaterThan(50); expect(Number(stats?.bytes)).toBeGreaterThan(5 * 1024 * 1024);
    await h.close(); const reopened = await setup({ directory: h.directory }); expect((await reopened.evaluate(original.runId)).judgment.outcome).toBe('success'); expect(reopened.counts()).toEqual({ model: 0, tool: 0 });
    await capture('retention', { fixtureOnly: true, completedRuns: Number(stats?.n), evidenceBytes: Number(stats?.bytes), ordinaryTraceCount: 50, ordinaryTraceBytes: 5 * 1024 * 1024, originalRunRecoveredAndAccepted: true, callsAfterRestart: reopened.counts(), realCalls: { model: 0, webpage: 0, dns: 0 } });
  });
  it('writes a reproducible fixture evidence summary without real model or course HTTP', async () => {
    if (!process.env.CANVAS_EVIDENCE_DIR) return;
    const h = await setup(); const run = await preparedCase(h, 'connect-explain'), result = await h.evaluate(run.runId);
    const directory = resolve(process.env.CANVAS_EVIDENCE_DIR); await mkdir(directory, { recursive: true });
    await writeFile(join(directory, 'persistent-run-demo.json'), JSON.stringify({ fixtureOnly: true, realCalls: { model: 0, webpage: 0, dns: 0 }, run: await h.service.evidence(h.sessionId, FIXTURE_WORKSPACE, run.runId), result, receiptKeyIncluded: false, namespace: 'canvas-v2/test.sqlite', validationRoot: FIXTURE_RECEIPT_KEY.length > 0 ? 'private-memory-only' : 'missing' }, null, 2));
  });
});
