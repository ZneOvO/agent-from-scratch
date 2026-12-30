// 引导里“看”的一步：指着该看的地方，说一句看什么，点“看完了”才打勾（session-page-spec.md 第七节）。按 Esc 也算看完。
// 指着谁由页面上的 data-look 认。那一块还没打开，就先指着能打开它的按钮（data-look-open）。
// 看过的关不卸掉，藏在底下，同名的地方就不止一处：只认看得见的那一处，不能拿 document.querySelector 找到的头一个。
import { useEffect, useRef, useState } from 'react';
import { CoachBubble } from '../../../ui/Coach';
import type { SessionBubble, SessionLookAt } from '../guide';

const seen = (element: Element | null): element is Element => !!element && (element.checkVisibility?.({ visibilityProperty: true }) ?? true);
const openName: Partial<Record<SessionLookAt, string>> = { trials: '试两种设置', changes: '改动', files: '文件' };
const shown = (selector: string): Element | null => [...document.querySelectorAll(selector)].find(seen) ?? null;
const at = (kind: SessionLookAt) => shown(`[data-look="${kind}"]`), opener = (kind: SessionLookAt | 'side') => shown(`[data-look-open="${kind}"]`);
const inSide: readonly SessionLookAt[] = ['parts', 'skillList', 'turns', 'trials', 'timeline'];
/** 那一块在不在：在就指着它；要先点一个按钮才出来，就指着按钮；都没有，指着整块地方，免得卡住。 */
export type LookPlace = 'here' | 'open' | 'side' | 'around';
export function lookPlace(kind: SessionLookAt): LookPlace {
  if (at(kind)) return 'here';
  if (opener(kind)) return 'open';
  return inSide.includes(kind) && opener('side') ? 'side' : 'around';
}
const find = (kind: SessionLookAt, place: LookPlace): Element | null => place === 'here' ? at(kind) : place === 'open' ? opener(kind) : place === 'side' ? opener('side')
  : (inSide.includes(kind) ? shown('.session-side') : null) ?? shown('.session-tab-content');

/** ready：这一步要先做的（来回翻过、两种都试过）做了没有。没做就先说那一句，不放“看完了”。 */
export function LookBubble({ bubble, ready, read }: { bubble: SessionBubble; ready: boolean; read(): void }) {
  const latest = useRef(read); latest.current = read;
  // 叫他点的那个按钮，点了就收：点出来的结果正好在气泡底下（第九关导入的“跑测试”）。
  useEffect(() => {
    if (!bubble.until) return;
    const clicked = (event: MouseEvent) => { if (event.target instanceof Element && event.target.closest(`[data-look-done="${bubble.until}"]`)) latest.current(); };
    document.addEventListener('click', clicked); return () => document.removeEventListener('click', clicked);
  }, [bubble]);
  const [place, setPlace] = useState<LookPlace>(() => lookPlace(bubble.at));
  useEffect(() => { const check = () => setPlace(lookPlace(bubble.at)); check(); const timer = setInterval(check, 200); return () => clearInterval(timer); }, [bubble]);
  const target = () => find(bubble.at, place);
  if (place === 'open') return <CoachBubble target={target} kicker="看这里" title="先点这里" lines={[`打开“${openName[bubble.at] ?? '这一块'}”。`]} />;
  if (place === 'side') return <CoachBubble target={target} kicker="看这里" title="先点这里" lines={['要看的在右边那一栏。']} />;
  if (!ready && place === 'here' && bubble.first) return <CoachBubble target={target} kicker="看这里" title={bubble.title} lines={[bubble.first]} />;
  return <CoachBubble target={target} prefer={place === 'here' && (bubble.at === 'source' || bubble.at === 'voided') ? 'right' : undefined} kicker="看这里" title={bubble.title} lines={bubble.lines} close={read}><button type="button" className="primary" onClick={read}>看完了</button></CoachBubble>;
}
