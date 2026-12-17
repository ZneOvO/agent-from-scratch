import { reasoningText } from '@agent-learning/contracts';
import { ModelReply } from '../../components/ModelReply';
import { Reasoning } from '../../components/Reasoning';
import { BoundedContent, JsonInspector, RawText } from '../../components/ReadContent';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { SessionArchive } from '@agent-learning/contracts';
import type { ReactNode } from 'react';
import { capturedRequestMessages } from './presentation';
import { useShowDevInfo } from '../../ui/dev-info';
import { useExit } from '../../ui/motion';
export function SessionDialog({ title, children, close }: { title: string; children: ReactNode; close(): void }) {
  const ref = useRef<HTMLDialogElement>(null), leaving = useExit(ref);
  useEffect(() => { const previous = document.activeElement as HTMLElement; ref.current?.showModal(); return () => { ref.current?.close(); previous?.focus(); }; }, []);
  return <dialog ref={leaving} className="session-dialog ui-dialog" aria-label={title} onCancel={close}><header><h2>{title}</h2><button onClick={close}>关闭</button></header><div className="session-dialog-body">{children}</div></dialog>;
}
const roleNames: Record<string, string> = { system: '系统提示', user: '用户', assistant: '模型', tool: '工具结果' };
export function CapturedRequest({ content, callId }: { content: SessionArchive['evidence'][number]['content']; callId: string }) {
  const messages = useMemo(() => capturedRequestMessages(content), [content]);
  const dev = useShowDevInfo();
  return <section className="captured-request" aria-label={`实际发送消息 ${callId}`}><p>下面是当时发给模型的消息，按顺序排列。</p>{messages ? <BoundedContent label="按发送顺序阅读实际消息">{messages.map((message, index) => <article key={index} data-role={message.role}><h4>{index + 1} · {roleNames[message.role] ?? message.role}</h4>{message.role === 'assistant' && typeof message.content !== 'string' && <Reasoning text={reasoningText(message)} />}{message.role === 'assistant' && typeof message.content === 'string' ? <ModelReply text={message.content} reasoning={reasoningText(message)} identity={`${callId}:${index}`} /> : typeof message.content === 'string' ? <RawText text={message.content} label={`${index + 1} ${roleNames[message.role] ?? message.role} 原文`} /> : <p>（没有文字）</p>}{message.role === 'assistant' && message.tool_calls && <details><summary>模型的工具请求</summary>{message.tool_calls.map((call, i) => <p key={i} className="detail-tool-request">请求工具 {call.function.name}：{call.function.arguments}</p>)}{dev && <JsonInspector value={message.tool_calls} />}</details>}{dev && message.role === 'tool' && <small>对应工具调用 {message.tool_call_id}</small>}</article>)}</BoundedContent> : <p role="alert">这条旧记录里没有能读的消息。</p>}{dev && <LazyDetails title="配置、编译槽位、来源与完整请求协议">{() => <JsonInspector value={content} label="实际请求协议" />}</LazyDetails>}</section>;
}

/** Large authenticated records are rendered only on explicit inspection. */
export function LazyDetails({ title, className, children }: { title: string; className?: string; children(): ReactNode }) { const [open, setOpen] = useState(false); return <details className={className} onToggle={event => setOpen(event.currentTarget.open)}><summary>{title}</summary>{open && children()}</details>; }
