// read_webpage 工具的适配器。检查参数、记录证据、脱敏、算内容摘要都在这里；网页正文从哪来由 WebpageSource 决定：
// 浏览器里读课程网页库的快照（./webpage-library.ts），Node 里联网抓取再提取（../node/webpage.ts）。
import { z } from 'zod';
import { JsonValueSchema, sha256Hex, ToolBindingSchema, ToolInvocationSchema, WebpageResultSchema, type JsonValue, type ToolAdapter, type ToolDeclaration, type ToolResult, type WebpageResult } from '@agent-learning/contracts';
import type { TransportCredentials } from './credential-access';
import type { EvidenceWriter } from './evidence';
import { createCall, timedSignal } from './call';
import { fault, safeFailure } from './errors';
import { jsonData } from './redaction';
import { matchesSchema } from './schema';

export const READ_WEBPAGE_VERSION = '1.0.0';
export const READ_WEBPAGE_DECLARATION: ToolDeclaration = Object.freeze<ToolDeclaration>({ type: 'function', function: { name: 'read_webpage', description: '读取公开静态网页的标题、正文与来源信息。', parameters: { type: 'object', properties: { url: { type: 'string', description: '要读取的公开网页 URL。' } }, required: ['url'], additionalProperties: false } } });
const ArgumentsSchema = z.strictObject({ url: z.url() });

export interface WebpageRead { url: string; signal: AbortSignal; callId: string; maxDownloadBytes: number; maxDecodedBytes: number; maxRedirects: number; onSent(): void }
/** 读不到时抛 IntegrationFault。返回值里的 contentDigest 会在脱敏后由适配器重算。 */
export type WebpageSource = (input: WebpageRead) => Promise<WebpageResult>;

/** 判分时用同样的算法复核，所以参与摘要的内容和顺序不能改。 */
export function webpageDigest(page: Pick<WebpageResult, 'title' | 'textContent' | 'blocks'>): string {
  return sha256Hex(JSON.stringify({ title: page.title, textContent: page.textContent, blocks: page.blocks }));
}

export function createWebpageAdapter(dependencies: { origin: 'real' | 'test'; webpages: WebpageSource; credentials: Pick<TransportCredentials, 'redactor'>; writer: EvidenceWriter }): ToolAdapter {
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
      const page = await dependencies.webpages({ url: validated.data.url, signal: timing.signal, callId: call.callId,
        maxDownloadBytes: Math.min(context.limits.maxDownloadBytes, 2 * 1024 * 1024), maxDecodedBytes: Math.min(context.limits.maxDecodedBytes, 2 * 1024 * 1024), maxRedirects: Math.min(context.limits.maxRedirects, 5), onSent: call.sent });
      timing.signal.throwIfAborted();
      const clean = WebpageResultSchema.parse(redactor.redact(jsonData(page)));
      clean.contentDigest = webpageDigest(clean);
      const result: ToolResult = { status: 'success', tool_call_id: request.request.id, callId: call.callId, value: jsonData(clean) };
      call.finish(result, 'success'); return result;
    } catch (error) {
      const failure = safeFailure(error, timing.signal, redactor);
      const result: ToolResult = { status: 'error', tool_call_id: request.request.id, callId: call.callId, error: { ...failure, callId: call.callId } };
      call.finish(result, null, failure); return result;
    } finally { timing.close(); }
  } };
}
