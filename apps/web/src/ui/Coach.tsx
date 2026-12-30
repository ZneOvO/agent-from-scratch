import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { clipBox, placeCoach } from './coach-place';
import type { CoachPlace } from './coach-place';
import './coach.css';

export interface CoachMore { readonly label: string; open(): void }
export interface CoachBubbleProps {
  /** 指着谁。每次都现找，设置面板重画以后也认得。找不到、看不见，气泡就先收着。 */
  target(): Element | null;
  kicker?: string | undefined;
  title: string;
  lines: readonly string[];
  /** 正文下面的一个链接，点了去看更长的那一篇。那一篇开着时气泡先收着，关了再出来。 */
  more?: CoachMore | undefined;
  /** 底下一排按钮。 */
  children?: ReactNode;
  /** 按 Esc 走这里。不写就不拦 Esc。 */
  close?(): void;
  /** 学习者自己点开的，焦点放到写了 data-autofocus 的按钮上。自动出来的不抢焦点，免得打断正在填的人。 */
  focus?: boolean;
  /** 工具条优先放上方，左侧列表优先放右方（coach-place.ts）。 */
  prefer?: 'above' | 'right' | undefined;
}

/** 看得见才指：藏在别的标签页里、被展开的引导盖住、上面开着别的弹窗，都算看不见。
 * 自己所在的弹窗还在进场，也等一等：那时弹窗带着位移，画在里面的气泡会摆偏。 */
function shown(element: Element | null): element is Element {
  if (!element?.isConnected || !(element.checkVisibility?.({ visibilityProperty: true }) ?? true)) return false;
  const top = [...document.querySelectorAll('dialog[open]:not([data-leaving])')].at(-1);
  return !top || top.contains(element) && !top.getAnimations?.().some(item => item.playState === 'running');
}
/** 离它最近、内容长了会滚的那一层。 */
function scroller(element: Element): Element | null {
  let box = element.parentElement; while (box && !/auto|scroll/.test(getComputedStyle(box).overflowY)) box = box.parentElement;
  return box;
}
/** 只滚离它最近、能滚的那一层。用 scrollIntoView 会连画布外面的层一起推走。比面板还长的，从头开始看。smooth 是慢慢滚过去：正看着这一页时不要一下跳走。 */
export function bringIntoView(element: Element, smooth = false): void {
  for (let box = scroller(element); box; box = scroller(box)) {
    if (box.scrollHeight <= box.clientHeight) continue;
    const inner = element.getBoundingClientRect(), outer = box.getBoundingClientRect();
    const move = inner.top - outer.top - Math.max(8, (outer.height - inner.height) / 2);
    if (inner.top < outer.top + 8 || inner.bottom > outer.bottom - 8) { if (smooth) box.scrollBy({ top: move, behavior: 'smooth' }); else box.scrollTop += move; }
    return;
  }
}

/**
 * 贴着某一栏的小气泡（docs/plans/browser-only/guide-popups-spec.md 第二节）：介绍这一栏，或者叫人看这一处。
 * 不挡页面，开着时照样能填。被指着的那一块描上边。画在 body 上；那一栏在模态弹窗里时，画在那个弹窗里，不然点不到。
 */
export function CoachBubble({ target, kicker, title, lines, more, children, close, focus = false, prefer }: CoachBubbleProps) {
  const bubble = useRef<HTMLDivElement>(null), latest = useRef({ target, close, prefer }), tick = useRef(() => {});
  latest.current = { target, close, prefer };
  const [place, setPlace] = useState<(CoachPlace & { host: Element }) | null>(null), visible = useRef(false); visible.current = place !== null;
  useLayoutEffect(() => {
    let frame = 0, lit: Element | null = null, panel: Element | null = null, last = '', host: Element | null = null;
    const light = (element: Element | null) => {
      if (lit === element) return;
      lit?.removeAttribute('data-coached');
      if (lit instanceof HTMLElement) lit.style.removeProperty('--coach-below');
      lit = element; panel = element && scroller(element);
      if (element) { element.setAttribute('data-coached', ''); bringIntoView(element); }
    };
    // 面板会滑进来、会滚、窗口会变，挨个监听容易漏，所以每一帧量一次，变了才重画。
    tick.current = () => {
      const found = latest.current.target(), element = shown(found) ? found : null;
      light(element);
      if (!element) { if (last) { last = ''; host = null; setPlace(null); } return; }
      const whole = element.getBoundingClientRect(), bounds = panel?.getBoundingClientRect();
      const size = { width: bubble.current?.offsetWidth ?? 0, height: bubble.current?.offsetHeight ?? 0 };
      // 指着列表时只用这一栏的空位，右边的引导也得露出来。窄屏在条目下方腾出气泡实际占的高度。
      const besideList = latest.current.prefer === 'right';
      const width = besideList && bounds ? Math.min(bounds.right, window.innerWidth) : window.innerWidth;
      const anchor = bounds ? clipBox(whole, bounds) : whole;
      const next = placeCoach(anchor, size, { width, height: window.innerHeight }, latest.current.prefer);
      if (besideList && element instanceof HTMLElement) {
        const gap = next.side === 'below' ? `${Math.ceil(next.top - anchor.bottom + size.height + 12)}px` : '';
        if (element.style.getPropertyValue('--coach-below') !== gap) element.style.setProperty('--coach-below', gap);
      }
      const at = element.closest('dialog[open]') ?? document.body, key = JSON.stringify(next);
      if (key !== last || at !== host) { last = key; host = at; setPlace({ ...next, host: at }); }
    };
    const loop = () => { tick.current(); frame = requestAnimationFrame(loop); };
    loop();
    return () => { cancelAnimationFrame(frame); light(null); };
  }, []);
  // 气泡刚画出来、或者换了一段字，高度才量得准：当场再摆一次，不闪。
  useLayoutEffect(() => { tick.current(); }, [place?.host, title]);
  useEffect(() => { if (focus && place) bubble.current?.querySelector<HTMLElement>('[data-autofocus]')?.focus({ preventScroll: true }); }, [focus, place !== null]);
  // Esc 一次只退一层：先收气泡，再关设置。
  useEffect(() => {
    const escape = (event: KeyboardEvent) => { if (event.key !== 'Escape' || !visible.current || !latest.current.close) return; event.preventDefault(); event.stopPropagation(); latest.current.close(); };
    window.addEventListener('keydown', escape, true); return () => window.removeEventListener('keydown', escape, true);
  }, []);
  if (!place) return null;
  return createPortal(<div ref={bubble} className="coach-bubble" role="dialog" aria-label={`介绍：${title}`} data-side={place.side} style={{ left: place.left, top: place.top, '--coach-arrow': `${place.arrow}px` } as React.CSSProperties}
    onKeyDown={event => event.stopPropagation()}>
    <div aria-live="polite" aria-atomic="true">{kicker && <small>{kicker}</small>}<h4>{title}</h4>{lines.map(line => <p key={line}>{line}</p>)}</div>
    {more && <button type="button" className="coach-more" onClick={more.open}>{more.label}</button>}
    {children && <footer>{children}</footer>}
  </div>, place.host);
}

export interface CoachStop { readonly key: string; readonly title: string; readonly lines: readonly string[]; readonly more?: CoachMore }
export interface CoachTourProps {
  stops: readonly CoachStop[];
  /** 现在介绍到第几个，从 0 数。 */
  at: number;
  find(key: string): Element | null;
  go(at: number): void;
  /** 看完、不看了，都走这里。 */
  finish(): void;
  focus?: boolean;
}
/** 一栏一栏地介绍。没填也能往下翻，随时能不看。 */
export function CoachTour({ stops, at, find, go, finish, focus = false }: CoachTourProps) {
  const stop = stops[at]; if (!stop) return null;
  const last = at === stops.length - 1;
  return <CoachBubble target={() => find(stop.key)} kicker={`${at + 1} / ${stops.length}`} title={stop.title} lines={stop.lines} more={stop.more} close={finish} focus={focus}>
    <button key="skip" type="button" className="coach-skip" onClick={finish}>不看了</button>
    {at > 0 && <button key="back" type="button" onClick={() => go(at - 1)}>上一栏</button>}
    <button key="next" type="button" className="primary" data-autofocus onClick={() => last ? finish() : go(at + 1)}>{last ? '知道了' : '下一栏'}</button>
  </CoachBubble>;
}
