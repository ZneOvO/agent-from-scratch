import { useState } from 'react';
import type { ReactNode } from 'react';
import { CenterDialog } from '../../ui/CenterDialog';
/** 这一页的弹窗都是通用的中心弹窗，只是宽一点。 */
export function SessionDialog({ title, children, close }: { title: string; children: ReactNode; close(): void }) {
  return <CenterDialog title={title} close={close} className="session-dialog">{children}</CenterDialog>;
}
/** Large authenticated records are rendered only on explicit inspection. */
export function LazyDetails({ title, className, children }: { title: string; className?: string; children(): ReactNode }) { const [open, setOpen] = useState(false); return <details className={className} onToggle={event => setOpen(event.currentTarget.open)}><summary>{title}</summary>{open && children()}</details>; }
