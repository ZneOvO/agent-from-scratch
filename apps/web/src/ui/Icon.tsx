import type { ReactNode } from 'react';
import './ui.css';

/** The app's icon vocabulary: local stroke icons, no icon font or runtime dependency. */
const shapes = {
  tool: <path d="M21 7.4a6 6 0 0 1-7.6 5.8l-7.2 7.2a2.1 2.1 0 0 1-3-3l7.2-7.2A6 6 0 0 1 17 2.6l-3.9 3.9 1.1 3.1 3.2 1L21 7z" />,
  search: <><circle cx="10.5" cy="10.5" r="6.75" /><path d="m16 16 5 5" /></>,
  external: <path d="M14 4h6v6m0-6L10 14m0-9H5a1 1 0 0 0-1 1v13a1 1 0 0 0 1 1h13a1 1 0 0 0 1-1v-5" />,
  panel: <><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M9 4v16" /></>,
  close: <path d="M18 6 6 18M6 6l12 12" />,
  check: <path d="M20 6 9 17l-5-5" />,
  download: <path d="M12 3v12m-5-5 5 5 5-5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4" />,
  arrowRight: <path d="M4 12h16m-7-7 7 7-7 7" />,
  arrowLeft: <path d="M20 12H4m7 7-7-7 7-7" />,
  message: <path d="M5 4h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-5.2 3V18H3V6a2 2 0 0 1 2-2ZM8 9h8m-8 4h5" />,
  send: <path d="m21 3-6 18-4-8-8-4 18-6Zm0 0L11 13" />,
  compare: <path d="M3 7h17l-4-4M21 17H4l4 4" />,
  compass: <><circle cx="12" cy="12" r="9.5" /><path d="m16.3 7.7-2.5 6.1-6.1 2.5 2.5-6.1Z" /></>,
  spark: <path d="m10 4 2.5 7L19 13.5 12.5 16 10 22l-2.5-6L1 13.5 7.5 11 10 4ZM19 2v6m-3-3h6" />,
  component: <path d="m12 2 9 5v10l-9 5-9-5V7l9-5ZM3 7l9 5 9-5m-9 5v10M7.5 4.5l9 5" />,
  award: <><circle cx="12" cy="9" r="6.5" /><path d="m7 13-2 9 7-3 7 3-2-9M9.5 9l1.8 1.8 3.5-3.6" /></>,
  code: <path d="m7 7-5 5 5 5m10-10 5 5-5 5M14 4l-4 16" />,
  phone: <path d="M14 3a8 8 0 0 1 7 7m-7-3a4 4 0 0 1 3 3M7.8 3H5a2 2 0 0 0-2 2.2A18 18 0 0 0 18.8 21a2 2 0 0 0 2.2-2v-2.8a1.6 1.6 0 0 0-1.3-1.6l-3.3-.8a1.6 1.6 0 0 0-1.6.5l-1.4 1.5a15 15 0 0 1-5.2-5.2l1.5-1.4a1.6 1.6 0 0 0 .5-1.6l-.8-3.3A1.6 1.6 0 0 0 7.8 3Z" />,
  pencil: <path d="m4 15 12-12a2.1 2.1 0 0 1 3 0l2 2a2.1 2.1 0 0 1 0 3L9 20l-6 1 1-6Zm10-10 5 5" />,
  mail: <><rect x="2.5" y="4.5" width="19" height="15" rx="3" /><path d="m3 7 7.8 5.6a2 2 0 0 0 2.4 0L21 7" /></>,
  lock: <><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></>,
  chevronRight: <path d="m9 6 6 6-6 6" />,
  chevronDown: <path d="m6 9 6 6 6-6" />,
  chevronUp: <path d="m6 15 6-6 6 6" />,
  collapsePanel: <path d="m11 17-5-5 5-5M18 17l-5-5 5-5" />,
  expandPanel: <path d="m13 17 5-5-5-5M6 17l5-5-5-5" />,
  undo: <><path d="M9 14 4 9l5-5" /><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" /></>,
  redo: <><path d="m15 14 5-5-5-5" /><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13" /></>,
  copy: <><rect x="8" y="8" width="13" height="13" rx="2" /><path d="M4 16V5a2 2 0 0 1 2-2h11" /></>,
  trash: <path d="M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />,
  layout: <><rect x="3" y="3" width="7" height="9" rx="1.5" /><rect x="14" y="3" width="7" height="5" rx="1.5" /><rect x="14" y="12" width="7" height="9" rx="1.5" /><rect x="3" y="16" width="7" height="5" rx="1.5" /></>,
  fit: <path d="M8 3H5a2 2 0 0 0-2 2v3M16 3h3a2 2 0 0 1 2 2v3M8 21H5a2 2 0 0 1-2-2v-3M16 21h3a2 2 0 0 0 2-2v-3" />,
  minus: <path d="M5 12h14" />,
  plus: <path d="M12 5v14M5 12h14" />,
  play: <path d="M7 4.5v15l12-7.5z" fill="currentColor" />,
  stop: <rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor" />,
  sliders: <path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6" />,
  book: <path d="M12 7v14M3 18V5a1 1 0 0 1 1-1h5a3 3 0 0 1 3 3 3 3 0 0 1 3-3h5a1 1 0 0 1 1 1v13h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z" />,
  refresh: <><path d="M20 11a8 8 0 0 0-14.3-4.3L3 9" /><path d="M3 4v5h5" /><path d="M4 13a8 8 0 0 0 14.3 4.3L21 15" /><path d="M21 20v-5h-5" /></>,
  toStart: <path d="M5 5v14M20 12H9.5m5.5-6-6 6 6 6" />,
  folder: <path d="M3 7a2 2 0 0 1 2-2h4l2.4 2.6H19a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />,
  alert: <><path d="M12 8v5M12 17h.01" /><path d="M10.3 3.9 2.4 18a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" /></>,
} satisfies Record<string, ReactNode>;

export type IconName = keyof typeof shapes;

export function Icon({ name, size = 16 }: { name: IconName; size?: number }) {
  return <svg className="ui-icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">{shapes[name]}</svg>;
}
