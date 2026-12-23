import { afterAll, beforeAll, expect, it } from 'vitest';
import { fixtureCanvasService, teachFixtureCanvas } from '../../../../tests/fixtures/canvas';
import type { CanvasEvidenceView } from './canvas-api';
import { MAX_RUN_STEPS } from '@agent-learning/contracts';
import type { RunObservation } from '@agent-learning/contracts';
import { isDataOnlyKind } from '../../../../packages/capabilities/src';
import { advancePlayback, playbackView, RuntimeProjector, seenPlayback, TURN_MS } from './runtime-projection';
import type { RuntimePlayback, RuntimeProjection } from './runtime-projection';
import { CanvasRuntimeObserver } from './canvas-runtime-observer';
import { RunDetailReader } from './component-details/run-detail-reader';
import { attemptScope } from './component-details/run-detail-model';

let fixture: Awaited<ReturnType<typeof fixtureCanvasService>>;
let direct: CanvasEvidenceView, loop: CanvasEvidenceView, directEvents: RunObservation, loopEvents: RunObservation;
const scope = (view: CanvasEvidenceView) => ({ workspaceId: view.run.workspaceId, documentId: 'build-loop:teaching:3', sessionId: 'isolated-fixture', methodId: view.run.method.methodHash });
beforeAll(async () => {
  fixture = await fixtureCanvasService();
  await teachFixtureCanvas(fixture, 'build-loop');
  for (const [name, prompt] of [['direct', '直接给出答案，无需工具。'], ['loop', '读取 https://yizhan.example/cabinet/mailing-rules 并回答。']] as const) {
    const request = fixture.request('build-loop', { kind: 'teaching', round: 2, currentInput: prompt, history: [] });
    const run = await fixture.run(request);
    expect(run.status).toBe('completed');
    const snapshot = await fixture.service.evidence(fixture.sessionId, run.workspaceId, run.runId);
    const events = await fixture.service.observe(fixture.sessionId, run.workspaceId, run.runId, 0);
    if (name === 'direct') { direct = snapshot; directEvents = events; } else { loop = snapshot; loopEvents = events; }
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
/** 运行到一半读到的记录：只有前几次激活。 */
const halfway = (view: CanvasEvidenceView, count = 9) => {
  const activations = view.evidence!.activations.slice(0, count), ids = new Set(activations.map(item => item.activationId));
  return { ...view.evidence!, activations, controlEdges: view.evidence!.controlEdges.filter(edge => ids.has(edge.fromActivationId)) };
};
const wires = (view: CanvasEvidenceView) => { const p = new RuntimeProjector(scope(view), view.run.runId, view.run.sourceMap, 'completed', 'history'); p.reconcile(view.evidence, 'completed'); const { dataEdges, controlEdges } = p.snapshot(); return { data: [...dataEdges].sort(), control: [...controlEdges].sort() }; };
const lines = (observer: CanvasRuntimeObserver) => { const { dataEdges, controlEdges } = observer.getSnapshot()!; return { data: [...dataEdges].sort(), control: [...controlEdges].sort() }; };
it('跑完以后走过的线都绿、没走过的不绿：最后那次读记录被自动核对顶掉了，要等到全的那份', async () => {
  for (const view of [loop, direct]) {
    let ended = false; const running = { ...view.run, status: 'running' as const };
    const reader = new RunDetailReader({ latestAttempt: async () => ({ run: ended ? view.run : running }), evidence: async () => ended ? view : { run: running, evidence: halfway(view, 5) }, content: async () => { throw Error('用不到'); } });
    await reader.select({ canvasVersion: '2.0.0', workspaceId: view.run.workspaceId, origin: view.run.origin, levelId: view.run.levelId, scope: attemptScope(view.run.target) }); expect(reader.getSnapshot().evidence?.activations).toHaveLength(5);
    const observer = new CanvasRuntimeObserver(), events = view === loop ? loopEvents : directEvents;
    await observer.watch({ async *observeRun() { ended = true; yield { protocolVersion: '1.0.0', observation: events }; } }, scope(view), { run: running, evidence: null }, async () => {
      // 跑完那一刻页面也在读同一份：两次几乎同时发出去，先发的那次被后发的顶掉。
      const mine = reader.refresh(); void reader.refresh(); await mine; const value = reader.getSnapshot(); return value.run ? { run: value.run, evidence: value.evidence } : null;
    });
    expect(lines(observer)).toEqual(wires(view)); expect(observer.getSnapshot()!.connection).toBe('connected');
  }
  expect(wires(loop).control).toEqual(expect.arrayContaining(['yes', 'no', 'repeat'])); expect(wires(direct).control).not.toContain('yes');
});
it('跑完后读到的还是中途那份记录，不当成最后一份，接着再读', async () => {
  const observer = new CanvasRuntimeObserver(); let reads = 0;
  await observer.watch({ async *observeRun() { yield { protocolVersion: '1.0.0', observation: loopEvents }; } }, scope(loop), { run: { ...loop.run, status: 'running' }, evidence: null }, async () => ++reads === 1 ? { run: loop.run, evidence: halfway(loop) } : loop);
  expect(reads).toBe(2); expect(lines(observer)).toEqual(wires(loop));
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
/** 夹具那张图里做事的组件。 */
const actsOf = (view: CanvasEvidenceView) => new Set(view.run.method.canonicalSolution.nodes.filter(node => !isDataOnlyKind(node.kind)).map(node => node.id));
const lit = (view: RuntimeProjection, acts: ReadonlySet<string>) => Object.entries(view.nodes).filter(([id, node]) => acts.has(id) && (node.state === 'running' || node.state === 'receiving')).map(([id]) => id);
it('第 17 条：整轮一眨眼就跑完，画面也照先后一个一个放，每个做事的组件至少亮 0.3 秒，第二圈再来一遍', () => {
  const acts = actsOf(loop), p = new RuntimeProjector(scope(loop), loop.run.runId, loop.run.sourceMap, 'running'); p.setConnection('connected');
  p.ingest(loopEvents.events); p.reconcile(loop.evidence, 'completed'); const runtime = p.snapshot(); expect(runtime.status).toBe('completed');
  expect(TURN_MS).toBeGreaterThanOrEqual(300);
  let playback: RuntimePlayback = seenPlayback(undefined, acts), now = 1000; const shown: string[] = [];
  for (let guard = 0; guard < 40; guard++) {
    const step = advancePlayback(playback, runtime, acts, now); playback = step.playback;
    if (step.wait === null) break;
    const view = playbackView(playback, runtime, acts), on = lit(view, acts);
    // 同一时间只有一个亮着；它没亮够，早一毫秒去看也不会换人。
    expect(on).toHaveLength(1); expect(step.wait).toBe(TURN_MS); expect(advancePlayback(playback, runtime, acts, now + TURN_MS - 1).playback).toBe(playback);
    expect(view.status).toBe('completed'); shown.push(on[0]!); now += step.wait;
  }
  // 循环历史存完就取，算轮到一次；资料加进去以后回到它，第二圈的 LLM Call、更新、判断再亮一遍，最后才是实际输出。
  expect(shown).toEqual(['history', 'call', 'said', 'predicate', 'tool', 'got', 'history', 'call', 'said', 'predicate', 'output']);
  expect(playbackView(playback, runtime, acts)).toBe(runtime);
});
it('还没轮到的组件和线先不变样，走到了才跟着变', () => {
  const acts = actsOf(loop), p = new RuntimeProjector(scope(loop), loop.run.runId, loop.run.sourceMap, 'running'); p.setConnection('connected');
  p.ingest(loopEvents.events); p.reconcile(loop.evidence, 'completed'); const runtime = p.snapshot(), at = (shown: number, held = true) => playbackView({ runId: runtime.runId, shown, since: 0, held }, runtime, acts);
  const model = at(2); expect(lit(model, acts)).toEqual(['call']); expect(model.nodes.history?.state).toBe('completed'); expect(model.nodes.tool).toBeUndefined(); expect(model.nodes.output).toBeUndefined();
  expect(model.controlEdges).not.toContain('yes'); expect(model.dataEdges).not.toContain('call-tool'); expect(model.dataEdges).not.toContain('call-output');
  const tool = at(5); expect(lit(tool, acts)).toEqual(['tool']); expect(tool.nodes.call?.state).toBe('completed'); expect(tool.controlEdges).toContain('yes'); expect(tool.controlEdges).not.toContain('repeat'); expect(tool.dataEdges).toContain('call-tool');
  expect(at(7).controlEdges).toContain('repeat'); expect(at(7).controlEdges).not.toContain('no'); expect(at(11).controlEdges).toContain('no'); expect(at(11).dataEdges).toContain('call-output');
});
it('“本轮新增上下文”现在有几条：更新一次多一次，循环历史收走变回 0，跟着画面一步一步变；只有事件、没有完整记录时也数得出', () => {
  const acts = actsOf(loop), counts = (runtime: RuntimeProjection) => Array.from({ length: 11 }, (_, index) => playbackView({ runId: runtime.runId, shown: index + 1, since: 0, held: true }, runtime, acts).roundCount);
  const p = new RuntimeProjector(scope(loop), loop.run.runId, loop.run.sourceMap, 'running'); p.setConnection('connected'); expect(p.snapshot().roundCount).toBe(0);
  p.ingest(loopEvents.events); const live = p.snapshot();
  // 循环历史、她说话、更新、判断、取资料、更新；转回去；她说话、更新、判断、出口。她最后那封回信没人收，所以停在 1 条。
  expect(counts(live)).toEqual([0, 0, 1, 1, 1, 2, 0, 0, 1, 1, 1]); expect(live.roundCount).toBe(1);
  const old = new RuntimeProjector(scope(loop), loop.run.runId, loop.run.sourceMap, 'completed', 'history'); old.reconcile(loop.evidence, 'completed'); expect(old.snapshot().roundCount).toBe(1);
});
it('真的还在跑的那个一直等着，跑完再往下；停止、出错、断线马上照实显示；旧记录和画布打开时已经有的不重放', () => {
  const acts = actsOf(loop), p = new RuntimeProjector(scope(loop), loop.run.runId, loop.run.sourceMap, 'running'); p.setConnection('connected');
  const firstCall = loopEvents.events.findIndex(event => event.type === 'node.started' && event.nodeId === 'call');
  p.ingest(loopEvents.events.slice(0, firstCall + 1));
  let playback = seenPlayback(undefined, acts); for (const now of [0, TURN_MS]) playback = advancePlayback(playback, p.snapshot(), acts, now).playback;
  expect(lit(playbackView(playback, p.snapshot(), acts), acts)).toEqual(['call']);
  const waiting = advancePlayback(playback, p.snapshot(), acts, TURN_MS * 30); expect(waiting.wait).toBeNull(); expect(lit(playbackView(waiting.playback, p.snapshot(), acts), acts)).toEqual(['call']);
  // 早亮够了，一跑完就换下一个。
  const second = loopEvents.events.findIndex((event, index) => index > firstCall && event.type === 'node.started' && event.nodeId === 'tool'); p.ingest(loopEvents.events.slice(0, second + 1));
  const next = advancePlayback(waiting.playback, p.snapshot(), acts, TURN_MS * 30); expect(lit(playbackView(next.playback, p.snapshot(), acts), acts)).toEqual(['said']);
  p.setConnection('disconnected'); expect(playbackView(next.playback, p.snapshot(), acts)).toBe(p.snapshot()); p.setConnection('connected');
  for (const status of ['cancelled', 'failed'] as const) {
    const stopped = new RuntimeProjector(scope(loop), loop.run.runId, loop.run.sourceMap, 'running'); stopped.setConnection('connected'); stopped.ingest(loopEvents.events.slice(0, second + 1)); stopped.setStatus(status);
    expect(playbackView(next.playback, stopped.snapshot(), acts)).toBe(stopped.snapshot()); expect(advancePlayback(next.playback, stopped.snapshot(), acts, 0).wait).toBeNull(); expect(stopped.snapshot().nodes.tool?.state).toBe('interrupted');
  }
  const old = new RuntimeProjector(scope(loop), loop.run.runId, loop.run.sourceMap, 'completed', 'history'); old.reconcile(loop.evidence, 'completed'); old.setConnection('connected');
  expect(playbackView(seenPlayback(undefined, acts), old.snapshot(), acts)).toBe(old.snapshot());
  const done = new RuntimeProjector(scope(loop), loop.run.runId, loop.run.sourceMap, 'running'); done.setConnection('connected'); done.ingest(loopEvents.events);
  expect(playbackView(seenPlayback(done.snapshot(), acts), done.snapshot(), acts)).toBe(done.snapshot());
});
it('长的运行：走满步数上限也不会当成断线，每一次激活都记着（第六关一次能走三四百步，第十关更多）', () => {
  const map = { version: '2.0.0' as const, nodes: [{ runtimeNodeId: 'call', userNodeId: 'call', role: 'component' }], ports: [], edges: [], dataEdges: [] };
  const projector = new RuntimeProjector({ workspaceId: 'w', documentId: 'd', sessionId: 's', methodId: 'm' }, 'long', map, 'running'); projector.setConnection('connected');
  const run = { schemaVersion: '1.0.0' as const, runId: 'long', timestamp: '2026-12-23T00:00:00.000Z', nodeId: 'call' };
  projector.ingest(Array.from({ length: MAX_RUN_STEPS }, (_, index) => [
    { ...run, eventId: `s${index}`, seq: index * 2 + 1, type: 'node.started' as const, activationId: `a${index}`, payload: { kind: 'llm.call', regionIterations: {} } },
    { ...run, eventId: `c${index}`, seq: index * 2 + 2, type: 'node.completed' as const, activationId: `a${index}`, payload: { exit: 'next', outputs: {} } },
  ]).flat());
  const seen = projector.snapshot(); expect([seen.continuity, seen.steps.length, seen.nodes.call?.state]).toEqual(['continuous', MAX_RUN_STEPS, 'completed']);
});
