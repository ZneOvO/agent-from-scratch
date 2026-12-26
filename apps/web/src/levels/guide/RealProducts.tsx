// “真实产品怎么看？”：任务标题右边的按钮，和点开的弹窗。两套引导、随手查共用。内容在 real-products.ts。
// 它不是步骤：不打勾，不看也能往下走，做完的任务回头也能点。
import { useState } from 'react';
import type { ReactNode } from 'react';
import { CenterDialog } from '../../ui/CenterDialog';
import { realProductsAt } from './real-products';
import type { RealProducts } from './real-products';
import './real-products.css';

export function RealProductsDialog({ about, close }: { about: RealProducts; close(): void }) {
  // 几条不是同一天核对的，写最早的那天。
  const checked = about.sources.map(source => source.checked).sort()[0];
  // 按键不往外传：外面的引导、设置也听 Esc，一次只关这一层。
  return <div style={{ display: 'contents' }} onKeyDown={event => event.stopPropagation()}><CenterDialog className="real-products" title={`真实产品怎么看：${about.title}`} close={close}>
    <p className="real-products-lead">{about.lead}</p>
    <ul className="real-products-list">{about.sources.map(source => <li key={source.href}>
      <header><h3>{source.product}</h3><a href={source.href} target="_blank" rel="noopener noreferrer">看原文（{source.language}）<span aria-hidden="true">↗</span></a></header>
      <p>{source.words}</p>
      {source.quote ? <blockquote lang="en">“{source.quote}”</blockquote> : <p className="real-products-section">依据在原文这一节：{source.section}</p>}
    </li>)}</ul>
    <p className="real-products-checked">{checked} 核对过。产品常更新，以原文为准。链接在新标签页打开。</p>
  </CenterDialog></div>;
}

/** 引导里的任务标题。这个任务有得看，右边就多一个按钮。number 是第几个任务，导入也算一个；intro 是这一关有没有导入。 */
export function TaskTitle({ levelId, number, intro, title, children }: { levelId: string; number: number; intro: boolean; title: string; children?: ReactNode }) {
  const [open, setOpen] = useState(false), about = realProductsAt(levelId, number - (intro ? 1 : 0)), heading = <h3>{title}{children}</h3>;
  if (!about) return heading;
  return <>
    <div className="guide-title">{heading}<button type="button" className="real-products-open" onClick={() => setOpen(true)}>真实产品怎么看？</button></div>
    {open && <RealProductsDialog about={about} close={() => setOpen(false)} />}
  </>;
}
