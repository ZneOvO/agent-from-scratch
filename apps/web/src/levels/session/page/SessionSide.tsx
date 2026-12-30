// 会话页右边一栏（session-page-spec.md 第三节）：上下文、这次动了什么、帮手、判定。只有一样就写个标题，有几样就排成标签。
import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { Icon } from '../../../ui/Icon';
import type { SessionSideTab } from '../page';

export const SIDE_NAME: Record<SessionSideTab, string> = { context: '上下文', changes: '这次动了什么', helpers: '帮手', verdict: '判定' };
/** 引导要看哪一样，就自己翻到哪一样；翻过去以后学习者还能翻回来。换了一步（key）就再翻一次。 */
export function useSideTab(tabs: readonly SessionSideTab[], wanted: SessionSideTab | null, key: string): { tab: SessionSideTab | null; pick(tab: SessionSideTab): void } {
  const [picked, pick] = useState<SessionSideTab | null>(null);
  useEffect(() => { if (wanted && tabs.includes(wanted)) pick(wanted); }, [wanted, key]);
  return { tab: picked && tabs.includes(picked) ? picked : tabs[0] ?? null, pick };
}
/** 窄的窗口里，会话名旁边的按钮：点了，右边一栏盖在对话上。宽的窗口看不见它。 */
export function SideOpenButton({ tab, open, toggle }: { tab: SessionSideTab; open: boolean; toggle(): void }) {
  return <button type="button" className="session-side-open" data-look-open="side" aria-expanded={open} onClick={toggle}>{SIDE_NAME[tab]}</button>;
}
export function SessionSide({ tabs, tab, pick, open, close, children }: { tabs: readonly SessionSideTab[]; tab: SessionSideTab; pick(tab: SessionSideTab): void; open: boolean; close(): void; children: ReactNode }) {
  return <aside className="session-side" data-open={open} aria-label="右边一栏">
    <header>{tabs.length === 1 ? <h3>{SIDE_NAME[tab]}</h3> : <div className="ui-tabs" role="tablist" aria-label="右边一栏">{tabs.map(item => <button key={item} type="button" role="tab" aria-selected={item === tab} onClick={() => pick(item)}>{SIDE_NAME[item]}</button>)}</div>}
      <button type="button" className="session-side-close" aria-label="收起右边一栏" onClick={close}><Icon name="close" /></button></header>
    <div className="session-side-body" {...(tabs.length === 1 ? {} : { role: 'tabpanel' })} aria-label={SIDE_NAME[tab]}>{children}</div>
  </aside>;
}
