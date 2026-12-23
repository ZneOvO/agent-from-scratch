import { useEffect, useState } from 'react';
/** 右边浮在画布上的那一栏盖住多宽，告诉画布，适配和定位好避开。和 guide.css、session-wiring.css 里的宽度是同一个算法，改一处要改另几处。 */
export function useRailInset(open: boolean) {
  const [width, setWidth] = useState(() => window.innerWidth);
  useEffect(() => { const resize = () => setWidth(window.innerWidth); window.addEventListener('resize', resize); return () => window.removeEventListener('resize', resize); }, []);
  return open ? Math.round(Math.min(360, Math.max(300, width * .26))) + 12 : 0;
}
