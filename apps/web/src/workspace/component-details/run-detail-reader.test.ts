import { afterAll, beforeAll, expect, it } from 'vitest';
import { fixtureCanvasService, FIXTURE_WORKSPACE } from '../../../../../tests/fixtures/canvas';
import type { CanvasEvidenceView, CanvasRunView } from '../canvas-api';
import { RunDetailReader } from './run-detail-reader';
import { attemptScope } from './run-detail-model';
import type { DetailReadApi, DetailScope, DetailContentResponse } from './run-detail-model';
let h: Awaited<ReturnType<typeof fixtureCanvasService>>, first: CanvasEvidenceView, second: CanvasEvidenceView, task: CanvasEvidenceView;
const scope = (run: CanvasRunView): DetailScope => ({ canvasVersion: '2.0.0', workspaceId: run.workspaceId, origin: run.origin, levelId: run.levelId, scope: attemptScope(run.target) });
function deferred<T>() { let resolve!: (value: T) => void; const promise = new Promise<T>(r => { resolve = r; }); return { resolve, promise }; }
beforeAll(async () => {
  h = await fixtureCanvasService();
  const a = await h.run(h.request('connect-model', { kind: 'teaching', round: 1, currentInput: 'first real fixture input', history: [] })); await h.evaluate(a.runId);
  first = await h.service.evidence(h.sessionId, FIXTURE_WORKSPACE, a.runId);
  const b = await h.run(h.request('connect-model', { kind: 'teaching', round: 1, currentInput: 'second real fixture input', history: [] })); second = await h.service.evidence(h.sessionId, FIXTURE_WORKSPACE, b.runId);
  const c = await h.run(h.request('connect-model', { kind: 'case', taskSetVersion: '11.0.0', caseId: 'connect-second-letter' })); task = await h.service.evidence(h.sessionId, FIXTURE_WORKSPACE, c.runId);
});
afterAll(async () => { await h?.close(); await h?.remove(); });
function api(): DetailReadApi { return {
  latestAttempt: async request => h.service.latestAttempt(h.sessionId, request),
  evidence: async runId => h.service.evidence(h.sessionId, FIXTURE_WORKSPACE, runId),
  content: async (runId, contentId) => { const content = await h.service.content(h.sessionId, FIXTURE_WORKSPACE, runId, contentId); if (!content) throw Error('missing'); return { runId, contentRef: content.ref, content: content.value! }; },
}; }
it('工具刚取回原文时，不能拿中途的空记录解释已经完成的结果', async () => {
  const running = { ...first.run, status: 'running' as const };
  let ended = false;
  const full = deferred<CanvasEvidenceView>();
  const reader = new RunDetailReader({ ...api(),
    latestAttempt: async () => ({ run: ended ? first.run : running }),
    evidence: async () => ended ? full.promise : { run: running, evidence: { ...first.evidence!, modelCalls: [], toolCalls: [] } },
  });
  await reader.select(scope(running));
  expect(reader.getSnapshot().evidence?.modelCalls).toEqual([]);
  ended = true;
  const reading = reader.refresh();
  await Promise.resolve();
  const interim = reader.getSnapshot();
  full.resolve(first); await reading;
  expect(interim.run?.status).toBe('completed');
  expect(interim.evidenceState).toBe('loading');
  expect(interim.evidence).toBeNull();
  expect(reader.getSnapshot().evidence?.modelCalls.length).toBeGreaterThan(0);
});
it('discards an old scope latest response after switching tasks', async () => {
  const old = deferred<{ run: CanvasRunView | null }>(), base = api(); let count = 0;
  const reader = new RunDetailReader({ ...base, latestAttempt: async request => ++count === 1 ? old.promise : base.latestAttempt(request) });
  const pending = reader.select(scope(first.run)); await reader.select(scope(task.run));
  old.resolve({ run: first.run }); await pending;
  expect(reader.getSnapshot().run?.runId).toBe(task.run.runId); expect(reader.getSnapshot().evidence?.runId).toBe(task.run.runId);
});
it('discards old same-scope evidence after a newly started Run is selected', async () => {
  const old = deferred<CanvasEvidenceView>(), base = api(); let selected = first;
  const reader = new RunDetailReader({ ...base, latestAttempt: async () => ({ run: selected.run }), evidence: async runId => runId === first.run.runId ? old.promise : base.evidence(runId) });
  const pending = reader.select(scope(first.run), first.run.runId);
  await Promise.resolve(); await Promise.resolve(); selected = second;
  await reader.select(scope(second.run), second.run.runId); old.resolve(first); await pending;
  expect(reader.getSnapshot().run?.runId).toBe(second.run.runId); expect(reader.getSnapshot().evidence?.runId).toBe(second.run.runId);
});
it('a newer refresh wins even when an earlier query returns last', async () => {
  const old = deferred<{ run: CanvasRunView | null }>(), base = api(); let calls = 0;
  const reader = new RunDetailReader({ ...base, latestAttempt: async () => ++calls === 1 ? old.promise : { run: second.run } });
  const pending = reader.select(scope(first.run)); await reader.refresh(); old.resolve({ run: first.run }); await pending;
  expect(reader.getSnapshot().run?.runId).toBe(second.run.runId);
});
it('rejects wrong workspace/origin, expected Run and cross-Run evidence identities', async () => {
  for (const bad of [{ ...first.run, workspaceId: 'foreign' }, { ...first.run, origin: 'real' as const }]) {
    const reader = new RunDetailReader({ ...api(), latestAttempt: async () => ({ run: bad }) }); await reader.select(scope(first.run)); expect(reader.getSnapshot().phase).toBe('error'); expect(reader.getSnapshot().run).toBeNull();
  }
  const expected = new RunDetailReader({ ...api(), latestAttempt: async () => ({ run: first.run }) }); await expected.select(scope(first.run), second.run.runId); expect(expected.getSnapshot().phase).toBe('error');
  const mismatch = new RunDetailReader({ ...api(), latestAttempt: async () => ({ run: first.run }), evidence: async () => second }); await mismatch.select(scope(first.run)); expect(mismatch.getSnapshot().evidenceState).toBe('mismatch'); expect(mismatch.getSnapshot().evidence).toBeNull();
});
it('loads full content on demand with Run/ref identity and rejects a late response after selection changes', async () => {
  const base = api(), old = deferred<DetailContentResponse>(); let reads = 0, selected = first;
  const reader = new RunDetailReader({ ...base, latestAttempt: async () => ({ run: selected.run }), content: async () => { reads++; return old.promise; } });
  await reader.select(scope(first.run)); expect(reads).toBe(0);
  const ref = first.run.report!.calls[0]!.requestRef, pending = reader.readContent(first.run.runId, ref);
  selected = second; await reader.select(scope(second.run), second.run.runId);
  old.resolve(await base.content(first.run.runId, ref.contentId)); expect(await pending).toBeNull(); expect(reads).toBe(1);
  const wrong = new RunDetailReader({ ...base, latestAttempt: async () => ({ run: first.run }), content: async () => ({ ...(await base.content(first.run.runId, ref.contentId)), runId: second.run.runId }) });
  await wrong.select(scope(first.run)); await expect(wrong.readContent(first.run.runId, ref)).rejects.toThrow('身份不符');
  const correct = new RunDetailReader({ ...base, latestAttempt: async () => ({ run: first.run }) }); const count = h.counts();
  await correct.select(scope(first.run)); expect(await correct.readContent(first.run.runId, ref)).toEqual(await base.content(first.run.runId, ref.contentId)); expect(h.counts()).toEqual(count);
  await expect(correct.readContent(first.run.runId, { ...ref, digest: 'foreign' })).rejects.toThrow('不属于');
});
it('clears previous results on read error instead of silently falling back', async () => {
  const base = api(); let fail = false;
  const reader = new RunDetailReader({ ...base, latestAttempt: async () => { if (fail) throw Error('unavailable'); return { run: first.run }; } });
  await reader.select(scope(first.run)); fail = true; await reader.refresh();
  expect(reader.getSnapshot().phase).toBe('error'); expect(reader.getSnapshot().run).toBeNull(); expect(reader.getSnapshot().evidence).toBeNull();
});
