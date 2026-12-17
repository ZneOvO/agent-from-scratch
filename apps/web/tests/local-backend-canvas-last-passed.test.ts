import { afterAll, afterEach, beforeAll, expect, it, vi } from 'vitest';
import { openDB } from 'idb';
import { canvasEdge, canvasNode, fixtureCanvas, fixtureCanvasService, FIXTURE_WORKSPACE, teachFixtureCanvas } from '../../../tests/fixtures/canvas';
import type { CanvasCompletion } from '@agent-learning/contracts';
import type { CanvasStoredRun } from '../src/local-backend/store';

let h: Awaited<ReturnType<typeof fixtureCanvasService>>;
let completion: CanvasCompletion, first: CanvasStoredRun, last: CanvasStoredRun, explored: CanvasStoredRun;
let validRead: typeof h.store.get;
const digest = (value: unknown) => JSON.stringify(value);
/** 对不上现在的课程，就当没有通过：不报错，页面照常打开。 */
const nothing = { completion: null, execution: null };
const restore = () => h.service.lastPassedExecution(h.sessionId, FIXTURE_WORKSPACE, 'compose-messages');

beforeAll(async () => {
  h = await fixtureCanvasService();
  await teachFixtureCanvas(h, 'compose-messages');
  const original = fixtureCanvas('compose-messages');
  const a = await h.run(h.request('compose-messages', { kind: 'case', taskSetVersion: '4.0.0', caseId: 'compose-carry' }, original));
  expect((await h.evaluate(a.runId)).judgment.outcome).toBe('success');
  const exploration = structuredClone(original);
  exploration.nodes.push(canvasNode('second', 'llm.call', structuredClone(original.nodes.find(n => n.id === 'call')!.config)));
  exploration.edges = exploration.edges.filter(edge => edge.id !== 'call-output');
  exploration.edges.push(canvasEdge('serial', 'call', 'text', 'second', 'text'), canvasEdge('second-answer', 'second', 'text', 'output', 'text'));
  const failed = await h.run(h.request('compose-messages', { kind: 'case', taskSetVersion: '4.0.0', caseId: 'compose-carry' }, exploration));
  const rejected = await h.evaluate(failed.runId);
  expect(rejected.judgment.outcome).toBe('failure');
  expect(rejected.judgment.diagnostics.map(d => d.code)).toContain('SINGLE_MODEL_REQUIRED');
  const repaired = structuredClone(original);
  repaired.edges.find(edge => edge.id === 'call-output')!.id = 'output-rebuilt';
  const middle = await h.run(h.request('compose-messages', { kind: 'case', taskSetVersion: '4.0.0', caseId: 'compose-override' }, original));
  expect((await h.evaluate(middle.runId)).judgment.outcome).toBe('success');
  const b = await h.run(h.request('compose-messages', { kind: 'case', taskSetVersion: '4.0.0', caseId: 'compose-transfer' }, repaired));
  const accepted = await h.evaluate(b.runId);
  expect(accepted.judgment.methodCompleted).toBe(true);
  completion = accepted.completion!;
  first = (await h.store.get(a.runId))!; last = (await h.store.get(b.runId))!;
  explored = (await h.store.get(failed.runId))!;
  validRead = h.store.get.bind(h.store);
});
afterEach(() => vi.restoreAllMocks());
afterAll(async () => {
  await h?.close(); await h?.remove();
});

it('restores rebuilt edge IDs from the matching completion Run while accepting prior semantic-equivalent cases', async () => {
  expect(first.snapshot.method.methodHash).toBe(last.snapshot.method.methodHash);
  expect(first.snapshot.method).not.toEqual(last.snapshot.method);
  expect(first.snapshot.sourceMap).not.toEqual(last.snapshot.sourceMap);
  const beforeCalls = h.counts(), beforeSnapshots = digest([first, last]);
  const restored = await restore();
  const expected = await h.service.compile(h.sessionId, h.request('compose-messages', last.snapshot.target, last.snapshot.method.canonicalSolution));
  expect(expected.ok).toBe(true); if (!expected.ok) throw Error('compile restored graph');
  expect(restored.completion).toEqual(completion);
  expect(restored.execution).toEqual({ solution: expected.solution, program: last.snapshot.prepared.program, sourceMap: last.snapshot.sourceMap });
  expect(restored.execution?.sourceMap.dataEdges.map(edge => edge.userEdgeId)).toContain('output-rebuilt');
  expect(restored.execution?.sourceMap.dataEdges.map(edge => edge.userEdgeId)).not.toContain('call-output');
  expect(digest([await validRead(first.runId!), await validRead(last.runId!)])).toBe(beforeSnapshots);
  expect(h.counts()).toEqual(beforeCalls);
});

it('refuses a completion with no exact graph/sourceMap source even if its methodHash is unchanged', async () => {
  const absent = structuredClone(completion);
  absent.method.canonicalSolution.edges.find(edge => edge.id === 'output-rebuilt')!.id = 'never-executed-edge';
  // Fault injection after the authenticated completion boundary; no signature is rewritten.
  vi.spyOn(h.store, 'lastPassed').mockResolvedValue(absent);
  expect(await restore()).toEqual(nothing);
});

it.each(['different valid method', 'different valid case'] as const)('rejects a fully authenticated Run associated with the %s', async mismatch => {
  const linked = structuredClone(completion);
  linked.acceptedCases[0]!.runId = mismatch === 'different valid method' ? explored.runId! : last.runId!;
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
] as const)('still strictly authenticates the earlier accepted Run: %s', async (name, mutate) => {
  // The earlier Run is deliberately NOT the selected exact-completion source.
  // Exercise the post-authentication recompilation/association boundary independently
  // of the storage tests below. The saved rows stay intact.
  // Visit the matching source FIRST, proving selection cannot short-circuit checks.
  vi.spyOn(h.store, 'lastPassed').mockResolvedValue({ ...completion, acceptedCases: [...completion.acceptedCases].reverse() });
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
    expect(await h.service.levelState(h.sessionId, FIXTURE_WORKSPACE, 'call-tools')).toMatchObject({ available: false });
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
