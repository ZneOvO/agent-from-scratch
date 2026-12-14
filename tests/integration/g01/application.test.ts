import { afterEach, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { createServer } from 'node:net';
import { request as httpRequest } from 'node:http';
import { StartRunResponseSchema, StartEvaluationResponseSchema, RunResponseSchema, EvaluationResponseSchema, ContentResponseSchema, SessionResponseSchema, ObservationResponseSchema, CompileResponseSchema, VERSIONS } from '@agent-learning/contracts';
import type { StartRunRequest } from '@agent-learning/contracts';
import { testApplication } from '../../fixtures/g01/application';
import { FAKE_KEY, mechanismId, mechanismRegistration } from '../../fixtures/g01/mechanism';
import { createProductionApplication } from '../../../apps/server/src/production';

const closers: (() => Promise<void>)[] = [];
afterEach(async () => { await Promise.all(closers.splice(0).map(close => close())); });
async function port() { const server = createServer(); await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve)); const address = server.address(); if (!address || typeof address === 'string') throw new Error('No test port'); await new Promise<void>(resolve => server.close(() => resolve())); return address.port; }
async function setup(now?: () => number) {
  const address = await port(), origin = `http://127.0.0.1:${address}`;
  const harness = await testApplication({ origin, ...(now ? { now } : {}) });
  await harness.app.listen({ host: '127.0.0.1', port: address }); closers.push(() => harness.app.close());
  function client() {
    let cookie = '';
    const send = async (path: string, body?: unknown, extras?: Record<string, string>) => {
      const response = await fetch(`${origin}/api/v1${path}`, { method: body === undefined ? 'GET' : 'POST', headers: { origin, cookie, ...(body === undefined ? {} : { 'content-type': 'application/json' }), ...extras }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }).catch(error => { throw new Error(`Loopback HTTP transport failed at ${path}`, { cause: error }); });
      const setCookie = response.headers.get('set-cookie'); if (setCookie) cookie = setCookie.split(';')[0]!;
      return response;
    };
    return { send, get cookie() { return cookie; } };
  }
  return { ...harness, origin, client };
}
async function session(client: ReturnType<Awaited<ReturnType<typeof setup>>['client']>) {
  const created = await client.send('/sessions', { protocolVersion: VERSIONS.api });
  expect(created.status).toBe(200); expect(created.headers.get('set-cookie')).toContain('HttpOnly'); expect(created.headers.get('set-cookie')).toContain('SameSite=Strict');
  return SessionResponseSchema.parse(await created.json());
}
async function startRequest(client: ReturnType<Awaited<ReturnType<typeof setup>>['client']>, prompt = 'hello'): Promise<StartRunRequest> {
  const level = mechanismRegistration().catalog.getLevel(mechanismId, '1.0.0')!;
  const bound = await client.send('/credentials', { protocolVersion: VERSIONS.api, requestId: randomUUID(), bindingId: 'model', endpoint: level.starter.template.bindings[0]!.kind === 'model' ? level.starter.template.bindings[0]!.endpoint : '', secret: FAKE_KEY });
  expect(bound.status).toBe(200); const binding = (await bound.json()).binding;
  return { protocolVersion: VERSIONS.api, requestId: randomUUID(), levelId: level.id, levelVersion: level.version, solution: level.starter.template, bindingRefs: [{ bindingId: 'model', generation: binding.generation }], input: { inputVersion: '1.0.0', task: { prompt }, messages: [{ role: 'user', content: prompt }], conversationRevisionId: randomUUID(), conversationGeneration: 0 }, purpose: 'teaching' };
}
async function report(client: ReturnType<Awaited<ReturnType<typeof setup>>['client']>, runId: string) {
  for (let i = 0; i < 100; i++) { const response = RunResponseSchema.parse(await (await client.send(`/runs/${runId}`)).json()); if (!['running', 'queued'].includes(response.report.status)) return response.report; await new Promise(resolve => setTimeout(resolve, 15)); }
  throw new Error('Run did not finish');
}
async function evaluation(client: ReturnType<Awaited<ReturnType<typeof setup>>['client']>, evaluationId: string) {
  for (let i = 0; i < 100; i++) { const response = EvaluationResponseSchema.parse(await (await client.send(`/evaluations/${evaluationId}`)).json()); if (!['running', 'preparing'].includes(response.report.status)) return response.report; await new Promise(resolve => setTimeout(resolve, 15)); }
  throw new Error('Evaluation did not finish');
}

describe('G01 actual loopback HTTP assembly', { timeout: 20_000 }, () => {
  it('compiles, uses edited input once, deduplicates concurrent starts, streams resumable observations and reads owned content', async () => {
    const h = await setup(), client = h.client(); await session(client); const body = await startRequest(client, 'edited actual input');
    const compiled = CompileResponseSchema.parse(await (await client.send('/compile', { protocolVersion: VERSIONS.api, levelId: body.levelId, levelVersion: body.levelVersion, solution: body.solution })).json()).result;
    expect(compiled.ok).toBe(true);
    const responses = await Promise.all([client.send('/runs', body), client.send('/runs', body)]);
    const [first, second] = await Promise.all(responses.map(async value => StartRunResponseSchema.parse(await value.json()).handle)); expect(first!.runId).toBe(second!.runId);
    const done = await report(client, first!.runId); expect(done.status).toBe('completed'); expect(h.requests).toHaveLength(1); expect(JSON.stringify(h.requests)).toContain('edited actual input');
    expect((await client.send('/runs', { ...body, input: { ...body.input, task: { prompt: 'changed' } } })).status).toBe(409);
    const sse = await (await client.send(`/runs/${done.runId}/events?afterSeq=0`)).text();
    const frames = sse.split('\n\n').filter(frame => frame.includes('data: ')).map(frame => ObservationResponseSchema.parse(JSON.parse(frame.split('data: ')[1]!)));
    expect(frames[0]!.observation.events.some(event => event.type === 'node.started' && event.nodeId === 'call')).toBe(true);
    if (compiled.ok) expect(compiled.sourceMap.entries.some(entry => entry.nodeId === 'call' && entry.code)).toBe(true);
    const cursor = frames.at(-1)!.observation.nextSeq;
    const resumed = await (await client.send(`/runs/${done.runId}/events`, undefined, { 'last-event-id': String(cursor) })).text();
    expect(ObservationResponseSchema.parse(JSON.parse(resumed.split('data: ')[1]!.trim())).observation.events).toHaveLength(0); expect(h.requests).toHaveLength(1);
    const content = ContentResponseSchema.parse(await (await client.send(`/content/${done.calls[0]!.requestRef.contentId}?runId=${done.runId}`)).json()); expect(JSON.stringify(content.content)).toContain('edited actual input');
    expect((await client.send(`/content/${done.calls[0]!.requestRef.contentId}?runId=foreign`)).status).toBe(404);
  });
  it('keeps session A from reading, cancelling, streaming or grading session B objects', async () => {
    const h = await setup(), a = h.client(), b = h.client(); await session(a); await session(b);
    const body = await startRequest(b), handle = StartEvaluationResponseSchema.parse(await (await b.send('/evaluations', { ...body, purpose: 'evaluation' })).json()).handle;
    const done = await evaluation(b, handle.evaluationId); expect(done.status).toBe('completed'); expect(done.conclusion).toBe('passed');
    const runId = done.slots[0]!.attempts[0]!.runId!, contentId = done.slots[0]!.attempts[0]!.evidence!.artifacts[0]!.contentId;
    for (const path of [`/runs/${runId}`, `/runs/${runId}/events`, `/content/${contentId}?runId=${runId}`, `/evaluations/${handle.evaluationId}`]) expect((await a.send(path)).status).toBe(404);
    for (const path of [`/runs/${runId}/cancel`, `/evaluations/${handle.evaluationId}/cancel`]) expect((await a.send(path, { protocolVersion: VERSIONS.api, requestId: randomUUID() })).status).toBe(404);
    expect(h.requests).toHaveLength(1);
  });
  it('stops actual in-flight transport and late completion cannot replace the terminal or restart', async () => {
    const h = await setup(), client = h.client(); await session(client); const body = await startRequest(client, 'hold cancellation');
    const handle = StartRunResponseSchema.parse(await (await client.send('/runs', body)).json()).handle;
    for (let i = 0; i < 100 && !h.requests.length; i++) await new Promise(resolve => setTimeout(resolve, 5));
    expect(h.requests).toHaveLength(1);
    const stopped = RunResponseSchema.parse(await (await client.send(`/runs/${handle.runId}/cancel`, { protocolVersion: VERSIONS.api, requestId: randomUUID() })).json()).report; expect(stopped.status).toBe('cancelled');
    await new Promise(resolve => setTimeout(resolve, 950));
    const late = await report(client, handle.runId); expect(late.status).toBe('cancelled'); expect(late.outputs).toEqual(stopped.outputs); expect(late.budget.modelCalls).toBe(1); expect(h.requests).toHaveLength(1);
  });
  it('rejects forged authority, stale generations, immutable node changes, excess bodies and cross-origin requests before a model call', async () => {
    const h = await setup(), client = h.client(); await session(client); const body = await startRequest(client);
    for (const field of ['program', 'profile', 'origin', 'limits']) expect((await client.send('/runs', { ...body, [field]: field === 'origin' ? 'real' : {} })).status).toBe(400);
    expect((await client.send('/runs', { ...body, purpose: 'diagnostic' })).status).toBe(403);
    const changed = structuredClone(body); changed.requestId = randomUUID(); changed.solution.agents[0]!.flow.nodes[1]!.config.maxOutputTokens = 999; expect((await client.send('/runs', changed)).status).toBe(400);
    expect((await client.send('/runs', { ...body, requestId: randomUUID(), bindingRefs: [{ bindingId: 'model', generation: 0 }] })).status).toBe(400);
    expect((await client.send('/compile', { ...body, padding: 'x'.repeat(530000) })).status).toBe(413);
    expect((await client.send('/session', undefined, { origin: 'https://attacker.invalid' })).status).toBe(403);
    expect((await fetch(`${h.origin}/api/v1/session`, { headers: { cookie: client.cookie } }).catch(error => { throw new Error('Missing-Origin GET probe failed', { cause: error }); })).status).toBe(403);
    const foreignHostStatus = await new Promise<number>(resolve => { const request = httpRequest(`${h.origin}/api/v1/health`, { headers: { host: 'attacker.invalid' } }, response => { response.resume(); resolve(response.statusCode!); }); request.end(); });
    expect(foreignHostStatus).toBe(403);
    expect(h.requests).toHaveLength(0);
  });
  it('redacts a reflected fake credential before HTTP/SSE/content and rejects it in retained input', async () => {
    const h = await setup(), client = h.client(); await session(client); const body = await startRequest(client, 'reflect-key');
    expect((await client.send('/runs', { ...body, input: { ...body.input, task: { prompt: FAKE_KEY } } })).status).toBe(400);
    body.requestId = randomUUID(); const handle = StartRunResponseSchema.parse(await (await client.send('/runs', body)).json()).handle;
    const done = await report(client, handle.runId), sse = await (await client.send(`/runs/${handle.runId}/events`)).text();
    expect(JSON.stringify(done) + sse).not.toContain(FAKE_KEY);
    for (const ref of done.calls.flatMap(call => [call.requestRef, ...(call.resultRef ? [call.resultRef] : [])])) expect(await (await client.send(`/content/${ref.contentId}?runId=${handle.runId}`)).text()).not.toContain(FAKE_KEY);
  });
  it('reuses an original non-scoring receipt with zero additional requests and disposes expired session ownership', async () => {
    let current = Date.now(); const h = await setup(() => current), client = h.client(); const identity = await session(client), body = await startRequest(client);
    const handle = StartRunResponseSchema.parse(await (await client.send('/runs', body)).json()).handle; await report(client, handle.runId); await new Promise(resolve => setTimeout(resolve, 20));
    const graded = h.acceptExistingRun(identity.sessionId, handle.runId, randomUUID()); expect((await evaluation(client, graded.evaluationId)).conclusion).toBe('passed'); expect(h.requests).toHaveLength(1);
    current += 8 * 60 * 60 * 1000 + 1; h.sweepSessions();
    expect((await client.send(`/runs/${handle.runId}`)).status).toBe(401); expect(h.vault.service.describe(identity.sessionId, 'model').state).toBe('missing'); expect(h.host.evidence.forSession(identity.sessionId).getCallRecords(handle.runId)).toHaveLength(0);
  });
  it('enforces twenty credential/start mutations per session minute, preserving idempotent replays', async () => {
    const h = await setup(), client = h.client(); await session(client);
    const body = { protocolVersion: VERSIONS.api, requestId: randomUUID(), bindingId: 'model', endpoint: 'https://api.deepseek.com', secret: FAKE_KEY };
    for (let i = 0; i < 20; i++) expect((await client.send('/credentials', { ...body, requestId: String(i) })).status).toBe(200);
    expect((await client.send('/credentials', { ...body, requestId: '19' })).status).toBe(200);
    expect((await client.send('/credentials', body)).status).toBe(429); expect(h.requests).toHaveLength(0);
  });
  it('returns HTTP capacity for one active plus two queued, and cancellation clears all without starting queued calls', async () => {
    const h = await setup(), client = h.client(); await session(client); const body = await startRequest(client, 'hold queue');
    const runs: string[] = [];
    for (let i = 0; i < 3; i++) runs.push(StartRunResponseSchema.parse(await (await client.send('/runs', { ...body, requestId: randomUUID() })).json()).handle.runId);
    const excess = await client.send('/runs', { ...body, requestId: randomUUID() }); expect(excess.status).toBe(429); expect((await excess.json()).error.code).toBe('CAPACITY_EXCEEDED');
    for (const runId of [...runs].reverse()) await client.send(`/runs/${runId}/cancel`, { protocolVersion: VERSIONS.api, requestId: randomUUID() });
    expect(h.requests).toHaveLength(1); expect(SessionResponseSchema.parse(await (await client.send('/session')).json()).activeRuns).toHaveLength(0);
  });
  it('resolves the runtime large-event wrapper through the shared owned content response', async () => {
    const h = await setup(), client = h.client(); await session(client); const body = await startRequest(client, 'large');
    const handle = StartRunResponseSchema.parse(await (await client.send('/runs', body)).json()).handle; await report(client, handle.runId);
    const stream = await (await client.send(`/runs/${handle.runId}/events`)).text();
    const observation = ObservationResponseSchema.parse(JSON.parse(stream.split('data: ')[1]!.trim())).observation;
    const wrapped = observation.events.find(event => event.payload && typeof event.payload === 'object' && 'contentRef' in event.payload)!;
    expect(wrapped).toBeDefined();
    const payload = wrapped.payload as { contentRef: { contentId: string; digest: string } };
    const content = ContentResponseSchema.parse(await (await client.send(`/content/${payload.contentRef.contentId}?runId=${handle.runId}`)).json());
    expect(content.contentRef.digest).toBe(payload.contentRef.digest); expect(content.contentRef.byteLength).toBeGreaterThan(64 * 1024); expect(JSON.stringify(content.content)).toContain('正文');
  });
  it('closes active SSE and cancels the session before waiting for server shutdown', async () => {
    const h = await setup(), client = h.client(); const identity = await session(client), body = await startRequest(client, 'hold queue');
    const handle = StartRunResponseSchema.parse(await (await client.send('/runs', body)).json()).handle;
    const stream = await client.send(`/runs/${handle.runId}/events`), reader = stream.body!.getReader();
    await reader.read();
    const closing = h.app.close();
    while (!(await reader.read()).done) { /* Drain the already emitted frame; do not cancel the server socket. */ }
    await closing; expect(h.vault.service.describe(identity.sessionId, 'model').state).toBe('missing'); expect(h.requests).toHaveLength(1);
  });
  it('does not recreate disposed session evidence when an external transport finishes late', async () => {
    let current = Date.now(); const h = await setup(() => current), client = h.client(); const identity = await session(client), body = await startRequest(client, 'hold expired');
    const handle = StartRunResponseSchema.parse(await (await client.send('/runs', body)).json()).handle;
    for (let i = 0; i < 100 && !h.requests.length; i++) await new Promise(resolve => setTimeout(resolve, 5));
    expect(h.requests).toHaveLength(1);
    current += 8 * 60 * 60 * 1000 + 1; h.sweepSessions();
    expect((await client.send(`/runs/${handle.runId}`)).status).toBe(401);
    await new Promise(resolve => setTimeout(resolve, 1000));
    expect(h.host.evidence.forSession(identity.sessionId).getCallRecords(handle.runId)).toHaveLength(0);
  });
  it('production registration has no fixture route, fixture level, test model selector or private judge source', async () => {
    const address = await port(), origin = `http://127.0.0.1:${address}`, { app } = await createProductionApplication({ origins: [origin] });
    await app.listen({ host: '127.0.0.1', port: address }); closers.push(() => app.close());
    const response = await fetch(`${origin}/api/v1/sessions`, { method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify({ protocolVersion: VERSIONS.api }) });
    const cookie = response.headers.get('set-cookie')!.split(';')[0]!;
    const course = await (await fetch(`${origin}/api/v1/courses/1.2.0`, { headers: { origin, cookie } })).text(); expect(course).not.toMatch(/g01-mechanism|test-only-model|judge\(/);
    for (const path of ['/__g01/state', '/api/v1/levels/g01-mechanism/1.0.0']) expect((await fetch(`${origin}${path}`, { headers: { origin, cookie } })).status).toBe(404);
  });
  it('keeps a readable body-limit response and subsequent same-session requests during repeated oversized uploads', async () => {
    const h = await setup(), client = h.client(); await session(client);
    for (let index = 0; index < 12; index++) {
      const oversized = await client.send('/compile', { protocolVersion: VERSIONS.api, padding: 'x'.repeat(530000) });
      expect(oversized.status).toBe(413);
      expect((await client.send('/session')).status).toBe(200);
    }
  });
});
