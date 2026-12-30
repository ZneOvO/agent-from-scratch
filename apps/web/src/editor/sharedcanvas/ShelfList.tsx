import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';

/** 只给折叠的图标补上可见名称。按钮里的原文仍作为无障碍名称，浮签不接管点击或拖动。 */
export function ShelfList({ collapsed, children }: { collapsed: boolean; children: ReactNode }) {
  const [hint, setHint] = useState<{ name: string; left: number; top: number } | null>(null);
  const hide = () => setHint(null);
  const show = (target: EventTarget | null, list?: HTMLDivElement) => {
    const item = target instanceof Element ? target.closest<HTMLButtonElement>('[data-shelf-hint]') : null;
    if (!item?.dataset.shelfHint) return hide();
    const rect = item.getBoundingClientRect();
    const area = list?.getBoundingClientRect();
    if (area && (rect.bottom <= area.top || rect.top >= area.bottom)) return hide();
    setHint({ name: item.dataset.shelfHint, left: rect.right + 17, top: rect.top + rect.height / 2 });
  };
  // Tab 可能先聚焦、再把图标滚进可视区。用滚动后的坐标，越出列表的图标不留浮签。
  const scroll = (list: HTMLDivElement) => {
    show(list.querySelector('[data-shelf-hint]:focus-visible') ?? list.querySelector('[data-shelf-hint]:hover:not(:active)'), list);
  };
  useEffect(() => {
    if (!collapsed) return hide();
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') hide(); };
    window.addEventListener('keydown', escape);
    window.addEventListener('resize', hide);
    return () => { window.removeEventListener('keydown', escape); window.removeEventListener('resize', hide); };
  }, [collapsed]);
  return <div className="canvas-shelf-list"
    onPointerOver={event => { if (collapsed && event.pointerType !== 'touch' && !event.buttons) show(event.target); }}
    onPointerLeave={hide} onPointerDownCapture={hide} onClickCapture={hide}
    onFocus={event => { if (collapsed && event.target.matches(':focus-visible')) show(event.target); }}
    onBlur={hide} onScroll={event => { if (collapsed) scroll(event.currentTarget); }}>
    {children}
    {collapsed && hint && <span className="canvas-shelf-hint" aria-hidden="true" style={{ left: hint.left, top: hint.top }}>{hint.name}</span>}
  </div>;
}
