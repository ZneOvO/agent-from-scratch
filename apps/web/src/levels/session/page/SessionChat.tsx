// 会话页中间的对话（session-page-spec.md 第二、三节）。存下的一条一条从上往下排，正在说的和没存下的接在后面。
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { DisplayEvent, RunReport, SessionArchive } from '@agent-learning/contracts';
import { EmployeeFace } from '../../../story/EmployeeFace';
import { Icon } from '../../../ui/Icon';
import { MarkdownText } from '../../../components/ModelReply';
import { Reasoning } from '../../../components/Reasoning';
import type { SessionChatRules } from '../page';
import { DelegateCard, Fold, FormatNote, LongText, SaidView, SourceView, Thoughts, ToolRow } from './ChatParts';
import { chatItems, liveWords, runningItems, unsavedItems } from './chat-items';
import type { ChatItem, ChatRules } from './chat-items';
import { doingNow, herTexts } from './live-status';

/** 正在跑的、或者刚跑完的那次：它的事件还在这个页面里。 */
export interface ChatRun { readonly runId: string; readonly events: readonly DisplayEvent[]; readonly active: boolean; readonly compacting: boolean; readonly asking: boolean; readonly stopping: boolean; readonly saving: boolean }
export interface ChatPath { readonly label: string; go(): void }
export interface SessionChatProps {
  readonly archive: SessionArchive; readonly rules: ChatRules; readonly chat?: SessionChatRules | undefined; readonly name: string;
  readonly run: ChatRun | null;
  /** “看每次递给她什么”。 */ onRequests(runId: string): void;
  /** 去接线页看那次走了哪几张；坏在接线上时是“看看是哪张卡”。null 就不给按钮。 */ path(runId: string, wiring: string | null): ChatPath | null;
  /** 那次没跑成的话，填回输入框。现在填不了（正在跑、看教学时）是 null。 */ readonly onRefill?: ((text: string) => void) | null;
  readonly children?: ReactNode;
}
const amount = (value: number) => value.toLocaleString('en-US');

function Item({ item, chat, name, path, onRefill }: { item: ChatItem } & Pick<SessionChatProps, 'chat' | 'name' | 'path' | 'onRefill'>) {
  const faded = item.faded ? ' chat-faded' : '';
  if (item.kind === 'user') return <article className={`chat-mine${faded}`} aria-label={item.label ?? '您说的'}>{item.label && <small>{item.label}</small>}<LongText text={item.text} /><FormatNote format={item.format} />{item.refill !== undefined && onRefill !== undefined && <button type="button" className="chat-link" disabled={!onRefill} onClick={() => onRefill?.(item.refill!)}>填回输入框</button>}<SourceView messages={item.raw} /></article>;
  if (item.kind === 'said') return <article className={`chat-hers${faded}`} aria-label={`${name}说的`}><small><EmployeeFace still />{name}</small><Thoughts list={[item.reasoning]} /><div className="chat-bubble"><SaidView body={item.body} chat={chat} /></div><SourceView messages={item.raw} /></article>;
  if (item.kind === 'tools') return <div className={`chat-done${faded}`}><Thoughts list={item.reasoning} /><ul className="chat-tools" aria-label={`${name}用的工具`}>{item.groups.map(group => <ToolRow key={group.id} group={group} />)}</ul><SourceView messages={item.raw} /></div>;
  if (item.kind === 'delegate') return <div className={`chat-done${faded}`}><Thoughts list={item.reasoning} /><DelegateCard line={item.line} /><SourceView messages={item.raw} /></div>;
  if (item.kind === 'compaction') return <div className="chat-line"><span>{item.automatic ? '快满了，自动压缩了一次' : '压缩了一次'}：约 {amount(item.before)} → 约 {amount(item.after)} token。以上写成了摘要，原文还在。</span><Fold label="看摘要" close="收起摘要">{() => <p className="chat-text">{item.summary}</p>}</Fold></div>;
  if (item.kind === 'stopped') { const broken = item.wiring ? path(item.runId, item.wiring) : null; return <p className="chat-stopped" role={item.cancelled ? 'status' : 'alert'}>{!item.cancelled && <strong>这次没跑完：</strong>}{item.reason}{item.next}{broken && <button type="button" className="chat-link" onClick={broken.go}>{broken.label}</button>}</p>; }
  return null;
}
function RunEnd({ item, broken, onRequests, path }: { item: Extract<ChatItem, { kind: 'end' }>; broken: boolean } & Pick<SessionChatProps, 'onRequests' | 'path'>) {
  const way = broken ? null : path(item.runId, null);
  return <p className="chat-end"><span><Icon name="refresh" size={13} />{item.calls ? `这次叫了她 ${item.calls} 次` : '这次还没叫到她'}{item.unsaved > 0 && `，有 ${item.unsaved} 段没存进会话`}</span>
    {item.calls > 0 && <button type="button" className="chat-link" onClick={() => onRequests(item.runId)}><Icon name="book" size={14} />看每次递给她什么</button>}
    {way && <button type="button" className="chat-link" onClick={way.go}><Icon name="component" size={14} />{way.label}</button>}
  </p>;
}

export function SessionChat(props: SessionChatProps) {
  const { archive, rules, chat, name, run } = props, saved = useMemo(() => chatItems(archive, rules), [archive, rules]);
  const calls = useMemo(() => run ? herTexts(run.events, run.compacting) : [], [run?.events, run?.compacting]), report: RunReport | undefined = run ? archive.reports.find(item => item.runId === run.runId) : undefined;
  const live = run?.active ? liveWords(archive, run.runId, calls, rules) : null, writing = live?.writing ?? null;
  const lost = run && !run.active ? unsavedItems(archive, run.runId, calls, rules) : [], taken = run && !lost.length && (!report || report.status === 'completed') ? runningItems(archive, run.runId, rules) : [];
  // 刚跑完那次没存下的几段，排在那次末尾那行小字的上面；还没跑完的，排在最后。
  const end = run ? saved.findIndex(item => item.runId === run.runId && ['stopped', 'end'].includes(item.kind)) : -1, cut = end < 0 ? saved.length : end;
  const broken = new Set(saved.flatMap(item => item.kind === 'stopped' && item.wiring ? [item.runId] : []));
  const draw = (item: ChatItem) => item.kind === 'end' ? <RunEnd key={item.id} item={item} broken={broken.has(item.runId)} onRequests={props.onRequests} path={props.path} /> : <Item key={item.id} item={item} chat={chat} name={name} path={props.path} {...(props.onRefill !== undefined ? { onRefill: props.onRefill } : {})} />;
  const doing = run?.active ? doingNow({ events: run.events, asking: run.asking, stopping: run.stopping, saving: run.saving, compacting: run.compacting, writing }) : null, way = run?.active ? props.path(run.runId, null) : null;
  const empty = !saved.length && !taken.length && !lost.length && !run?.active;

  // 您停在最下面，就跟着往下走；翻到上面去了，不拽您，只说一声有新的。自己点了开始运行，不管停在哪都到底下去：排着的下一件自动接上不算，写摘要也不算。
  const box = useRef<HTMLDivElement>(null), stick = useRef(true), [newer, setNewer] = useState(false);
  // at 是这一页自己最后把它放在哪，tall 是那时候对话框多高。
  const at = useRef(0), tall = useRef(-1), sending = !!run?.active && !run.compacting, sent = useRef(sending);
  const mark = `${saved.length}/${taken.length}/${lost.length}/${live?.text.length ?? 0}/${live?.reasoning.length ?? 0}/${doing ?? ''}/${report?.status ?? ''}`, seen = useRef({ id: archive.session.agentSessionId, mark });
  const toEnd = () => { const element = box.current; if (element) { element.scrollTop = element.scrollHeight; at.current = element.scrollTop; } stick.current = true; setNewer(false); };
  // 输入区变高、来了确认卡、窗口变矮，对话框就跟着变矮：原来停在底下的，还停在底下。
  const fit = () => { const element = box.current; if (!element || element.clientHeight === tall.current) return; tall.current = element.clientHeight; if (stick.current) element.scrollTop = element.scrollHeight; at.current = element.scrollTop; };
  useLayoutEffect(fit);
  useEffect(() => { if (typeof ResizeObserver === 'undefined') return; const watch = new ResizeObserver(fit); watch.observe(box.current!); return () => watch.disconnect(); }, []);
  useLayoutEffect(() => {
    const before = seen.current, same = before.id === archive.session.agentSessionId, started = sending && !sent.current; seen.current = { id: archive.session.agentSessionId, mark }; sent.current = sending;
    if (!same || started || stick.current) toEnd(); else if (before.mark !== mark) setNewer(true);
  }, [archive.session.agentSessionId, mark, sending]);
  // 自己滚到底，“滚动了”也会来报，还晚一步：那时候对话框可能又矮了一截，离底有一段。比上次放的位置还靠上，才是您往上翻的。
  const scrolled = () => {
    const element = box.current; if (!element) return;
    if (element.scrollHeight - element.scrollTop - element.clientHeight < 48) { stick.current = true; setNewer(false); } else if (element.scrollTop < at.current) stick.current = false;
    at.current = element.scrollTop;
  };

  return <div className="session-scroll"><div className="session-messages" ref={box} role="region" aria-label="对话" tabIndex={0} onScroll={scrolled}><div>
    {empty && <p className="session-empty">{props.children ?? '这里还没有对话。'}</p>}
    {saved.slice(0, cut).map(draw)}
    {taken.map(draw)}
    {lost.length > 0 && <section className="chat-unsaved" aria-label="没存进会话的">{lost.map(draw)}<p><Icon name="alert" size={16} />这一段没有存进会话。下次她看不到；刷新以后，您也看不到。</p></section>}
    {live && (live.text || live.reasoning.trim()) && <article className="chat-hers" aria-label={`${name}正在说`}><small><EmployeeFace still />{name}</small><Reasoning text={live.reasoning} thinking={!live.text && !writing} />{live.text && <div className="chat-bubble"><MarkdownText text={live.text} /></div>}</article>}
    {doing && <p className="chat-doing" role="status">{doing}{way && <button type="button" className="chat-link" onClick={way.go}>{way.label}</button>}</p>}
    {saved.slice(cut).map(draw)}
  </div></div>{newer && <p className="session-newer"><button type="button" onClick={toEnd}>有新的</button></p>}</div>;
}
