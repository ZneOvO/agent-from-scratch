// 会话关新画布的样子（位置、名字、组、视野）和撤销记录：放在接线页外面，切到别的页回来还在。
// 运行中也能摆、能缩放、能合组，可是那时草稿不能写：先记在这里，跑完再存。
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
/** 停手这么久再存：缩放、拖画布一秒能变几十次。 */
const SAVE_AFTER_MS = 400;
export function useSessionCanvas({ enabled, draft, writable, save }: { enabled: boolean; draft: Draft; /** 现在能写草稿。 */ writable: boolean; /** 存进草稿，没存上返回 false。 */ save(view: CanvasEditorState): boolean }): SessionCanvasView | null {
  const [view, setView] = useState<CanvasEditorState | null>(null), [unsaved, setUnsaved] = useState(0), history = useRef<CanvasHistory>(null!); history.current ??= new CanvasHistory();
  const canvasV2 = draft.editorState.fieldValues.canvasV2, stored = draft.editorState.fieldValues[SESSION_CANVAS_FIELD];
  // 方案变了、有卡还没有位置（替做的一步、改回以前的方案），在这里补上。
  const state = useMemo(() => enabled ? openSessionCanvas(draft.solution, { fieldValues: { ...(canvasV2 === undefined ? {} : { canvasV2 }), ...(view ? { [SESSION_CANVAS_FIELD]: JSON.parse(JSON.stringify(view)) } : stored === undefined ? {} : { [SESSION_CANVAS_FIELD]: stored }) } }) : null, [enabled, draft.solution, view]);
  const latest = useRef({ view, save }); latest.current = { view, save };
  useEffect(() => {
    if (!unsaved || !writable) return undefined;
    const timer = window.setTimeout(() => { const { view: now, save: write } = latest.current; if (now && write(now)) setUnsaved(0); }, SAVE_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, [unsaved, writable]);
  const change = (next: CanvasEditorState, saved: boolean) => { setView(next); setUnsaved(count => saved ? 0 : count + 1); };
  return state && { state, history: history.current, change };
}
