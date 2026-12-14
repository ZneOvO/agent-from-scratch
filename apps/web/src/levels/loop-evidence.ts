import { ContentRefSchema, MessageSchema, ModelRequestSchema, ModelResponseSchema, ToolInvocationSchema, ToolResultSchema, WebpageResultSchema } from '@agent-learning/contracts';
import type { ApiClient, CallRecord, ContentRef, DisplayEvent, JsonValue, Message, ModelRequest, ModelResponse, RunReport, ToolInvocation, ToolResult, WebpageResult } from '@agent-learning/contracts';
export interface LoopEvidence {
  runId: string;
  calls: { record: CallRecord; request: ModelRequest | ToolInvocation; response?: ModelResponse; result?: ToolResult }[];
  groups: { nodeId: string; activationId: string; messages: Message[] }[];
  pages: WebpageResult[];
}
const object = (v: JsonValue): Record<string, JsonValue> => v && typeof v === 'object' && !Array.isArray(v) ? v : {};
export async function readLoopContent(api: ApiClient, runId: string, ref: ContentRef): Promise<JsonValue> {
  const response = await api.getContent(runId, ref.contentId);
  if (response.runId !== runId || response.contentRef.contentId !== ref.contentId || response.contentRef.digest !== ref.digest || response.contentRef.byteLength !== ref.byteLength || response.contentRef.mediaType !== ref.mediaType || ref.mediaType !== 'application/json') throw new Error('CONTENT_IDENTITY：内容不属于本次固定引用');
  const bytes = new TextEncoder().encode(JSON.stringify(response.content));
  const digest = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map(n => n.toString(16).padStart(2, '0')).join('');
  if (bytes.length !== ref.byteLength || digest !== ref.digest) throw new Error('CONTENT_DIGEST：内容正文与摘要不一致');
  return response.content;
}
export async function readLoopEvidence(api: ApiClient, report: RunReport, events: DisplayEvent[]): Promise<LoopEvidence> {
  const evidence: LoopEvidence = { runId: report.runId, calls: [], groups: [], pages: [] };
  for (const record of report.calls) {
    if (record.runId !== report.runId) throw new Error('CALL_IDENTITY');
    const raw = object(await readLoopContent(api, report.runId, record.requestRef));
    const request = record.kind === 'model' ? ModelRequestSchema.parse(raw.request) : ToolInvocationSchema.parse(raw.request);
    if (request.bindingId !== record.bindingId) throw new Error('BINDING_IDENTITY');
    const call: LoopEvidence['calls'][number] = { record, request };
    if (record.resultRef) {
      const content = await readLoopContent(api, report.runId, record.resultRef);
      if (record.kind === 'model') {
        call.response = ModelResponseSchema.parse(content);
        if (call.response.callId !== record.callId) throw new Error('MODEL_CALL_IDENTITY');
      } else {
        call.result = ToolResultSchema.parse(content);
        const invocation = ToolInvocationSchema.parse(request);
        if (call.result.callId !== record.callId || call.result.tool_call_id !== invocation.request.id) throw new Error('TOOL_CALL_IDENTITY');
        if (call.result.status === 'success') {
          const page = WebpageResultSchema.parse(call.result.value);
          if (page.callId !== record.callId) throw new Error('PAGE_CALL_IDENTITY');
          evidence.pages.push(page);
        }
      }
    }
    evidence.calls.push(call);
  }
  for (const event of events.filter(e => e.type === 'node.completed' && e.nodeId === 'append')) {
    if (event.runId !== report.runId) throw new Error('EVENT_IDENTITY');
    let payload = object(event.payload);
    const reference = ContentRefSchema.safeParse(payload.contentRef);
    if (reference.success) payload = object(await readLoopContent(api, report.runId, reference.data));
    const messages = MessageSchema.array().parse(object(payload.outputs ?? null).messages);
    evidence.groups.push({ nodeId: event.nodeId!, activationId: event.activationId ?? '', messages });
  }
  return evidence;
}
