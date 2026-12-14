import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';

/** Renders a level's bar controls into the app's top bar when a slot is given, and in place otherwise.
 * React events still bubble to the level that rendered them. */
export function BarPortal({ slot, children }: { slot: HTMLElement | null | undefined; children: ReactNode }) {
  return slot ? createPortal(children, slot) : <>{children}</>;
}
