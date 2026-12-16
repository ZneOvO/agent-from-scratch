// 生成课程网页库：联网读取每个网页，提取正文，整理成快照。
// 这里只算出内容，不写文件。写文件由 ./library-write.ts 做。
import { WebpageLibraryIndexSchema, WebpageSnapshotSchema, snapshotKey, type WebpageLibraryIndex, type WebpageSnapshot } from '../src/webpage-library';
import type { PublicTransport } from '../src/transport';
import { createLiveWebpageSource } from './webpage';

const MAX_BYTES = 2 * 1024 * 1024;
/** 一批快照的生成结果：登记表和各个文件。 */
export interface BuiltWebpageLibrary { index: WebpageLibraryIndex; files: Map<string, WebpageSnapshot> }

/** `https://docs.python.org/3/tutorial/introduction.html` → `tutorial-introduction.json`。 */
export function snapshotFileName(url: string): string {
  const segments = new URL(url).pathname.split('/').filter(Boolean).filter(segment => !/^\d+(?:\.\d+)*$/.test(segment));
  const name = segments.join('-').replace(/\.x?html?$/i, '').toLowerCase().replace(/[^a-z0-9.-]+/g, '-').replace(/^-+|-+$/g, '');
  return `${name || 'index'}.json`;
}

export async function buildWebpageLibrary(urls: readonly string[], transport: PublicTransport, options: { timeoutMs?: number } = {}): Promise<BuiltWebpageLibrary> {
  const read = createLiveWebpageSource(transport), files = new Map<string, WebpageSnapshot>(), pages: WebpageLibraryIndex['pages'] = [];
  for (const raw of urls) {
    const url = snapshotKey(raw), file = snapshotFileName(url);
    if (files.has(file)) throw new Error(`两个网址得到了同一个快照文件名：${file}`);
    const page = await read({ url, signal: AbortSignal.timeout(options.timeoutMs ?? 30_000), callId: 'webpage-library-build', maxDownloadBytes: MAX_BYTES, maxDecodedBytes: MAX_BYTES, maxRedirects: 5, onSent() {} });
    files.set(file, WebpageSnapshotSchema.parse({ snapshotVersion: 1, source: 'live', url, finalUrl: page.finalUrl, redirectChain: page.redirectChain, title: page.title, textContent: page.textContent, blocks: page.blocks, contentDigest: page.contentDigest, capturedAt: page.fetchedAt }));
    pages.push({ url, file });
  }
  return { index: WebpageLibraryIndexSchema.parse({ snapshotVersion: 1, pages }), files };
}
