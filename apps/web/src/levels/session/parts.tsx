import { useState } from 'react';
import type { ReactNode } from 'react';
import { CenterDialog } from '../../ui/CenterDialog';
import type { CenterDialogProps } from '../../ui/CenterDialog';
import { Icon } from '../../ui/Icon';

export function SessionDialog({ className, ...props }: CenterDialogProps) {
  return <CenterDialog {...props} className={className ? `session-dialog ${className}` : 'session-dialog'} />;
}
/** 新建、改名时起名的那一格：窗口一打开就停在这里，按回车等于点“确定”。用输入法选字时按的那一下回车不算（有的浏览器选完字才报按键，只有 229 认得出）。 */
export function NameField({ value, change, confirm }: { value: string; change(value: string): void; confirm(): void }) {
  return <label className="field session-name-field">会话名称
    <span><Icon name="pencil" /><input data-autofocus placeholder="给这次会话起个名字" value={value} onChange={event => change(event.target.value)} onKeyDown={event => { if (event.key !== 'Enter' || event.nativeEvent.isComposing || event.keyCode === 229 || event.repeat) return; event.preventDefault(); confirm(); }} /></span>
  </label>;
}
/** Large authenticated records are rendered only on explicit inspection. */
export function LazyDetails({ title, className, children }: { title: string; className?: string; children(): ReactNode }) { const [open, setOpen] = useState(false); return <details className={className} onToggle={event => setOpen(event.currentTarget.open)}><summary>{title}</summary>{open && children()}</details>; }
