import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties, KeyboardEvent, MouseEvent } from 'react';
import { helpText } from './help-text';
import type { HelpTopic } from './help-text';
import './ui.css';

/** A circled “?” beside a field. Hover or focus shows the explanation; a click keeps it open.
 * It is a span, not a button, so a disabled fieldset around a locked form does not silence it,
 * and a click inside a <label> neither toggles nor focuses the field it explains. */
export function HelpTip({ topic, label }: { topic: HelpTopic; label?: string }) {
  const entry = helpText[topic];
  const id = useId(), anchor = useRef<HTMLSpanElement>(null);
  const [pinned, setPinned] = useState(false), [hovered, setHovered] = useState(false);
  const [place, setPlace] = useState<CSSProperties>({});
  const open = pinned || hovered;
  useLayoutEffect(() => {
    if (!open || !anchor.current) return;
    // Fixed to the viewport so a scrolling side panel never clips it.
    const rect = anchor.current.getBoundingClientRect(), width = 280, room = globalThis.innerWidth || 1024;
    setPlace({ top: rect.bottom + 6, left: Math.max(8, Math.min(rect.left - width / 2 + rect.width / 2, room - width - 8)), width });
  }, [open]);
  useEffect(() => {
    if (!pinned) return;
    const close = (event: globalThis.MouseEvent) => { if (!anchor.current?.contains(event.target as Node)) setPinned(false); };
    globalThis.document.addEventListener('mousedown', close);
    return () => globalThis.document.removeEventListener('mousedown', close);
  }, [pinned]);
  const toggle = (event: MouseEvent | KeyboardEvent) => { event.preventDefault(); event.stopPropagation(); setPinned(value => !value); };
  return <span ref={anchor} className="help-tip" onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}>
    <span role="button" tabIndex={0} className="help-tip-button" aria-label={`说明：${label ?? entry.title}`} aria-expanded={open} {...(open ? { 'aria-describedby': id } : {})}
      onClick={toggle} onFocus={() => setHovered(true)} onBlur={() => { setHovered(false); setPinned(false); }}
      onKeyDown={event => {
        if (event.key === 'Enter' || event.key === ' ') toggle(event);
        else if (event.key === 'Escape' && open) { event.preventDefault(); event.stopPropagation(); setPinned(false); setHovered(false); }
      }}>?</span>
    {open && <span role="tooltip" id={id} className="help-tip-bubble" style={place}>{entry.lines.map((line, index) => <span key={index}>{line}</span>)}</span>}
  </span>;
}
