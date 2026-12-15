// 只能在 Node 里跑的网页读取：联网抓取，再用 jsdom + Readability 提取正文。
// 两处在用：生成课程网页库快照的构建脚本；测试用的宿主（../testing）。页面自己只读快照，不用这里的代码。
import { createRequire } from 'node:module';
import type { JSDOM } from 'jsdom';
import { Readability } from '@mozilla/readability';
import { WebpageResultSchema, type WebpageResult } from '@agent-learning/contracts';
import { extractWebpageBlocks } from '../src/blocks';
import { fault, IntegrationFault } from '../src/errors';
import { header, readBytes, type PublicResponse, type PublicTransport } from '../src/transport';
import { webpageDigest, type WebpageSource } from '../src/webpage';

// jsdom takes over a second to load (several seconds from a cold disk), so it is loaded on
// the first webpage read instead of delaying every service start.
let jsdom: typeof import('jsdom') | undefined;
const loadJsdom = (): typeof import('jsdom') => jsdom ??= createRequire(import.meta.url)('jsdom') as typeof import('jsdom');

export function extractWebpage(bytes: Uint8Array, contentType: string, source: { requestedUrl: string; finalUrl: string; redirectChain: string[]; callId: string }): WebpageResult {
  // No runScripts, resource loader, browser or executable HTML is configured.
  const { JSDOM, VirtualConsole } = loadJsdom();
  let dom: JSDOM | undefined;
  let parsed: JSDOM | undefined;
  try {
    dom = new JSDOM(Buffer.from(bytes), { url: source.finalUrl, contentType, virtualConsole: new VirtualConsole() });
    const document = dom.window.document;
    const hadScripts = document.querySelector('script') !== null;
    document.querySelectorAll('script,style,noscript,iframe,object,embed,form').forEach(element => element.remove());
    const article = new Readability(document, { keepClasses: true }).parse();
    if (!article?.textContent?.trim()) throw fault(hadScripts ? 'WEBPAGE_JS_REQUIRED' : 'WEBPAGE_EMPTY', 'environment', hadScripts ? '页面未提供可读取的静态正文，可能需要 JavaScript 渲染。' : '页面没有可提取的正文。');
    parsed = new JSDOM(article.content ?? '', { virtualConsole: new VirtualConsole() });
    const blocks = extractWebpageBlocks(parsed.window.document.body);
    const textContent = blocks.map(block => block.kind === 'list' ? block.items.join('\n') : block.text).join('\n\n').trim();
    if (!textContent) throw fault('WEBPAGE_EMPTY', 'environment', '页面没有可提取的正文。');
    if (hadScripts && textContent.length < 200 && /(?:enable|requires?|开启|启用).{0,30}javascript|javascript.{0,30}(?:required|disabled|开启|启用)/i.test(textContent)) throw fault('WEBPAGE_JS_REQUIRED', 'environment', '页面要求 JavaScript 渲染，当前工具只能读取静态正文。');
    const title = article.title?.trim() ?? '';
    if (!title) throw fault('WEBPAGE_TITLE_MISSING', 'environment', '页面没有可提取的标题。');
    return WebpageResultSchema.parse({ ...source, title, textContent, blocks, fetchedAt: new Date().toISOString(), contentDigest: webpageDigest({ title, textContent, blocks }) });
  } catch (error) { if (error instanceof IntegrationFault) throw error; throw fault('WEBPAGE_PARSE_FAILED', 'environment', '网页正文无法解析，未生成读取结果。'); }
  finally { parsed?.window.close(); dom?.window.close(); }
}

/** 联网读一个网页：GET、检查状态码和内容类型、提取正文。 */
export function createLiveWebpageSource(transport: PublicTransport): WebpageSource {
  return async input => {
    let response: PublicResponse | undefined;
    try {
      response = await transport.open({ url: input.url, method: 'GET', headers: { accept: 'text/html, application/xhtml+xml' }, signal: input.signal,
        maxDownloadBytes: input.maxDownloadBytes, maxDecodedBytes: input.maxDecodedBytes, maxRedirects: input.maxRedirects, onSent: input.onSent });
      if (response.status < 200 || response.status >= 300) throw new IntegrationFault({ ...fault('WEBPAGE_HTTP_ERROR', 'environment', '目标网页返回 HTTP 错误，没有读取成功。').diagnostic, providerStatus: response.status });
      const contentType = header(response.headers, 'content-type') ?? '';
      if (!/^(?:text\/html|application\/xhtml\+xml)(?:;|$)/i.test(contentType)) throw fault('WEBPAGE_NOT_HTML', 'environment', '目标返回的内容不是 HTML 网页。');
      const bytes = await readBytes(response.body);
      input.signal.throwIfAborted();
      return extractWebpage(bytes, contentType, { requestedUrl: response.requestedUrl, finalUrl: response.finalUrl, redirectChain: response.redirectChain, callId: input.callId });
    } finally { await response?.close().catch(() => {}); }
  };
}
