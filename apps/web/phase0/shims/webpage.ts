// 阶段 0 技术验证专用：在浏览器构建里顶替 `packages/integrations/src/webpage.ts`。
// 不联网抓取，不用 jsdom。从课程网页库的快照读正文，再填上 requestedUrl、callId、fetchedAt。
import { createHash } from 'node:crypto';
import { z } from 'zod';
import { JsonValueSchema, ToolBindingSchema, ToolInvocationSchema, WebpageBlockSchema, WebpageResultSchema, type JsonValue, type ToolAdapter, type ToolDeclaration, type ToolResult } from '@agent-learning/contracts';
import type { TransportCredentials } from '../../../../packages/integrations/src/credential-access';
import type { EvidenceWriter } from '../../../../packages/integrations/src/evidence';
import type { PublicTransport } from '../../../../packages/integrations/src/network';
import { createCall, timedSignal } from '../../../../packages/integrations/src/call';
import { fault, safeFailure } from '../../../../packages/integrations/src/errors';
import { jsonData } from '../../../../packages/integrations/src/redaction';
import { matchesSchema } from '../../../../packages/integrations/src/schema';

export const READ_WEBPAGE_VERSION = '1.0.0';
export const READ_WEBPAGE_DECLARATION: ToolDeclaration = Object.freeze<ToolDeclaration>({ type: 'function', function: { name: 'read_webpage', description: '读取公开静态网页的标题、正文与来源信息。', parameters: { type: 'object', properties: { url: { type: 'string', description: '要读取的公开网页 URL。' } }, required: ['url'], additionalProperties: false } } });
const ArgumentsSchema = z.strictObject({ url: z.url() });

/** 快照文件的格式。阶段 0 先这样定，阶段 1 写正式的生成脚本时再确认。 */
export const WebpageSnapshotSchema = z.strictObject({
  snapshotVersion: z.literal(1),
  /** placeholder 表示正文是手写的占位内容，不是真实网页。 */
  source: z.enum(['live', 'placeholder']),
  url: z.url(), finalUrl: z.url(), redirectChain: z.array(z.url()).max(5),
  title: z.string().min(1), textContent: z.string().min(1), blocks: z.array(WebpageBlockSchema),
  contentDigest: z.string().min(1), capturedAt: z.string().min(1)
});
export type WebpageSnapshot = z.infer<typeof WebpageSnapshotSchema>;
export type WebpageLibrary = (url: string, signal: AbortSignal) => Promise<unknown>;

// 阶段 0 用模块级变量接入网页库。正式的接入方式（例如从 createHost 传入）留到阶段 1 定。
let library: WebpageLibrary = async () => undefined;
export function configureWebpageLibrary(next: WebpageLibrary): void { library = next; }

export function snapshotKey(raw: string): string { const url = new URL(raw); url.hash = ''; return url.href; }
const digest = (page: { title: string; textContent: string; blocks: unknown }) => createHash('sha256').update(JSON.stringify({ title: page.title, textContent: page.textContent, blocks: page.blocks })).digest('hex');

export function createWebpageAdapter(dependencies: { origin: 'real' | 'test'; transport: PublicTransport; credentials: Pick<TransportCredentials, 'redactor'>; writer: EvidenceWriter }): ToolAdapter {
  return { origin: dependencies.origin, async invokeTool(binding, request, context) {
    const redactor = dependencies.credentials.redactor(context.sessionId);
    const call = createCall(context, binding.bindingId, 'tool', dependencies.origin, { binding, request }, dependencies.writer, redactor);
    const timing = timedSignal(context.signal, context.limits.toolTimeoutMs, undefined, context.contextMeasurement === 'wireMessages');
    try {
      if (!ToolBindingSchema.safeParse(binding).success || !ToolInvocationSchema.safeParse(request).success || binding.bindingId !== request.bindingId) throw fault('TOOL_BINDING_INVALID', 'solution', '工具请求与固定绑定不一致。', ['binding']);
      if (binding.tool !== 'read_webpage' || binding.version !== READ_WEBPAGE_VERSION || request.request.function.name !== binding.tool) throw fault('TOOL_UNSUPPORTED', 'unsupported_capability', '工具名称或版本未注册。', ['request', 'function', 'name']);
      let args: JsonValue;
      try { args = JsonValueSchema.parse(JSON.parse(request.request.function.arguments)); } catch { throw fault('TOOL_ARGUMENTS_JSON', 'solution', '工具参数不是完整有效的 JSON。', ['request', 'function', 'arguments']); }
      if (!matchesSchema(args, binding.schema)) throw fault('TOOL_DECLARATION_ARGUMENTS', 'solution', '工具参数不符合本次提供的工具声明。', ['request', 'function', 'arguments']);
      const validated = ArgumentsSchema.safeParse(args);
      if (!validated.success) throw fault('TOOL_ARGUMENTS_INVALID', 'solution', 'read_webpage 需要且只接受 url 字符串参数。', ['request', 'function', 'arguments', 'url']);
      const requestedUrl = snapshotKey(validated.data.url);
      call.sent();
      const loaded = WebpageSnapshotSchema.safeParse(await library(requestedUrl, timing.signal));
      timing.signal.throwIfAborted();
      // 没有快照：沿用现有的"可恢复"错误码，运行不会因此中断。正式错误码留到阶段 1 定。
      if (!loaded.success || snapshotKey(loaded.data.url) !== requestedUrl) throw fault('WEBPAGE_HTTP_ERROR', 'environment', '课程网页库里没有这个网址的快照。');
      const snapshot = loaded.data;
      if (digest(snapshot) !== snapshot.contentDigest) throw fault('WEBPAGE_PARSE_FAILED', 'environment', '网页快照的内容摘要对不上，未生成读取结果。');
      const page = WebpageResultSchema.parse({ requestedUrl, finalUrl: snapshot.finalUrl, redirectChain: snapshot.redirectChain, title: snapshot.title, textContent: snapshot.textContent, blocks: snapshot.blocks, fetchedAt: new Date().toISOString(), contentDigest: snapshot.contentDigest, callId: call.callId });
      const clean = WebpageResultSchema.parse(redactor.redact(jsonData(page)));
      clean.contentDigest = digest(clean);
      const result: ToolResult = { status: 'success', tool_call_id: request.request.id, callId: call.callId, value: jsonData(clean) };
      call.finish(result, 'success'); return result;
    } catch (error) {
      const failure = safeFailure(error, timing.signal, redactor);
      const result: ToolResult = { status: 'error', tool_call_id: request.request.id, callId: call.callId, error: { ...failure, callId: call.callId } };
      call.finish(result, null, failure); return result;
    } finally { timing.close(); }
  } };
}
