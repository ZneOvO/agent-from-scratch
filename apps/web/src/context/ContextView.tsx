import { useMemo, useState } from 'react';
import type { ModelRequest, ModelResponse } from '@agent-learning/contracts';
import { HelpTip } from '../ui/HelpTip';
import { MessageList, ToolSummary } from '../workspace/component-details/learner-views';
import { contextUsage, formatShare, formatTokens, runUsage } from './context-usage';
import type { ContextPart } from './context-usage';
import './context.css';

type Call = { request: ModelRequest; response: ModelResponse };
/** “输入 440 token · 输出 120 token”：一次运行一共用了多少。第一关起就有。 */
export function UsageLine({ calls }: { calls: readonly Call[] }) {
  const usage = useMemo(() => runUsage(calls), [calls]);
  if (!usage) return null;
  const about = usage.estimated ? '约 ' : '';
  return <p className="usage-line" data-testid="usage-line">输入 {about}{formatTokens(usage.inputTokens)} token · 输出 {about}{formatTokens(usage.outputTokens)} token{usage.calls > 1 && `（${usage.calls} 次调用）`}<HelpTip topic="tokenUsage" />{usage.estimated && <small>模型服务没有返回用量，这是按字数估的。</small>}</p>;
}

export interface ContextCall {
  readonly id: string;
  /** 这次调用属于第几次运行。只有一次运行的地方不写。 */
  readonly run?: number;
  /** 翻到这一次才读内容：存下的记录可能很长。 */
  read(): { request: ModelRequest; usage: ModelResponse['usage']; firstRequest: ModelRequest } | null;
}
/** 上下文页：一次模型调用带了什么、各占多少。可以前后翻看。 */
export function ContextView({ calls }: { calls: readonly ContextCall[] }) {
  // 没翻过就一直停在最新的一次；翻过以后停在选中的那一次。
  const [chosen, setChosen] = useState<string | null>(null);
  const found = chosen === null ? -1 : calls.findIndex(call => call.id === chosen), index = found < 0 ? calls.length - 1 : found, call = calls[index];
  const usage = useMemo(() => { const content = call?.read(); return content ? contextUsage(content.request, content.usage, content.firstRequest) : null; }, [call]);
  const tools = useMemo(() => call?.read()?.request.tools ?? [], [call]);
  if (!call) return null;
  const about = usage?.estimated ? '约 ' : '', inRun = call.run === undefined ? calls : calls.filter(item => item.run === call.run);
  const move = (step: number) => setChosen(calls[index + step]!.id);
  return <section className="context-view" aria-label="上下文">
    <header><h3>上下文<HelpTip topic="contextView" /></h3>
      {calls.length > 1 && <nav aria-label="翻看每次调用"><button disabled={index === 0} onClick={() => move(-1)}>上一次</button><button disabled={index === calls.length - 1} onClick={() => move(1)}>下一次</button></nav>}
    </header>
    <p className="context-position" aria-live="polite">{call.run !== undefined && `第 ${call.run} 次运行，`}第 {inRun.indexOf(call) + 1} 次调用，共 {inRun.length} 次</p>
    {!usage ? <p role="alert">这条旧记录里没有能读的消息。</p> : <>
      <p className="context-total"><strong>{about}{formatTokens(usage.inputTokens)} token</strong> 发给模型{usage.outputTokens !== null && `，收到 ${formatTokens(usage.outputTokens)} token`}</p>
      <div className="context-bar" role="img" aria-label={usage.parts.map(part => `${part.label} ${formatShare(part.share)}`).join('，')}>{usage.parts.map(part => <span key={part.id} data-part={part.id} style={{ flexGrow: part.share }} />)}</div>
      <div className="context-parts">{usage.parts.map(part => <Part key={`${call.id}:${part.id}`} part={part} tools={tools} />)}</div>
      {usage.earlierTokens > 0 && <p className="context-note">其中，之前的对话约 {formatTokens(usage.earlierTokens)} token。</p>}
    </>}
  </section>;
}
function Part({ part, tools }: { part: ContextPart; tools: readonly unknown[] }) {
  const [open, setOpen] = useState(false);
  return <details data-part={part.id} onToggle={event => setOpen(event.currentTarget.open)}>
    <summary><i aria-hidden="true" data-part={part.id} /><span>{part.label}</span><span>约 {formatTokens(part.tokens)}</span><span>{formatShare(part.share)}</span></summary>
    {open && <div className="context-source" role="region" aria-label={`${part.label}的原文`} tabIndex={0}>{part.id === 'tools' ? <ToolSummary value={tools} /> : <MessageList messages={part.messages} />}</div>}
  </details>;
}
