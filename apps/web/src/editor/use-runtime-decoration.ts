import { useEffect, useState, useSyncExternalStore } from 'react';
import type { PageBridge } from '../workspace/page-bridge';
const subscribeEmpty = () => () => {};
const visible = () => true;
/** Uses the existing host visibility signal. Only CSS decoration is gated, never the Run. */
export function useRuntimeDecoration(bridge?: PageBridge) {
  const hostVisible = useSyncExternalStore(bridge?.subscribeTutorialVisibility ?? subscribeEmpty, bridge?.getTutorialVisibility ?? visible);
  const [allowed, setAllowed] = useState(false);
  useEffect(() => {
    if (typeof matchMedia !== 'function') return;
    const media = matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setAllowed(document.visibilityState !== 'hidden' && !media.matches);
    update(); document.addEventListener('visibilitychange', update); media.addEventListener('change', update);
    return () => { document.removeEventListener('visibilitychange', update); media.removeEventListener('change', update); };
  }, []);
  return allowed && hostVisible;
}
