import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { Icon } from '../../ui/Icon';
import { groupLookup } from '../canvas/lookup';
import type { LookupEntry } from '../canvas/lookup';
import { RealProductsDialog } from './RealProducts';
import type { RealProducts } from './real-products';
import './guide-shared.css';

/** 一条的正文：几段话，最后是网址。网址在新标签页打开，随手查留在原处。 */
export function EntryWords({ entry }: { entry: LookupEntry }) {
  return <>
    {[entry.text, ...entry.more ?? []].map((words, index) => <p key={index}>{words}</p>)}
    {entry.links && <ul className="guide-lookup-links">{entry.links.map(link => <li key={link.href}><a href={link.href} target="_blank" rel="noreferrer"><span>{link.name}</span>{link.english && <small>英文</small>}</a></li>)}</ul>}
  </>;
}

/**
 * 引导头部的两个按钮：“随手查”和“重看开场”。画布关和会话关共用。
 * 随手查点开是一页，占满头部以下：先是分好组的目录，点一条翻到那一条，“全部条目”翻回来。
 * 样式是负责人 2026-12-22 从三种里选的（docs/plans/learner-experience/experience-interview.md 第九节第 5 条）。
 * 讲真实产品怎么做的几条不翻页，点了打开和任务上那个按钮一样的弹窗，关掉还在目录这一行。
 * 点引导外面、按 Esc 或者再点一下按钮就收起来。
 */
export function LookupMenu({ entries, replayOpening }: { entries: readonly LookupEntry[]; replayOpening(): void }) {
  const [open, setOpen] = useState(false), [shown, setShown] = useState<string | null>(null), [products, setProducts] = useState<RealProducts | null>(null);
  const box = useRef<HTMLDivElement>(null), toggle = useRef<HTMLButtonElement>(null), page = useRef<HTMLDivElement>(null), id = useId();
  // 从目录的哪一行、滚到哪里翻过去的，翻回来还在那里。
  const from = useRef<{ title: string; top: number } | null>(null);
  const current = entries.find(entry => entry.title === shown) ?? null;
  const close = () => { setOpen(false); setShown(null); from.current = null; };
  const turnTo = (title: string) => { from.current = { title, top: page.current?.scrollTop ?? 0 }; setShown(title); };
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => { if (event.target instanceof Node && !box.current?.contains(event.target)) close(); };
    // 开着剧情这类弹窗时不抢它的 Esc。
    const escape = (event: KeyboardEvent) => { if (event.key !== 'Escape' || document.querySelector('dialog[open]')) return; event.preventDefault(); event.stopPropagation(); close(); toggle.current?.focus(); };
    window.addEventListener('pointerdown', outside, true); window.addEventListener('keydown', escape, true);
    return () => { window.removeEventListener('pointerdown', outside, true); window.removeEventListener('keydown', escape, true); };
  }, [open]);
  // 翻过去、翻回来，点过的那个按钮就不在了：键盘的焦点跟着走，不掉回页面开头。
  useLayoutEffect(() => {
    const panel = page.current, start = from.current;
    if (!panel || !start) return;
    panel.scrollTop = shown ? 0 : start.top;
    const buttons = [...panel.querySelectorAll<HTMLElement>('button')];
    (shown ? buttons[0] : buttons.find(button => button.textContent === start.title))?.focus({ preventScroll: true });
    if (!shown) from.current = null;
  }, [shown]);
  return <>
    <div ref={box} className="guide-lookup">
      <button ref={toggle} type="button" className="guide-lookup-toggle" aria-expanded={open} {...(open ? { 'aria-controls': `${id}-panel` } : {})} onClick={() => open ? close() : setOpen(true)}>
        <Icon name="book" size={14} />随手查
      </button>
      {open && <div ref={page} id={`${id}-panel`} className="guide-lookup-panel" role="region" aria-label="随手查" data-page={current ? 'entry' : 'list'}>{current
        ? <article>
          <button type="button" className="guide-lookup-back" onClick={() => setShown(null)}><Icon name="chevronRight" size={14} />全部条目</button>
          <h3>{current.title}</h3><EntryWords entry={current} />
        </article>
        // 不用 section：style.css 给每个 section 都加了边框和内边距。
        : groupLookup(entries).map(group => <div key={group.name} className="guide-lookup-group">
          <h3>{group.name}</h3>
          <ul>{group.entries.map(entry => <li key={entry.title}><button type="button" className="guide-lookup-row" onClick={() => entry.products ? setProducts(entry.products) : turnTo(entry.title)}><span>{entry.title}</span><Icon name="chevronRight" size={14} /></button></li>)}</ul>
        </div>)}
      </div>}
      {products && <RealProductsDialog about={products} close={() => setProducts(null)} />}
    </div>
    <button type="button" className="guide-lookup-toggle" onClick={() => { close(); replayOpening(); }}><Icon name="refresh" size={14} />重看开场</button>
  </>;
}
