import { extractWebpageBlocks } from './blocks';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import type { JSDOM } from 'jsdom';
import { Readability } from '@mozilla/readability';
import { z } from 'zod';
import { JsonValueSchema, ToolBindingSchema, ToolInvocationSchema, WebpageResultSchema, type JsonValue, type ToolAdapter, type ToolDeclaration, type ToolResult, type WebpageResult } from '@agent-learning/contracts';
import type { TransportCredentials } from './credential-access';
import type { EvidenceWriter } from './evidence';
import type { PublicResponse, PublicTransport } from './network';
import { header, readBytes } from './network';
import { createCall, timedSignal } from './call';
import { fault, IntegrationFault, safeFailure } from './errors';
import { jsonData } from './redaction';
import { matchesSchema } from './schema';

export const READ_WEBPAGE_VERSION = '1.0.0';
export const READ_WEBPAGE_DECLARATION: ToolDeclaration = Object.freeze<ToolDeclaration>({ type: 'function', function: { name: 'read_webpage', description: '读取公开静态网页的标题、正文与来源信息。', parameters: { type: 'object', properties: { url: { type: 'string', description: '要读取的公开网页 URL。' } }, required: ['url'], additionalProperties: false } } });
const ArgumentsSchema = z.strictObject({ url: z.url() });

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
    return WebpageResultSchema.parse({ ...source, title, textContent, blocks, fetchedAt: new Date().toISOString(), contentDigest: createHash('sha256').update(JSON.stringify({ title, textContent, blocks })).digest('hex') });
  } catch (error) { if (error instanceof IntegrationFault) throw error; throw fault('WEBPAGE_PARSE_FAILED', 'environment', '网页正文无法解析，未生成读取结果。'); }
  finally { parsed?.window.close(); dom?.window.close(); }
}

export function createWebpageAdapter(dependencies: { origin: 'real' | 'test'; transport: PublicTransport; credentials: Pick<TransportCredentials, 'redactor'>; writer: EvidenceWriter }): ToolAdapter {
  return { origin: dependencies.origin, async invokeTool(binding, request, context) {
    const redactor = dependencies.credentials.redactor(context.sessionId);
    const call = createCall(context, binding.bindingId, 'tool', dependencies.origin, { binding, request }, dependencies.writer, redactor);
    const timing = timedSignal(context.signal, context.limits.toolTimeoutMs, undefined, context.contextMeasurement === 'wireMessages');
    let response: PublicResponse | undefined;
    try {
      if (!ToolBindingSchema.safeParse(binding).success || !ToolInvocationSchema.safeParse(request).success || binding.bindingId !== request.bindingId) throw fault('TOOL_BINDING_INVALID', 'solution', '工具请求与固定绑定不一致。', ['binding']);
      if (binding.tool !== 'read_webpage' || binding.version !== READ_WEBPAGE_VERSION || request.request.function.name !== binding.tool) throw fault('TOOL_UNSUPPORTED', 'unsupported_capability', '工具名称或版本未注册。', ['request', 'function', 'name']);
      let args: JsonValue;
      try { args = JsonValueSchema.parse(JSON.parse(request.request.function.arguments)); } catch { throw fault('TOOL_ARGUMENTS_JSON', 'solution', '工具参数不是完整有效的 JSON。', ['request', 'function', 'arguments']); }
      if (!matchesSchema(args, binding.schema)) throw fault('TOOL_DECLARATION_ARGUMENTS', 'solution', '工具参数不符合本次提供的工具声明。', ['request', 'function', 'arguments']);
      const validated = ArgumentsSchema.safeParse(args);
      if (!validated.success) throw fault('TOOL_ARGUMENTS_INVALID', 'solution', 'read_webpage 需要且只接受 url 字符串参数。', ['request', 'function', 'arguments', 'url']);
      response = await dependencies.transport.open({ url: validated.data.url, method: 'GET', headers: { accept: 'text/html, application/xhtml+xml' }, signal: timing.signal,
        maxDownloadBytes: Math.min(context.limits.maxDownloadBytes, 2 * 1024 * 1024), maxDecodedBytes: Math.min(context.limits.maxDecodedBytes, 2 * 1024 * 1024), maxRedirects: Math.min(context.limits.maxRedirects, 5), onSent: call.sent });
      if (response.status < 200 || response.status >= 300) throw new IntegrationFault({ ...fault('WEBPAGE_HTTP_ERROR', 'environment', '目标网页返回 HTTP 错误，没有读取成功。').diagnostic, providerStatus: response.status });
      const contentType = header(response.headers, 'content-type') ?? '';
      if (!/^(?:text\/html|application\/xhtml\+xml)(?:;|$)/i.test(contentType)) throw fault('WEBPAGE_NOT_HTML', 'environment', '目标返回的内容不是 HTML 网页。');
      const bytes = await readBytes(response.body);
      timing.signal.throwIfAborted();
      const page = extractWebpage(bytes, contentType, { requestedUrl: response.requestedUrl, finalUrl: response.finalUrl, redirectChain: response.redirectChain, callId: call.callId });
      timing.signal.throwIfAborted();
      const clean = WebpageResultSchema.parse(redactor.redact(jsonData(page)));
      clean.contentDigest = createHash('sha256').update(JSON.stringify({ title: clean.title, textContent: clean.textContent, blocks: clean.blocks })).digest('hex');
      const result: ToolResult = { status: 'success', tool_call_id: request.request.id, callId: call.callId, value: jsonData(clean) };
      call.finish(result, 'success'); return result;
    } catch (error) {
      const failure = safeFailure(error, timing.signal, redactor);
      const result: ToolResult = { status: 'error', tool_call_id: request.request.id, callId: call.callId, error: { ...failure, callId: call.callId } };
      call.finish(result, null, failure); return result;
    } finally { timing.close(); await response?.close().catch(() => {}); }
  } };
}
