// 刷新页面（同一个数据库、新的后端）以后，已经保存的运行记录还能用，而且不会重新调用模型。
import { openDB } from 'idb';
import { afterEach, expect, it } from 'vitest';
import { fixtureCanvasService, FIXTURE_WORKSPACE } from '../../../tests/fixtures/canvas';
import type { FixtureBehavior } from '../../../tests/fixtures/canvas';
import { CanvasStore } from '../src/local-backend/store';

type Harness = Awaited<ReturnType<typeof fixtureCanvasService>>;
const fixtures: Harness[] = [];
afterEach(async () => { const all = fixtures.splice(0); for (const h of all) await h.close(); for (const h of new Map(all.map(h => [h.databaseName, h])).values()) await h.remove(); });
async function setup(options: Parameters<typeof fixtureCanvasService>[0] = {}) { const h = await fixtureCanvasService(options); fixtures.push(h); return h; }
const reopen = async (h: Harness) => { await h.close(); return setup({ databaseName: h.databaseName }); };
const practice = (h: Harness, currentInput = 'fixture teaching') => h.run(h.request('connect-model', { kind: 'teaching', round: 1, currentInput, history: [] }));
async function formalTask(h: Harness, caseId: string) {
  if (!(await h.service.teachingProgress('connect-model')).readyForCases) await h.evaluate((await practice(h)).runId);
  return h.run(h.request('connect-model', { kind: 'case', taskSetVersion: '11.0.0', caseId }));
}

it('evaluates a completed run after a reload with zero new calls, and repeats the same judgment after another reload', async () => {
  const first = await setup(), run = await formalTask(first, 'connect-second-letter');
  const second = await reopen(first);
  expect(second.sessionId).not.toBe(first.sessionId);
  const result = await second.evaluate(run.runId); expect(result.judgment.outcome).toBe('success'); expect(result.progress.passed).toBe(1);
  const third = await reopen(second), repeated = await third.evaluate(run.runId);
  expect(repeated.judgment).toEqual(result.judgment);
  expect((await third.service.progress(third.sessionId, FIXTURE_WORKSPACE, 'connect-model', run.method.methodHash)).passed).toBe(1);
  expect(second.counts()).toEqual({ model: 0, tool: 0 }); expect(third.counts()).toEqual({ model: 0, tool: 0 });
});

it('refuses a database that belongs to another workspace or another origin, and a request from another workspace', async () => {
  const h = await setup(), run = await formalTask(h, 'connect-second-letter'), reopened = await reopen(h);
  await expect(reopened.service.getRun(reopened.sessionId, crypto.randomUUID(), run.runId)).rejects.toMatchObject({ code: 'WORKSPACE_SCOPE' });
  await expect(CanvasStore.open({ ...h.storeOptions, workspaceId: crypto.randomUUID() })).rejects.toMatchObject({ code: 'WORKSPACE_SCOPE' });
  // 演示（test）的记录不能当成正式（real）的来用。
  await expect(CanvasStore.open({ ...h.storeOptions, origin: 'real' })).rejects.toMatchObject({ code: 'WORKSPACE_SCOPE' });
  expect(reopened.counts()).toEqual({ model: 0, tool: 0 });
});

it('does not evaluate a run whose saved record is gone, and does not call the model to repair it', async () => {
  const h = await setup(), run = await formalTask(h, 'connect-second-letter'); await h.close();
  const db = await openDB(h.databaseName), row = await db.getFromIndex('runs', 'runId', run.runId); await db.put('runs', { ...row, payload: null }); db.close();
  const reopened = await setup({ databaseName: h.databaseName });
  await expect(reopened.evaluate(run.runId)).rejects.toMatchObject({ code: 'EVIDENCE_MISSING' }); expect(reopened.counts()).toEqual({ model: 0, tool: 0 });
});

it('keeps more than 50 completed unevaluated runs and 5 MiB of records across a reload', async () => {
  const behavior: FixtureBehavior = {}, h = await setup({ behavior }), original = await formalTask(h, 'connect-second-letter');
  behavior.answer = () => 'retained complete body '.repeat(1500);
  for (let i = 0; i < 51; i++) await practice(h, `retention run ${i}`);
  const db = await openDB(h.databaseName), payloads = (await db.getAll('runs')).map(row => row.payload).filter(Boolean); db.close();
  expect(payloads.length).toBeGreaterThan(50); expect(JSON.stringify(payloads).length).toBeGreaterThan(5 * 1024 * 1024);
  const reopened = await reopen(h); expect((await reopened.evaluate(original.runId)).judgment.outcome).toBe('success'); expect(reopened.counts()).toEqual({ model: 0, tool: 0 });
});
