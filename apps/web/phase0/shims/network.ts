// 阶段 0 技术验证专用：在浏览器构建里顶替 `packages/integrations/src/network.ts`。
// 用 fetch 发请求。去掉了 DNS、IP 固定和解压（浏览器自己解压）。保留字节上限和"模型请求禁止跳转"。
import type { PublicRequest, PublicResponse, PublicTransport, WireResponse } from '../../../../packages/integrations/src/network';
import { fault, IntegrationFault } from '../../../../packages/integrations/src/errors';

export function header(headers: WireResponse['headers'], name: string): string | undefined {
  const value = headers[name]; return Array.isArray(value) ? value.join(',') : value;
}

export function normalizePublicUrl(raw: string, secretOrigin?: string): URL {
  let url: URL;
  try { url = new URL(raw); } catch { throw fault('OUTBOUND_URL_INVALID', 'configuration', '请输入有效的公开 HTTP(S) 地址。', ['url']); }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.port) throw fault('OUTBOUND_URL_BLOCKED', 'configuration', '仅允许不含用户凭据的公网 HTTP 80 / HTTPS 443 地址。', ['url']);
  if (secretOrigin && (url.protocol !== 'https:' || url.origin !== secretOrigin || url.search)) throw fault('CREDENTIAL_ORIGIN_BLOCKED', 'configuration', '密钥只能发往绑定的 HTTPS 来源，连接不能含查询参数。', ['endpoint']);
  url.hash = '';
  return url;
}

/** 原实现返回 Buffer，调用方会写 `.toString('utf8')`，这里保留这个用法。 */
class Utf8Bytes extends Uint8Array {
  override toString(): string { return new TextDecoder().decode(this); }
}
export async function readBytes(body: AsyncIterable<Uint8Array>): Promise<Uint8Array> {
  const chunks: Uint8Array[] = []; let total = 0;
  for await (const chunk of body) { chunks.push(chunk); total += chunk.length; }
  const joined = new Utf8Bytes(total); let offset = 0;
  for (const chunk of chunks) { joined.set(chunk, offset); offset += chunk.length; }
  return joined;
}

export type FetchLike = (input: string, init: RequestInit) => Promise<Response>;

export function createFetchTransport(fetchImpl: FetchLike = (input, init) => fetch(input, init)): PublicTransport {
  return { async open(input: PublicRequest): Promise<PublicResponse> {
    const requested = normalizePublicUrl(input.url, input.secretOrigin);
    input.signal.throwIfAborted();
    let response: Response;
    try {
      const pending = fetchImpl(requested.href, {
        method: input.method, signal: input.signal, credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer',
        // 模型请求（maxRedirects 为 0）禁止跳转：浏览器遇到跳转时直接让 fetch 失败。
        redirect: input.maxRedirects === 0 ? 'error' : 'follow',
        ...(input.headers ? { headers: input.headers } : {}), ...(input.body === undefined ? {} : { body: input.body })
      });
      input.onSent();
      response = await pending;
    } catch (error) {
      if (error instanceof IntegrationFault || input.signal.aborted) throw error;
      // 浏览器不区分断网、CORS 拒绝和被禁止的跳转，统一给 TypeError。沿用现有的"网络请求未完成"。
      throw fault('NETWORK_INTERRUPTED', 'network', '网络请求未完成，请检查连接后手动重试。', [], true);
    }
    const headers: Record<string, string> = {};
    response.headers.forEach((value, name) => { headers[name.toLowerCase()] = value; });
    const reader = response.body?.getReader();
    async function* body(): AsyncGenerator<Uint8Array> {
      if (!reader) return;
      let bytes = 0;
      try {
        for (;;) {
          let item: ReadableStreamReadResult<Uint8Array>;
          try { item = await reader.read(); }
          catch (error) {
            if (error instanceof IntegrationFault || input.signal.aborted) throw error;
            throw fault('BODY_INTERRUPTED', 'network', '响应体传输中断，本次读取未完成。', [], true);
          }
          if (item.done) break;
          input.signal.throwIfAborted(); bytes += item.value.byteLength;
          // 浏览器已经解压，这里数到的是解压后的字节，所以同时受两个上限约束。
          if (bytes > input.maxDownloadBytes || bytes > input.maxDecodedBytes) throw fault('DOWNLOAD_LIMIT', 'limit', '网络实体超过公开下载上限。');
          yield item.value;
        }
      } finally { try { await reader.cancel(); } catch { /* 清理失败不覆盖已有的错误。 */ } }
    }
    return { requestedUrl: requested.href, finalUrl: response.url || requested.href, redirectChain: [], status: response.status, headers, body: body(),
      async close() { try { await reader?.cancel(); } catch { /* 已经关闭。 */ } } };
  } };
}

export function createPublicTransport(): PublicTransport { return createFetchTransport(); }
