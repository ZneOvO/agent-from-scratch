import { useEffect, useState, useSyncExternalStore } from 'react';
import type { PageBridge } from '../workspace/page-bridge';
import { useMotionReduced } from '../ui/motion';
const subscribeEmpty = () => () => {};
const visible = () => true;
/** Uses the existing host visibility signal. Only CSS decoration is gated, never the Run. */
export function useRuntimeDecoration(bridge?: PageBridge) {
  const hostVisible = useSyncExternalStore(bridge?.subscribeTutorialVisibility ?? subscribeEmpty, bridge?.getTutorialVisibility ?? visible);
  const reduced = useMotionReduced();
  const [allowed, setAllowed] = useState(false);
  useEffect(() => {
    if (typeof matchMedia !== 'function') return;
    const update = () => setAllowed(document.visibilityState !== 'hidden');
    update(); document.addEventListener('visibilitychange', update);
    return () => document.removeEventListener('visibilitychange', update);
  }, []);
  return allowed && !reduced && hostVisible;
}
