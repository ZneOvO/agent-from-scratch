import { lookup } from 'node:dns/promises';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createBrotliDecompress, createGunzip, createInflate } from 'node:zlib';
import ipaddr from 'ipaddr.js';
import { Agent, buildConnector, request } from 'undici';
import { fault, IntegrationFault } from './errors';
import { publicAddress, type Address } from './network-address';
import { createHttpsDnsResolver, createProxyAwareDns } from './public-dns';

export { publicAddress } from './network-address';
export type { Address } from './network-address';
export type DnsResolver = (hostname: string, signal: AbortSignal) => Promise<Address[]>;
export interface WireRequest { url: URL; address: Address; method: 'GET' | 'POST'; headers: Record<string, string>; body?: string; signal: AbortSignal; onSent(): void }
export interface WireResponse { status: number; headers: Record<string, string | string[] | undefined>; body: AsyncIterable<Uint8Array>; close(): Promise<void> }
export type Dispatcher = (request: WireRequest) => Promise<WireResponse>;
export interface PublicRequest { url: string; method: 'GET' | 'POST'; headers?: Record<string, string>; body?: string; signal: AbortSignal; secretOrigin?: string; maxDownloadBytes: number; maxDecodedBytes: number; maxRedirects: number; onSent(): void }
export interface PublicResponse { requestedUrl: string; finalUrl: string; redirectChain: string[]; status: number; headers: WireResponse['headers']; body: AsyncIterable<Uint8Array>; close(): Promise<void> }
export interface PublicTransport { open(input: PublicRequest): Promise<PublicResponse> }
/** Await a durable reservation before each outbound HTTP request, including every redirect.
 * No headers, credentials, body or response can be substituted by this observer. */
export interface DispatchReservation { kind: 'model' | 'webpage' | 'dns'; url: string; method: 'GET' | 'POST'; redirectIndex: number; requestBytes: number }
export interface DispatchResult { sent: boolean; status: number | null; outcome: 'response' | 'dispatch-error' }
export interface DispatchObserver { settled(result: DispatchResult): Promise<void> }
export type BeforeDispatch = (reservation: DispatchReservation) => Promise<void | DispatchObserver>;
async function reservedDispatch(dispatch: Dispatcher, input: WireRequest, reservation: DispatchReservation, beforeDispatch?: BeforeDispatch): Promise<WireResponse> {
  const observer = await beforeDispatch?.(reservation); input.signal.throwIfAborted(); let sent = false;
  let response: WireResponse;
  try { response = await dispatch({ ...input, onSent() { sent = true; input.onSent(); } }); }
  catch (error) { await observer?.settled({ sent, status: null, outcome: 'dispatch-error' }); throw error; }
  try { await observer?.settled({ sent, status: response.status, outcome: 'response' }); }
  catch (error) { await response.close(); throw error; }
  return response;
}

export function normalizePublicUrl(raw: string, secretOrigin?: string): URL {
  let url: URL;
  try { url = new URL(raw); } catch { throw fault('OUTBOUND_URL_INVALID', 'configuration', '请输入有效的公开 HTTP(S) 地址。', ['url']); }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.port) throw fault('OUTBOUND_URL_BLOCKED', 'configuration', '仅允许不含用户凭据的公网 HTTP 80 / HTTPS 443 地址。', ['url']);
  if (secretOrigin && (url.protocol !== 'https:' || url.origin !== secretOrigin || url.search)) throw fault('CREDENTIAL_ORIGIN_BLOCKED', 'configuration', '密钥只能发往绑定的 HTTPS 来源，连接不能含查询参数。', ['endpoint']);
  url.hash = '';
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (ipaddr.isValid(host)) publicAddress(host);
  return url;
}

const resolveDns: DnsResolver = async hostname => (await lookup(hostname, { all: true, verbatim: true })).map(item => {
  if (item.family !== 4 && item.family !== 6) throw fault('DNS_ADDRESS_INVALID', 'network', 'DNS 返回了未知地址类型。');
  return { address: item.address, family: item.family };
});

/** Direct Undici connection, no proxy, retries, cookie jar or automatic redirects. */
export function createPinnedConnector(address: Address, factory: typeof buildConnector = buildConnector): buildConnector.connector {
  const connector = factory({
    // The public per-call AbortSignal owns all connection time; no smaller SDK default.
    timeout: 0,
    allowH2: false,
    lookup: (_hostname, options, callback) => {
      // This is the ONLY lookup used by the socket; do not resolve the host again.
      if (options.all) callback(null, [address]);
      else callback(null, address.address, address.family);
    }
  });
  return (options, callback) => {
    connector(options, (error, socket) => {
      if (error) { callback(error, null); return; }
      try {
        const actual = publicAddress(socket.remoteAddress ?? '');
        if (actual.address !== address.address || actual.family !== address.family) throw fault('CONNECTION_ADDRESS_CHANGED', 'network', '实际连接地址与已验证 DNS 地址不一致。');
        callback(null, socket);
      } catch (error) { socket.destroy(); callback(error instanceof IntegrationFault ? error : fault('CONNECTION_ADDRESS_CHANGED', 'network', '连接地址验证失败。'), null); }
    });
  };
}

export const dispatchPinned: Dispatcher = async input => {
  const dispatcher = new Agent({ connections: 1, pipelining: 0, connect: createPinnedConnector(input.address) });
  const observed = dispatcher.compose(dispatch => (options, handler) => {
    const originalSent = handler.onRequestSent?.bind(handler);
    const originalBody = handler.onBodySent?.bind(handler);
    handler.onRequestSent = () => { input.onSent(); originalSent?.(); };
    handler.onBodySent = chunk => { input.onSent(); originalBody?.(chunk); };
    return dispatch(options, handler);
  });
  try {
    const response = await request(input.url, { dispatcher: observed, method: input.method, headers: input.headers,
      ...(input.body === undefined ? {} : { body: input.body }), signal: input.signal,
      headersTimeout: 0, bodyTimeout: 0, idempotent: false,
    });
    return { status: response.statusCode, headers: response.headers, body: response.body, close: async () => { response.body.destroy(); await dispatcher.destroy(); } };
  } catch (error) { await dispatcher.destroy(); throw error; }
};

export function header(headers: WireResponse['headers'], name: string): string | undefined {
  const value = headers[name]; return Array.isArray(value) ? value.join(',') : value;
}

function abortable<T>(promise: Promise<T>, signal: AbortSignal): Promise<T> {
  if (signal.aborted) return Promise.reject(signal.reason);
  return new Promise((resolve, reject) => {
    const abort = () => { cleanup(); reject(signal.reason); };
    const cleanup = () => signal.removeEventListener('abort', abort);
    signal.addEventListener('abort', abort, { once: true });
    promise.then(value => { cleanup(); resolve(value); }, error => { cleanup(); reject(error); });
  });
}

async function* boundedBody(response: WireResponse, input: PublicRequest): AsyncGenerator<Uint8Array> {
  const length = header(response.headers, 'content-length');
  if (length && /^\d+$/.test(length) && Number(length) > input.maxDownloadBytes) throw fault('DOWNLOAD_LIMIT', 'limit', '网络实体超过公开下载上限。');
  async function* raw(): AsyncGenerator<Uint8Array> {
    let bytes = 0;
    const upstream = response.body[Symbol.asyncIterator]();
    try {
      for (;;) {
        let item: IteratorResult<Uint8Array>;
        // This catch surrounds only transport reads. Decoder teardown can throw at yield,
        // so catching the entire generator would mislabel bad gzip as a network failure.
        try { item = await upstream.next(); }
        catch (error) {
          if (error instanceof IntegrationFault || input.signal.aborted) throw error;
          throw fault('BODY_INTERRUPTED', 'network', '响应体传输中断，本次读取未完成。', [], true);
        }
        if (item.done) break;
        input.signal.throwIfAborted(); bytes += item.value.byteLength;
        if (bytes > input.maxDownloadBytes) throw fault('DOWNLOAD_LIMIT', 'limit', '网络实体超过公开下载上限。');
        yield item.value;
      }
    } finally { try { await upstream.return?.(); } catch { /* Cleanup must not replace the observed failure. */ } }
  }
  const encoding = (header(response.headers, 'content-encoding') ?? 'identity').toLowerCase().trim();
  const decoder = encoding === 'gzip' ? createGunzip() : encoding === 'deflate' ? createInflate() : encoding === 'br' ? createBrotliDecompress() : undefined;
  if (!decoder && encoding !== 'identity') throw fault('CONTENT_ENCODING_UNSUPPORTED', 'protocol', '不支持此响应压缩格式。');
  const incoming = Readable.from(raw());
  let pipeFailure: unknown;
  const pumping = decoder ? pipeline(incoming, decoder).catch(error => { pipeFailure = error; }) : Promise.resolve();
  let decodedBytes = 0;
  try {
    for await (const chunk of decoder ?? incoming) {
      input.signal.throwIfAborted(); const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as Uint8Array);
      decodedBytes += bytes.byteLength;
      if (decodedBytes > input.maxDecodedBytes) throw fault('DECODED_LIMIT', 'limit', '解压后的内容超过公开下载上限。');
      yield bytes;
    }
    await pumping; if (pipeFailure) throw pipeFailure;
  } catch (error) {
    if (error instanceof IntegrationFault || input.signal.aborted) throw error;
    if (decoder) throw fault('BODY_DECODE_FAILED', 'protocol', '响应体压缩格式不完整或无法解压。', [], true);
    throw fault('BODY_INTERRUPTED', 'network', '响应体传输中断，本次读取未完成。', [], true);
  } finally { incoming.destroy(); decoder?.destroy(); await pumping; }
}

/** Dependency injection is confined to the test entry; real entry uses these defaults. */
export function createPublicTransport(dependencies: { dns?: DnsResolver; publicDns?: DnsResolver; dispatch?: Dispatcher; beforeDispatch?: BeforeDispatch } = {}): PublicTransport {
  // Injected test DNS never silently falls through to real external DNS.
  const dnsDispatch: Dispatcher = async input => {
    return reservedDispatch(dispatchPinned, input, { kind: 'dns', url: input.url.href, method: input.method, redirectIndex: 0, requestBytes: input.body === undefined ? 0 : Buffer.byteLength(input.body) }, dependencies.beforeDispatch);
  };
  const publicDns = dependencies.publicDns ?? (dependencies.dns ? undefined : createHttpsDnsResolver(dnsDispatch));
  const dns = publicDns ? createProxyAwareDns(dependencies.dns ?? resolveDns, publicDns) : dependencies.dns ?? resolveDns;
  const dispatch = dependencies.dispatch ?? dispatchPinned;
  return { async open(input) {
    const requested = normalizePublicUrl(input.url, input.secretOrigin);
    let current = requested;
    const redirectChain: string[] = [];
    for (;;) {
      input.signal.throwIfAborted();
      const hostname = current.hostname.replace(/^\[|\]$/g, '');
      let addresses: Address[];
      if (ipaddr.isValid(hostname)) addresses = [publicAddress(hostname)];
      else {
        try { addresses = await abortable(dns(hostname, input.signal), input.signal); }
        catch (error) { if (error instanceof IntegrationFault) throw error; throw fault('DNS_LOOKUP_FAILED', 'network', '无法解析服务地址。', ['endpoint'], true); }
      }
      input.signal.throwIfAborted();
      if (!addresses.length) throw fault('DNS_EMPTY', 'network', 'DNS 未返回目标地址。', ['endpoint'], true);
      const checked = addresses.map(item => {
        const address = publicAddress(item.address);
        if (address.family !== item.family) throw fault('DNS_ADDRESS_INVALID', 'network', 'DNS 地址类型不一致。');
        return address;
      });
      // Production dispatcher marks actual HTTP transmission; preflight/socket rejection stays rejected.
      // The reservation must have reached persistent storage before the dispatcher can send.
      const response = await reservedDispatch(dispatch, { url: current, address: checked[0]!, method: input.method, headers: { 'accept-encoding': 'gzip, deflate, br', ...input.headers }, ...(input.body === undefined ? {} : { body: input.body }), signal: input.signal, onSent: input.onSent }, { kind: input.method === 'POST' ? 'model' : 'webpage', url: current.href, method: input.method, redirectIndex: redirectChain.length, requestBytes: input.body === undefined ? 0 : Buffer.byteLength(input.body) }, dependencies.beforeDispatch);
      if ([301, 302, 303, 307, 308].includes(response.status)) {
        await response.close();
        // A model POST is exactly one request. Even same-origin redirects require reconfiguration.
        if (input.method === 'POST') throw fault('MODEL_REDIRECT_BLOCKED', 'configuration', '模型地址返回跳转，请使用文档指定的最终 API 地址。', ['endpoint']);
        const location = header(response.headers, 'location');
        if (!location) throw fault('REDIRECT_LOCATION_MISSING', 'protocol', '跳转响应缺少目标地址。');
        if (redirectChain.length >= input.maxRedirects) throw fault('REDIRECT_LIMIT', 'limit', '网页跳转超过公开上限。');
        let target: string;
        try { target = new URL(location, current).href; } catch { throw fault('REDIRECT_LOCATION_INVALID', 'protocol', '网页返回无效跳转地址。'); }
        current = normalizePublicUrl(target, input.secretOrigin); redirectChain.push(current.href);
        continue;
      }
      return { requestedUrl: requested.href, finalUrl: current.href, redirectChain, status: response.status, headers: response.headers, body: boundedBody(response, input), close: response.close };
    }
  } };
}

export async function readBytes(body: AsyncIterable<Uint8Array>): Promise<Buffer> { const chunks: Uint8Array[] = []; for await (const chunk of body) chunks.push(chunk); return Buffer.concat(chunks); }
