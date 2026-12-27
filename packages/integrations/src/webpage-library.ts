// 课程网页库：构建时把课程用到的网页提取成快照文件，运行时读快照，不联网抓取。
// 真实网页的快照由 scripts/build-webpage-library.ts 生成（jsdom + Readability），虚构资料的快照由 scripts/build-original-webpages.ts 生成。
import { z } from 'zod';
import { WebpageBlockSchema, WebpageResultSchema } from '@agent-learning/contracts';
import { fault } from './errors';
import { normalizePublicUrl } from './transport';
import { webpageDigest, type WebpageSource } from './webpage';

export const WebpageSnapshotSchema = z.strictObject({
  snapshotVersion: z.literal(1),
  /** live：从真实网页提取。original：课程自己写的虚构资料，网址用保留域名，不指向真实网站。placeholder：手写的占位内容，不能当资料用。 */
  source: z.enum(['live', 'original', 'placeholder']),
  url: z.url(), finalUrl: z.url(), redirectChain: z.array(z.url()).max(5),
  title: z.string().min(1), textContent: z.string().min(1), blocks: z.array(WebpageBlockSchema),
  contentDigest: z.string().min(1),
  /** live 是抓取时间，original 是写成的日期。 */
  capturedAt: z.string().min(1)
});
export type WebpageSnapshot = z.infer<typeof WebpageSnapshotSchema>;
export const WebpageLibraryIndexSchema = z.strictObject({
  snapshotVersion: z.literal(1),
  pages: z.array(z.strictObject({ url: z.url(), file: z.string().regex(/^[a-z0-9][a-z0-9.-]*\.json$/) })).max(64)
});
export type WebpageLibraryIndex = z.infer<typeof WebpageLibraryIndexSchema>;

/** 按网址取快照。库里没有这个网址时返回 undefined。返回值由调用方校验，这里不假设它可信。 */
export type WebpageLibrary = (url: string, signal: AbortSignal) => Promise<unknown>;
export const emptyWebpageLibrary: WebpageLibrary = async () => undefined;

/** 快照按规范化后的网址查找：去掉 `#` 后面的部分，其余原样。带端口、带账号密码、指向内网的网址在这一步就被拒绝。 */
export function snapshotKey(raw: string): string { return normalizePublicUrl(raw).href; }

export function createSnapshotWebpageSource(library: WebpageLibrary): WebpageSource {
  return async input => {
    const requestedUrl = snapshotKey(input.url);
    input.signal.throwIfAborted();
    input.onSent();
    // 网页库本身读不到（比如断网）时，错误原样抛出，适配器会按现有的"网络请求未完成"处理。
    const loaded = await library(requestedUrl, input.signal);
    input.signal.throwIfAborted();
    const snapshot = WebpageSnapshotSchema.safeParse(loaded);
    // 没有快照：用现有的"可恢复"网页错误，模型能看到这条错误并换一个网址，整次运行不会因此失败。
    if (!snapshot.success || snapshotKey(snapshot.data.url) !== requestedUrl) throw fault('WEBPAGE_HTTP_ERROR', 'environment', '课程网页库里没有这个网址的快照，没有读取成功。');
    if (webpageDigest(snapshot.data) !== snapshot.data.contentDigest) throw fault('WEBPAGE_PARSE_FAILED', 'environment', '网页快照的内容摘要对不上，未生成读取结果。');
    const { finalUrl, redirectChain, title, textContent, blocks, contentDigest } = snapshot.data;
    return WebpageResultSchema.parse({ requestedUrl, finalUrl, redirectChain, title, textContent, blocks, fetchedAt: new Date().toISOString(), contentDigest, callId: input.callId });
  };
}

/** 过这么久还没拿到，就另发一次；一共最多发几次。加起来要在工具的 30 秒以内。 */
export const LIBRARY_RETRY_MS = 3_000, LIBRARY_TRIES = 7;
/** 请求没发成功（比如断线）时，隔这么久再发。 */
const RECONNECT_MS = 1_000;
/** 不用再试的错，比如服务器明确说没有这个文件。 */
class Final extends Error {}

/**
 * 同一个文件，卡住了就再要一次，谁先到用谁。
 * 从用户的网络到静态网站，连接有时会一动不动，干等到工具超时也不会好，重新要一次多半马上就有。
 * 原来那次不取消：也许只是慢。文件是静态的，多要几次没有副作用。
 */
function hedged<T>(signal: AbortSignal, request: (again: boolean, signal: AbortSignal) => Promise<T>): Promise<T> {
  const rest = new AbortController(), either = AbortSignal.any([signal, rest.signal]);
  let timer: ReturnType<typeof setTimeout> | undefined, tries = 0, running = 0;
  return new Promise<T>((resolve, reject) => {
    signal.addEventListener('abort', () => reject(signal.reason), { once: true, signal: rest.signal });
    const start = () => {
      const again = tries++ > 0; running++;
      if (tries < LIBRARY_TRIES) timer = setTimeout(start, LIBRARY_RETRY_MS);
      request(again, either).then(resolve, (error: unknown) => {
        running--;
        if (either.aborted || error instanceof Final) reject(error);
        else if (!running && tries >= LIBRARY_TRIES) reject(error);
        else if (!running) { clearTimeout(timer); timer = setTimeout(start, RECONNECT_MS); }
      });
    };
    start();
  }).finally(() => { clearTimeout(timer); rest.abort(); });
}

/** 从一个目录读快照：先读 index.json，再按里面登记的文件名读。目录通常是同站的静态文件。 */
export function createHttpWebpageLibrary(baseUrl: string, fetchImpl: (input: string, init: RequestInit) => Promise<Response> = (input, init) => fetch(input, init)): WebpageLibrary {
  const base = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  // 再要的那几次绕开缓存：同一个地址，浏览器会让后一次排在卡住的那次后面。
  const load = (file: string, signal: AbortSignal): Promise<unknown> => hedged(signal, async (again, either) => {
    const response = await fetchImpl(`${base}${file}`, { signal: either, credentials: 'omit', ...(again ? { cache: 'no-store' as const } : {}) });
    if (!response.ok) throw new Final('Webpage library file is unavailable.');
    return response.json();
  });
  let index: Promise<Map<string, string>> | undefined;
  return async (url, signal) => {
    // 索引只读一次。读失败不留缓存，下一次调用会重读。
    const pending = index ??= load('index.json', signal).then(value => new Map(WebpageLibraryIndexSchema.parse(value).pages.map(page => [snapshotKey(page.url), page.file])));
    let files: Map<string, string>;
    try { files = await pending; } catch (error) { if (index === pending) index = undefined; throw error; }
    const file = files.get(url);
    return file === undefined ? undefined : load(file, signal);
  };
}
