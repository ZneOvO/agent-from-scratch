import { afterAll, beforeAll, expect, it } from 'vitest';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fixtureCanvasService, teachFixtureCanvas } from '../../../../tests/fixtures/canvas';
import type { CanvasEvidenceView } from './canvas-api';
import type { RunObservation } from '@agent-learning/contracts';
import { RuntimeProjector } from './runtime-projection';
import { CanvasRuntimeObserver } from './canvas-runtime-observer';

let fixture: Awaited<ReturnType<typeof fixtureCanvasService>>;
let direct: CanvasEvidenceView, loop: CanvasEvidenceView, directEvents: RunObservation, loopEvents: RunObservation;
const directory = process.env['WORKSHOP_RUNTIME_EVIDENCE'];
const scope = (view: CanvasEvidenceView) => ({ workspaceId: view.run.workspaceId, documentId: 'build-loop:teaching:3', sessionId: 'isolated-fixture', methodId: view.run.method.methodHash });
beforeAll(async () => {
  fixture = await fixtureCanvasService(directory ? { directory: join(directory, 'profile') } : {});
  await teachFixtureCanvas(fixture, 'build-loop');
  for (const [name, prompt] of [['direct', '直接给出答案，无需工具。'], ['loop', '读取 https://docs.python.org/3/tutorial/introduction.html 并回答。']] as const) {
    const request = fixture.request('build-loop', { kind: 'teaching', round: 3, currentInput: prompt, history: [] });
    const run = await fixture.run(request);
    expect(run.status).toBe('completed');
    const snapshot = await fixture.service.evidence(fixture.sessionId, run.workspaceId, run.runId);
    const events = await fixture.service.observe(fixture.sessionId, run.workspaceId, run.runId, 0);
    if (name === 'direct') { direct = snapshot; directEvents = events; } else { loop = snapshot; loopEvents = events; }
    if (directory) { await mkdir(directory, { recursive: true }); await writeFile(join(directory, `${name}.json`), JSON.stringify({ snapshot, events, counts: fixture.counts(), realRequests: { model: 0, web: 0 } }, null, 2)); }
  }
}, 60000);
afterAll(async () => { await fixture?.close(); });

it('uses real consumer sources, producer activation and control mappings; leaves unused branch and fan-out neutral', () => {
  const p = new RuntimeProjector(scope(direct), direct.run.runId, direct.run.sourceMap, 'running');
  p.setConnection('connected'); p.ingest(directEvents.events); p.reconcile(direct.evidence, direct.run.status);
  const view = p.snapshot();
  expect(view.controlEdges).toContain('no'); expect(view.controlEdges).not.toContain('yes');
  expect(view.dataEdges).toContain('call-output'); expect(view.dataEdges).not.toContain('call-tool');
  expect(view.nodes.tool).toBeUndefined(); expect(view.nodes.output?.state).toBe('completed');
  expect(view.controlEdges.every(id => direct.run.method.canonicalSolution.edges.some(e => e.id === id))).toBe(true);
  const bad = structuredClone(direct.evidence!);
  for (const activation of bad.activations) for (const source of Object.values(activation.sources)) source.producerActivationId = 'unproven';
  const noProducer = new RuntimeProjector(scope(direct), direct.run.runId, direct.run.sourceMap, 'running');
  noProducer.reconcile(bad, 'completed'); expect(noProducer.snapshot().dataEdges).toEqual([]);
});
it('aggregates all actual history.loop internal roles and repeated activations without conflating runs', () => {
  const p = new RuntimeProjector(scope(loop), loop.run.runId, loop.run.sourceMap, 'running');
  p.setConnection('connected'); p.ingest(loopEvents.events); p.reconcile(loop.evidence, 'completed');
  const view = p.snapshot();
  expect(view.nodes.history!.activations.length).toBeGreaterThan(2);
  expect(new Set(view.nodes.history!.activations.map(a => a.runtimeNodeId)).size).toBeGreaterThan(1);
  expect(view.nodes.call!.activations.length).toBe(2);
  expect(view.controlEdges).toEqual(expect.arrayContaining(['yes', 'no', 'repeat']));
  const before = p.snapshot(); p.ingest(directEvents.events); p.reconcile(direct.evidence, 'failed');
  expect(p.snapshot()).toBe(before);
});
it('orders and deduplicates sequences, exposes gaps, reconciles snapshots and keeps terminal sticky', () => {
  const p = new RuntimeProjector(scope(loop), loop.run.runId, loop.run.sourceMap, 'running'); p.setConnection('connected');
  const events = loopEvents.events;
  p.ingest([events[1]!, events[1]!]); expect(p.snapshot().cursor).toBe(0); expect(p.snapshot().continuity).toBe('gap');
  p.ingest([events[0]!]); expect(p.snapshot().cursor).toBe(2);
  p.markGap(); p.reconcile(loop.evidence, 'completed', loop.run.report!.lastSeq);
  expect(p.snapshot().continuity).toBe('snapshot');
  const starts = events.filter(e => e.type === 'node.started');
  p.ingest([{ ...starts[0]!, seq: p.snapshot().cursor + 1, activationId: 'late-activation' }]);
  expect(Object.values(p.snapshot().nodes).flatMap(n => n.activations).some(a => a.activationId === 'late-activation')).toBe(false);
  expect(Object.values(p.snapshot().nodes).every(n => n.state === 'completed')).toBe(true);
});
it('streams a single batch beyond 512 consecutive deltas through its completed tail without a snapshot', () => {
  const started = loopEvents.events.find(e => e.type === 'node.started' && e.nodeId === 'call')!;
  const delta = loopEvents.events.find(e => e.type === 'model.delta' && e.nodeId === 'call')!;
  const completed = loopEvents.events.find(e => e.type === 'node.completed' && e.nodeId === 'call')!;
  const end = loopEvents.events.find(e => e.type === 'run.completed')!;
  const p = new RuntimeProjector(scope(loop), loop.run.runId, loop.run.sourceMap, 'running'); p.setConnection('connected');
  p.ingest([{ ...started, seq: 1 }, ...Array.from({ length: 1024 }, (_, i) => ({ ...delta, seq: i + 2, activationId: started.activationId })), { ...completed, seq: 1026, activationId: started.activationId }, { ...end, seq: 1027 }]);
  expect(p.snapshot().cursor).toBe(1027); expect(p.snapshot().continuity).toBe('continuous');
  expect(p.snapshot().nodes.call?.state).toBe('completed'); expect(p.snapshot().nodes.call?.activations).toHaveLength(1);
  expect(p.snapshot().pathEvidence).toBe('unavailable'); expect(p.snapshot().status).toBe('completed');
});
it('retained gaps leave unobserved L5 nodes unknown, preserve completed facts and accept later exact starts', () => {
  const p = new RuntimeProjector(scope(loop), loop.run.runId, loop.run.sourceMap, 'running'); p.setConnection('connected');
  const firstDone = loopEvents.events.findIndex(e => e.type === 'node.completed');
  p.ingest(loopEvents.events.slice(0, firstDone + 1));
  p.retainedGap(p.snapshot().cursor + 1, p.snapshot().cursor + 3);
  expect(p.snapshot().nodes.current?.state).toBe('completed'); expect(p.snapshot().nodes.call?.state).toBe('unknown');
  const start = loopEvents.events.find(e => e.type === 'node.started' && e.nodeId === 'call')!;
  p.ingest([{ ...start, seq: p.snapshot().cursor + 1 }]); expect(p.snapshot().nodes.call?.state).toBe('running');
  expect(p.snapshot().nodes.tool?.state).toBe('unknown');
  p.reconcile(loop.evidence, 'completed', loop.run.report!.lastSeq); expect(p.snapshot().continuity).toBe('snapshot');
});
it('does not animate a disconnected or historical activation and leaves previously completed facts intact', () => {
  const startIndex = loopEvents.events.findIndex(e => e.type === 'node.started' && e.nodeId?.includes('call'));
  expect(startIndex).toBeGreaterThan(0);
  const p = new RuntimeProjector(scope(loop), loop.run.runId, loop.run.sourceMap, 'running'); p.setConnection('connected');
  p.ingest(loopEvents.events.slice(0, startIndex + 1)); expect(p.snapshot().nodes.call?.state).toBe('running');
  p.setConnection('disconnected'); expect(p.snapshot().nodes.call?.state).toBe('unknown');
  expect(p.snapshot().nodes.current?.state).toBe('completed');
  p.setStatus('cancelled'); expect(p.snapshot().nodes.call?.state).toBe('interrupted');
  const historical = new RuntimeProjector(scope(loop), loop.run.runId, loop.run.sourceMap, 'running', 'history');
  historical.ingest(loopEvents.events.slice(0, startIndex + 1)); historical.setConnection('connected');
  expect(historical.snapshot().nodes.call?.state).toBe('unknown');
});
it('observer rejects stale asynchronous snapshots when a different document/run is selected', async () => {
  const observer = new CanvasRuntimeObserver();
  let release!: (value: CanvasEvidenceView) => void;
  const old = observer.watch({ async *observeRun() { yield { protocolVersion: '1.0.0', observation: loopEvents }; } }, scope(loop), { ...loop, run: { ...loop.run, status: 'running' } }, () => new Promise(resolve => { release = resolve; }));
  await Promise.resolve(); await Promise.resolve();
  await observer.watch({ async *observeRun() {} }, { ...scope(direct), documentId: 'different-document' }, direct, async () => direct);
  release(loop); await old;
  expect(observer.getSnapshot()?.runId).toBe(direct.run.runId);
  expect(observer.getSnapshot()?.scope.documentId).toBe('different-document');
  expect(observer.getSnapshot()?.source).toBe('history');
  observer.detach(); expect(observer.getSnapshot()).toBeNull();
});
it('advances a genuine retention range before processing later events, even without an active report lastSeq', async () => {
  const observer = new CanvasRuntimeObserver(); const cursors: number[] = [];
  observer.subscribe(() => { const value = observer.getSnapshot(); if (value) cursors.push(value.cursor); });
  const lost = 3;
  await observer.watch({ async *observeRun() {
    yield { protocolVersion: '1.0.0', observation: { ...loopEvents, afterSeq: 0, events: loopEvents.events.slice(lost), gap: { fromSeq: 1, toSeq: lost, reason: 'retention', summary: 'retained test stream' } } };
  } }, scope(loop), { run: { ...loop.run, status: 'running', report: null }, evidence: null }, async () => loop);
  expect(cursors).toContain(loopEvents.events.at(-1)!.seq);
  expect(observer.getSnapshot()?.continuity).toBe('snapshot');
  expect(observer.getSnapshot()?.nodes.history?.state).toBe('completed');
});
it('retries final evidence after a read failure and pending persistence, then becomes durable', async () => {
  const observer = new CanvasRuntimeObserver(); let reads = 0;
  await observer.watch({ async *observeRun() { yield { protocolVersion: '1.0.0', observation: directEvents }; } }, scope(direct), { run: { ...direct.run, status: 'running' }, evidence: null }, async () => {
    reads++;
    if (reads === 1) throw Error('temporary read failure');
    if (reads === 2) return { run: { ...direct.run, persistence: 'pending' }, evidence: direct.evidence };
    return direct;
  });
  expect(reads).toBe(3); expect(observer.getSnapshot()?.status).toBe('completed'); expect(observer.getSnapshot()?.connection).toBe('connected');
});
it('bounds failed final reads and can explicitly recover without executing a Run', async () => {
  const observer = new CanvasRuntimeObserver(); let reads = 0, subscriptions = 0;
  const api = { async *observeRun() { subscriptions++; yield { protocolVersion: '1.0.0' as const, observation: directEvents }; } };
  await observer.watch(api, scope(direct), { run: { ...direct.run, status: 'completed', persistence: 'pending' }, evidence: null }, async () => { reads++; return null; });
  expect(reads).toBe(4); expect(subscriptions).toBe(0); expect(observer.getSnapshot()?.connection).toBe('disconnected');
  await observer.watch(api, scope(direct), direct, async () => direct);
  expect(observer.getSnapshot()?.connection).toBe('connected'); expect(subscriptions).toBe(0);
});
it('projects actual started → model.delta → completed and preserves node objects for later text deltas', () => {
  const deltaIndex = loopEvents.events.findIndex(e => e.type === 'model.delta' && e.nodeId === 'call');
  expect(deltaIndex).toBeGreaterThan(0);
  const p = new RuntimeProjector(scope(loop), loop.run.runId, loop.run.sourceMap, 'running'); p.setConnection('connected');
  p.ingest(loopEvents.events.slice(0, deltaIndex)); expect(p.snapshot().nodes.call?.state).toBe('running');
  p.ingest([loopEvents.events[deltaIndex]!]); expect(p.snapshot().nodes.call?.state).toBe('receiving');
  const nodes = p.snapshot().nodes;
  p.ingest([{ ...loopEvents.events[deltaIndex]!, seq: p.snapshot().cursor + 1 }]);
  expect(p.snapshot().nodes).toBe(nodes); // No whole graph projection for each text delta.
  p.reconcile(loop.evidence, 'completed'); expect(p.snapshot().nodes.call?.state).toBe('completed');
});
it('separates configuration diagnostics, unknown Run failures and a proven node error; rejects late failure deltas', () => {
  const started = loopEvents.events.find(e => e.type === 'node.started' && e.nodeId === 'call')!;
  const diagnostic = { ...started, eventId: 'failure', seq: 2, type: 'diagnostic', payload: { code: 'FIXTURE_ERROR', message: 'Observed execution error', severity: 'error' as const, source: 'provider' as const, path: [], retryable: false } };
  const p = new RuntimeProjector(scope(loop), loop.run.runId, loop.run.sourceMap, 'running'); p.setConnection('connected');
  p.ingest([{ ...diagnostic, seq: 1, nodeId: undefined, activationId: undefined, payload: { ...diagnostic.payload, source: 'configuration' } }]);
  expect(p.snapshot().nodes).toEqual({});
  p.ingest([{ ...started, seq: 2 }, { ...diagnostic, seq: 3, payload: { ...diagnostic.payload, source: 'configuration' } }]); expect(p.snapshot().nodes.call?.state).toBe('running');
  p.ingest([{ ...diagnostic, seq: 4 }]); expect(p.snapshot().nodes.call?.state).toBe('failed');
  expect(Object.values(p.snapshot().nodes).filter(n => n.state === 'failed')).toHaveLength(1);
  p.setStatus('failed');
  const delta = loopEvents.events.find(e => e.type === 'model.delta')!;
  p.ingest([{ ...delta, seq: 5, nodeId: started.nodeId, activationId: started.activationId }]);
  expect(p.snapshot().nodes.call?.state).toBe('failed');
  const unknown = new RuntimeProjector(scope(loop), loop.run.runId, loop.run.sourceMap, 'running');
  unknown.setStatus('failed'); expect(unknown.snapshot().nodes).toEqual({});
  unknown.reconcile(null, 'failed', 0, [{ ...diagnostic.payload, nodeId: 'call' }]); expect(unknown.snapshot().nodes.call?.state).toBe('failed');
});
