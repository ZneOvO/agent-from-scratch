// 会话名单（session-page-spec.md 第一节）：名字一行，说了什么一行，跑着的亮一个点，“新建会话”在最底下。
import { useState } from 'react';
import { Icon } from '../../../ui/Icon';

export interface ListedSession { readonly id: string; readonly name: string; /** 第二行：主题，或者第一句话的开头。 */ readonly note: string }
/** 平时收成一行的那些，比如彩排和评测的。 */
export interface FoldedSessions { readonly label: (count: number) => string; readonly sessions: readonly ListedSession[] }

export function SessionList({ sessions, folded, selected, running, disabled = false, onSelect, onCreate, createDisabled = false }: {
  sessions: readonly ListedSession[]; folded?: FoldedSessions | undefined; selected: string; running: string | null; disabled?: boolean;
  onSelect(id: string): void; onCreate?: (() => void) | undefined; createDisabled?: boolean;
}) {
  const inside = !!folded?.sessions.some(item => item.id === selected || item.id === running), [opened, setOpened] = useState(false), open = opened || inside;
  const row = (item: ListedSession) => <li key={item.id}><button type="button" aria-pressed={selected === item.id} disabled={disabled} onClick={() => onSelect(item.id)}><span>{item.name}</span><small>{item.note || '还是空的'}</small>{running === item.id && <i role="img" aria-label="正在运行" />}</button></li>;
  return <nav className="session-names" aria-label="会话名单"><h3><Icon name="message" />会话</h3>
    <ul>{sessions.map(row)}</ul>
    {folded && folded.sessions.length > 0 && <><button type="button" className="session-folded" aria-expanded={open} disabled={inside} onClick={() => setOpened(!opened)}>{open ? '收起来' : folded.label(folded.sessions.length)}</button>{open && <ul>{folded.sessions.map(row)}</ul>}</>}
    {onCreate && <button type="button" className="session-new" disabled={createDisabled} onClick={onCreate}><Icon name="plus" />新建会话</button>}
  </nav>;
}
