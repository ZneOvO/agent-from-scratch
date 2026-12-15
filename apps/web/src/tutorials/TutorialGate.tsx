import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { RefObject } from 'react';
import { getLevelTutorial } from './catalog';
import { TutorialPlayer } from './TutorialPlayer';
import { tutorialScopeKey } from './progress';
import type { TutorialProgress } from './progress';
import type { TutorialProgressStore } from './progress-store';
import type { SessionControllerState } from '../workspace/session-controller';
import type { PageBridge } from '../workspace/page-bridge';
import { Icon } from '../ui/Icon';
import './gate.css';

/** A terminal Run can remain visible. Only settled permissions, not its presence, mean idle. */
export function sessionTutorialReady(state: SessionControllerState | undefined, loading: boolean) {
  return !loading && !!state && ['idle', 'paused'].includes(state.phase) && state.canEdit && !state.activeSession && !state.recoveryStage && !state.hasUnsavedResults;
}
export function useWorkspaceTutorial(store: TutorialProgressStore, identity: { workspaceId: string; origin: string } | undefined, levelId: string | undefined, entry: number, deferRequired: boolean, onRequiredExit: () => void, optionalBlocked = false) {
  const tutorial = getLevelTutorial(levelId ?? '');
  const scope = useMemo(() => identity && tutorial ? { workspaceId: identity.workspaceId, origin: identity.origin, levelId: tutorial.levelId, introRevision: tutorial.introRevision } : undefined, [identity?.workspaceId, identity?.origin, tutorial]);
  const key = scope ? tutorialScopeKey(scope) : '';
  const subscribe = useCallback((listener: () => void) => scope ? store.subscribe(scope, listener) : () => {}, [store, scope]);
  const snapshot = useSyncExternalStore(subscribe, useCallback(() => scope ? store.getSnapshot(scope) : undefined, [store, scope]));
  useEffect(() => { if (scope && tutorial) void store.load(scope, tutorial); }, [store, scope, tutorial]);
  useEffect(() => {
    const before = (event: BeforeUnloadEvent) => { if (snapshot && snapshot.persistence !== 'saved') event.preventDefault(); };
    window.addEventListener('beforeunload', before); return () => window.removeEventListener('beforeunload', before);
  }, [snapshot]);
  const [exited, setExited] = useState('');
  const openSequence = useRef(0);
  const [optional, setOptional] = useState<{ key: string; requestId: number; mode: 'intro' | 'more'; target?: { topicId: string; requestId: number } }>();
  const token = `${key}:${entry}`;
  // Leaving a scope closes its optional reading session; returning never reopens an old modal.
  useEffect(() => { setOptional(undefined); }, [key]);
  const required = !!levelId && !snapshot?.progress.completedAt;
  const mandatoryOpen = required && !!snapshot && !deferRequired && exited !== token;
  const chosen = optional?.key === key ? optional : undefined;
  const modalOpen = !!tutorial && !!snapshot && (mandatoryOpen || !!chosen);
  const save = (progress: TutorialProgress) => { if (scope && tutorial) void store.save(scope, tutorial, progress); };
  const retry = () => { if (scope) void store.retry(scope); };
  const openMore = (topicId?: string) => { if (required || !tutorial || optionalBlocked) return; const requestId = ++openSequence.current; setOptional({ key, requestId, mode: 'more', ...(topicId ? { target: { topicId, requestId } } : {}) }); };
  return { tutorial, snapshot, optionalBlocked, required, modalOpen, suspended: required || modalOpen, deferred: required && deferRequired,
    mode: mandatoryOpen ? 'intro' as const : chosen?.mode ?? 'intro' as const, target: chosen?.target,
    key, openRequestId: chosen?.requestId, save, retry, openMore,
    openIntro: () => { if (optionalBlocked) return; if (required) setExited(''); else setOptional({ key, requestId: ++openSequence.current, mode: 'intro' }); },
    complete: () => setOptional(undefined),
    exit: () => { setOptional(undefined); if (required) { setExited(token); onRequiredExit(); } },
  };
}
export type WorkspaceTutorial = ReturnType<typeof useWorkspaceTutorial>;
const browserVisible = () => true;
const noHostSubscription = () => () => {};
export function TutorialEntry({ gate, compact = false }: { gate: WorkspaceTutorial; compact?: boolean }) {
  if (!gate.tutorial) return null;
  const attributes = { 'data-level': gate.tutorial.levelId, 'data-ready': !!gate.snapshot, 'data-required': gate.required, 'data-persistence': gate.snapshot?.persistence ?? 'loading' };
  const controls = <>
      <strong>{gate.tutorial.title}</strong>
      <button onClick={() => gate.openMore()} disabled={gate.required || gate.optionalBlocked}>更多教学</button>
      <button onClick={gate.openIntro} disabled={!gate.snapshot || gate.deferred || gate.optionalBlocked}>{gate.required ? '继续入场教学' : '重看入场教学'}</button>
      {gate.required && <span role="status">{!gate.snapshot ? '正在恢复阅读位置…' : gate.deferred ? '先处理活动任务或恢复状态；空闲后阅读本关入场教学。' : `读完本关 ${gate.tutorial.intro.length} 页并点击开始后，可以操作本关。`}</span>}
      {gate.snapshot?.persistence === 'saving' && <span role="status">正在保存阅读进度…</span>}
      {gate.snapshot?.persistence === 'error' && <span className="tutorial-save-error" role="alert">{gate.snapshot.message} 本次阅读仍保留在当前会话。<button onClick={gate.retry}>重试保存阅读进度</button></span>}
  </>;
  if (compact) return <details className="tutorial-entry workbench-menu" {...attributes}
    onBlur={event => {
      const next = event.relatedTarget;
      if (next instanceof Element && !event.currentTarget.contains(next) && !next.closest('dialog')) event.currentTarget.open = false;
    }} onKeyDown={event => {
      if (event.key === 'Escape' && event.currentTarget.open) {
        event.preventDefault(); event.stopPropagation(); event.currentTarget.open = false; event.currentTarget.querySelector('summary')?.focus();
      }
    }}>
    <summary><Icon name="book" />教学</summary><div>{controls}</div>
  </details>;
  return <aside className="tutorial-entry" aria-label="本关教学" {...attributes}>{controls}</aside>;
}
export function TutorialGate({ gate, directoryRef, bridge, compact = false }: { gate: WorkspaceTutorial; directoryRef: RefObject<HTMLButtonElement | null>; bridge?: PageBridge; compact?: boolean }) {
  const visible = useSyncExternalStore(bridge?.subscribeTutorialVisibility ?? noHostSubscription, bridge?.getTutorialVisibility ?? browserVisible);
  if (!gate.tutorial) return null;
  return <>
    {!compact && <TutorialEntry gate={gate} />}
    {gate.modalOpen && gate.snapshot && <TutorialPlayer key={`${gate.key}:${gate.openRequestId ?? 'required'}`} visible={visible} tutorial={gate.tutorial} mode={gate.mode} progress={gate.snapshot.progress} persistence={gate.snapshot.persistence} persistenceMessage={gate.snapshot.message} onProgressChange={gate.save} onRetrySave={gate.retry} onComplete={gate.complete} onExit={gate.exit} {...(gate.target ? { target: gate.target } : {})} {...(gate.required ? { returnFocusRef: directoryRef, exitLabel: '返回目录' } : {})} />}
  </>;
}
