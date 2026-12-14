import 'fake-indexeddb/auto';
import { CallRecordSchema, DisplayEventSchema } from '@agent-learning/contracts';
import { afterEach, expect, it, vi } from 'vitest';
import { HttpApiClient, ApiFailure } from '../src/api/client';
import type { PlatformSessionHistory } from '../src/api/client';
import { workspaceHttpIdentity, WorkspaceHttpIdentity } from '../src/api/workspace-identity';
it.each([
  [undefined, 'instance-a', 'SESSION_MISSING', 'missing'],
  [{ instance: 'instance-a' }, 'instance-a', 'SESSION_MISSING', 'expired'],
  [{ instance: 'instance-a' }, 'instance-b', 'SESSION_EXPIRED', 'restarted'],
  [{ instance: 'instance-a' }, 'instance-a', 'SESSION_EXPIRED', 'expired'],
  [undefined, 'instance-b', 'SESSION_EXPIRED', 'expired'],
  [{ instance: 'instance-a' }, null, 'SESSION_EXPIRED', 'expired'],
] as const)('classifies platform session failures using explicit evidence: %j %s %s', async (previous, instance, diagnostic, expected) => {
  const history: PlatformSessionHistory = { read: () => previous, write: vi.fn() };
  const transport = vi.fn<typeof fetch>(async () => Response.json({ protocolVersion: '1.0.0', error: { code: 'SESSION_EXPIRED', requestId: null, diagnostics: [{ code: diagnostic, source: 'configuration', message: 'safe diagnostic', severity: 'error', path: [], retryable: false }] } }, { status: 401, headers: instance ? { 'X-Agent-Learning-Service-Instance': instance } : {} }));
  const api = new HttpApiClient(new SecretGuard(), transport, workspaceHttpIdentity, history);
  await expect(api.getSession()).rejects.toMatchObject({ sessionCondition: expected });
  expect(transport).toHaveBeenCalledOnce(); expect(history.write).not.toHaveBeenCalled();
});
import { SecretGuard } from '../src/workspace/privacy';
import { IndexedWorkspace } from '../src/workspace/store';
import { RunObserver, describeEvent } from '../src/workspace/observer';
import { fixtureRunEvent, fixtureRunReport, fixtureContentResponse, fixtureSolution, fixtureTime } from '../../../packages/contracts/fixtures';
const stores: IndexedWorkspace[] = [];
afterEach(async () => { await Promise.all(stores.splice(0).map(store => store.close())); });
it('parses SSE split across CRLF frames and sends a same-origin afterSeq without restarting calls', async () => {
  const data = `: heartbeat\r\n\r\nevent: observation\r\ndata: ${JSON.stringify({ protocolVersion: '1.0.0', observation: { runId: 'run-1', events: [fixtureRunEvent], afterSeq: 0, nextSeq: 1, gap: null, status: 'completed' } })}\r\n\r\n`;
  const transport = vi.fn<typeof fetch>(async () => new Response(new ReadableStream({ start(controller) { for (const char of data) controller.enqueue(new TextEncoder().encode(char)); controller.close(); } }), { headers: { 'Content-Type': 'text/event-stream' } }));
  const api = new HttpApiClient(new SecretGuard(), transport); const received = [];
  for await (const item of api.observeRun('run-1', 0, new AbortController().signal)) received.push(item);
  expect(received).toHaveLength(1); expect(transport.mock.calls[0]?.[0]).toBe('/api/v1/runs/run-1/events?afterSeq=0');
  expect(transport.mock.calls[0]?.[1]?.credentials).toBe('same-origin');
});
it('sanitizes reflected pseudo credentials before exposing diagnostics or code', async () => {
  const guard = new SecretGuard(); guard.remember('fixture-key-private');
  const transport = vi.fn<typeof fetch>(async () => Response.json({ protocolVersion: '1.0.0', error: { code: 'SESSION_EXPIRED', requestId: null, diagnostics: [{ code: 'EXPIRED', source: 'platform', message: 'echo fixture-key-private', severity: 'error', path: [], retryable: false }] } }, { status: 401 }));
  const api = new HttpApiClient(guard, transport);
  await expect(api.getSession()).rejects.toMatchObject({ code: 'SESSION_EXPIRED', message: 'echo [凭据已隐藏]' });
  expect(transport).toHaveBeenCalledOnce();
});
it('scopes Canvas observation without changing legacy Session identity or losing redaction', async () => {
  const identity = new WorkspaceHttpIdentity(); identity.set('legacy-workspace');
  const guard = new SecretGuard(); guard.remember('fixture-scoped-secret');
  const transport = vi.fn<typeof fetch>(async () => Response.json({ protocolVersion:'1.0.0', error:{ code:'SESSION_EXPIRED', requestId:null, diagnostics:[{code:'EXPIRED',source:'platform',message:'fixture-scoped-secret',severity:'error',path:[],retryable:false}] } },{status:401}));
  const api = new HttpApiClient(guard, transport, identity);
  const observation = api.observeWorkspace('canvas-workspace');
  await expect(observation.observeRun('run-1',7,new AbortController().signal)[Symbol.asyncIterator]().next()).rejects.toThrow('[凭据已隐藏]');
  expect(new Headers(transport.mock.calls[0]![1]!.headers).get('x-agent-workspace-id')).toBe('canvas-workspace');
  await expect(api.getSession()).rejects.toThrow('[凭据已隐藏]');
  expect(new Headers(transport.mock.calls[1]![1]!.headers).get('x-agent-workspace-id')).toBe('legacy-workspace');
  expect(identity.headers()['x-agent-workspace-id']).toBe('legacy-workspace');
  expect(Object.keys(observation)).toEqual(['observeRun']);
});
it('detects wrapped large event content before parsing the known type', () => {
  const display = describeEvent({ ...fixtureRunEvent, payload: { contentRef: { contentId: 'large-1', digest: 'digest', mediaType: 'application/json', byteLength: 70000 }, summary: 'Large text summary' } });
  expect(display).toEqual({ text: 'Large text summary', delta: '', contentId: 'large-1' });
  expect(describeEvent({ ...fixtureRunEvent, schemaVersion: '99.0.0', type: 'future.event', payload: { preserved: true } }).text).toContain('preserved');
});
it('replay is local-only and restart expiration is explicitly incomplete', async () => {
  const transport = vi.fn<typeof fetch>(async () => Response.json({ protocolVersion: '1.0.0', error: { code: 'SESSION_EXPIRED', requestId: null, diagnostics: [] } }, { status: 401 }));
  const api = new HttpApiClient(new SecretGuard(), transport); const store = new IndexedWorkspace(crypto.randomUUID()); stores.push(store);
  await store.appendEvents('run-1', [DisplayEventSchema.parse(fixtureRunEvent)]); await store.saveRun(fixtureRunReport, 'connect-model');
  const update = vi.fn(); const observer = new RunObserver(api, store, update);
  await observer.replay('run-1'); expect(transport).not.toHaveBeenCalled(); expect(update.mock.calls.at(-1)?.[0].trace.events).toHaveLength(1);
  await observer.watch('run-1', 'connect-model'); expect(update.mock.calls.at(-1)?.[0].message).toContain('未完成');
  expect(transport).toHaveBeenCalledOnce(); expect(await store.progress()).toEqual([]); observer.detach();
});
it('invalid response never echoes raw HTML or network credentials', async () => {
  const api = new HttpApiClient(new SecretGuard(), async () => new Response('<script>secret-error</script>', { status: 500 }));
  await expect(api.getSession()).rejects.toBeInstanceOf(ApiFailure);
  await expect(api.getSession()).rejects.not.toThrow('secret-error');
});
it('fetches content with run identity and rejects mismatched ownership identifiers', async () => {
  const transport = vi.fn<typeof fetch>(async () => Response.json(fixtureContentResponse));
  const api = new HttpApiClient(new SecretGuard(), transport);
  expect(await api.getContent('run-1', 'content-1')).toEqual(fixtureContentResponse);
  expect(transport.mock.calls[0]?.[0]).toBe('/api/v1/content/content-1?runId=run-1');
  await expect(api.getContent('other-run', 'content-1')).rejects.toMatchObject({ code: 'PROTOCOL_ERROR' });
  await expect(api.getContent('run-1', 'other-content')).rejects.toMatchObject({ code: 'PROTOCOL_ERROR' });
});
it('late query results cannot replace a newly selected local replay', async () => {
  let deliver: (response: Response) => void = () => undefined;
  const transport = vi.fn<typeof fetch>(() => new Promise(resolve => { deliver = resolve; }));
  const store = new IndexedWorkspace(crypto.randomUUID()); stores.push(store);
  const update = vi.fn(); const observer = new RunObserver(new HttpApiClient(new SecretGuard(), transport), store, update);
  const watching = observer.watch('run-1', 'connect-model');
  await vi.waitFor(() => expect(transport).toHaveBeenCalledOnce());
  await observer.replay('another-run');
  deliver(Response.json({ protocolVersion: '1.0.0', report: fixtureRunReport })); await watching;
  expect(update.mock.calls.at(-1)?.[0].trace.runId).toBe('another-run'); expect(transport).toHaveBeenCalledOnce(); observer.detach();
});
it('keeps actual requested model configuration in local summaries for zero-call replay', async () => {
  const call = CallRecordSchema.parse({ callId: 'call-1', runId: 'run-1', agentId: 'agent-1', activationId: 'activation-1', bindingId: 'model-main', kind: 'model', origin: 'test', requestedAt: fixtureTime, completedAt: fixtureTime, requestRef: fixtureContentResponse.contentRef, resultRef: null, status: 'completed', finishReason: 'stop', error: null });
  const transport = vi.fn<typeof fetch>(async input => {
    const url = String(input);
    if (url.includes('/content/')) return Response.json({ ...fixtureContentResponse, content: { binding: fixtureSolution.bindings[0], request: {} } });
    if (url.includes('/events')) return new Response(`data: ${JSON.stringify({ protocolVersion: '1.0.0', observation: { runId: 'run-1', events: [], afterSeq: 0, nextSeq: 0, gap: null, status: 'completed' } })}\n\n`, { headers: { 'content-type': 'text/event-stream' } });
    return Response.json({ protocolVersion: '1.0.0', report: { ...fixtureRunReport, calls: [call] } });
  });
  const store = new IndexedWorkspace(crypto.randomUUID()); stores.push(store); const update = vi.fn();
  const observer = new RunObserver(new HttpApiClient(new SecretGuard(), transport), store, update);
  await observer.watch('run-1', 'connect-model');
  expect((await store.summaries())[0]?.models[0]?.model).toBe('fixture-model');
  const requests = transport.mock.calls.length; await observer.replay('run-1');
  expect(transport).toHaveBeenCalledTimes(requests); expect(update.mock.calls.at(-1)?.[0].models[0].model).toBe('fixture-model'); observer.detach();
});
it('terminal event stops activity before the final report and stream loss stops animation while remaining cancellable', async () => {
  const { projectRun } = await import('../src/workspace/run-presentation');
  for (const terminalEvent of [true, false]) {
    let reads = 0; let finish: (response: Response) => void = () => undefined;
    const running = { ...fixtureRunReport, status: 'running' as const, endedAt: null, lastSeq: terminalEvent ? 2 : 1 };
    const started = { ...fixtureRunEvent, seq: 1, nodeId: 'call', activationId: 'a1', type: 'node.started', payload: { kind: 'llm.call', regionIterations: {} } };
    const ended = { ...fixtureRunEvent, eventId: 'end', seq: 2, type: 'run.completed', payload: { status: 'completed', reportId: 'report-1' } };
    const transport = vi.fn<typeof fetch>(async input => {
      if (String(input).includes('/events')) return new Response(`data: ${JSON.stringify({ protocolVersion: '1.0.0', observation: { runId: 'run-1', events: terminalEvent ? [started, ended] : [started], afterSeq: 0, nextSeq: terminalEvent ? 2 : 1, gap: null, status: 'running' } })}\n\n`, { headers: { 'content-type': 'text/event-stream' } });
      if (++reads === 1) return Response.json({ protocolVersion: '1.0.0', report: running });
      return new Promise<Response>(resolve => { finish = resolve; });
    });
    const store = new IndexedWorkspace(crypto.randomUUID()); stores.push(store); const update = vi.fn();
    const observer = new RunObserver(new HttpApiClient(new SecretGuard(), transport), store, update);
    const watching = observer.watch('run-1', 'connect-model');
    await vi.waitFor(() => expect(reads).toBe(2));
    const current = update.mock.calls.at(-1)![0];
    expect(projectRun(current).phase).toBe(terminalEvent ? 'terminal' : 'uncertain');
    expect(projectRun(current).modules.llm.running).toBe(false);
    expect(current.active).toBe(!terminalEvent);
    finish(Response.json({ protocolVersion: '1.0.0', report: running })); await watching;
    await observer.replay('run-1');
    expect(update.mock.calls.at(-1)![0].source).toBe('history');
    expect(update.mock.calls.at(-1)![0].report).toBeUndefined(); observer.detach();
  }
});
