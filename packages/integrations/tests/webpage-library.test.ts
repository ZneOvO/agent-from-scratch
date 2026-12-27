import { describe, expect, it, vi } from 'vitest';
import { INITIAL_LEVEL_LIMITS, WebpageResultSchema, toolFailureDisposition, type ExternalCallContext, type ToolResult } from '@agent-learning/contracts';
import { createCredentialVault } from '../../../apps/web/src/local-backend/credential-vault';
import { createFetchTransport } from '../src/fetch-transport';
import { wireFetch } from '../testing';
import { buildWebpageLibrary, snapshotFileName } from '../node/library-build';
import { createHost } from '../src/host';
import { LIBRARY_RETRY_MS, LIBRARY_TRIES, createHttpWebpageLibrary, createSnapshotWebpageSource, snapshotKey, WebpageSnapshotSchema, type WebpageLibrary, type WebpageSnapshot } from '../src/webpage-library';
import { ARTICLE_HTML, harness, toolBinding, toolInvocation, wire } from './fixtures';

const PAGE = 'https://docs.example.org/3/tutorial/introduction.html';
const html = () => wire(ARTICLE_HTML, { headers: { 'content-type': 'text/html; charset=utf-8' } });
async function builtLibrary() {
  const dispatch = vi.fn(async () => html());
  const transport = createFetchTransport(wireFetch(dispatch));
  return buildWebpageLibrary([PAGE], transport);
}
function snapshotHost(library: WebpageLibrary) {
  const vault = createCredentialVault(), open = vi.fn();
  const host = createHost('test', vault.transport, { open }, createSnapshotWebpageSource(library));
  const context: ExternalCallContext = { sessionId: 'session-1', runId: 'run-1', agentId: 'agent-1', activationId: 'activation-1', signal: new AbortController().signal, limits: { ...INITIAL_LEVEL_LIMITS['call-tools'] }, emitDelta() {}, recordCall() {} };
  return { host, tools: host.forRun('session-1', []).tools, context, open };
}
const failure = (result: ToolResult) => { if (result.status !== 'error') throw new Error('expected a tool error'); return result.error; };

describe('course webpage library', () => {
  it('names snapshot files after the page path', () => {
    expect(snapshotFileName('https://docs.python.org/3/tutorial/introduction.html')).toBe('tutorial-introduction.json');
    expect(snapshotFileName('https://docs.python.org/3/library/json.html')).toBe('library-json.json');
    expect(snapshotFileName('https://docs.python.org/3.14/tutorial/')).toBe('tutorial.json');
    expect(snapshotFileName('https://example.com/')).toBe('index.json');
  });
  it('builds live snapshots with the same extraction as the Node webpage tool, and the browser tool returns the same page from them', async () => {
    const { index, files } = await builtLibrary();
    expect(index).toEqual({ snapshotVersion: 1, pages: [{ url: PAGE, file: 'tutorial-introduction.json' }] });
    const snapshot = files.get('tutorial-introduction.json')!;
    expect(snapshot).toMatchObject({ snapshotVersion: 1, source: 'live', url: PAGE, finalUrl: PAGE, redirectChain: [], title: 'Fixture Python Guide' });

    const live = harness(() => html());
    const liveResult = await live.tools.invokeTool(toolBinding, toolInvocation(PAGE), live.context);
    if (liveResult.status !== 'success') throw new Error('live read failed');
    const livePage = WebpageResultSchema.parse(liveResult.value);
    live.vault.disposeSession('session-1');

    const library = vi.fn<WebpageLibrary>(async url => url === PAGE ? structuredClone(snapshot) : undefined);
    const fromLibrary = snapshotHost(library);
    const result = await fromLibrary.tools.invokeTool(toolBinding, toolInvocation(`${PAGE}#numbers`), fromLibrary.context);
    if (result.status !== 'success') throw new Error('snapshot read failed');
    const page = WebpageResultSchema.parse(result.value);
    expect(page).toMatchObject({ requestedUrl: PAGE, finalUrl: livePage.finalUrl, redirectChain: livePage.redirectChain, title: livePage.title, textContent: livePage.textContent, contentDigest: livePage.contentDigest, callId: result.callId });
    expect(page.blocks).toEqual(livePage.blocks);
    expect(library).toHaveBeenCalledTimes(1); expect(library.mock.calls[0]![0]).toBe(PAGE);
    // 读快照不经过模型请求用的传输层。
    expect(fromLibrary.open).not.toHaveBeenCalled();
    const source = fromLibrary.host.evidence.forSession('session-1'), record = source.getCallRecords('run-1')[0]!;
    expect(record).toMatchObject({ kind: 'tool', origin: 'test', status: 'completed' });
    expect(source.readContent(record.resultRef!)).toEqual(result);
  });
  it('answers an address without a snapshot with a recoverable webpage error', async () => {
    const h = snapshotHost(async () => undefined);
    const error = failure(await h.tools.invokeTool(toolBinding, toolInvocation('https://docs.example.org/3/tutorial/missing.html'), h.context));
    expect(error).toMatchObject({ code: 'WEBPAGE_HTTP_ERROR', source: 'environment' });
    expect(toolFailureDisposition(error)).toBe('recoverable');
  });
  it('does not accept a snapshot of a different address, a malformed snapshot or one whose digest does not match its content', async () => {
    const snapshot = (await builtLibrary()).files.get('tutorial-introduction.json')!;
    const read = async (value: unknown) => { const h = snapshotHost(async () => value); return failure(await h.tools.invokeTool(toolBinding, toolInvocation(PAGE), h.context)); };
    expect(await read({ ...snapshot, url: 'https://docs.example.org/3/tutorial/other.html' })).toMatchObject({ code: 'WEBPAGE_HTTP_ERROR' });
    expect(await read({ ...snapshot, unexpected: true })).toMatchObject({ code: 'WEBPAGE_HTTP_ERROR' });
    expect(await read({ ...snapshot, textContent: `${snapshot.textContent} tampered` })).toMatchObject({ code: 'WEBPAGE_PARSE_FAILED', source: 'environment' });
  });
  it('checks the address the same way as a live read and reports an unreachable library as a network failure', async () => {
    const library = vi.fn<WebpageLibrary>(async () => undefined), blocked = snapshotHost(library);
    expect(failure(await blocked.tools.invokeTool(toolBinding, toolInvocation('https://docs.example.org:8443/page'), blocked.context))).toMatchObject({ code: 'OUTBOUND_URL_BLOCKED', source: 'configuration' });
    expect(library).not.toHaveBeenCalled();
    const offline = snapshotHost(async () => { throw new TypeError('Failed to fetch'); });
    expect(failure(await offline.tools.invokeTool(toolBinding, toolInvocation(PAGE), offline.context))).toMatchObject({ code: 'NETWORK_INTERRUPTED', source: 'network', retryable: true });
  });
  it('reads the index once, then one file per known address, from the configured directory', async () => {
    const { index, files } = await builtLibrary(), signal = new AbortController().signal;
    const served = new Map<string, unknown>([['/library/index.json', index], ...[...files].map(([file, snapshot]): [string, unknown] => [`/library/${file}`, snapshot])]);
    const fetchImpl = vi.fn(async (url: string, _init: RequestInit) => served.has(url) ? Response.json(served.get(url)) : new Response('missing', { status: 404 }));
    const library = createHttpWebpageLibrary('/library', fetchImpl);
    const loaded = WebpageSnapshotSchema.parse(await library(snapshotKey(PAGE), signal)) satisfies WebpageSnapshot;
    expect(loaded.url).toBe(PAGE);
    expect(await library('https://docs.example.org/3/tutorial/missing.html', signal)).toBeUndefined();
    await library(snapshotKey(PAGE), signal);
    expect(fetchImpl.mock.calls.map(call => call[0])).toEqual(['/library/index.json', '/library/tutorial-introduction.json', '/library/tutorial-introduction.json']);
    expect(fetchImpl.mock.calls.every(call => call[1].credentials === 'omit')).toBe(true);
  });
  it('asks again when a file stalls, uses whichever answer comes first and drops the rest', async () => {
    vi.useFakeTimers();
    try {
      const { index, files } = await builtLibrary(), calls: { url: string; cache: RequestCache | undefined; signal: AbortSignal }[] = [];
      const library = createHttpWebpageLibrary('/library/', async (url, init) => {
        calls.push({ url, cache: init.cache, signal: init.signal! });
        // 目录的头两次一动不动。
        if (url.endsWith('index.json')) return calls.length <= 2 ? new Promise<Response>(() => {}) : Response.json(index);
        return Response.json(files.get('tutorial-introduction.json'));
      });
      const page = library(PAGE, new AbortController().signal);
      await vi.advanceTimersByTimeAsync(LIBRARY_RETRY_MS - 1); expect(calls).toHaveLength(1);
      await vi.advanceTimersByTimeAsync(1); expect(calls).toHaveLength(2); expect(calls[0]!.signal.aborted).toBe(false);
      await vi.advanceTimersByTimeAsync(LIBRARY_RETRY_MS); expect(await page).toMatchObject({ url: PAGE });
      expect(calls.map(call => call.cache)).toEqual([undefined, 'no-store', 'no-store', undefined]); expect(calls[0]!.signal.aborted).toBe(true);
      // 拿到以后不再发。
      await vi.advanceTimersByTimeAsync(60_000); expect(calls).toHaveLength(4);
    } finally { vi.useRealTimers(); }
  });
  it('gives up after the last try, at once on a missing file, and stops when the call is cancelled', async () => {
    vi.useFakeTimers();
    try {
      const open = (answer: () => Promise<Response>) => { const fetchImpl = vi.fn(answer), controller = new AbortController(), result = createHttpWebpageLibrary('/library/', fetchImpl)(PAGE, controller.signal).then(() => '拿到了', (error: unknown) => (error as Error).message); return { fetchImpl, controller, result }; };
      const offline = open(async () => { throw new TypeError('Failed to fetch'); }); await vi.advanceTimersByTimeAsync(10_000);
      expect(await offline.result).toBe('Failed to fetch'); expect(offline.fetchImpl).toHaveBeenCalledTimes(LIBRARY_TRIES);
      const missing = open(async () => new Response('missing', { status: 404 }));
      expect(await missing.result).toBe('Webpage library file is unavailable.'); expect(missing.fetchImpl).toHaveBeenCalledTimes(1);
      const stopped = open(() => new Promise<Response>(() => {})); await vi.advanceTimersByTimeAsync(LIBRARY_RETRY_MS); stopped.controller.abort(new Error('停止'));
      expect(await stopped.result).toBe('停止'); await vi.advanceTimersByTimeAsync(60_000); expect(stopped.fetchImpl).toHaveBeenCalledTimes(2);
      // 最后一次也要留出时间，工具最多等 30 秒。
      expect(LIBRARY_RETRY_MS * (LIBRARY_TRIES - 1)).toBeLessThan(INITIAL_LEVEL_LIMITS['call-tools'].toolTimeoutMs - 5_000);
    } finally { vi.useRealTimers(); }
  });
  it('retries the index after a failed read instead of remembering the failure', async () => {
    const { index, files } = await builtLibrary(), signal = new AbortController().signal; let attempts = 0;
    const library = createHttpWebpageLibrary('/library/', async url => {
      if (url.endsWith('index.json')) return ++attempts === 1 ? new Response('down', { status: 503 }) : Response.json(index);
      return Response.json(files.get('tutorial-introduction.json'));
    });
    await expect(library(PAGE, signal)).rejects.toThrow();
    expect(await library(PAGE, signal)).toMatchObject({ url: PAGE });
    expect(attempts).toBe(2);
  });
});
