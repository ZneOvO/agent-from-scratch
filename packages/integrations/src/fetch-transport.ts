// 浏览器用的传输层：用 fetch 发请求。
// 和 Node 版（packages/integrations/node/network.ts）相比，去掉了 DNS、IP 固定和解压：这三件事浏览器自己做，网页代码管不了。
// 保留的规则：地址检查、密钥只发往绑定的来源、模型请求禁止跳转、响应体字节上限。
import { fault, IntegrationFault } from './errors';
import { normalizePublicUrl, type PublicRequest, type PublicResponse, type PublicTransport } from './transport';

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
      // 浏览器不告诉网页请求是哪一刻发出去的。调用 fetch 之后就按"已发出"算，宁可多算，不可少算。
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
