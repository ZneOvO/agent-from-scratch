import { useEffect, useId, useRef, useState } from 'react';
import { Icon } from '../../ui/Icon';
import type { LookupEntry } from '../canvas/lookup';
import './guide-shared.css';

/**
 * 引导头部的“随手查”（docs/plans/learner-experience/experience-interview.md 第五节第 14 条）。
 * 点开是一个小面板，一条一行，点一条展开，一次只展开一条；最后一行是“重看开场”。
 * 点面板外面或者按 Esc 就收起来。画布关和会话关共用。
 */
export function LookupMenu({ entries, replayOpening }: { entries: readonly LookupEntry[]; replayOpening(): void }) {
  const [open, setOpen] = useState(false), [shown, setShown] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null), toggle = useRef<HTMLButtonElement>(null), id = useId();
  const close = () => { setOpen(false); setShown(null); };
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => { if (event.target instanceof Node && !box.current?.contains(event.target)) close(); };
    // 开着剧情这类弹窗时不抢它的 Esc。
    const escape = (event: KeyboardEvent) => { if (event.key !== 'Escape' || document.querySelector('dialog[open]')) return; event.preventDefault(); event.stopPropagation(); close(); toggle.current?.focus(); };
    window.addEventListener('pointerdown', outside, true); window.addEventListener('keydown', escape, true);
    return () => { window.removeEventListener('pointerdown', outside, true); window.removeEventListener('keydown', escape, true); };
  }, [open]);
  return <div ref={box} className="guide-lookup">
    <button ref={toggle} type="button" className="guide-lookup-toggle" aria-expanded={open} {...(open ? { 'aria-controls': `${id}-panel` } : {})} onClick={() => open ? close() : setOpen(true)}>
      <Icon name="book" size={14} />随手查
    </button>
    {open && <div id={`${id}-panel`} className="guide-lookup-panel" role="region" aria-label="随手查" data-lookup-open="true">
      <ul>{entries.map((entry, index) => {
        const expanded = shown === entry.title, text = `${id}-${index}`;
        return <li key={entry.title}>
          <button type="button" className="guide-lookup-row" aria-expanded={expanded} {...(expanded ? { 'aria-controls': text } : {})} onClick={() => setShown(expanded ? null : entry.title)}>
            <span>{entry.title}</span><Icon name={expanded ? 'chevronUp' : 'chevronDown'} size={14} />
          </button>
          {expanded && <p id={text}>{entry.text}</p>}
        </li>;
      })}
        <li className="guide-lookup-replay"><button type="button" className="guide-lookup-row" onClick={() => { close(); replayOpening(); }}><span>重看开场</span><Icon name="refresh" size={14} /></button></li>
      </ul>
    </div>}
  </div>;
}
