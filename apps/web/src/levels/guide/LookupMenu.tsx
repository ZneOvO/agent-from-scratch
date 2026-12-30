import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { Icon } from '../../ui/Icon';
import type { IconName } from '../../ui/Icon';
import { groupLookup } from '../canvas/lookup';
import type { LookupEntry, LookupGroup } from '../canvas/lookup';
import { RealProductsDialog } from './RealProducts';
import type { RealProducts } from './real-products';
import './guide-shared.css';

const groupIcons: Record<LookupGroup, IconName> = {
  '常见的词': 'book', '这一关': 'compass', '接上模型': 'phone', '花钱和 token': 'sliders', '画布和组件': 'component', '组件': 'component',
};

// 标题和分组都没命中时，在目录里给出匹配的那一小段。搜索词按普通文本处理。
function searchEntries(entries: readonly LookupEntry[], term: string) {
  const excerpts = new Map<LookupEntry, string>();
  if (!term) return { results: entries, excerpts };
  const includes = (text: string) => text.toLowerCase().includes(term);
  const results = entries.filter(entry => {
    if (includes(entry.title) || includes(entry.group ?? '这一关')) return true;
    const text = [entry.text, ...entry.more ?? [], ...entry.links?.map(link => link.name) ?? []].find(includes);
    if (!text) return false;
    const index = text.toLowerCase().indexOf(term), start = Math.max(0, index - 7), end = index + term.length + 11;
    excerpts.set(entry, (start ? '…' : '') + text.slice(start, end) + (end < text.length ? '…' : ''));
    return true;
  });
  return { results, excerpts };
}

function highlight(text: string, term: string) {
  const start = term ? text.toLowerCase().indexOf(term) : -1;
  if (start < 0) return text;
  const end = start + term.length;
  return <>{text.slice(0, start)}<mark>{text.slice(start, end)}</mark>{text.slice(end)}</>;
}

/** 一条的正文：几段话，最后是网址。网址在新标签页打开，随手查留在原处。 */
export function EntryWords({ entry, term = '' }: { entry: LookupEntry; term?: string }) {
  return <>
    <p className="guide-lookup-lead">{highlight(entry.text, term)}</p>
    {entry.more?.map((words, index) => <p key={index}>{highlight(words, term)}</p>)}
    {entry.links && <ul className="guide-lookup-links">{entry.links.map(link => <li key={link.href}><a href={link.href} target="_blank" rel="noreferrer"><span>{highlight(link.name, term)}</span>{link.english && <small>英文</small>}<Icon name="external" size={13} /></a></li>)}</ul>}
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
  const [query, setQuery] = useState(''), search = useRef<HTMLInputElement>(null);
  const box = useRef<HTMLDivElement>(null), toggle = useRef<HTMLButtonElement>(null), page = useRef<HTMLDivElement>(null), id = useId();
  // 从目录的哪一行、滚到哪里翻过去的，翻回来还在那里。
  const from = useRef<{ title: string; top: number } | null>(null);
  const current = entries.find(entry => entry.title === shown) ?? null;
  const term = query.trim().toLowerCase();
  const { results, excerpts } = searchEntries(entries, term);
  const close = () => { setOpen(false); setShown(null); setQuery(''); from.current = null; };
  const filter = (text: string) => { setQuery(text); if (page.current) page.current.scrollTop = 0; };
  const turnTo = (title: string) => { from.current = { title, top: page.current?.scrollTop ?? 0 }; setShown(title); };
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => { if (event.target instanceof Node && !box.current?.contains(event.target)) close(); };
    // 开着剧情这类弹窗时不抢它的 Esc。
    const escape = (event: KeyboardEvent) => { if (event.key !== 'Escape' || event.isComposing || document.querySelector('dialog[open]')) return; event.preventDefault(); event.stopPropagation(); close(); toggle.current?.focus(); };
    window.addEventListener('pointerdown', outside, true); window.addEventListener('keydown', escape, true);
    return () => { window.removeEventListener('pointerdown', outside, true); window.removeEventListener('keydown', escape, true); };
  }, [open]);
  // 翻过去、翻回来，点过的那个按钮就不在了：键盘的焦点跟着走，不掉回页面开头。
  useLayoutEffect(() => {
    const panel = page.current, start = from.current;
    if (!panel || !start) return;
    panel.scrollTop = shown ? 0 : start.top;
    const row = shown ? panel.querySelector('.guide-lookup-back') : [...panel.querySelectorAll('.guide-lookup-row')].find(button => button.getAttribute('aria-label') === start.title);
    if (row instanceof HTMLElement) row.focus({ preventScroll: true });
    if (!shown) from.current = null;
  }, [shown]);
  return <>
    <div ref={box} className="guide-lookup">
      <button ref={toggle} type="button" className="guide-lookup-toggle" aria-expanded={open} {...(open ? { 'aria-controls': `${id}-panel` } : {})} onClick={() => open ? close() : setOpen(true)}>
        <Icon name="book" size={14} />随手查
      </button>
      {open && <div ref={page} id={`${id}-panel`} className="guide-lookup-panel" role="region" aria-label="随手查" data-page={current ? 'entry' : 'list'}>{current
        ? <article data-group={current.group ?? '这一关'}>
          <div className="guide-lookup-nav">
            <button type="button" className="guide-lookup-back" onClick={() => setShown(null)}><Icon name="arrowLeft" size={15} />全部条目</button>
            <span><Icon name={groupIcons[current.group ?? '这一关']} size={14} />{current.group ?? '这一关'}</span>
          </div>
          <h3>{highlight(current.title, term)}</h3><EntryWords entry={current} term={term} />
        </article>
        // 不用 section：style.css 给每个 section 都加了边框和内边距。
        : <>
          <div className="guide-lookup-search">
            <div>
              <Icon name="search" size={17} />
              <input ref={search} aria-label="搜索随手查" placeholder="搜索标题或正文" value={query} onChange={event => filter(event.target.value)} />
              <span role="status">{results.length} 条</span>
              {query && <button type="button" aria-label="清空搜索" onClick={() => { filter(''); search.current?.focus(); }}><Icon name="close" size={15} /></button>}
            </div>
          </div>
          {!results.length && <div className="guide-lookup-empty"><Icon name="search" size={24} /><strong>没有找到相关条目</strong>换个关键词试试</div>}
          {groupLookup(results).map(group => <div key={group.name} className="guide-lookup-group" data-group={group.name}>
            <h3><Icon name={groupIcons[group.name]} size={16} /><span>{highlight(group.name, term)}</span></h3>
            <ul>{group.entries.map(entry => {
              const excerpt = excerpts.get(entry);
              return <li key={entry.title}>
                <button type="button" className="guide-lookup-row" aria-label={entry.title} onClick={() => entry.products ? setProducts(entry.products) : turnTo(entry.title)}>
                  <span>{highlight(entry.title, term)}{excerpt && <small>{highlight(excerpt, term)}</small>}</span>
                  <Icon name="chevronRight" size={15} />
                </button>
              </li>;
            })}</ul>
          </div>)}
        </>}
      </div>}
      {products && <RealProductsDialog about={products} close={() => setProducts(null)} />}
    </div>
    <button type="button" className="guide-lookup-toggle" onClick={() => { close(); replayOpening(); }}><Icon name="refresh" size={14} />重看开场</button>
  </>;
}
