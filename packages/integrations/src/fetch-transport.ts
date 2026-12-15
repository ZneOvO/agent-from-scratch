// 传输层：用浏览器的 fetch 发请求。DNS、IP 和解压浏览器自己做，网页代码管不了。
// 这里管的规则：地址检查、密钥只发往绑定的来源、模型请求禁止跳转、响应体字节上限。
import { fault, IntegrationFault } from './errors';
import { normalizePublicUrl, type PublicRequest, type PublicResponse, type PublicTransport } from './transport';

export type FetchLike = (input: string, init: RequestInit) => Promise<Response>;

/** allowed：页面现在能不能连这个地址。不能连的在发出之前就报错，说清楚要先信任它。 */
export function createFetchTransport(fetchImpl: FetchLike = (input, init) => fetch(input, init), allowed: (url: string) => boolean = () => true): PublicTransport {
  return { async open(input: PublicRequest): Promise<PublicResponse> {
    const requested = normalizePublicUrl(input.url, input.secretOrigin);
    input.signal.throwIfAborted();
    if (!allowed(requested.href)) throw fault('ENDPOINT_NOT_ALLOWED', 'configuration', '你还没有信任这个服务地址，请求没有发出。请双击 LLM Call，核对服务地址后点“信任这个地址并重新加载”。', ['endpoint']);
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
    const finalUrl = response.url || requested.href;
    // 浏览器自己跟随跳转，只告诉网页最后到了哪，中间经过的地址拿不到。
    return { requestedUrl: requested.href, finalUrl, redirectChain: finalUrl === requested.href ? [] : [finalUrl], status: response.status, headers, body: body(),
      async close() { try { await reader?.cancel(); } catch { /* 已经关闭。 */ } } };
  } };
}
