import { afterAll, afterEach, beforeAll, expect, it, vi } from 'vitest';
import { openDB } from 'idb';
import { BUILD_LOOP_PROMPTS } from '../../../packages/levels/src/build-loop';
import { LOOP_CHAIN_TWO } from '../../../packages/levels/src/canvas-tasks';
import { fixtureCanvas, fixtureCanvasService, FIXTURE_WORKSPACE, teachFixtureCanvas } from '../../../tests/fixtures/canvas';
import type { CanvasCompletion } from '@agent-learning/contracts';
import type { CanvasStoredRun } from '../src/local-backend/store';

let h: Awaited<ReturnType<typeof fixtureCanvasService>>;
let completion: CanvasCompletion, first: CanvasStoredRun, last: CanvasStoredRun, explored: CanvasStoredRun, taught: CanvasStoredRun;
let validRead: typeof h.store.get;
const digest = (value: unknown) => JSON.stringify(value);
/** 对不上现在的课程，就当没有通过：不报错，页面照常打开。 */
const nothing = { completion: null, execution: null };
const restore = () => h.service.lastPassedExecution(h.sessionId, FIXTURE_WORKSPACE, 'build-loop');

// 存档样本要经过多轮运行和评测。Windows 上并行跑整套时会超过默认的 10 秒，给它和单项测试一样的时间。
beforeAll(async () => {
  h = await fixtureCanvasService();
  // 每关只剩一道正式题：同一个方案先通过一次，再换一套连线编号通过一次。通关记录只认第一次。
  await teachFixtureCanvas(h, 'build-loop');
  const original = fixtureCanvas('build-loop');
  const practised = await h.run(h.request('build-loop', { kind: 'teaching', round: 1, currentInput: BUILD_LOOP_PROMPTS[1], history: [] }, original));
  const a = await h.run(h.request('build-loop', { kind: 'case', taskSetVersion: '11.0.0', caseId: 'loop-chain-three' }, original));
  expect((await h.evaluate(a.runId)).judgment.outcome).toBe('success');
  // 另一个方案：系统提示改了，方案的指纹就不一样。拿它做一轮练习，不碰正式题，免得它自己通关。
  const exploration = structuredClone(original);
  exploration.nodes.find(node => node.id === 'system')!.config.text = 'a different valid method';
  const failed = await h.run(h.request('build-loop', { kind: 'teaching', round: 2, currentInput: String(LOOP_CHAIN_TWO.input.task.currentInput), history: [] }, exploration));
  await h.evaluate(failed.runId);
  expect(failed.method.methodHash).not.toBe(a.method.methodHash);
  const repaired = structuredClone(original);
  repaired.edges.find(edge => edge.id === 'results-append')!.id = 'results-rebuilt';
  const b = await h.run(h.request('build-loop', { kind: 'case', taskSetVersion: '11.0.0', caseId: 'loop-chain-three' }, repaired));
  const accepted = await h.evaluate(b.runId);
  expect(accepted.judgment.methodCompleted).toBe(true);
  completion = accepted.completion!;
  first = (await h.store.get(a.runId))!; last = (await h.store.get(b.runId))!;
  explored = (await h.store.get(failed.runId))!; taught = (await h.store.get(practised.runId))!;
  validRead = h.store.get.bind(h.store);
}, 30_000);
afterEach(() => vi.restoreAllMocks());
afterAll(async () => {
  await h?.close(); await h?.remove();
});

it('restores the first accepted Run exactly; a later pass of the same method with rebuilt edge IDs does not replace it', async () => {
  expect(completion.acceptedCases.map(item => item.runId)).toEqual([first.runId]);
  expect(first.snapshot.method.methodHash).toBe(last.snapshot.method.methodHash);
  expect(first.snapshot.method).not.toEqual(last.snapshot.method);
  expect(first.snapshot.sourceMap).not.toEqual(last.snapshot.sourceMap);
  const beforeCalls = h.counts(), beforeSnapshots = digest([first, last]);
  const restored = await restore();
  const expected = await h.service.compile(h.sessionId, h.request('build-loop', first.snapshot.target, first.snapshot.method.canonicalSolution));
  expect(expected.ok).toBe(true); if (!expected.ok) throw Error('compile restored graph');
  expect(restored.completion).toEqual(completion);
  expect(restored.execution).toEqual({ solution: expected.solution, program: first.snapshot.prepared.program, sourceMap: first.snapshot.sourceMap });
  expect(restored.execution?.sourceMap.dataEdges.map(edge => edge.userEdgeId)).toContain('results-append');
  expect(restored.execution?.sourceMap.dataEdges.map(edge => edge.userEdgeId)).not.toContain('results-rebuilt');
  expect(digest([await validRead(first.runId!), await validRead(last.runId!)])).toBe(beforeSnapshots);
  expect(h.counts()).toEqual(beforeCalls);
});

it('refuses a completion with no exact graph/sourceMap source even if its methodHash is unchanged', async () => {
  const absent = structuredClone(completion);
  absent.method.canonicalSolution.edges.find(edge => edge.id === 'results-append')!.id = 'never-executed-edge';
  // Fault injection after the authenticated completion boundary; no signature is rewritten.
  vi.spyOn(h.store, 'lastPassed').mockResolvedValue(absent);
  expect(await restore()).toEqual(nothing);
});

it.each(['different valid method', 'teaching round'] as const)('rejects a fully authenticated Run associated with the %s', async mismatch => {
  const linked = structuredClone(completion);
  // 换掉正式题那条记录的运行：换成另一个方案的运行，或者一次练习的运行。
  linked.acceptedCases.find(item => item.runId === first.runId)!.runId = mismatch === 'different valid method' ? explored.runId! : taught.runId!;
  vi.spyOn(h.store, 'lastPassed').mockResolvedValue(linked);
  expect(await restore()).toEqual(nothing);
});

it.each([
  ['semantic graph', (run: CanvasStoredRun) => { run.snapshot.method.canonicalSolution.nodes.find(n => n.id === 'call')!.config.maxOutputTokens = 256; }],
  ['method hash', (run: CanvasStoredRun) => { run.snapshot.method.methodHash = `sha256:${'f'.repeat(64)}`; }],
  ['dependency', (run: CanvasStoredRun) => { run.snapshot.method.dependencyVersions[0]!.version = '99.0.0'; }],
  ['limits/prepared mismatch', (run: CanvasStoredRun) => { run.snapshot.prepared.limits.maxDurationMs++; }],
  ['non-whitelisted full limits', (run: CanvasStoredRun) => { run.snapshot.method.limits.maxDurationMs++; run.snapshot.prepared.limits.maxDurationMs++; }],
  ['program', (run: CanvasStoredRun) => { run.snapshot.prepared.program.agents[0]!.flow.entryNodeId = 'different'; }],
  ['source map', (run: CanvasStoredRun) => { run.snapshot.sourceMap.dataEdges[0]!.userEdgeId = 'different'; }],
  ['input identity', (run: CanvasStoredRun) => { if (run.snapshot.inputIdentity.kind === 'case') run.snapshot.inputIdentity.case.inputDigest = `sha256:${'f'.repeat(64)}`; }],
  ['fixed input', (run: CanvasStoredRun) => { run.snapshot.input.task.currentInput = 'different'; }],
  ['prepared input', (run: CanvasStoredRun) => { run.snapshot.prepared.input.task.currentInput = 'different'; }],
  ['bindings', (run: CanvasStoredRun) => { run.snapshot.prepared.bindings[0]!.bindingId = 'different'; }],
  ['level ownership', (run: CanvasStoredRun) => { run.snapshot.levelId = 'connect-model'; }],
  ['origin ownership', (run: CanvasStoredRun) => { run.snapshot.origin = 'real'; }],
  ['workspace ownership', (run: CanvasStoredRun) => { run.snapshot.workspaceId = 'dec8b76f-27d2-4bd2-ac92-464ea76426ed'; }],
] as const)('still strictly authenticates the accepted Run: %s', async (name, mutate) => {
  // 每次恢复都重新核对正式题那条运行；存着的记录本身不改。
  vi.spyOn(h.store, 'lastPassed').mockResolvedValue(completion);
  vi.spyOn(h.store, 'get').mockImplementation(async id => {
    const run = await validRead(id);
    if (run && id === first.runId) mutate(run);
    return run;
  });
  const before = h.counts();
  if (name === 'workspace ownership') await expect(restore()).rejects.toMatchObject({ code: 'WORKSPACE_SCOPE' });
  else {
    expect(await restore()).toEqual(nothing);
    // 下一关跟着锁上，等重新通过。
    expect(await h.service.levelState(h.sessionId, FIXTURE_WORKSPACE, 'build-loop')).toMatchObject({ available: false });
  }
  expect(h.counts()).toEqual(before);
});

it('rejects missing or altered persisted evidence without changing the original rows', async () => {
  const db = await openDB(h.databaseName), row = await db.getFromIndex('runs', 'runId', first.runId!);
  const before = h.counts();
  try {
    const changed = structuredClone(row); changed.snapshot.method.canonicalSolution.edges[0].id = 'forged-edge';
    await db.put('runs', changed); expect(await restore()).toEqual(nothing);
    await db.put('runs', { ...row, payload: null }); expect(await restore()).toEqual(nothing);
  } finally { await db.put('runs', row); db.close(); }
  expect(await validRead(first.runId!)).toEqual(first);
  expect(h.counts()).toEqual(before);
});
