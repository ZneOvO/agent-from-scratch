import { afterAll, afterEach, beforeAll, expect, it, vi } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { canvasEdge, canvasNode, fixtureCanvas, fixtureCanvasService, FIXTURE_WORKSPACE, teachFixtureCanvas } from '../../../tests/fixtures/canvas';
import type { CanvasCompletion } from '@agent-learning/contracts';
import type { CanvasStoredRun } from '../src/canvas/storage';

const evidenceRoot = process.env.CANVAS_RESTORE_EVIDENCE_ROOT;
let h: Awaited<ReturnType<typeof fixtureCanvasService>>;
let completion: CanvasCompletion, first: CanvasStoredRun, last: CanvasStoredRun, explored: CanvasStoredRun;
let validRead: typeof h.store.get;
const observations: unknown[] = [];
const digest = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const restore = () => h.service.lastPassedExecution(h.sessionId, FIXTURE_WORKSPACE, 'connect-model');

beforeAll(async () => {
  if (evidenceRoot) await mkdir(evidenceRoot, { recursive: true });
  h = await fixtureCanvasService(evidenceRoot ? { directory: join(evidenceRoot, 'profile') } : {});
  await teachFixtureCanvas(h, 'connect-model');
  const original = fixtureCanvas('connect-model');
  const a = await h.run(h.request('connect-model', { kind: 'case', taskSetVersion: '2.0.0', caseId: 'connect-explain' }, original));
  expect((await h.evaluate(a.runId)).judgment.outcome).toBe('success');
  const exploration = structuredClone(original);
  exploration.nodes.push(canvasNode('second', 'llm.call', structuredClone(original.nodes.find(n => n.id === 'call')!.config)));
  exploration.edges = exploration.edges.filter(edge => edge.id !== 'answer');
  exploration.edges.push(canvasEdge('serial', 'call', 'text', 'second', 'text'), canvasEdge('second-answer', 'second', 'text', 'output', 'text'));
  const failed = await h.run(h.request('connect-model', { kind: 'case', taskSetVersion: '2.0.0', caseId: 'connect-explain' }, exploration));
  const rejected = await h.evaluate(failed.runId);
  expect(rejected.judgment.outcome).toBe('failure');
  expect(rejected.judgment.diagnostics.map(d => d.code)).toContain('SINGLE_MODEL_REQUIRED');
  const repaired = structuredClone(original);
  repaired.edges.find(edge => edge.id === 'answer')!.id = 'answer-rebuilt';
  const b = await h.run(h.request('connect-model', { kind: 'case', taskSetVersion: '2.0.0', caseId: 'connect-steps' }, repaired));
  const accepted = await h.evaluate(b.runId);
  expect(accepted.judgment.methodCompleted).toBe(true);
  completion = accepted.completion!;
  first = (await h.store.get(a.runId))!; last = (await h.store.get(b.runId))!;
  explored = (await h.store.get(failed.runId))!;
  validRead = h.store.get.bind(h.store);
  observations.push({ kind: 'actual-fixture-journey', first, failed, rejected, last, completion, fixtureCalls: h.counts(), realRequests: { model: 0, web: 0 } });
});
afterEach(() => vi.restoreAllMocks());
afterAll(async () => {
  if (!h) return;
  await h.close();
  if (evidenceRoot) await writeFile(join(evidenceRoot, 'restoration.json'), JSON.stringify({ observations, realRequests: { model: 0, web: 0 } }, null, 2));
  else await h.remove();
});

it('restores rebuilt edge IDs from the matching completion Run while accepting prior semantic-equivalent cases', async () => {
  expect(first.snapshot.method.methodHash).toBe(last.snapshot.method.methodHash);
  expect(first.snapshot.method).not.toEqual(last.snapshot.method);
  expect(first.snapshot.sourceMap).not.toEqual(last.snapshot.sourceMap);
  const beforeCalls = h.counts(), beforeSnapshots = digest([first, last]);
  const restored = await restore();
  const expected = await h.service.compile(h.sessionId, h.request('connect-model', last.snapshot.target, last.snapshot.method.canonicalSolution));
  expect(expected.ok).toBe(true); if (!expected.ok) throw Error('compile restored graph');
  expect(restored.completion).toEqual(completion);
  expect(restored.execution).toEqual({ solution: expected.solution, program: last.snapshot.prepared.program, sourceMap: last.snapshot.sourceMap });
  expect(restored.execution?.sourceMap.dataEdges.map(edge => edge.userEdgeId)).toContain('answer-rebuilt');
  expect(restored.execution?.sourceMap.dataEdges.map(edge => edge.userEdgeId)).not.toContain('answer');
  expect(digest([await validRead(first.runId!), await validRead(last.runId!)])).toBe(beforeSnapshots);
  expect(h.counts()).toEqual(beforeCalls);
  observations.push({ kind: 'restored', restored, beforeCalls, afterCalls: h.counts(), unchangedSnapshotDigest: beforeSnapshots });
});

it('refuses a completion with no exact graph/sourceMap source even if its methodHash is unchanged', async () => {
  const absent = structuredClone(completion);
  absent.method.canonicalSolution.edges.find(edge => edge.id === 'answer-rebuilt')!.id = 'never-executed-edge';
  // Fault injection after the authenticated completion boundary; no signature is rewritten.
  vi.spyOn(h.store, 'lastPassed').mockResolvedValue(absent);
  await expect(restore()).rejects.toMatchObject({ code: 'EVIDENCE_MISSING' });
});

it.each(['different valid method', 'different valid case'] as const)('rejects a fully authenticated Run associated with the %s', async mismatch => {
  const linked = structuredClone(completion);
  linked.acceptedCases[0]!.runId = mismatch === 'different valid method' ? explored.runId! : last.runId!;
  vi.spyOn(h.store, 'lastPassed').mockResolvedValue(linked);
  await expect(restore()).rejects.toMatchObject({ code: 'EVIDENCE_INVALID' });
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
  ['level ownership', (run: CanvasStoredRun) => { run.snapshot.levelId = 'compose-messages'; }],
  ['origin ownership', (run: CanvasStoredRun) => { run.snapshot.origin = 'real'; }],
  ['workspace ownership', (run: CanvasStoredRun) => { run.snapshot.workspaceId = 'dec8b76f-27d2-4bd2-ac92-464ea76426ed'; }],
] as const)('still strictly authenticates the earlier accepted Run: %s', async (name, mutate) => {
  // The earlier Run is deliberately NOT the selected exact-completion source.
  // Exercise the post-authentication recompilation/association boundary independently
  // of the storage signature tests below. Original signed database bytes stay intact.
  // Visit the matching source FIRST, proving selection cannot short-circuit checks.
  vi.spyOn(h.store, 'lastPassed').mockResolvedValue({ ...completion, acceptedCases: [...completion.acceptedCases].reverse() });
  vi.spyOn(h.store, 'get').mockImplementation(async id => {
    const run = await validRead(id);
    if (run && id === first.runId) mutate(run);
    return run;
  });
  const before = h.counts();
  if (name === 'workspace ownership') await expect(restore()).rejects.toThrow('workspace');
  else await expect(restore()).rejects.toMatchObject({ status: 409 });
  expect(h.counts()).toEqual(before);
  observations.push({ kind: 'post-authentication-counterexample', name, rejected: true, callsUnchanged: true });
});

it('rejects missing or unsigned altered persisted evidence without re-signing or changing the original rows', async () => {
  const db = new DatabaseSync(join(h.directory, 'test.sqlite'));
  const row = db.prepare('SELECT snapshot,payload FROM runs WHERE run_id=?').get(first.runId!)!;
  const before = h.counts();
  try {
    const changed = JSON.parse(String(row.snapshot)); changed.method.canonicalSolution.edges[0].id = 'forged-edge';
    db.prepare('UPDATE runs SET snapshot=? WHERE run_id=?').run(JSON.stringify(changed), first.runId!);
    await expect(restore()).rejects.toMatchObject({ code: 'EVIDENCE_INVALID' });
    db.prepare('UPDATE runs SET snapshot=?,payload=NULL WHERE run_id=?').run(String(row.snapshot), first.runId!);
    await expect(restore()).rejects.toMatchObject({ code: 'EVIDENCE_MISSING' });
  } finally {
    db.prepare('UPDATE runs SET snapshot=?,payload=? WHERE run_id=?').run(String(row.snapshot), String(row.payload), first.runId!);
    db.close();
  }
  expect(await validRead(first.runId!)).toEqual(first);
  expect(h.counts()).toEqual(before);
  observations.push({ kind: 'persisted-evidence-counterexamples', unsignedMutationRejected: true, missingPayloadRejected: true, originalRowRestoredWithoutResigning: true });
});
