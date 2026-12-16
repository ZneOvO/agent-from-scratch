// 交付检查共用：从会话存档里认出真的读成功了哪些网页。
import { ArchivedCallSchema, BindingSpecSchema, ToolInvocationSchema, ToolResultSchema, WebpageResultSchema } from '@agent-learning/contracts';
import type { SessionMessageGroup } from '@agent-learning/contracts';
import { normalizeTaskUrl } from '../../levels/src/call-tools';
import { contentBytesDigest } from './delivery-check';
import type { WorkInspection } from './delivery-check';

/** 这几段对话里，真的读成功了哪些网页。只认核对过的记录。 */
export function pagesRead(inspection: WorkInspection, groups: readonly SessionMessageGroup[]): string[] {
  return pageReads(inspection, groups).map(page => page.url);
}
/** 和 pagesRead 一样，另外带上读到的正文。 */
export function pageReads({ work, origin, verifiedGroup }: WorkInspection, groups: readonly SessionMessageGroup[]): { url: string; textContent: string }[] {
  return groups.filter(group => group.kind === 'toolBatch' && verifiedGroup(group)).flatMap(group => group.sourceCallIds.flatMap(callId => {
    const data = ArchivedCallSchema.safeParse(work.evidence.find(item => item.envelope.payload.kind === 'call' && item.envelope.payload.callId === callId)?.content);
    if (!data.success) return [];
    const tool = ToolResultSchema.safeParse(data.data.response), raw = data.data.request;
    const binding = BindingSpecSchema.safeParse(raw && typeof raw === 'object' ? Reflect.get(raw, 'binding') : undefined), invocation = ToolInvocationSchema.safeParse(raw && typeof raw === 'object' ? Reflect.get(raw, 'request') : undefined);
    if (!binding.success || binding.data.kind !== 'tool' || binding.data.tool !== 'read_webpage' || binding.data.version !== '1.0.0' || !invocation.success || invocation.data.bindingId !== binding.data.bindingId || !tool.success || tool.data.status !== 'success' || data.data.record.status !== 'completed' || data.data.record.origin !== origin || tool.data.callId !== callId) return [];
    const page = WebpageResultSchema.safeParse(tool.data.value);
    let argumentsValue: unknown; try { argumentsValue = JSON.parse(invocation.data.request.function.arguments); } catch { return []; }
    const requestedUrl = argumentsValue && typeof argumentsValue === 'object' ? Reflect.get(argumentsValue, 'url') : undefined;
    if (!page.success || typeof requestedUrl !== 'string' || normalizeTaskUrl(page.data.requestedUrl) !== normalizeTaskUrl(requestedUrl) || !page.data.title.trim() || !page.data.textContent.trim() || page.data.callId !== callId || contentBytesDigest({ title: page.data.title, textContent: page.data.textContent, blocks: page.data.blocks }) !== page.data.contentDigest || !group.messages.some(message => message.role === 'tool' && message.tool_call_id === tool.data.tool_call_id)) return [];
    const url = normalizeTaskUrl(requestedUrl);
    return url ? [{ url, textContent: page.data.textContent }] : [];
  }));
}
