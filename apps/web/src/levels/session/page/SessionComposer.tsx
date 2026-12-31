// 对话底下写字的地方（session-page-spec.md 第四节）：一个框。平时写要她做的事；跑着的时候写补充、写下一件。
// 发出去还没用上的，在框上面排成一行一行。
import { useState } from 'react';
import type { ReactNode, Ref } from 'react';
import { SESSION_CONTROL_BOUNDS } from '@agent-learning/contracts';
import { Icon } from '../../../ui/Icon';
import { HelpTip } from '../../../ui/HelpTip';
import type { HelpTopic } from '../../../ui/help-text';
import { FormatNote } from './ChatParts';
import type { FormatOf } from './chat-items';
import type { WaitingRow } from './waiting-rows';

const LIMIT = SESSION_CONTROL_BOUNDS.maxInputCodePoints, PLENTY = Math.floor(LIMIT * .8);
/** 框里只放话。格式要求拆出来收在底下，发的时候接回去；话删空了，格式也跟着没有。 */
export interface ComposerText { /** 整段，带格式。 */ readonly value: string; change(value: string): void; readonly sample?: (() => void) | undefined; readonly restore?: (() => void) | undefined }
const halves = (text: string, formatOf?: FormatOf) => formatOf?.(text) ?? [text, ''] as const;
const joined = (words: string, format: string) => words.trim() ? words + format : words;

function TextBox({ text, formatOf, label, placeholder, disabled, rows = 3 }: { text: ComposerText; formatOf?: FormatOf | undefined; label: string; placeholder: string; disabled: boolean; rows?: number }) {
  const [words, format] = halves(text.value, formatOf), count = [...text.value].length;
  return <><textarea aria-label={label} aria-invalid={count > LIMIT || undefined} rows={rows} placeholder={placeholder} disabled={disabled} value={words} onChange={event => text.change(joined(event.target.value, format))} />
    <FormatNote format={format.trim()} />{count > PLENTY && <small className="session-count" data-over={count > LIMIT || undefined}>{count.toLocaleString('en-US')} / {LIMIT.toLocaleString('en-US')} 字</small>}</>;
}
function SampleLinks({ text, disabled, name }: { text: ComposerText; disabled: boolean; name: string }) {
  return <>{text.sample && <button type="button" className="chat-link" aria-label={`示例文字：${name}`} disabled={disabled} onClick={event => { text.sample!(); event.currentTarget.closest('.session-write,.session-auto')?.querySelector('textarea')?.focus(); }}><Icon name="spark" size={14} />示例文字</button>}{text.restore && <button type="button" className="chat-link" disabled={disabled} onClick={text.restore}><Icon name="undo" size={14} />换回我写的</button>}</>;
}

export interface WaitingActions { edit(inputId: string, text: string): Promise<unknown>; withdraw(inputId: string): void; start(inputId: string): void }
/** 改了一半的一条。 */
interface Editing { readonly inputId: string; readonly words: string; readonly format: string }
function Waiting({ sessionId, rows, formatOf, blocked, startBlocked, actions, act }: { sessionId: string; rows: readonly WaitingRow[]; formatOf?: FormatOf | undefined; blocked: boolean; /** 这时候跑不了：没接模型、别的会话在跑。null 是这一步还不能运行，不放按钮。 */ startBlocked: boolean | null; actions: WaitingActions; act(operation: () => Promise<unknown>): void }) {
  // 改了一半的字各归各的会话：在 A 里没改完，切去看 B，不跟过去；切回来还在。
  const [edits, setEdits] = useState<Readonly<Record<string, Editing | null>>>({}), [all, setAll] = useState(false), editing = edits[sessionId] ?? null;
  const setEditing = (value: Editing | null) => setEdits(previous => ({ ...previous, [sessionId]: value }));
  const gone = editing && !rows.some(row => row.input.inputId === editing.inputId && row.canEdit), shown = all ? rows : rows.slice(0, 2);
  if (!rows.length && !editing) return null;
  const editor = editing && <div className="session-waiting-edit">{gone && <p role="status">她已经拿走了，这条改不了了。您改的字还在这里。</p>}<textarea aria-label="编辑待处理输入" rows={2} value={editing.words} onChange={event => setEditing({ ...editing, words: event.target.value })} />
    <button type="button" disabled={blocked || !!gone || !editing.words.trim() || [...joined(editing.words, editing.format)].length > LIMIT} onClick={() => act(async () => { await actions.edit(editing.inputId, joined(editing.words, editing.format)); setEditing(null); })}>改好了</button><button type="button" onClick={() => setEditing(null)}>不改了</button></div>;
  return <section className="session-waiting" aria-label="还没用上的">{shown.map(row => { const { inputId, text } = row.input, [words, format] = halves(text, formatOf); return <div key={inputId} className="session-waiting-row" data-input-kind={row.input.kind}>
    <strong><Icon name="mail" size={14} />{row.label}</strong><span title={words.trim()}>{words.trim()}</span>
    {row.byMainButton && startBlocked !== null && <small>点“开始运行”就跑这条</small>}
    {row.canStart && startBlocked !== null && <button type="button" className="chat-link" disabled={blocked || startBlocked} onClick={() => actions.start(inputId)}>开始运行</button>}
    {row.canEdit && <button type="button" className="chat-link" disabled={blocked} onClick={() => setEditing({ inputId, words, format })}>改</button>}
    {row.canWithdraw && <button type="button" className="chat-link" disabled={blocked} onClick={() => actions.withdraw(inputId)}>撤回</button>}
    {editing?.inputId === inputId && !gone && editor}</div>; })}
    {rows.length > 2 && <button type="button" className="chat-link" aria-expanded={all} onClick={() => setAll(!all)}>{all ? '收起来' : `还有 ${rows.length - 2} 条`}</button>}
    {gone && editor}
  </section>;
}

/** 自动补充、自动排队那一行。那一格和跑着的时候的框，是同一份字。 */
export interface AutoSend { readonly title: string; readonly topic: HelpTopic; readonly on: boolean; toggle(on: boolean): void; readonly text: ComposerText; readonly label: string; readonly placeholder: string; readonly row: Ref<HTMLDivElement>; readonly tour: ReactNode }
export interface SessionComposerProps {
  /** 看的是哪个会话。 */ readonly sessionId: string;
  readonly formatOf?: FormatOf | undefined;
  readonly rows: readonly WaitingRow[]; readonly actions: WaitingActions; act(operation: () => Promise<unknown>): void;
  /** 改、存、发都先别动：正在处理上一下，或者结果还没存。 */ readonly blocked: boolean; /** 连字都先别写。 */ readonly locked: boolean;
  /** 平时：要她做的事。 */ readonly task: ComposerText;
  /** 有就放“先存着，不运行”。只有第五关有。 */ readonly keep?: (() => void) | undefined;
  /** 有就放“开始运行”。 */ readonly start?: { go(): void; readonly disabled: boolean; readonly why: ReactNode } | undefined;
  readonly startBlocked: boolean;
  readonly auto?: AutoSend | undefined;
  /** 这个会话正在跑。 */ readonly running?: { readonly text: ComposerText | null; readonly label: string; readonly placeholder: string; readonly buttons: readonly { readonly kind: string; readonly label: string; readonly disabled: boolean; readonly why: string | null; send(): void }[]; readonly stop: { go(): void; readonly disabled: boolean; readonly label?: string } } | undefined;
}
const tooLong = (text: ComposerText) => [...text.value].length > LIMIT;
export function SessionComposer(p: SessionComposerProps) {
  const { formatOf, running, auto, task } = p;
  return <div className="session-composer">
    <Waiting sessionId={p.sessionId} rows={p.rows} formatOf={formatOf} blocked={p.blocked || p.locked} startBlocked={p.start ? p.startBlocked : null} actions={p.actions} act={p.act} />
    {!running && auto && <div className="session-auto" ref={auto.row}><label><input type="checkbox" checked={auto.on} disabled={p.locked} onChange={event => auto.toggle(event.target.checked)} />{auto.title}</label><HelpTip topic={auto.topic} />
      <div><TextBox text={auto.text} formatOf={formatOf} label={auto.label} placeholder={auto.placeholder} disabled={p.locked} rows={1} /></div><SampleLinks text={auto.text} disabled={p.locked} name={auto.title} />{auto.tour}</div>}
    {running ? <div className="session-write">
      {running.text ? <TextBox text={running.text} formatOf={formatOf} label={running.label} placeholder={running.placeholder} disabled={p.locked} /> : <textarea aria-label="当前任务文本" rows={3} disabled value="" readOnly placeholder="她正在忙，等这次跑完" />}
      <div className="session-write-row">{running.text && <SampleLinks text={running.text} disabled={p.locked} name={running.label} />}<i />{running.buttons.find(button => button.why)?.why && <small>{running.buttons.find(button => button.why)!.why}</small>}
        {running.text && running.buttons.map(button => <button key={button.kind} type="button" disabled={p.blocked || p.locked || button.disabled || !running.text!.value.trim() || tooLong(running.text!)} onClick={button.send}>{button.label}</button>)}
        <button type="button" className="session-stop" disabled={running.stop.disabled} onClick={running.stop.go}><Icon name="stop" size={14} />{running.stop.label ?? '停止'}</button></div></div>
      : <div className="session-write"><TextBox text={task} formatOf={formatOf} label="当前任务文本" placeholder="写下要她做的事" disabled={p.locked} />
        <div className="session-write-row"><SampleLinks text={task} disabled={p.locked} name="当前任务" /><i />{p.start?.why}
          {p.keep && <button type="button" disabled={p.blocked || p.locked || !task.value.trim() || tooLong(task)} onClick={p.keep}><Icon name="folder" size={14} />先存着，不运行</button>}
          {p.start && <button type="button" className="primary" disabled={p.start.disabled || tooLong(task)} onClick={p.start.go}><Icon name="play" size={14} />开始运行</button>}</div></div>}
  </div>;
}
