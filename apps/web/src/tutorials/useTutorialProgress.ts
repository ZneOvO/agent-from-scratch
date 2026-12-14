import { useCallback, useEffect, useMemo, useSyncExternalStore } from 'react';
import type { LevelTutorial } from './schema';
import type { TutorialProgress, TutorialScope } from './progress';
import { tutorialScopeKey } from './progress';
import type { TutorialProgressStore } from './progress-store';

/** Undefined snapshot means loading: the gate must remain closed. Scope switches cannot expose an old completion. */
export function useTutorialProgress(store: TutorialProgressStore, scope: TutorialScope, tutorial: LevelTutorial) {
  const key = tutorialScopeKey(scope);
  const stableScope = useMemo(() => ({ ...scope }), [key]);
  const subscribe = useCallback((listener: () => void) => store.subscribe(stableScope, listener), [store, stableScope]);
  const getSnapshot = useCallback(() => store.getSnapshot(stableScope), [store, stableScope]);
  const snapshot = useSyncExternalStore(subscribe, getSnapshot);
  useEffect(() => { void store.load(stableScope, tutorial); }, [store, stableScope, tutorial]);
  const onProgressChange = useCallback((progress: TutorialProgress) => { void store.save(stableScope, tutorial, progress); }, [store, stableScope, tutorial]);
  const retry = useCallback(() => { void store.retry(stableScope); }, [store, stableScope]);
  return { snapshot, onProgressChange, retry };
}
