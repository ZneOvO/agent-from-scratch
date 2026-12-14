import { MarkdownText, ModelReply } from '../../components/ModelReply';
import { BoundedContent, JsonInspector, RawText } from '../../components/ReadContent';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { SessionArchive } from '@agent-learning/contracts';
import type { ReactNode } from 'react';
import { SESSION_BRANCH_CODE, SESSION_PUBLIC_QUESTIONS, sessionArtifactView } from '../../../../../packages/levels/src';
import { artifactSourceLabel, artifactVersionLabel, capturedRequestMessages } from './presentation';
import type { actualArtifacts } from './presentation';
import { useShowDevInfo } from '../../ui/dev-info';
export function SessionDialog({ title, children, close }: { title: string; children: ReactNode; close(): void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const previous = document.activeElement as HTMLElement; ref.current?.showModal(); return () => { ref.current?.close(); previous?.focus(); }; }, []);
  return <dialog ref={ref} className="session-dialog ui-dialog" aria-label={title} onCancel={close}><header><h2>{title}</h2><button onClick={close}>关闭</button></header><div className="session-dialog-body">{children}</div></dialog>;
}
/** Only the fixed public Python questions have an implicit code contract. Raw data stays unchanged. */
function ArtifactPrompt({ id, prompt }: { id: string; prompt: string }) {
  const normalized = prompt.replace(/\r\n?/g, '\n');
  const known = SESSION_PUBLIC_QUESTIONS.conditionals.find(question => question.id === id && question.prompt === normalized);
  if (!known) return <MarkdownText text={prompt} />;
  return <div className="model-markdown"><MarkdownText text={normalized.slice(0, -(SESSION_BRANCH_CODE.length + 1))} /><pre tabIndex={0}><code className="language-python">{SESSION_BRANCH_CODE}</code></pre></div>;
}
export function SessionArtifact({ value, preferred = false }: { value: ReturnType<typeof actualArtifacts>[number]; preferred?: boolean }) {
  const article = useRef<HTMLElement>(null);
  const dev = useShowDevInfo();
  const print = () => {
    const element = article.current; if (!element) return;
    const answers = element.querySelector<HTMLDetailsElement>('.answers'), wasOpen = answers?.open;
    element.classList.add('print-selected'); if (answers) answers.open = true;
    const restore = () => { element.classList.remove('print-selected'); if (answers) answers.open = !!wasOpen; window.removeEventListener('afterprint', restore); };
    window.addEventListener('afterprint', restore); window.print();
  };
  const view = value.artifact.ok ? sessionArtifactView(value.artifact.value) : null;
  return <article ref={article} className={`session-artifact${preferred ? ' preferred-artifact' : ''}`} data-run-id={value.runId}><h3>{view?.title ?? '这份作品的格式不对'}</h3>{preferred && <strong className="artifact-badge">默认拿去评测的版本</strong>}<p>{artifactVersionLabel(value)}</p>{dev && <details><summary>运行与来源标识</summary><p>{artifactSourceLabel(value)}</p><p>Run {value.runId} · callId {value.callId}</p><p>会话 {value.session?.agentSessionId ?? '未记录'} · 配置 {value.fingerprint} · 来源 {value.origin}</p></details>}<details><summary>模型输出的原文</summary><RawText text={value.raw} label="原始作品 JSON" /></details>{!value.artifact.ok && <div role="alert">{value.artifact.diagnostics.map((d, i) => <p key={i}>{dev && `${d.code} · ${d.path.join('.')}：`}{d.message}</p>)}</div>}{view && <><div className="questions"><h4>题目</h4>{view.questions.map((question, index) => <section key={question.id}><h5>第 {index + 1} 题</h5><ArtifactPrompt id={question.id} prompt={question.prompt} /><ul className="artifact-options">{question.options.map(option => <li key={option.key}><span className="option-key">{option.key}</span><MarkdownText text={option.text} mode="inline" /></li>)}</ul></section>)}</div><details className="answers"><summary>答案与解析</summary>{view.answers.map(answer => <section key={answer.questionId}><h5>第 {view.questions.findIndex(question => question.id === answer.questionId) + 1} 题 · 答案 {answer.optionKey}</h5><MarkdownText text={answer.explanation} /><div>常见错误：<MarkdownText text={answer.commonMistake} /></div>{answer.sourceUrls.map(url => <a key={url} href={url} target="_blank" rel="noreferrer">{url}</a>)}</section>)}</details><button onClick={print}>打印（题目和答案分开）</button></>}</article>;
}

const roleNames: Record<string, string> = { system: '系统提示', user: '用户', assistant: '模型', tool: '工具结果' };
export function CapturedRequest({ content, callId }: { content: SessionArchive['evidence'][number]['content']; callId: string }) {
  const messages = useMemo(() => capturedRequestMessages(content), [content]);
  const dev = useShowDevInfo();
  return <section className="captured-request" aria-label={`实际发送消息 ${callId}`}><p>下面是当时发给模型的消息，按顺序排列。</p>{messages ? <BoundedContent label="按发送顺序阅读实际消息">{messages.map((message, index) => <article key={index} data-role={message.role}><h4>{index + 1} · {roleNames[message.role] ?? message.role}</h4>{message.role === 'assistant' && typeof message.content === 'string' ? <ModelReply text={message.content} identity={`${callId}:${index}`} /> : typeof message.content === 'string' ? <RawText text={message.content} label={`${index + 1} ${roleNames[message.role] ?? message.role} 原文`} /> : <p>（没有文字）</p>}{message.role === 'assistant' && message.tool_calls && <details><summary>模型的工具请求</summary>{message.tool_calls.map((call, i) => <p key={i} className="detail-tool-request">请求工具 {call.function.name}：{call.function.arguments}</p>)}{dev && <JsonInspector value={message.tool_calls} />}</details>}{dev && message.role === 'tool' && <small>对应工具调用 {message.tool_call_id}</small>}</article>)}</BoundedContent> : <p role="alert">这条旧记录里没有能读的消息。</p>}{dev && <LazyDetails title="配置、编译槽位、来源与完整请求协议">{() => <JsonInspector value={content} label="实际请求协议" />}</LazyDetails>}</section>;
}

/** Large authenticated records are rendered only on explicit inspection. */
export function LazyDetails({ title, className, children }: { title: string; className?: string; children(): ReactNode }) { const [open, setOpen] = useState(false); return <details className={className} onToggle={event => setOpen(event.currentTarget.open)}><summary>{title}</summary>{open && children()}</details>; }
