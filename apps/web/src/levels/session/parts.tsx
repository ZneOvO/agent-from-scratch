import { useState } from 'react';
import type { ReactNode } from 'react';
import { CenterDialog } from '../../ui/CenterDialog';
/** 这一页的弹窗都是通用的中心弹窗，只是宽一点。 */
export function SessionDialog({ title, children, close }: { title: string; children: ReactNode; close(): void }) {
  return <CenterDialog title={title} close={close} className="session-dialog">{children}</CenterDialog>;
}
/** 新建、改名时起名的那一格：窗口一打开就停在这里，按回车等于点“确定”。用输入法选字时按的那一下回车不算（有的浏览器选完字才报按键，只有 229 认得出）。 */
export function NameField({ value, change, confirm }: { value: string; change(value: string): void; confirm(): void }) {
  return <label className="field">会话名称<input data-autofocus value={value} onChange={event => change(event.target.value)} onKeyDown={event => { if (event.key !== 'Enter' || event.nativeEvent.isComposing || event.keyCode === 229 || event.repeat) return; event.preventDefault(); confirm(); }} /></label>;
}
/** Large authenticated records are rendered only on explicit inspection. */
export function LazyDetails({ title, className, children }: { title: string; className?: string; children(): ReactNode }) { const [open, setOpen] = useState(false); return <details className={className} onToggle={event => setOpen(event.currentTarget.open)}><summary>{title}</summary>{open && children()}</details>; }
