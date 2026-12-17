import { useState } from 'react';
import type { ReactNode } from 'react';
import { Icon } from './Icon';

/** “成了”：字变绿，对勾自己画出来。只放一次；切走标签页再切回来不重放，下一次成功重新挂载才再放。 */
export function Done({ children }: { children: ReactNode }) {
  const [drawn, setDrawn] = useState(false);
  return <span className="ui-done" data-drawn={drawn} onAnimationEnd={event => { if (event.animationName === 'ui-tick') setDrawn(true); }}><Icon name="check" size={14} />{children}</span>;
}
