import type { CanvasEditorState } from '@agent-learning/contracts';
import type { CanvasPoint } from './geometry';

/** Presentation policy only: historical documents retain their wider schema. */
export const CANVAS_ZOOM = { min: 0.2, max: 1.5 } as const;
/** 整理和手动缩放可以看全图。自动跟随新卡时留在能接线的大小。 */
export const EDIT_ZOOM = 0.5;
export const CANVAS_FIT_OPTIONS = { minZoom: CANVAS_ZOOM.min, maxZoom: CANVAS_ZOOM.max, padding: 0.12 } as const;
export type CanvasViewport = CanvasEditorState['viewport'];
/** “放大”“缩小”和下拉框里的几档。 */
export const ZOOM_STEPS: readonly number[] = [0.2, 0.3, 0.4, EDIT_ZOOM, 0.65, 0.8, 1, 1.25, 1.5];
/** 离下一档不到这么多，点一下看着像没动。 */
const NEAR_STEP = 0.05;
/** 点一下“放大”或者“缩小”到哪一档。下一档太近就跳到再下一档；已经是最后一档，近也去。到头了是 undefined。 */
export function nextZoom(zoom: number, direction: 1 | -1): number | undefined {
  const ahead = (direction > 0 ? ZOOM_STEPS : [...ZOOM_STEPS].reverse()).filter(step => (step - zoom) * direction > 0.001);
  return ahead.find(step => step === EDIT_ZOOM || Math.abs(step - zoom) >= NEAR_STEP) ?? ahead.at(-1);
}
export interface CanvasSize { width: number; height: number }
export function editableZoom(zoom: number): number {
  return Math.max(CANVAS_ZOOM.min, Math.min(CANVAS_ZOOM.max, Number.isFinite(zoom) ? zoom : 1));
}
/** Keep the world point under the visible center (or explicit screen anchor) fixed. */
export function editableViewport(viewport: CanvasViewport, size: CanvasSize, anchor: CanvasPoint = { x: size.width / 2, y: size.height / 2 }): CanvasViewport {
  const zoom = editableZoom(viewport.zoom);
  if (zoom === viewport.zoom) return viewport;
  const oldZoom = Number.isFinite(viewport.zoom) && viewport.zoom > 0 ? viewport.zoom : 1;
  return { x: anchor.x - (anchor.x - viewport.x) * zoom / oldZoom, y: anchor.y - (anchor.y - viewport.y) * zoom / oldZoom, zoom };
}
/** Gestures use the same effective view as rendering, even before XYFlow's next effect. */
export function canvasPointFromScreen(point: CanvasPoint, surface: { left: number; top: number }, viewport: CanvasViewport): CanvasPoint {
  return { x: (point.x - surface.left - viewport.x) / viewport.zoom, y: (point.y - surface.top - viewport.y) / viewport.zoom };
}
