import type { MouseEvent, ReactNode } from 'react';
import { useDemo } from './entry';

/** 进出演示都用它。页面没给 `go`（单独渲染组件的测试）就是普通链接。 */
export function DemoLink({ to, className, title, children }: { to: string; className?: string; title?: string; children: ReactNode }) {
  const go = useDemo()?.go;
  const click = (event: MouseEvent<HTMLAnchorElement>) => {
    if (!go || event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault(); go(to);
  };
  return <a href={to} onClick={click} {...(className ? { className } : {})} {...(title ? { title } : {})}>{children}</a>;
}
