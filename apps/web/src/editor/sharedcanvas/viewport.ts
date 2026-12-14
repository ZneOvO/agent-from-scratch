import type { CanvasEditorState } from '@agent-learning/contracts';
import type { CanvasPoint } from './geometry';

/** Presentation policy only: historical documents retain their wider schema. */
export const CANVAS_ZOOM = { min: 0.5, max: 1.5 } as const;
export const CANVAS_FIT_OPTIONS = { minZoom: CANVAS_ZOOM.min, maxZoom: CANVAS_ZOOM.max, padding: 0.12 } as const;
export type CanvasViewport = CanvasEditorState['viewport'];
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
