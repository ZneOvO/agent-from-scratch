import { useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { reasoningText } from '@agent-learning/contracts';
import type { ModelRequest, ModelResponse } from '@agent-learning/contracts';
import { SHORT_LETTER_TOKENS } from '../levels/canvas/lookup';
import { LookupDialog } from '../levels/guide/LookupDialog';
import type { AskLine, TurnAsk } from '../levels/session/help-asks';
import { HelpTip } from '../ui/HelpTip';
import { MessageList, ToolSummary } from '../workspace/component-details/learner-views';
import { contextUsage, formatShare, formatTokens, readSkillBody, runUsage } from './context-usage';
import type { ContextPart } from './context-usage';
import './context.css';

type Call = { request: ModelRequest; response: ModelResponse };
/** “输入 440 token · 输出 120 token”：一次运行一共用了多少。第一关起就有。 */
export function UsageLine({ calls }: { calls: readonly Call[] }) {
  const usage = useMemo(() => runUsage(calls), [calls]), [why, setWhy] = useState(false);
  if (!usage) return null;
  const about = usage.estimated ? '约 ' : '';
  return <><p className="usage-line" data-testid="usage-line">输入 {about}{formatTokens(usage.inputTokens)} token · 输出 {about}{formatTokens(usage.outputTokens)} token{usage.reasoningTokens > 0 && `，其中思考 ${formatTokens(usage.reasoningTokens)}`}{usage.calls > 1 && `（${usage.calls} 次调用）`}<HelpTip topic="tokenUsage" more={{ label: SHORT_LETTER_TOKENS.title, open: () => setWhy(true) }} />{usage.estimated && <small>模型服务没有返回用量，这是按字数估的。</small>}</p>{why && <LookupDialog entry={SHORT_LETTER_TOKENS} close={() => setWhy(false)} />}</>;
}

export interface ContextCall {
  readonly id: string;
  /** 这次调用属于第几次运行。只有一次运行的地方不写。 */
  readonly run?: number;
  /** 不是一次调用，而是别的时刻，例如“现在”。写了就代替“第几次调用”。 */
  readonly label?: string;
  /** 放不下、停掉的那一次。 */
  readonly stopped?: boolean;
  /** 翻到这一次才读内容：存下的记录可能很长。 */
  read(): { request: Pick<ModelRequest, 'messages' | 'tools'>; usage: ModelResponse['usage']; firstRequest: Pick<ModelRequest, 'messages'>; /** 这一项不是真的发出去的请求时才写：最近一次真的发出去的请求，没有就是 null。 */ lastSent?: Pick<ModelRequest, 'messages'> | null } | null;
}
/** 教学窗口：有了它，各部分按窗口算占比，多出“空闲”。thresholdTokens 是自动压缩的阈值，没接就是 null。 */
export interface ContextWindow { readonly tokens: number; readonly threshold: { readonly percent: number; readonly tokens: number } | null }
/** 上下文页：一次模型调用带了什么、各占多少。可以前后翻看。 */
export function ContextView({ calls, run = null, window, actions, at, children, onMove, turnAsks }: { calls: readonly ContextCall[]; /** 最近开始的是哪一次运行。换了就是又开跑了：不管翻到哪，回到最新的。 */ run?: string | null; window?: ContextWindow; /** 横条底下的几个按钮。那张表会很长，放在表后面就要滚下去找。 */ actions?: ReactNode; /** 看哪一次由外面定：写了就没有“上一次”“下一次”。 */ at?: string; children?: ReactNode; /** 翻了一次：引导用它记“前后翻过了”。 */ onMove?(): void; /** 演示里“帮我做这一步”替他翻时，说一声翻到哪。 */ turnAsks?: AskLine<TurnAsk> }) {
  // 没翻过就一直停在最新的一次；翻过以后停在选中的那一次。
  const [picked, setChosen] = useState<string | null>(null), chosen = at ?? picked;
  useEffect(() => { setChosen(null); }, [run]);
  const found = chosen === null ? -1 : calls.findIndex(call => call.id === chosen), index = found < 0 ? calls.length - 1 : found, call = calls[index];
  const content = useMemo(() => call?.read() ?? null, [call]), usage = useMemo(() => content && contextUsage(content.request, content.usage, content.firstRequest, content.lastSent), [content]);
  const move = (step: number) => { const next = index + step, to = calls[next]; if (!to) return; setChosen(next === calls.length - 1 ? null : to.id); onMove?.(); };
  // 替他翻，和自己点“上一次”“下一次”走同一条路。
  useEffect(() => turnAsks?.listen(to => move(to === 'next' ? 1 : (to === 'first' ? 0 : calls.length - 2) - index)));
  if (!call) return null;
  const turns = calls.length > 1 && at === undefined;
  const about = usage?.estimated ? '约 ' : '', inRun = calls.filter(item => !item.label && item.run === call.run);
  // 占比的分母：有窗口按窗口，没有就按这次的总数。超出窗口时横条按总数画，不然画不下。
  const total = usage?.inputTokens ?? 0, base = window ? window.tokens : total, width = Math.max(base, total, 1), over = !!window && total > window.tokens;
  const share = (tokens: number, plain: number) => formatShare(window ? tokens / window.tokens : plain);
  return <section className="context-view" aria-label="上下文" data-over={over}>
    {/* “看这里”指着这一整块：气泡贴在它外面，不挡“第几次”和两个按钮。 */}
    <div {...(turns ? { 'data-look': 'turns' } : {})}><header><h3>上下文<HelpTip topic="contextView" /></h3>
      {turns && <nav aria-label="翻看每次调用"><button disabled={index === 0} onClick={() => move(-1)}>上一次</button><button disabled={index === calls.length - 1} onClick={() => move(1)}>下一次</button></nav>}
    </header>
    <p className="context-position" aria-live="polite">{call.label ?? <>{call.run !== undefined && `第 ${call.run} 次运行，`}第 {inRun.indexOf(call) + 1} 次调用，共 {inRun.length} 次</>}</p></div>
    {!usage ? <p role="alert">这条旧记录里没有能读的消息。</p> : <>
      {window
        ? <p className="context-total"><strong>已用 {Math.round(total / window.tokens * 100)}%</strong><span>{about}{formatTokens(total)} / {formatTokens(window.tokens)} token</span></p>
        : <p className="context-total"><strong>{about}{formatTokens(total)} token</strong> 发给模型{usage.outputTokens !== null && `，收到 ${formatTokens(usage.outputTokens)} token${usage.reasoningTokens ? `（其中思考 ${formatTokens(usage.reasoningTokens)}）` : ''}`}</p>}
      {call.stopped && <p className="context-next" data-tone="danger">放不下，停在这里。她这次的回答没有保存。</p>}
      <div className="context-meter">
        <div className="context-bar" role="img" aria-label={[...usage.parts.map(part => `${part.label} ${share(part.tokens, part.share)}`), ...over ? ['超出窗口'] : []].join('，')}>{usage.parts.map(part => <span key={part.id} data-part={part.id} style={{ flexGrow: part.tokens }} />)}{width > total && <span data-part="free" style={{ flexGrow: width - total }} />}</div>
        {window?.threshold && <i className="context-threshold" style={{ left: `${window.threshold.tokens / width * 100}%` }}><small>{window.threshold.percent}% 自动压缩</small></i>}
      </div>
      {actions}
      <div className="context-parts" data-look="parts">
        {usage.parts.map(part => <Part key={`${call.id}:${part.id}`} part={part} share={share(part.tokens, part.share)} tools={content!.request.tools} />)}
        {window && <p className="context-free"><i aria-hidden="true" data-part="free" /><span>{over ? '超出窗口' : '空闲'}</span><span>约 {formatTokens(Math.abs(window.tokens - total))}</span><span>{formatShare(Math.abs(window.tokens - total) / window.tokens)}</span></p>}
      </div>
      {window && usage.outputTokens !== null && <p className="context-note">这次回复：{formatTokens(usage.outputTokens)} token。</p>}
      {usage.earlierTokens > 0 && !call.label && <p className="context-note">其中，之前的对话约 {formatTokens(usage.earlierTokens)} token。</p>}
    </>}
    {children}
  </section>;
}
/** 手册保留原有的分行。切到原文时仍按这次工具结果原样显示，包括 JSON 的转义符。 */
function SkillMessages({ messages }: Pick<ContextPart, 'messages'>) {
  const [raw, setRaw] = useState(false);
  return <div className="context-skills">
    <p>工具只带回手册的名称和正文。<button type="button" onClick={() => setRaw(!raw)}>{raw ? '看分行正文' : '看原始 JSON'}</button></p>
    {messages.map((message, index) => {
      const entry = readSkillBody(message);
      if (!entry || message.role !== 'tool') return <MessageList key={index} messages={[message]} />;
      return <section key={index}>
        <strong>{entry.skill}</strong>
        <pre>{raw ? message.content : entry.body}</pre>
      </section>;
    })}
  </div>;
}

function Part({ part, share, tools }: { part: ContextPart; share: string; tools: readonly unknown[] }) {
  const [open, setOpen] = useState(false);
  return <details data-part={part.id} {...(part.id === 'skillList' ? { 'data-look': 'skillList' } : {})} onToggle={event => setOpen(event.currentTarget.open)}>
    <summary><i aria-hidden="true" data-part={part.id} /><span>{part.label}</span><span>约 {formatTokens(part.tokens)}</span><span>{share}</span></summary>
    {open && <div className="context-source" role="region" aria-label={`${part.label}的原文`} tabIndex={0}>{part.id === 'tools' ? <ToolSummary value={tools} /> : part.id === 'skillBody' ? <SkillMessages messages={part.messages} /> : part.id === 'reasoning' ? part.messages.map((message, index) => <pre key={index} className="detail-text">{message.role === 'assistant' && reasoningText(message)}</pre>) : <MessageList messages={part.messages} />}</div>}
  </details>;
}
