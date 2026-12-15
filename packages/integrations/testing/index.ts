// 测试用的宿主：请求由测试给的"假线路"回答，来源永远是 test。
// 传输层用的是浏览器版那一份（../src/fetch-transport.ts），只把 fetch 换成假线路，所以测试走的就是正式代码。
import type { TransportCredentials } from '../src/credential-access';
import { createFetchTransport, type FetchLike } from '../src/fetch-transport';
import { createHost } from '../src/host';
import type { ResponseHeaders } from '../src/transport';
import { createLiveWebpageSource } from '../node/webpage';

export interface WireRequest { url: URL; method: 'GET' | 'POST'; headers: Record<string, string>; body?: string; signal: AbortSignal; onSent(): void }
export interface WireResponse { status: number; headers: ResponseHeaders; body: AsyncIterable<Uint8Array>; close(): Promise<void> }
export type Dispatcher = (request: WireRequest) => Promise<WireResponse>;

/** 把假线路包成 fetch 的样子。跳转按浏览器的规矩办：要求"不许跳转"时直接失败。 */
export function wireFetch(dispatch: Dispatcher): FetchLike {
  return async (input, init) => {
    const response = await dispatch({
      url: new URL(input), method: init.method as 'GET' | 'POST', headers: init.headers as Record<string, string> ?? {},
      ...(init.body === undefined ? {} : { body: init.body as string }), signal: init.signal!, onSent() {},
    });
    const signal = init.signal!;
    // 等回复的时候已经取消了：回复到了也不要。
    if (signal.aborted) { await response.close(); throw signal.reason; }
    if (init.redirect === 'error' && response.status >= 300 && response.status < 400) { await response.close(); throw new TypeError('Failed to fetch'); }
    const headers = new Headers();
    for (const [name, value] of Object.entries(response.headers)) for (const item of value === undefined ? [] : [value].flat()) headers.append(name, item);
    const chunks = response.body[Symbol.asyncIterator]();
    const body = new ReadableStream<Uint8Array>({
      // 和浏览器一样：响应体读到一半时取消，正在等的那次读取立刻失败。
      start(controller) { signal.addEventListener('abort', () => { try { controller.error(signal.reason); } catch { /* 已经读完。 */ } }, { once: true }); },
      async pull(controller) {
        const next = await chunks.next();
        if (signal.aborted) return;
        if (next.done) { controller.close(); await response.close(); } else controller.enqueue(next.value);
      },
      async cancel() { void chunks.return?.().catch(() => undefined); await response.close(); },
    }, { highWaterMark: 0 });
    return new Response(body, { status: response.status, headers });
  };
}
/** 单独的导入路径：从这里出来的宿主，记录永远标成 test。 */
export function createTestIntegrations(credentials: TransportCredentials, dependencies: { dispatch: Dispatcher }) {
  const transport = createFetchTransport(wireFetch(dependencies.dispatch));
  return createHost('test', credentials, transport, createLiveWebpageSource(transport));
}
