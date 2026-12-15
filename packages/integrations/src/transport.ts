// 传输层的公共部分：请求和响应的结构、地址检查、读响应体。发请求的实现在 ./fetch-transport.ts。
import ipaddr from 'ipaddr.js';
import { fault } from './errors';
import { publicAddress } from './network-address';

export type ResponseHeaders = Record<string, string | string[] | undefined>;
export interface PublicRequest { url: string; method: 'GET' | 'POST'; headers?: Record<string, string>; body?: string; signal: AbortSignal; secretOrigin?: string; maxDownloadBytes: number; maxDecodedBytes: number; maxRedirects: number; onSent(): void }
export interface PublicResponse { requestedUrl: string; finalUrl: string; redirectChain: string[]; status: number; headers: ResponseHeaders; body: AsyncIterable<Uint8Array>; close(): Promise<void> }
export interface PublicTransport { open(input: PublicRequest): Promise<PublicResponse> }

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

export function header(headers: ResponseHeaders, name: string): string | undefined {
  const value = headers[name]; return Array.isArray(value) ? value.join(',') : value;
}

export async function readBytes(body: AsyncIterable<Uint8Array>): Promise<Uint8Array> {
  const chunks: Uint8Array[] = []; let total = 0;
  for await (const chunk of body) { chunks.push(chunk); total += chunk.byteLength; }
  const joined = new Uint8Array(total); let offset = 0;
  for (const chunk of chunks) { joined.set(chunk, offset); offset += chunk.byteLength; }
  return joined;
}

// ignoreBOM 让开头的 BOM 留在结果里，和 Node 的 Buffer.toString('utf8') 一致。
const decoder = new TextDecoder('utf-8', { ignoreBOM: true });
export function decodeUtf8(bytes: Uint8Array): string { return decoder.decode(bytes); }
