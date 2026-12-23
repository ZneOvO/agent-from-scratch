import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties, FocusEvent, KeyboardEvent, MouseEvent } from 'react';
import { helpText } from './help-text';
import type { HelpTopic } from './help-text';
import './ui.css';

/** 认得 popover 才用。不认得的照旧画在原处，只是可能被盖住。 */
const topLayer = () => typeof HTMLElement.prototype.showPopover === 'function';
export interface HelpMore { readonly label: string; open(): void }
/** A circled “?” beside a field. Hover or focus shows the explanation; a click keeps it open.
 * It is a span, not a button, so a disabled fieldset around a locked form does not silence it,
 * and a click inside a <label> neither toggles nor focuses the field it explains.
 * 说明放进浏览器的顶层（popover）：问号所在的那一栏自己是一层，写在里面的 z-index 再大也出不去，会被画在外面的介绍气泡盖住。
 * `more` 是说明底下的一个链接，点了去看更长的那一篇；说明先收起来。它和问号一样用 span，锁住的表单里也点得动。 */
export function HelpTip({ topic, label, more }: { topic: HelpTopic; label?: string; more?: HelpMore | undefined }) {
  const entry = helpText[topic];
  const id = useId(), anchor = useRef<HTMLSpanElement>(null), button = useRef<HTMLSpanElement>(null), bubble = useRef<HTMLSpanElement>(null), returning = useRef(false);
  const [pinned, setPinned] = useState(false), [hovered, setHovered] = useState(false);
  const [place, setPlace] = useState<CSSProperties>({});
  const open = pinned || hovered;
  useLayoutEffect(() => {
    if (!open || !anchor.current) return;
    // Fixed to the viewport so a scrolling side panel never clips it.
    const rect = anchor.current.getBoundingClientRect(), width = 280, room = globalThis.innerWidth || 1024;
    setPlace({ top: rect.bottom + 6, left: Math.max(8, Math.min(rect.left - width / 2 + rect.width / 2, room - width - 8)), width });
    if (topLayer()) bubble.current?.showPopover();
  }, [open]);
  useEffect(() => {
    if (!pinned) return;
    const close = (event: globalThis.MouseEvent) => { if (!anchor.current?.contains(event.target as Node)) setPinned(false); };
    globalThis.document.addEventListener('mousedown', close);
    return () => globalThis.document.removeEventListener('mousedown', close);
  }, [pinned]);
  const stop = (event: MouseEvent | KeyboardEvent) => { event.preventDefault(); event.stopPropagation(); }, hide = () => { setPinned(false); setHovered(false); };
  const toggle = (event: MouseEvent | KeyboardEvent) => { stop(event); setPinned(value => !value); };
  // 看完关掉，焦点会回到问号上：那一次不再弹出说明。
  const follow = (event: MouseEvent | KeyboardEvent) => { stop(event); button.current?.focus({ preventScroll: true }); hide(); returning.current = true; more?.open(); };
  // 焦点从问号走到底下的链接，不算离开。
  const left = (event: FocusEvent<HTMLElement>) => { if (!event.currentTarget.contains(event.relatedTarget)) hide(); };
  return <span ref={anchor} className="help-tip" onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)} onBlur={left}
    onKeyDown={event => { if (event.key === 'Escape' && open) { stop(event); button.current?.focus({ preventScroll: true }); hide(); } }}>
    <span ref={button} role="button" tabIndex={0} className="help-tip-button" aria-label={`说明：${label ?? entry.title}`} aria-expanded={open} {...(open ? { 'aria-describedby': id } : {})}
      onClick={toggle} onFocus={() => { if (!returning.current) setHovered(true); returning.current = false; }} onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') toggle(event); }}>?</span>
    {open && <span ref={bubble} {...(topLayer() ? { popover: 'manual' as const } : {})} className="help-tip-bubble" data-more={Boolean(more)} style={place}>
      <span role="tooltip" id={id} className="help-tip-lines">{entry.lines.map((line, index) => <span key={index}>{line}</span>)}</span>
      {more && <span role="button" tabIndex={0} className="help-tip-more" onMouseDown={event => event.preventDefault()} onClick={follow} onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') follow(event); }}>{more.label}</span>}
    </span>}
  </span>;
}
