import { memo, useState } from 'react';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import type { DisplayEvent } from '@agent-learning/contracts';
import { describeEvent } from '../workspace/observer';
import { BoundedContent, RawText } from './ReadContent';
import { Reasoning } from './Reasoning';

export function safeReadingUrl(url: string): string | undefined {
  try { const parsed = new URL(url); return ['https:', 'http:'].includes(parsed.protocol) && !parsed.username && !parsed.password ? parsed.href : undefined; } catch { return undefined; }
}
const inlineElements = ['a', 'strong', 'em', 'del', 'code', 'br'];
const plugins = [remarkGfm];
export const MarkdownText = memo(function MarkdownText({ text, mode = 'block' }: { text: string; mode?: 'block' | 'inline' }) {
  const content = <Markdown remarkPlugins={plugins} skipHtml urlTransform={url => safeReadingUrl(url) ?? ''} {...(mode === 'inline' ? { allowedElements: inlineElements, unwrapDisallowed: true } : {})} components={{
    a: ({ href, children }) => href ? <a href={href} target="_blank" rel="noopener noreferrer">{children}</a> : <span>{children}</span>,
    img: ({ src, alt }) => <span className="remote-image">[图片：{alt || '无替代文字'}；未自动加载]{src && <a href={src} target="_blank" rel="noopener noreferrer">明确打开图片</a>}</span>,
    pre: ({ children }) => <pre tabIndex={0}>{children}</pre>,
    table: ({ children }) => <div className="markdown-table" tabIndex={0}><table>{children}</table></div>,
  }}>{text}</Markdown>;
  return mode === 'inline' ? <span className="model-markdown inline-markdown">{content}</span> : <div className="model-markdown">{content}</div>;
});
export function ModelReply({ text, reasoning = '', identity, streaming = false, label = '模型回复' }: { text: string; reasoning?: string; identity?: string; streaming?: boolean; label?: string }) {
  const [raw, setRaw] = useState(false);
  return <div className="model-reply" data-call-identity={identity} data-streaming={streaming}><div className="reader-actions"><small>{label}{streaming ? ' · 正在生成' : ''}</small><button aria-pressed={raw} onClick={() => setRaw(!raw)}>{raw ? '阅读 Markdown' : '查看原文'}</button></div><Reasoning text={reasoning} thinking={streaming && !text} />{raw ? <RawText text={text} label={`${label}原文`} /> : <BoundedContent label={label}><MarkdownText text={text} /></BoundedContent>}</div>;
}
export function modelCallTexts(events: readonly DisplayEvent[]): { identity: string; text: string; reasoning: string }[] {
  const calls = new Map<string, { text: string; reasoning: string }>();
  for (const event of events) {
    // 第十关：帮手的电话（事件带着她的 id）不混进她的回复，会话页另外显示帮手在干什么。
    if (event.type !== 'model.delta' || event.parentAgentId) continue;
    const payload = event.payload && typeof event.payload === 'object' && !Array.isArray(event.payload) ? event.payload : {};
    const identity = `${event.runId}/${event.activationId ?? ''}/${typeof payload.callId === 'string' ? payload.callId : ''}`;
    const before = calls.get(identity) ?? { text: '', reasoning: '' }, described = describeEvent(event);
    calls.set(identity, { text: before.text + described.delta, reasoning: before.reasoning + (described.reasoning ?? '') });
  }
  return [...calls].map(([identity, call]) => ({ identity, ...call }));
}
export function ModelCalls({ events, streaming = false }: { events: readonly DisplayEvent[]; streaming?: boolean }) {
  const calls = modelCallTexts(events);
  return <>{calls.map((call, index) => <ModelReply key={call.identity} identity={call.identity} text={call.text} reasoning={call.reasoning} label={calls.length > 1 ? `模型回复 ${index + 1}` : '模型回复'} streaming={streaming && index === calls.length - 1} />)}{!calls.length && <p>当前轨迹没有可显示的文本回复。</p>}</>;
}
