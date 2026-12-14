import type { ReactNode } from 'react';

/** Small local SVG vocabulary. No remote font or icon runtime is required. */
export function WorkspaceIcon({ name }: { name: 'check' | 'tool' | 'workflow' | 'model' | 'messages' | 'left' | 'right' | 'expand' | 'send' | 'activity' }) {
  const paths = {
    check: 'M22 11.1V12a10 10 0 1 1-5.9-9.1 M22 4 12 14l-3-3',
    tool: 'M14 6a5 5 0 0 0-6 6L2 18l4 4 6-6a5 5 0 0 0 6-6l-3 3-4-4z',
    workflow: 'M3 3h6v6H3z M15 15h6v6h-6z M6 9v6a3 3 0 0 0 3 3h6 M15 6h6 M18 3v6',
    model: 'M12 5a3 3 0 0 0-6-1 4 4 0 0 0-3 7 4 4 0 0 0 2 7 3 3 0 0 0 7 1V5 M12 8h4l2-3h3 M12 13h7 M12 18h4l2 3h3 M7 8v4H4 M7 15v3 M19 11v4',
    messages: 'M4 3h12a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H8l-5 4V5a2 2 0 0 1 1-2 M18 9h3v13l-5-4h-5',
    left: 'M3 3h18v18H3z M9 3v18',
    right: 'M3 3h18v18H3z M15 3v18 M7 8l4 4-4 4',
    expand: 'M15 3h6v6 M21 3l-7 7 M3 15v6h6 M3 21l7-7',
    send: 'm22 2-7 20-4-9-9-4 20-7 M22 2 11 13',
    activity: 'M2 12h5l3-9 4 18 3-9h5',
  };
  return <svg className="workspace-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]} /></svg>;
}

/**
 * The single top bar. `start` holds the directory button; a level workspace can render its own
 * controls into the slot (see CanvasWorkbench), otherwise the course title is shown.
 */
export function WorkspaceHeader({ start, title, subtitle, slotRef, children }: { start: ReactNode; title?: string; subtitle?: string; slotRef: (element: HTMLDivElement | null) => void; children?: ReactNode }) {
  return <header className="app-header">{start}{title && <div className="workspace-brand"><h1>{title}</h1>{subtitle && <small>{subtitle}</small>}</div>}<div className="app-bar-slot" ref={slotRef} />{children && <div className="header-actions">{children}</div>}</header>;
}
