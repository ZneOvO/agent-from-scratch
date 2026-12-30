import { expect, it } from 'vitest';
import { CanvasEditorStateSchema } from '@agent-learning/contracts';
import { canvasPointFromScreen, editableViewport, editableZoom, nextZoom } from './viewport';
import { CanvasHistory, emptyCanvas } from './state';

it('clamps historical views around the real visible center without narrowing the history schema', () => {
  const size = { width: 833, height: 577 }, origin = { left: 213, top: 115 };
  for (const zoom of [0.2, 0.5, 0.75, 0.8, 1, 1.25, 1.5, 2, 8]) {
    const document = emptyCanvas(); document.editorState.viewport = { x: 141, y: -81, zoom };
    expect(CanvasEditorStateSchema.parse(document.editorState).viewport.zoom).toBe(zoom);
    const before = structuredClone(document), view = editableViewport(document.editorState.viewport, size);
    const center = { x: origin.left + size.width / 2, y: origin.top + size.height / 2 };
    const oldPoint = canvasPointFromScreen(center, origin, document.editorState.viewport);
    const newPoint = canvasPointFromScreen(center, origin, view);
    expect(newPoint.x).toBeCloseTo(oldPoint.x); expect(newPoint.y).toBeCloseTo(oldPoint.y);
    expect(view.zoom).toBe(Math.max(0.2, Math.min(1.5, zoom)));
    expect(document).toEqual(before);
    expect(editableViewport(view, { width: 600, height: 400 })).toBe(view);
  }
});

it('uses the effective transform immediately across continuous zooms and an explicit anchor', () => {
  const origin = { left: 155, top: 73 }, size = { width: 900, height: 620 }, anchor = { x: 281, y: 419 };
  for (let step = 1; step <= 800; step++) {
    const before = { x: -51, y: 38, zoom: step / 100 }, view = editableViewport(before, size, anchor);
    const point = canvasPointFromScreen({ x: origin.left + anchor.x, y: origin.top + anchor.y }, origin, view);
    expect(point.x * before.zoom + before.x).toBeCloseTo(anchor.x);
    expect(point.y * before.zoom + before.y).toBeCloseTo(anchor.y);
    expect(view.zoom).toBeGreaterThanOrEqual(0.2); expect(view.zoom).toBeLessThanOrEqual(1.5);
  }
  expect(editableZoom(NaN)).toBe(1);
});

it('“缩小”“放大”走到下一档；下一档太近就跳到再下一档，已经是最后一档就去最后一档', () => {
  expect([0.66, 0.69, 0.75, 1, 0.997, 0.52].map(zoom => nextZoom(zoom, -1))).toEqual([0.5, 0.5, 0.65, 0.8, 0.8, 0.5]);
  expect([0.64, 0.6, 0.78, 0.997, 1, 1.47].map(zoom => nextZoom(zoom, 1))).toEqual([0.8, 0.65, 1, 1.25, 1.25, 1.5]);
  expect([0.5, 0.4, 0.3].map(zoom => nextZoom(zoom, -1))).toEqual([0.4, 0.3, 0.2]);
  expect([0.2, 0.3, 0.4].map(zoom => nextZoom(zoom, 1))).toEqual([0.3, 0.4, 0.5]);
  expect([nextZoom(0.2, -1), nextZoom(1.5, 1)]).toEqual([undefined, undefined]);
});

it('normalizes an old undo/redo view without losing positions, manual points or policy', () => {
  const history = new CanvasHistory(), before = emptyCanvas();
  before.editorState.viewport = { x: 15, y: 20, zoom: 8 };
  before.editorState.positions.node = { x: 200, y: 400 };
  before.editorState.edgeCurves.edge = [{ x: 31, y: 80 }];
  const after = structuredClone(before); after.editorState.positions.node = { x: 320, y: 400 };
  history.record(before, after);
  const restored = history.undo(after), view = editableViewport(restored.editorState.viewport, { width: 700, height: 500 });
  restored.editorState.viewport = view;
  expect(restored.editorState.positions).toEqual(before.editorState.positions);
  expect(restored.editorState.edgeCurves).toEqual(before.editorState.edgeCurves);
  expect(restored.budgetPolicy).toBe(before.budgetPolicy);
  expect(history.redo(restored).editorState.positions).toEqual(after.editorState.positions);
});
