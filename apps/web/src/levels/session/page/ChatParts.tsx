// 会话页上每一种东西的小组件：对话、“看每次递给她什么”、帮手的消息和“对照”用的是同一套（session-page-spec.md 第二节）。
// 这里永远不直接画 JSON。要看原样，点“看原文”。
import { useLayoutEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { Message } from '@agent-learning/contracts';
import { MarkdownText } from '../../../components/ModelReply';
import { Reasoning } from '../../../components/Reasoning';
import { RawText } from '../../../components/ReadContent';
import { Icon } from '../../../ui/Icon';
import { useShowDevInfo } from '../../../ui/dev-info';
import type { SessionChatRules } from '../page';
import type { NoticeCard, SaidBody } from './chat-items';
import type { ToolGroup, ToolLine } from './tool-lines';
import './chat.css';

/** 平时收起的一段，点了才画出来。 */
export function Fold({ label, close = '收起来', className, children }: { label: string; close?: string; className?: string; children(): ReactNode }) {
  const [open, setOpen] = useState(false);
  return <><button type="button" className={`chat-link${className ? ` ${className}` : ''}`} aria-expanded={open} onClick={() => setOpen(!open)}>{open ? close : label}</button>{open && children()}</>;
}
/** 太长先露一截，点了看全文。 */
export function LongText({ text, limit = 200 }: { text: string; limit?: number }) {
  const [open, setOpen] = useState(false), letters = [...text];
  if (letters.length <= limit) return <p className="chat-text">{text}</p>;
  return <><p className="chat-text">{open ? text : `${letters.slice(0, limit).join('')}……`}</p><button type="button" className="chat-link" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? '收起来' : '展开全部'}</button></>;
}
/** 太高的先露一截，点“看完整的”。量过才知道高不高，不高就没有这个按钮。 */
export function Clamp({ children, label = '看完整的' }: { children: ReactNode; label?: string }) {
  const box = useRef<HTMLDivElement>(null), [tall, setTall] = useState(false), [open, setOpen] = useState(false);
  useLayoutEffect(() => {
    const element = box.current;
    if (!element || open) return;
    const measure = () => setTall(element.scrollHeight > element.clientHeight + 4);
    measure();
    // 对照窗口在子组件挂载后才打开，展开“最后一次”也会改变可见尺寸。
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [children, open]);
  return <><div ref={box} className="chat-clamp" data-open={open} data-tall={tall && !open}>{children}</div>{(tall || open) && <button type="button" className="chat-link" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? '收起来' : label}</button>}</>;
}
/** 格式要求拆出来收成一句，点开能看。 */
export function FormatNote({ format }: { format: string }) {
  return format ? <div className="chat-format">后面还有 {[...format].length.toLocaleString()} 字的格式要求，是写给她的，您不用读。<Fold label="看看" close="收起来">{() => <RawText wrap text={format} label="格式要求" />}</Fold></div> : null;
}
/** 那几条消息原来的样子。平时只有作品格式不对时有，打开“显示开发信息”每一条都有。 */
export function SourceView({ messages, text, always = false }: { messages?: readonly Message[]; text?: string; always?: boolean }) {
  const dev = useShowDevInfo();
  return dev || always ? <Fold label="看原文" close="收起原文" className="chat-source">{() => <RawText text={text ?? JSON.stringify(messages, null, 2)} label="原文" />}</Fold> : null;
}

function NoticeView({ notice }: { notice: NoticeCard }) {
  return <ol className="chat-notice">{notice.items.map((item, index) => <li key={index}><strong>{item.point}</strong>{item.explain && <p>{item.explain}</p>}{item.example && <p>例子：{item.example}</p>}{item.source && <small>依据：{item.source}</small>}</li>)}</ol>;
}
/** 她说的一段：一段话、一张卡，或者格式不对时一行一行的字。 */
export function SaidView({ body, chat }: { body: SaidBody; chat?: SessionChatRules | undefined }) {
  if (body.as === 'words') return <MarkdownText text={body.text} />;
  if (body.as === 'broken') return <div className="chat-broken">
    <strong>{chat?.work ? `这份${chat.work.name}的格式不对` : '格式不对'}</strong>
    {chat?.formatHint && <p>{chat.formatHint(body.raw)}</p>}
    <Clamp>{body.rows.map((row, index) => <p key={index}>{row}</p>)}</Clamp><SourceView text={body.raw} always />
  </div>;
  const Card = chat?.card, title = body.as === 'notice' ? body.notice.title : Card?.title(body.raw);
  return <article className="chat-work"><h4>{title ?? chat?.work?.name}</h4><Clamp>{body.as === 'notice' ? <NoticeView notice={body.notice} /> : Card && <Card.Body raw={body.raw} />}</Clamp></article>;
}

/** 改文件：原来的几行和改成的几行。 */
function ChangeView({ change }: { change: NonNullable<ToolLine['change']> }) {
  return <div className="chat-change">{change.before && <pre data-side="before" aria-label="原来">{change.before}</pre>}{change.after && <pre data-side="after" aria-label="改成">{change.after}</pre>}</div>;
}
export const hasDetail = (line: ToolLine): boolean => !!line.body || !!line.change;
/** 点开一行看到的：标题和正文，不带大括号。 */
export function ToolDetail({ line }: { line: ToolLine }) {
  return <div className="chat-detail">{line.title && <strong>{line.title}</strong>}{line.change && <ChangeView change={line.change} />}{line.body && (line.code ? <pre tabIndex={0}>{line.body}</pre> : <p className="chat-text">{line.body}</p>)}</div>;
}
/** 她动的一样，或者连着读的好几份收成的一行。 */
export function ToolRow({ group }: { group: ToolGroup }) {
  const only = group.items.length === 1 ? group.items[0]! : null;
  return <li className="chat-tool" data-failed={group.failed || undefined}><span><Icon name={group.failed ? 'alert' : 'tool'} size={15} />{group.line}</span>{only ? hasDetail(only) && <Fold label="看内容">{() => <ToolDetail line={only} />}</Fold>
    : <Fold label="看内容">{() => <ul className="chat-tools">{group.items.map(item => <ToolRow key={item.id} group={{ id: item.id, line: item.line, failed: item.failed, items: [item] }} />)}</ul>}</Fold>}</li>;
}

/** 派活：派给谁、交代了什么、交回什么。 */
export function DelegateCard({ line }: { line: ToolLine }) {
  const slip = line.slip;
  if (!slip) return <ul className="chat-tools"><ToolRow group={{ id: line.id, line: line.line, failed: line.failed, items: [line] }} /></ul>;
  const { back } = slip, failed = !!slip.refused || back?.done === false;
  return <article className="chat-delegate" data-failed={failed || undefined} aria-label={`派给「${slip.helper}」的活`}>
    <header><strong>派给「{slip.helper}」</strong><small>{slip.refused ? '没派出去' : !back ? '还没交回' : `${back.done ? '已交回' : '没办成'}${back.used ? ` · 叫了 ${back.used.calls} 次模型、请求用工具 ${back.used.tools} 次` : ''}`}</small></header>
    <LongText text={slip.task} limit={120} />
    {slip.memories.length > 0 && <p className="chat-delegate-note">带上的记忆：{slip.memories.join('、')}</p>}
    {slip.refused && <p className="chat-delegate-back" data-failed>{slip.refused}</p>}
    {back && <div className="chat-delegate-back" data-failed={!back.done || undefined}><strong>{back.done ? '交回' : '没办成'}</strong>{back.done ? <Clamp><MarkdownText text={back.text} /></Clamp> : <LongText text={back.text} limit={160} />}
      {!back.done && back.did.length > 0 && <p className="chat-delegate-note">做过：{back.did.join('；')}</p>}
      {back.done && back.merge !== null && <p className="chat-delegate-note">改了 {back.changed.length ? back.changed.join('、') : '0 个文件'} · 合并：{back.merge}</p>}
      {!back.done && back.changed.length > 0 && <p className="chat-delegate-note">在副本里改过 {back.changed.join('、')}（副本丢掉了，没合并）</p>}</div>}
  </article>;
}
/** 她想了什么，收成一行。几段连在一起的只放一行。 */
export function Thoughts({ list }: { list: readonly string[] }) { const text = list.filter(Boolean).join('\n\n'); return text ? <Reasoning text={text} /> : null; }
