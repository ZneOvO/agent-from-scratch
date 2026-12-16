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

/** 从一个目录读快照：先读 index.json，再按里面登记的文件名读。目录通常是同站的静态文件。 */
export function createHttpWebpageLibrary(baseUrl: string, fetchImpl: (input: string, init: RequestInit) => Promise<Response> = (input, init) => fetch(input, init)): WebpageLibrary {
  const base = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  const load = async (file: string, signal: AbortSignal): Promise<unknown> => {
    const response = await fetchImpl(`${base}${file}`, { signal, credentials: 'omit' });
    if (!response.ok) throw new Error('Webpage library file is unavailable.');
    return response.json();
  };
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
