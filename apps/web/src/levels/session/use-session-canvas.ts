// 会话关新画布的样子（位置、名字、收着的模块、视野）和撤销记录：放在接线页外面，切到别的页回来还在。
// 运行中也能摆、能缩放、能进出模块，可是那时草稿不能写：先记在这里，跑完再存。
// 只接了一头的线不进方案，只跟着模块存，所以模块变了当场就存，不等停手：接上就刷新、就换关，都还在。
import { useEffect, useMemo, useRef, useState } from 'react';
import type { CanvasEditorState, Draft } from '@agent-learning/contracts';
import { CanvasHistory } from '../../editor/sharedcanvas/state';
import { openSessionCanvas, SESSION_CANVAS_FIELD } from '../../editor/session-canvas';

export interface SessionCanvasView {
  readonly state: CanvasEditorState;
  readonly history: CanvasHistory;
  /** saved：跟着方案一起存过了，不用再单独存。 */
  change(next: CanvasEditorState, saved: boolean): void;
}
/** 停手这么久再存：缩放、拖画布、拖卡片、给卡片改名字，一秒能变几十次。 */
const SAVE_AFTER_MS = 400;
/** 点一下才变一次的：收着的模块。只接了一头的线记在模块里。 */
const held = ({ groups }: CanvasEditorState) => JSON.stringify(groups ?? []);
export function useSessionCanvas({ enabled, draft, writable, save }: { enabled: boolean; draft: Draft; /** 现在能写草稿。 */ writable: boolean; /** 合进最新的草稿里排队去存；现在不许写（正在运行、正在存别的）就不写，返回 false。换到别的关、教学窗口开着，画布的样子照样存。 */ save(view: CanvasEditorState): boolean }): SessionCanvasView | null {
  const [view, setView] = useState<CanvasEditorState | null>(null), [unsaved, setUnsaved] = useState(0), history = useRef<CanvasHistory>(null!); history.current ??= new CanvasHistory();
  const canvasV2 = draft.editorState.fieldValues.canvasV2, stored = draft.editorState.fieldValues[SESSION_CANVAS_FIELD];
  // 方案变了、有卡还没有位置（替做的一步、改回以前的方案），在这里补上。
  const state = useMemo(() => enabled ? openSessionCanvas(draft.solution, { fieldValues: { ...(canvasV2 === undefined ? {} : { canvasV2 }), ...(view ? { [SESSION_CANVAS_FIELD]: JSON.parse(JSON.stringify(view)) } : stored === undefined ? {} : { [SESSION_CANVAS_FIELD]: stored }) } }) : null, [enabled, draft.solution, view]);
  const latest = useRef({ view, state, save, owed: false }); Object.assign(latest.current, { view, state, save });
  /** 把手上这一份存下去。写不了就还欠着。 */
  const store = () => { const now = latest.current; if (!now.owed || !now.view || !now.save(now.view)) return; now.owed = false; setUnsaved(0); };
  useEffect(() => {
    if (!unsaved || !writable) return undefined;
    const timer = window.setTimeout(store, SAVE_AFTER_MS); return () => window.clearTimeout(timer);
  }, [unsaved, writable]);
  // 要离开页面了，还欠着的先存。beforeunload 时页面还活着，来得及写完；手机上切走、关掉，不一定有它，看后两个。
  const owing = unsaved > 0;
  useEffect(() => {
    if (!owing) return undefined;
    const leaving = new AbortController(), { signal } = leaving;
    window.addEventListener('beforeunload', store, { signal }); window.addEventListener('pagehide', store, { signal });
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') store(); }, { signal });
    return () => leaving.abort();
  }, [owing]);
  const change = (next: CanvasEditorState, saved: boolean) => {
    const now = latest.current, before = now.view ?? now.state, own = !saved && before !== null && held(before) !== held(next);
    now.view = next; now.owed = !saved; setView(next); setUnsaved(count => saved ? 0 : count + 1);
    if (own) store();
  };
  return state && { state, history: history.current, change };
}
