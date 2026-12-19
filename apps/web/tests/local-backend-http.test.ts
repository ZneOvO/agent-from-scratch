import { afterEach, expect, it } from 'vitest';
import { ApiErrorSchema, VERSIONS } from '@agent-learning/contracts';
import { canvasNode } from '../../../tests/fixtures/canvas';
import { ApiFailure } from '../src/api/client';
import { dummySecret, fixtureConnection, localBackendFixture, uniqueDatabase } from './local-backend-fixture';

const closers: (() => Promise<unknown>)[] = [];
afterEach(async () => { for (const close of closers.splice(0).reverse()) await close(); });
async function setup(options: Parameters<typeof localBackendFixture>[0] = {}) { const h = await localBackendFixture(options); closers.push(h.close); return h; }
const teaching = { kind: 'teaching' as const, round: 1, currentInput: 'fixture question', history: [] };
const codes = (body: { error: { diagnostics: { code: string }[] } }) => body.error.diagnostics.map(item => item.code);

it('answers session, course and level requests in the shapes the page client already parses, listing the nine connected levels', async () => {
  const h = await setup();
  const health = await h.send('/health');
  expect(health.body).toEqual({ status: 'ok', productVersion: VERSIONS.product, protocolVersion: VERSIONS.api });
  expect(health.headers.get('cache-control')).toBe('no-store'); expect(health.headers.get('x-agent-learning-service-instance')).toMatch(/^[0-9a-f-]{36}$/);
  // 页面开着期间只有一个会话：读和建拿到的是同一个。
  const session = await h.api.getSession();
  expect(session.sessionId).toBe(h.session.sessionId); expect((await h.api.createSession({ protocolVersion: VERSIONS.api })).sessionId).toBe(session.sessionId);
  expect(session).toMatchObject({ activeRuns: [], activeEvaluations: [], credentials: [] });
  expect(await h.ok('/canvas/workspace')).toEqual({ canvasVersion: '2.0.0', workspaceId: h.workspaceId, origin: 'test' });
  const { course } = await h.api.getCourse(VERSIONS.course);
  // 第 1–9 关都已经接通；第 10–11 关登记为还没开放，没有接口可以调用。
  expect(course.levels.map(level => level.id)).toEqual(['connect-model', 'compose-messages', 'call-tools', 'build-loop', 'session-control', 'context-management', 'skills-resources', 'long-term-memory', 'coding-permissions']);
  expect(course.futureRoute.map(item => item.title)).toEqual(['子 Agent：委托与并行', '综合挑战']);
  for (const ref of course.levels) expect((await h.api.getLevel(ref.id, ref.version)).level.id).toBe(ref.id);
  await expect(h.api.getLevel('no-such-level', '1.0.0')).rejects.toMatchObject({ code: 'NOT_FOUND' });
  await expect(h.api.getCourse('9.9.9')).rejects.toBeInstanceOf(ApiFailure);
  const missing = await h.send('/session-control/workspaces/status');
  expect(missing.status).toBe(404); expect(ApiErrorSchema.parse(missing.body).error.code).toBe('NOT_FOUND'); expect(codes(missing.body)).toEqual(['LOCAL_ROUTE_MISSING']);
  expect((await h.catalog('connect-model')).taskSet.levelId).toBe('connect-model');
  expect((await h.send('/canvas/levels/no-such-level/tasks')).status).toBe(404);
});

it('rejects malformed, foreign-scope and secret-bearing requests with the same error shapes as before, without calling the model', async () => {
  const h = await setup(); const { target } = await h.connect();
  const bad = await h.send('/canvas/compile', { canvasVersion: '1.0.0' });
  expect(bad.status).toBe(400); expect(ApiErrorSchema.parse(bad.body).error.code).toBe('VALIDATION_FAILED'); expect(codes(bad.body)).toEqual(['REQUEST_SCHEMA']);
  expect((await h.send('/runs', { levelId: 'connect-model' })).status).toBe(400);
  const text = await h.backend.fetch('/api/v1/canvas/compile', { method: 'POST', body: '{not json' });
  expect(text.status).toBe(400);
  expect((await h.backend.fetch('/api/v1/canvas/compile', { method: 'POST', body: JSON.stringify({ padding: 'x'.repeat(3_000_000) }) })).status).toBe(413);
  // 画布里出现已登记的 key：请求被拒，回应里也不回显它。
  const leaking = h.request('connect-model', { ...teaching, currentInput: `my key is ${dummySecret}` });
  const leaked = await h.send('/runs', leaking);
  expect(leaked.status).toBe(400); expect(codes(leaked.body)).toEqual(['SENSITIVE_CONTENT']); expect(JSON.stringify(leaked.body)).not.toContain(dummySecret);
  // 别的会话、别的工作区的连接目标一律拒绝。
  const foreign = await h.send('/canvas/connection-status', { ...target, sessionId: 'someone-else' });
  expect(foreign.status).toBe(403); expect(foreign.body.error.code).toBe('FORBIDDEN'); expect(codes(foreign.body)).toEqual(['CONNECTION_SCOPE']);
  expect((await h.send('/canvas/connection-scope', { workspaceId: crypto.randomUUID(), sessionId: h.session.sessionId, documentKey: 'x' })).status).toBe(403);
  expect((await h.send('/canvas/connection-bind', { target, connection: { ...fixtureConnection, model: 'another-model' }, secret: dummySecret })).status).not.toBe(200);
  const unknown = await h.send(`/runs/${crypto.randomUUID()}`);
  expect(unknown.status).toBe(404); expect(unknown.body.error.code).toBe('RUN_EXPIRED');
  expect((await h.send(`/content/${crypto.randomUUID()}?runId=${crypto.randomUUID()}`)).status).toBe(404);
  expect(h.counts()).toEqual({ model: 0, tool: 0 });
});

it('keeps a request id tied to one request: replaying returns the same run, reusing it for different content is a conflict', async () => {
  const h = await setup(); await h.connect();
  const body = h.request('connect-model', teaching);
  const first = await h.ok('/runs', body); await h.watch(first.handle.runId);
  const replay = await h.ok('/runs', body);
  expect(replay.handle.runId).toBe(first.handle.runId); expect(h.counts().model).toBe(1);
  const conflict = await h.send('/runs', { ...body, target: { ...teaching, currentInput: 'a different question' } });
  expect(conflict.status).toBe(409); expect(conflict.body.error.code).toBe('IDEMPOTENCY_CONFLICT');
  // 运行结果和证据内容都读得到。
  const run = await h.ok(`/runs/${first.handle.runId}`);
  expect(run).toMatchObject({ protocolVersion: VERSIONS.api, runId: first.handle.runId, status: 'completed', origin: 'test', canvas: { runId: first.handle.runId } });
  const evidence = await h.ok(`/runs/${first.handle.runId}/evidence`);
  expect(JSON.stringify(evidence)).not.toContain(dummySecret);
  expect((await h.ok('/canvas/latest-attempt', { canvasVersion: '2.0.0', workspaceId: h.workspaceId, levelId: 'connect-model', scope: { kind: 'teaching', round: 1 } })).run.runId).toBe(first.handle.runId);
});

it('streams run events as SSE frames, resumes after a sequence number, and blocks connection changes while a run is active', async () => {
  let release!: () => void; const hold = new Promise<void>(resolve => { release = resolve; });
  const h = await setup({ behavior: { hold } }); const { target } = await h.connect();
  expect(h.backend.active()).toBe(false);
  const started = await h.ok('/runs', h.request('connect-model', teaching)), runId = started.handle.runId;
  const response = await h.backend.fetch(`/api/v1/runs/${runId}/events?afterSeq=0`);
  expect(response.status).toBe(200); expect(response.headers.get('content-type')).toBe('text/event-stream; charset=utf-8');
  const reader = response.body!.getReader(), decoder = new TextDecoder();
  const first = decoder.decode((await reader.read()).value);
  expect(first).toMatch(/^id: \d+\ndata: \{.*\}\n\n$/s);
  const frame = JSON.parse(first.split('\n')[1]!.slice('data: '.length));
  expect(frame).toMatchObject({ protocolVersion: VERSIONS.api, observation: { runId } });
  // 模型还没回话：运行在进行中，这时不能换连接，关页面前的提示也该出现。
  await expect.poll(() => h.backend.active()).toBe(true);
  const busy = await h.send('/canvas/connection-unbind', target);
  expect(busy.status).toBe(409); expect(codes(busy.body)).toEqual(['CONNECTION_BUSY']);
  release();
  let rest = ''; for (;;) { const chunk = await reader.read(); if (chunk.done) break; rest += decoder.decode(chunk.value); }
  const frames = (first + rest).split('\n\n').filter(Boolean).map(item => JSON.parse(item.split('\n')[1]!.slice('data: '.length)).observation);
  expect(frames.at(-1).status).toBe('completed');
  await expect.poll(() => h.backend.active()).toBe(false);
  // 从中间续读：只拿到那之后的事件，流在运行结束后自己关上。
  const all = await h.watch(runId, 0), middle = all[0]!.events[0]!.seq, later = await h.watch(runId, middle);
  expect(later.flatMap(item => item.events).every(event => event.seq > middle)).toBe(true);
  expect((await h.ok('/canvas/connection-unbind', target))).toEqual({ unbound: true });
  expect((await h.send(`/runs/${runId}/events?afterSeq=abc`)).status).toBe(400);
});

it('cancels a running run on request and stops an event stream when the reader aborts', async () => {
  let release!: () => void; const hold = new Promise<void>(resolve => { release = resolve; });
  const h = await setup({ behavior: { hold } }); await h.connect();
  const started = await h.ok('/runs', h.request('connect-model', teaching)), runId = started.handle.runId;
  const abort = new AbortController(), seen: string[] = [];
  const reading = (async () => { for await (const item of h.api.observeRun(runId, 0, abort.signal)) seen.push(item.observation.status); })();
  await expect.poll(() => seen.length).toBeGreaterThan(0);
  abort.abort(); await expect(reading).rejects.toBeDefined();
  // 取消要等这次模型请求真的停下来才算完；这里的假线路要放行后才会停。
  const cancelling = h.ok(`/runs/${runId}/cancel`, { protocolVersion: VERSIONS.api, requestId: crypto.randomUUID() });
  // 取消请求要先过几步异步读取才生效，等它登记上再放行。
  await new Promise(resolve => setTimeout(resolve, 250)); release();
  expect((await cancelling).runId).toBe(runId);
  await h.watch(runId);
  expect(await h.ok(`/runs/${runId}`)).toMatchObject({ status: 'cancelled', eligibility: { eligible: false } });
  await expect.poll(() => h.backend.active()).toBe(false);
});

it('keeps runs and unlocks across a page reload, but not the key or the session', async () => {
  const databaseName = uniqueDatabase();
  const before = await localBackendFixture({ databaseName }); await before.connect();
  await before.pass('connect-model');
  const runId = (await before.ok('/canvas/levels/connect-model/last-passed')).completion.acceptedCases[0].runId;
  await before.close();
  // "刷新页面"：同一个浏览器存储，新的本地后端。
  const after = await setup({ databaseName });
  expect(after.session.sessionId).not.toBe(before.session.sessionId);
  expect((await after.catalog('compose-messages')).available).toBe(true);
  expect((await after.ok(`/runs/${runId}`)).status).toBe('completed');
  expect((await after.ok('/canvas/levels/connect-model/last-passed')).completion.acceptedCases).not.toHaveLength(0);
  // key 只在页面内存里：刷新后没有任何授权，要重新连接才能运行。
  expect((await after.api.getSession()).credentials).toEqual([]);
  const stale = await after.send('/runs', { ...after.request('connect-model', teaching), bindingRefs: [{ bindingId: 'model', generation: 1 }] });
  expect(stale.status).not.toBe(200); expect(after.counts().model).toBe(0);
  await after.connect();
  expect((await after.run(after.request('connect-model', teaching))).status).toBe('completed');
});

it('reports a clear error when browser storage cannot be opened, and refuses a store that belongs to another workspace', async () => {
  const broken = await setup({ backend: { workspaceId: async () => { throw new Error('IndexedDB blocked'); } } });
  const failed = await broken.send('/canvas/workspace');
  expect(failed.status).toBe(500); expect(failed.body.error.code).toBe('INTERNAL_ERROR'); expect(codes(failed.body)).toEqual(['LOCAL_STORAGE_UNAVAILABLE']);
  // 不依赖存储的接口照常回答。
  expect((await broken.send('/health')).status).toBe(200);
  const databaseName = uniqueDatabase();
  const owner = await setup({ databaseName }); await owner.ok('/canvas/workspace');
  const other = await setup({ databaseName, workspaceId: crypto.randomUUID() });
  const refused = await other.send('/canvas/workspace');
  expect(refused.status).toBe(403); expect(codes(refused.body)).toEqual(['WORKSPACE_SCOPE']);
});

it('marks a run that a closed page left unfinished as interrupted, but leaves it alone while another tab is still open', async () => {
  let release!: () => void; const hold = new Promise<void>(resolve => { release = resolve; });
  const databaseName = uniqueDatabase();
  const first = await setup({ databaseName, behavior: { hold } }); await first.connect();
  const body = first.request('connect-model', teaching), runId = (await first.ok('/runs', body)).handle.runId;
  try {
    // 另一个标签页还开着（拿不到锁）：不去动它正在跑的运行。
    const beside = await setup({ databaseName, claim: async () => false });
    expect((await beside.ok(`/runs/${runId}`)).status).toBe('running');
    // 原来的页面已经没了（拿得到锁）：标成"已中断"，不能评测，也不重跑。
    const reopened = await setup({ databaseName }); await reopened.connect();
    expect(await reopened.ok(`/runs/${runId}`)).toMatchObject({ status: 'interrupted', persistence: 'pending', eligibility: { eligible: false, code: 'PROCESS_INTERRUPTED' } });
    expect((await reopened.watch(runId)).at(-1)?.status).toBe('interrupted');
    expect((await reopened.ok('/runs', body)).handle).toEqual({ runId, status: 'interrupted' });
    expect(reopened.counts().model).toBe(0);
    expect((await reopened.send(`/runs/${runId}/evaluate`, { canvasVersion: '2.0.0', workspaceId: reopened.workspaceId, methodHash: (await reopened.ok(`/runs/${runId}`)).method.methodHash, input: (await reopened.ok(`/runs/${runId}`)).input, requestId: crypto.randomUUID(), editorState: (await reopened.ok(`/runs/${runId}`)).editorState })).status).not.toBe(200);
  } finally { release(); }
});

it('never reports a trusted completion when the full evidence does not fit in browser storage', async () => {
  const databaseName = uniqueDatabase();
  const h = await setup({ backend: { store: { databaseName, claim: async () => true, maxEvidenceBytes: 64 } } }); await h.connect();
  const finished = await h.run(h.request('connect-model', teaching));
  expect(finished).toMatchObject({ status: 'failed', persistence: 'failed', eligibility: { eligible: false, code: 'EVIDENCE_LIMIT' } });
  expect((await h.send(`/runs/${finished.runId}/evaluate`, { canvasVersion: '2.0.0', workspaceId: h.workspaceId, methodHash: finished.method.methodHash, input: finished.input, requestId: crypto.randomUUID(), editorState: finished.editorState })).status).not.toBe(200);
  await expect.poll(() => h.backend.active()).toBe(false);
  // 刷新以后这次运行仍然是失败，没有留下半截证据。
  await h.close();
  const after = await setup({ databaseName });
  expect(await after.ok(`/runs/${finished.runId}`)).toMatchObject({ status: 'failed', persistence: 'pending', receipt: null, eligibility: { eligible: false, code: 'EVIDENCE_LIMIT' } });
});

it('rejects a canvas with two of a one-per-canvas component, and unknown switches in the request, before any model call', async () => {
  const h = await setup(); await h.connect();
  for (const kind of ['input.current', 'input.history', 'tools.define', 'output']) {
    const request = h.request('connect-model', { kind: 'teaching', round: 1, currentInput: 'singleton', history: [] });
    request.graph.nodes = [canvasNode('first', kind), canvasNode('second', kind)]; request.graph.edges = [];
    const { requestId: _id, editorState: _editor, bindingRefs: _refs, ...preflight } = request;
    const checked = await h.ok('/canvas/compile', preflight);
    expect(checked.ok).toBe(false); expect(checked.diagnostics.map((item: { nodeId: string }) => item.nodeId)).toEqual(['first', 'second']);
    const started = await h.send('/runs', request);
    expect(started.status).toBe(400); expect(started.body.error.diagnostics.every((item: { code: string }) => item.code === 'TEACHING_SINGLETON')).toBe(true);
    for (const patch of [{ skipSingletonValidation: true }, { history: true }, { canvasVersion: '1.0.0' }]) {
      expect((await h.send('/canvas/compile', { ...preflight, ...patch })).status).toBe(400);
      expect((await h.send('/runs', { ...request, ...patch })).status).toBe(400);
    }
  }
  expect(h.counts()).toEqual({ model: 0, tool: 0 });
});
