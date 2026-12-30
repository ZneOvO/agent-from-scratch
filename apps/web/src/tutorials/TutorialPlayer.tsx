import { useEffect, useId, useRef, useState } from 'react';
import type { LevelTutorial, TutorialLocation } from './schema';
import { canCompleteIntro, canNavigateIntro, completeIntro, markIntroPageVisible, navigateIntro } from './progress';
import type { TutorialProgress } from './progress';
import type { TutorialPersistence } from './progress-store';
import { TutorialMedia } from './TutorialMedia';
import type { TutorialMediaEvent } from './TutorialMedia';
import { Icon } from '../ui/Icon';
import { setReduceMotion, useExit, useReduceMotionChoice } from '../ui/motion';
import '../workshop-tokens.css';
import './tutorials.css';

export interface TutorialPlayerProps {
  tutorial: LevelTutorial;
  mode: 'intro' | 'more';
  progress: TutorialProgress;
  onProgressChange(progress: TutorialProgress): void;
  onPageVisible?(location: TutorialLocation): void;
  onComplete(progress: TutorialProgress): void;
  onExit(reason: 'escape' | 'close'): void;
  /** Remains mounted while the host is hidden; false stops playback and visibility credit. */
  visible?: boolean;
  /** Change requestId to open a diagnostic topic again, including the same topic. */
  target?: { topicId: string; pageId?: string; requestId: string | number };
  persistence?: TutorialPersistence;
  persistenceMessage?: string | null;
  onRetrySave?(): void;
  /** For required intro, supply a directory control, never an unread workbench control. */
  returnFocusRef?: { readonly current: HTMLElement | null };
  exitLabel?: string;
  completeLabel?: string;
  onMediaEvent?(event: TutorialMediaEvent & { pageId: string }): void;
}
export function TutorialPlayer(props: TutorialPlayerProps) {
  // Only explicit navigation starts a new display session, never saving, polling or host visibility.
  return <PlayerSession key={`${props.tutorial.levelId}:${props.tutorial.introRevision}:${props.mode}:${props.target?.requestId ?? ''}`} {...props} />;
}
function PlayerSession(props: TutorialPlayerProps) {
  const { tutorial, progress, mode } = props;
  const dialog = useRef<HTMLDialogElement>(null), leaving = useExit(dialog), pagePanel = useRef<HTMLElement>(null), heading = useRef<HTMLHeadingElement>(null);
  const callbacks = useRef(props); callbacks.current = props;
  const id = useId();
  const [cursor, setCursor] = useState(() => {
    const topic = tutorial.topics.find(value => value.id === props.target?.topicId) ?? tutorial.topics[0]!;
    const page = topic.slides.find(value => value.id === props.target?.pageId) ?? topic.slides[0]!;
    return { topicId: topic.id, pageId: mode === 'intro' ? progress.completedAt ? tutorial.intro[0]!.id : progress.currentPageId : page.id };
  });
  const [pageReadyId, setPageReadyId] = useState<string | null>(null);
  const [documentVisible, setDocumentVisible] = useState(() => document.visibilityState !== 'hidden');
  const [prefersReduced, setPrefersReduced] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  // The checkbox speaks for the whole page, not only for this player.
  const reduceOverride = useReduceMotionChoice();
  const reducedMotion = reduceOverride ?? prefersReduced;
  const active = props.visible !== false && documentVisible;
  const topic = tutorial.topics.find(value => value.id === cursor.topicId) ?? tutorial.topics[0]!;
  const pages = mode === 'intro' ? tutorial.intro : topic.slides;
  const index = Math.max(0, pages.findIndex(page => page.id === cursor.pageId)), slide = pages[index]!;
  // Persistence retains resume positions. Only this session's cursor controls what is displayed.
  const displayedProgress = { ...progress, currentPageId: slide.id };
  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const modal = dialog.current;
    if (modal && !modal.open) modal.showModal();
    heading.current?.focus();
    const onVisibility = () => setDocumentVisible(document.visibilityState !== 'hidden');
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onMotion = () => setPrefersReduced(mediaQuery.matches);
    document.addEventListener('visibilitychange', onVisibility); mediaQuery.addEventListener('change', onMotion);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility); mediaQuery.removeEventListener('change', onMotion);
      modal?.close();
      const target = callbacks.current.returnFocusRef?.current ?? opener;
      if (target?.isConnected && !target.closest('[inert]')) target.focus({ preventScroll: true });
    };
  }, []);
  useEffect(() => { const content = pagePanel.current?.querySelector('.tutorial-content'); if (content) content.scrollTop = 0; }, [slide.id]);
  useEffect(() => {
    if (!active || pageReadyId !== slide.id) return;
    let second = 0;
    const first = requestAnimationFrame(() => { second = requestAnimationFrame(() => {
      if (callbacks.current.visible === false || !dialog.current?.open || document.visibilityState === 'hidden' || !pagePanel.current?.getClientRects().length) return;
      const current = callbacks.current;
      if (mode === 'intro') {
        const next = markIntroPageVisible(tutorial, current.progress, slide.id);
        if (next !== current.progress) current.onProgressChange(next);
        current.onPageVisible?.({ mode, pageId: slide.id });
      } else current.onPageVisible?.({ mode, topicId: topic.id, pageId: slide.id });
    }); });
    return () => { cancelAnimationFrame(first); cancelAnimationFrame(second); };
  }, [active, pageReadyId, slide.id, mode, topic.id, tutorial]);
  function go(targetIndex: number, kind: 'step' | 'jump') {
    const target = pages[targetIndex]; if (!target) return;
    if (mode === 'intro') {
      if (!canNavigateIntro(tutorial, displayedProgress, target.id, kind)) return;
      setCursor({ topicId: topic.id, pageId: target.id });
      props.onProgressChange(navigateIntro(tutorial, displayedProgress, target.id, kind));
    } else {
      setCursor({ topicId: topic.id, pageId: target.id });
      props.onProgressChange({ ...progress, topicPageIds: { ...progress.topicPageIds, [topic.id]: target.id } });
    }
  }
  function chooseTopic(id: string) {
    const next = tutorial.topics.find(value => value.id === id);
    if (next) setCursor({ topicId: next.id, pageId: next.slides[0]!.id });
  }
  const nextPage = pages[index + 1];
  const canNext = Boolean(nextPage && (mode === 'more' || canNavigateIntro(tutorial, displayedProgress, nextPage.id, 'step')));
  function finish() {
    if (!canCompleteIntro(tutorial, displayedProgress)) return;
    const next = completeIntro(tutorial, displayedProgress); props.onProgressChange(next); props.onComplete(next);
  }
  return <dialog ref={leaving} className="tutorial-player" data-layout={slide.layout ?? 'wide'} aria-labelledby={`${id}-title`} onCancel={event => { event.preventDefault(); props.onExit('escape'); }} onKeyDown={event => {
    event.stopPropagation();
    if (['ArrowLeft', 'ArrowRight'].includes(event.key) && !(event.target as HTMLElement).closest('input,textarea,select,[role="tablist"]')) {
      event.preventDefault(); go(index + (event.key === 'ArrowRight' ? 1 : -1), 'step'); return;
    }
    if (event.key !== 'Tab') return;
    const elements = [...event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled):not([tabindex="-1"]),summary,input:not(:disabled),[tabindex="0"]')].filter(element => !element.closest('[hidden]') && element.getClientRects().length > 0);
    const first = elements[0], last = elements.at(-1), current = document.activeElement;
    if (event.shiftKey && (current === first || !elements.includes(current as HTMLElement))) { event.preventDefault(); last?.focus(); }
    else if (!event.shiftKey && current === last) { event.preventDefault(); first?.focus(); }
  }}>
    <div className="tutorial-shell">
      <header className="tutorial-heading"><span className="station-symbol"><Icon name="book" size={21} /></span><div><p>{tutorial.title} · {mode === 'intro' ? progress.completedAt ? '重看入门' : '入门导览' : '更多教学'}</p><h2 ref={heading} tabIndex={-1} id={`${id}-title`}>{mode === 'intro' ? `开始之前 · 共 ${pages.length} 页` : topic.title}</h2></div><button className="tutorial-close" onClick={() => props.onExit('close')}>{props.exitLabel ?? (mode === 'intro' && !progress.completedAt ? '返回目录' : '关闭教学')}<Icon name="close" /></button></header>
      {mode === 'more' && <div className="tutorial-topic-container"><nav className="tutorial-topics" role="tablist" aria-label={`${tutorial.title}教学主题`} onKeyDown={event => {
        if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
        event.preventDefault();
        const current = tutorial.topics.findIndex(value => value.id === topic.id);
        const next = event.key === 'Home' ? 0 : event.key === 'End' ? tutorial.topics.length - 1 : (current + (event.key === 'ArrowRight' ? 1 : -1) + tutorial.topics.length) % tutorial.topics.length;
        chooseTopic(tutorial.topics[next]!.id); event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus();
      }}>{tutorial.topics.map((value, i) => <button id={`${id}-tab-${value.id}`} key={value.id} role="tab" aria-selected={value.id === topic.id} aria-controls={`${id}-panel`} tabIndex={value.id === topic.id ? 0 : -1} onClick={() => chooseTopic(value.id)}><span>{String(i + 1).padStart(2, '0')}</span>{value.title}</button>)}</nav></div>}
      <section ref={pagePanel} className="tutorial-page" id={`${id}-panel`} role={mode === 'more' ? 'tabpanel' : 'region'} aria-labelledby={mode === 'more' ? `${id}-tab-${topic.id}` : `${id}-slide`} data-page-id={slide.id} data-layout={slide.layout ?? 'wide'}>
        <div className="tutorial-page-title"><span>{mode === 'intro' ? `入门 ${index + 1}` : `操作 ${index + 1}`}</span><h3 id={`${id}-slide`}>{slide.title}</h3><label className="tutorial-reduce"><input type="checkbox" checked={reducedMotion} onChange={event => setReduceMotion(event.target.checked)} />减少动态效果</label></div>
        <div className="tutorial-content"><div key={slide.id} className="tutorial-reading"><TutorialMedia media={slide.media} active={active} reducedMotion={reducedMotion} onReady={() => setPageReadyId(slide.id)} onEvent={event => callbacks.current.onMediaEvent?.({ ...event, pageId: slide.id })} />
        <div className="tutorial-explanation">{slide.body.map((paragraph, i) => { const colon = paragraph.indexOf('：'), labelled = slide.layout === 'split' && colon > 0 && colon < 9; return <p key={i}>{labelled ? <><strong>{paragraph.slice(0, colon)}</strong><span>{paragraph.slice(colon + 1)}</span></> : paragraph}</p>; })}</div></div>
        {slide.notice && <p className="tutorial-notice">{slide.notice}</p>}</div>
      </section>
      {props.persistence === 'error' && <div className="tutorial-save-error" role="status"><span>{props.persistenceMessage ?? '阅读记录未保存，下次可能需重读。当前会话可继续学习。'}</span>{props.onRetrySave && <button onClick={props.onRetrySave}>重试保存</button>}</div>}
      <footer className="tutorial-footer" aria-label="教学翻页"><button disabled={index === 0} onClick={() => go(index - 1, 'step')}>← 上一页</button><div className="tutorial-pagination"><div className="tutorial-dots">{pages.map((page, i) => <button key={page.id} aria-label={`第 ${i + 1} 页：${page.title}`} aria-current={i === index ? 'step' : undefined} disabled={mode === 'intro' && i !== index && !canNavigateIntro(tutorial, displayedProgress, page.id, 'jump')} onClick={() => go(i, 'jump')}><span /></button>)}</div><span>{index + 1} / {pages.length}{mode === 'intro' && !progress.completedAt ? ' · 看完就可以开始' : ''}</span></div><div className="tutorial-forward">{index < pages.length - 1 ? <button className="tutorial-primary" disabled={!canNext} onClick={() => go(index + 1, 'step')}>下一页 →</button> : mode === 'intro' ? <button className="tutorial-primary" disabled={!canCompleteIntro(tutorial, displayedProgress)} onClick={finish}>{props.completeLabel ?? (progress.completedAt ? '返回工作台' : '开始搭建')}</button> : <button className="tutorial-primary" onClick={() => props.onExit('close')}>完成阅读</button>}</div></footer>
    </div>
  </dialog>;
}
