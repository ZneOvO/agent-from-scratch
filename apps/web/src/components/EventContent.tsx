import { JsonInspector, RawText } from './ReadContent';
import { useState } from 'react';
import { ContentRefSchema, RunEventSchema } from '@agent-learning/contracts';
import type { ApiClient, ContentRef, DisplayEvent, JsonValue } from '@agent-learning/contracts';
import { ApiFailure } from '../api/client';

function references(event: DisplayEvent): { label: string; ref: ContentRef }[] {
  if (event.payload && typeof event.payload === 'object' && !Array.isArray(event.payload)) {
    const wrapped = ContentRefSchema.safeParse(event.payload['contentRef']);
    if (wrapped.success) return [{ label: '完整事件内容', ref: wrapped.data }];
  }
  const parsed = RunEventSchema.safeParse(event);
  if (parsed.success && parsed.data.type === 'call.recorded') return [{ label: '实际请求', ref: parsed.data.payload.requestRef }, ...(parsed.data.payload.resultRef ? [{ label: '实际结果', ref: parsed.data.payload.resultRef }] : [])];
  if (parsed.success && parsed.data.type === 'content.available') return [{ label: '查看内容', ref: parsed.data.payload }];
  return [];
}
function ContentButton({ runId, reference, api }: { runId: string; reference: { label: string; ref: ContentRef }; api: ApiClient }) {
  const [content, setContent] = useState<JsonValue>(); const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const read = async () => {
    setLoading(true);
    try {
      const response = await api.getContent(runId, reference.ref.contentId);
      if (response.contentRef.digest !== reference.ref.digest || response.contentRef.byteLength !== reference.ref.byteLength || response.contentRef.mediaType !== reference.ref.mediaType) throw new ApiFailure('PROTOCOL_ERROR', '内容与事件固定引用不一致。');
      setContent(response.content); setMessage('已读取保存的实际内容；没有重新执行模型或工具。');
    } catch (error) { setMessage(error instanceof ApiFailure ? error.message : '内容读取失败。此运行的内容可能已过期。'); }
    finally { setLoading(false); }
  };
  return <div className="event-content"><button disabled={loading} onClick={() => { void read(); }}>{reference.label}</button>{message && <p role="status">{message}</p>}{content !== undefined && (typeof content === 'string' ? <RawText text={content} label="原始结果文本" /> : <JsonInspector value={content} />)}</div>;
}
export function EventContent({ event, api }: { event: DisplayEvent; api: ApiClient }) { return references(event).map(reference => <ContentButton key={reference.ref.contentId} runId={event.runId} reference={reference} api={api} />); }
