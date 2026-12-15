import { afterEach, expect, it, vi } from 'vitest';
import { openDB } from 'idb';
import { fixtureCanvasService, FIXTURE_WORKSPACE } from '../../../tests/fixtures/canvas';

const fixtures: Awaited<ReturnType<typeof fixtureCanvasService>>[] = [];
async function setup(options: Parameters<typeof fixtureCanvasService>[0] = {}) { const h = await fixtureCanvasService(options); fixtures.push(h); return h; }
afterEach(async () => { vi.restoreAllMocks(); const all = fixtures.splice(0); for (const h of all) await h.close(); for (const h of new Map(all.map(h => [h.databaseName, h])).values()) await h.remove(); });
const scope = { canvasVersion: '2.0.0' as const, workspaceId: FIXTURE_WORKSPACE, levelId: 'connect-model', scope: { kind: 'teaching' as const, round: 1 } };
it('uses insertion order for equal createdAt values and performs no storage or scoring writes', async () => {
  const now = Date.now(); vi.spyOn(Date, 'now').mockReturnValue(now);
  const h = await setup(), first = await h.run(h.request('connect-model', { kind: 'teaching', round: 1, currentInput: 'first', history: [] })), second = await h.run(h.request('connect-model', { kind: 'teaching', round: 1, currentInput: 'second', history: [] }));
  expect(first.createdAt).toBe(second.createdAt);
  const db = await openDB(h.databaseName);
  const contents = async () => JSON.stringify(await Promise.all([...db.objectStoreNames].map(name => db.getAll(name))));
  const before = await contents(), calls = h.counts();
  for (let i = 0; i < 3; i++) expect((await h.service.latestAttempt(h.sessionId, scope)).run?.runId).toBe(second.runId);
  expect(await contents()).toBe(before); expect(h.counts()).toEqual(calls); db.close();
});
it('returns a newer stopped attempt instead of an earlier success with the same target', async () => {
  const behavior: import('../../../tests/fixtures/canvas').FixtureBehavior = {}, h = await setup({ behavior });
  const first = await h.run(h.request('connect-model', { kind: 'teaching', round: 1, currentInput: 'complete', history: [] }));
  let release!: () => void; behavior.hold = new Promise<void>(r => { release = r; });
  const count = h.counts().model, next = await h.service.start(h.sessionId, h.request('connect-model', { kind: 'teaching', round: 1, currentInput: 'stop this one', history: [] }));
  for (let i = 0; i < 100 && h.counts().model === count; i++) await new Promise(r => setTimeout(r, 5));
  const cancelled = h.service.cancel(h.sessionId, FIXTURE_WORKSPACE, next.handle.runId);
  await new Promise(r => setTimeout(r, 20)); release(); await cancelled; // 取消先到，模型的回复后到。
  const latest = (await h.service.latestAttempt(h.sessionId, scope)).run!; expect(latest.runId).toBe(next.handle.runId); expect(latest.runId).not.toBe(first.runId); expect(latest.status).toBe('cancelled'); expect(latest.eligibility.eligible).toBe(false);
});
it('rejects missing latest evidence instead of silently returning the older successful attempt', async () => {
  const h = await setup(); await h.run(h.request('connect-model', { kind: 'teaching', round: 1, currentInput: 'older intact', history: [] }));
  const latest = await h.run(h.request('connect-model', { kind: 'teaching', round: 1, currentInput: 'latest lost evidence', history: [] })); await h.close();
  const db = await openDB(h.databaseName), row = await db.getFromIndex('runs', 'runId', latest.runId); await db.put('runs', { ...row, payload: null }); db.close();
  const reopened = await setup({ databaseName: h.databaseName }); await expect(reopened.service.latestAttempt(reopened.sessionId, scope)).rejects.toMatchObject({ code: 'EVIDENCE_MISSING' }); expect(reopened.counts()).toEqual({ model: 0, tool: 0 });
});
