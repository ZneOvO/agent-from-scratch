// 第八关的记忆页：本子上记着的站长的工作习惯。细案第十节（docs/plans/browser-only/level-08-spec.md）。
// 每条显示内容、来源和状态；能改、能划掉，改过的能看以前的每一版，划掉的收在“已作废”里；最下面能全部清空。运行中锁住。
// 本子存在浏览器里（workspace/memory-store.ts），三个工具和这一页改的是同一份。第八关的“记忆”页挂的就是它。
import { useCallback, useEffect, useState } from 'react';
import { activeMemories, MEMORY_LIMITS } from '@agent-learning/contracts';
import type { MemoryAction, MemoryBook, MemoryEntry, MemorySource } from '@agent-learning/contracts';
import type { MemoryStore } from '../../../workspace/memory-store';
import { Icon } from '../../../ui/Icon';
import './memory-panel.css';

const two = (value: number) => String(value).padStart(2, '0');
/** 本地时间，写成“12 月 17 日 14:05”。 */
export function memoryTime(at: string): string { const date = new Date(at); return Number.isNaN(date.getTime()) ? at : `${date.getMonth() + 1} 月 ${date.getDate()} 日 ${two(date.getHours())}:${two(date.getMinutes())}`; }
/** 来源写成一句话。sessionLabel 把对话编号换成“第 2 个对话”这样的叫法；不知道时写“一个对话”。 */
export function memorySourceText(source: MemorySource, sessionLabel: (sessionId: string) => string | null = () => null): string {
  if (source.by === 'panel') return `站长在记忆页改的，${memoryTime(source.at)}`;
  return `${sessionLabel(source.sessionId) ?? '一个对话'}，${memoryTime(source.at)}，站长原话：${source.quote}`;
}

function MemoryEditor({ entry, disabled, onSave, onCancel }: { entry: MemoryEntry; disabled: boolean; onSave(content: string): Promise<void>; onCancel(): void }) {
  const [content, setContent] = useState(entry.content);
  return <form className="memory-editor" onSubmit={event => { event.preventDefault(); void onSave(content); }}>
    <label className="field">内容<textarea rows={2} value={content} onChange={event => setContent(event.target.value)} /></label>
    <p className="memory-note">{[...content.trim()].length} / {MEMORY_LIMITS.maxContentCharacters} 字</p>
    <div className="actions"><button type="submit" className="primary" disabled={disabled}>保存</button><button type="button" onClick={onCancel}>不改了</button></div>
  </form>;
}

function History({ entry, describe }: { entry: MemoryEntry; describe(source: MemorySource): string }) {
  if (!entry.history.length) return null;
  return <details className="memory-history"><summary>以前的 {entry.history.length} 版</summary>
    <ol>{[...entry.history].reverse().map((version, index) => <li key={`${version.replacedAt}-${index}`}><span className="memory-status">已改</span> {version.content}<p className="memory-note">{describe(version.source)}；{memoryTime(version.replacedAt)} 改掉</p></li>)}</ol>
  </details>;
}

export interface MemoryPanelProps { store: MemoryStore; workspaceId: string; locked: boolean; sessionLabel?(sessionId: string): string | null; sessionForRun?(runId: string): string | undefined; /** 点来源，去看记下它的那个对话。 */ onOpenSession?(sessionId: string): void; now?(): string; /** 本子读到了或者改了：引导用它看记了什么。 */ onChange?(book: MemoryBook): void }
export function MemoryPanel({ store, workspaceId, locked, sessionLabel = () => null, sessionForRun, onOpenSession, now = () => new Date().toISOString(), onChange }: MemoryPanelProps) {
  const [book, setBook] = useState<MemoryBook | null>(null), [editing, setEditing] = useState<string | null>(null);
  useEffect(() => { if (book) onChange?.(book); }, [book]);
  const [message, setMessage] = useState(''), [busy, setBusy] = useState(false), [confirming, setConfirming] = useState(false);
  useEffect(() => { let live = true; void store.read(workspaceId).then(next => { if (live) setBook(next); }); return () => { live = false; }; }, [store, workspaceId]);
  // 运行开始时收起正在改的和“再点一次确认”，运行中这一页只能看。
  useEffect(() => { if (locked) { setEditing(null); setConfirming(false); } }, [locked]);
  const change = useCallback(async (action: MemoryAction) => {
    setBusy(true); setMessage('');
    try {
      const { book: next, outcome } = await store.apply(workspaceId, action); setBook(next);
      setMessage(outcome.ok ? outcome.message : outcome.issue.message); return outcome.ok;
    } catch { setMessage('没存上：浏览器拒绝了写入。'); return false; } finally { setBusy(false); }
  }, [store, workspaceId]);
  const source = (): MemorySource => ({ by: 'panel', at: now() });
  // 旧本子的来源里是连接编号。按当次运行找回所属对话，不能猜成当前选中的对话。
  function sourceSession(origin: Extract<MemorySource, { by: 'run' }>) {
    return sessionLabel(origin.sessionId) ? origin.sessionId : sessionForRun?.(origin.runId);
  }
  const describe = (origin: MemorySource) => memorySourceText(origin, () => {
    const id = origin.by === 'run' && sourceSession(origin);
    return id ? sessionLabel(id) : null;
  });
  function link(origin: MemorySource) {
    if (!onOpenSession || origin.by !== 'run') return null;
    const id = sourceSession(origin);
    return id ? <button type="button" onClick={() => onOpenSession(id)}>去看那个对话</button> : <span>原对话已不在这里</span>;
  }
  const active = book ? activeMemories(book) : [], forgotten = book?.entries.filter(entry => entry.status === 'forgotten') ?? [], disabled = locked || busy || !book;
  return <div className="memory-panel">
    <p className="memory-lead"><strong>这里记着的，只有接上“长期记忆”以后才会发给模型。</strong></p>
    {locked && <p className="session-readonly">正在运行，记忆暂时不能改。</p>}
    <section aria-label="有效的记忆">
      <h3>有效（{active.length} / {MEMORY_LIMITS.maxActive}）</h3>
      {book && !active.length && <p className="ui-empty"><span className="station-symbol"><Icon name="book" size={21} /></span>还没有记忆。</p>}
      {active.map((entry, index) => <article key={entry.id} className="memory-card" data-memory={entry.id}>
        <h4><code>{entry.id}</code> <span className="memory-status">有效</span></h4>
        {editing === entry.id ? <MemoryEditor entry={entry} disabled={disabled} onCancel={() => setEditing(null)} onSave={async content => { if (await change({ kind: 'revise', id: entry.id, content, source: source() })) setEditing(null); }} />
          : <><p>{entry.content}</p><p className="memory-note" {...(index ? {} : { 'data-look': 'source' })}>{describe(entry.source)} {link(entry.source)}</p>
            <div className="actions"><button disabled={disabled} onClick={() => setEditing(entry.id)}>改</button><button disabled={disabled} onClick={() => void change({ kind: 'forget', id: entry.id, source: source() })}>划掉</button></div></>}
        <History entry={entry} describe={describe} />
      </article>)}
    </section>
    {forgotten.length > 0 && <details className="memory-void" data-look="voided"><summary>已作废（{forgotten.length}）</summary>
      {forgotten.map(entry => <article key={entry.id} className="memory-card" data-memory={entry.id}>
        <h4><code>{entry.id}</code> <span className="memory-status">已划掉</span></h4>
        <p>{entry.content}</p><p className="memory-note">{describe(entry.source)}</p>
        {entry.forgottenBy && <p className="memory-note">划掉：{describe(entry.forgottenBy)}</p>}
        <History entry={entry} describe={describe} />
      </article>)}
    </details>}
    {book && book.entries.length > 0 && <div className="actions memory-clear">
      {confirming ? <><button className="danger" disabled={disabled} onClick={() => void change({ kind: 'clear', source: source() }).then(() => setConfirming(false))}>确认清空 {book.entries.length} 条</button><button disabled={busy} onClick={() => setConfirming(false)}>不清空了</button></>
        : <button disabled={disabled} onClick={() => setConfirming(true)}>全部清空</button>}
    </div>}
    {message && <p className="memory-message" role="status">{message}</p>}
  </div>;
}
