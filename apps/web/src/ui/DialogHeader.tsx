import type { ReactNode } from 'react';
import { Icon } from './Icon';
import type { IconName } from './Icon';

interface DialogHeaderProps {
  id: string;
  title: string;
  kicker?: string | undefined;
  icon?: IconName | undefined;
  close(): void;
  closeLabel?: string | undefined;
  autoFocus?: boolean;
  children?: ReactNode;
}

/** 标题文字单独标识弹窗，图案和关闭图标不进入读屏名称。 */
export function DialogHeader({ id, title, kicker, icon = 'book', close, closeLabel = '关闭', autoFocus, children }: DialogHeaderProps) {
  const tone = icon === 'trash' ? 'danger' : icon === 'alert' ? 'warning' : icon === 'award' ? 'success' : undefined;
  return <header>
    <span className="station-symbol" data-tone={tone}><Icon name={icon} size={21} /></span>
    <div>{kicker && <small>{kicker}</small>}<h2 id={id}>{title}</h2></div>
    {children}
    <button type="button" autoFocus={autoFocus} onClick={close}>{closeLabel}<Icon name="close" /></button>
  </header>;
}
