import { describe, expect, it, vi } from 'vitest';
import { createFetchTransport, type FetchLike } from '../src/fetch-transport';
import { decodeUtf8, header, readBytes, type PublicRequest } from '../src/transport';

const FAKE_SECRET = 'fixture-only-do-not-use-credential-123456';
const request = (overrides: Partial<PublicRequest> = {}): PublicRequest => ({ url: 'https://api.example.com/v1/chat/completions', method: 'POST', body: '{"stream":true}', headers: { authorization: `Bearer ${FAKE_SECRET}`, 'content-type': 'application/json' }, secretOrigin: 'https://api.example.com', signal: new AbortController().signal, maxDownloadBytes: 1024, maxDecodedBytes: 1024, maxRedirects: 0, onSent: vi.fn(), ...overrides });
const streamed = (chunks: (string | Error)[], init: ResponseInit = {}) => new Response(new ReadableStream<Uint8Array>({ pull(controller) {
  const next = chunks.shift();
  if (next === undefined) controller.close(); else if (next instanceof Error) controller.error(next); else controller.enqueue(new TextEncoder().encode(next));
} }), { status: 200, headers: { 'Content-Type': 'text/event-stream' }, ...init });

describe('fetch transport for the browser', () => {
  it('sends a model request without redirects, cookies, cache or referrer, and streams the body', async () => {
    const fetchImpl = vi.fn<FetchLike>(async () => streamed(['data: 一', '二\n\n', 'data: [DONE]\n\n']));
    const input = request(), response = await createFetchTransport(fetchImpl).open(input);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, init] = fetchImpl.mock.calls[0]!;
    expect(url).toBe('https://api.example.com/v1/chat/completions');
    expect(init).toMatchObject({ method: 'POST', body: '{"stream":true}', redirect: 'error', credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer', signal: input.signal, headers: { authorization: `Bearer ${FAKE_SECRET}` } });
    expect(input.onSent).toHaveBeenCalledTimes(1);
    expect(response).toMatchObject({ requestedUrl: url, finalUrl: url, redirectChain: [], status: 200 });
    expect(header(response.headers, 'content-type')).toBe('text/event-stream');
    expect(decodeUtf8(await readBytes(response.body))).toBe('data: 一二\n\ndata: [DONE]\n\n');
    await response.close();
  });
  it('lets the browser follow redirects only for a request that allows them and reports the final address', async () => {
    const fetchImpl = vi.fn<FetchLike>(async () => { const response = streamed(['<html></html>'], { headers: { 'Content-Type': 'text/html' } }); Object.defineProperty(response, 'url', { value: 'https://example.com/final' }); return response; });
    const { secretOrigin: _secretOrigin, body: _body, ...plain } = request();
    const response = await createFetchTransport(fetchImpl).open({ ...plain, url: 'https://example.com/start#part', method: 'GET', headers: {}, maxRedirects: 5 });
    expect(fetchImpl.mock.calls[0]![0]).toBe('https://example.com/start');
    expect(fetchImpl.mock.calls[0]![1]).toMatchObject({ method: 'GET', redirect: 'follow' });
    expect(fetchImpl.mock.calls[0]![1]).not.toHaveProperty('body');
    expect(response).toMatchObject({ requestedUrl: 'https://example.com/start', finalUrl: 'https://example.com/final' });
    await response.close();
  });
  it.each([
    ['a custom port', 'https://api.example.com:8443/v1', 'OUTBOUND_URL_BLOCKED'],
    ['embedded credentials', 'https://user:pass@api.example.com/v1', 'OUTBOUND_URL_BLOCKED'],
    ['a non-HTTP scheme', 'file:///etc/hosts', 'OUTBOUND_URL_BLOCKED'],
    ['an origin other than the one the key is bound to', 'https://other.example.com/v1', 'CREDENTIAL_ORIGIN_BLOCKED'],
    ['plain HTTP for a request that carries a key', 'http://api.example.com/v1', 'CREDENTIAL_ORIGIN_BLOCKED'],
    ['a query string on a request that carries a key', 'https://api.example.com/v1?debug=1', 'CREDENTIAL_ORIGIN_BLOCKED'],
    ['text that is not an address', 'not a url', 'OUTBOUND_URL_INVALID']
  ])('refuses %s before anything is sent', async (_label, url, code) => {
    const fetchImpl = vi.fn<FetchLike>(), input = request({ url });
    await expect(createFetchTransport(fetchImpl).open(input)).rejects.toMatchObject({ diagnostic: { code, source: 'configuration' } });
    expect(fetchImpl).not.toHaveBeenCalled(); expect(input.onSent).not.toHaveBeenCalled();
  });
  it('refuses a private or loopback address literal for a request without a key', async () => {
    const fetchImpl = vi.fn<FetchLike>(), { secretOrigin: _secretOrigin, ...plain } = request();
    for (const url of ['https://127.0.0.1/page', 'http://192.168.1.10/page', 'https://[::1]/page']) await expect(createFetchTransport(fetchImpl).open({ ...plain, url, method: 'GET' })).rejects.toMatchObject({ diagnostic: { code: 'OUTBOUND_ADDRESS_BLOCKED', source: 'configuration' } });
    expect(fetchImpl).not.toHaveBeenCalled();
  });
  it('maps a failed fetch (offline, CORS refusal or blocked redirect) to the existing retryable network error', async () => {
    const fetchImpl = vi.fn<FetchLike>(async () => { throw new TypeError(`Failed to fetch with ${FAKE_SECRET}`); });
    const failure = await createFetchTransport(fetchImpl).open(request()).catch((error: unknown) => error);
    expect(failure).toMatchObject({ diagnostic: { code: 'NETWORK_INTERRUPTED', source: 'network', retryable: true } });
    expect(JSON.stringify(failure)).not.toContain(FAKE_SECRET);
  });
  it('passes an abort through unchanged, before sending and while waiting', async () => {
    const stopped = new AbortController(), reason = new Error('stopped by the learner'); stopped.abort(reason);
    const never = vi.fn<FetchLike>();
    await expect(createFetchTransport(never).open(request({ signal: stopped.signal }))).rejects.toBe(reason);
    expect(never).not.toHaveBeenCalled();
    const waiting = new AbortController();
    const fetchImpl = vi.fn<FetchLike>((_url, init) => new Promise((_resolve, reject) => init.signal!.addEventListener('abort', () => reject(init.signal!.reason as Error))));
    const pending = createFetchTransport(fetchImpl).open(request({ signal: waiting.signal }));
    waiting.abort(reason);
    await expect(pending).rejects.toBe(reason);
  });
  it('stops reading once the body exceeds either byte limit', async () => {
    const open = (limits: Partial<PublicRequest>) => createFetchTransport(async () => streamed(['x'.repeat(200), 'y'.repeat(200)])).open(request(limits));
    await expect(readBytes((await open({ maxDownloadBytes: 300 })).body)).rejects.toMatchObject({ diagnostic: { code: 'DOWNLOAD_LIMIT', source: 'limit' } });
    await expect(readBytes((await open({ maxDecodedBytes: 300 })).body)).rejects.toMatchObject({ diagnostic: { code: 'DOWNLOAD_LIMIT', source: 'limit' } });
    expect((await readBytes((await open({ maxDownloadBytes: 400, maxDecodedBytes: 400 })).body)).byteLength).toBe(400);
  });
  it('reports a stream that breaks midway as an interrupted body', async () => {
    const response = await createFetchTransport(async () => streamed(['data: partial', new TypeError('network error')])).open(request());
    await expect(readBytes(response.body)).rejects.toMatchObject({ diagnostic: { code: 'BODY_INTERRUPTED', source: 'network', retryable: true } });
  });
  it('keeps a leading byte-order mark when decoding, as the Node transport did', () => {
    expect(decodeUtf8(new Uint8Array([0xef, 0xbb, 0xbf, 0x7b, 0x7d]))).toBe('﻿{}');
    expect(decodeUtf8(new Uint8Array([0xe4, 0xb8, 0x80]))).toBe('一');
  });
});
