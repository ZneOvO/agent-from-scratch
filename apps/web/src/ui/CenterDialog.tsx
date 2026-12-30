import { useId, useLayoutEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { DialogHeader } from './DialogHeader';
import type { IconName } from './Icon';
import { playExit } from './motion';
import './ui.css';

export interface CenterDialogProps {
  icon?: IconName | undefined;
  /** 标题上面的一行小字，例如“新组件 1 / 2”“任务完成”。 */
  kicker?: string | undefined;
  title: string;
  children: ReactNode;
  /** 底下一排按钮。关闭按钮一直在标题右边，不用放这里。 */
  actions?: ReactNode;
  /** 关掉、看完、按 Esc 都走这里。 */
  close(): void;
  /** 加在弹窗上的样式名，各处自己定宽度和里面的样子。 */
  className?: string | undefined;
  /** 标题右边那个按钮上的字。 */
  closeLabel?: string | undefined;
}

/**
 * 通用的中心弹窗（访谈记录意见 6）：要看的放中间，要做的放右边。组件介绍、任务完成、前后对照都用它，不再每处各做一个。
 * 挂上就打开，随时能关；卸下时放退场动画，焦点回到原处。里面写了 data-autofocus 的元素先拿到焦点。
 */
export function CenterDialog({ kicker, title, icon, children, actions, close, className, closeLabel }: CenterDialogProps) {
  const id = useId(), dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null, modal = dialog.current;
    if (modal && !modal.open) { if (typeof modal.showModal === 'function') modal.showModal(); else modal.open = true; }
    modal?.querySelector<HTMLElement>('[data-autofocus]')?.focus();
    // 焦点要等弹窗关了才放得回去，所以退场的副本在关之前留。
    return () => { if (modal) playExit(modal); if (typeof modal?.close === 'function') modal.close(); if (opener?.isConnected) opener.focus({ preventScroll: true }); };
  }, []);
  return <dialog ref={dialog} className={`center-dialog ui-dialog${className ? ` ${className}` : ''}`} aria-labelledby={`${id}-title`} onCancel={event => { event.preventDefault(); close(); }}>
    <DialogHeader id={`${id}-title`} title={title} kicker={kicker} icon={icon} close={close} closeLabel={closeLabel} />
    <div className="center-dialog-body">{children}</div>
    {actions && <footer>{actions}</footer>}
  </dialog>;
}
