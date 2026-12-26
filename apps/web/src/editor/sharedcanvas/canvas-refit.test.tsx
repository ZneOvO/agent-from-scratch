// @vitest-environment jsdom
// 方块变高以后重新看放不放得下（experience-interview.md 第十一节第 6 条）。画布多大写死，方块占多大按 geometry.ts 算。
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { createRef } from 'react';
import { CanvasSurroundings, TeachingCanvas } from './TeachingCanvas';
import type { CanvasTransactionHandle, TeachingCanvasProps } from './TeachingCanvas';
import type { CanvasDocument } from './state';
import { projectNodes } from './geometry';
import { routeCanvas } from './routing';
import { demoDraft } from '../../demo/director';
import { demoGraph } from '../../demo/graphs';

/** 底下工具条占掉的高度，和 TeachingCanvas.tsx 里的 FIT_INSET.bottom 一样。 */
const TOOLBAR = 76;
let size = { width: 1400, height: 700 };
beforeEach(() => {
  size = { width: 1400, height: 700 };
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} }); vi.stubGlobal('DOMMatrixReadOnly', class { m22 = 1; });
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockImplementation(() => size.width); vi.spyOn(Element.prototype, 'clientHeight', 'get').mockImplementation(() => size.height);
});
afterEach(() => { cleanup(); localStorage.clear(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

/** 第四关的画布，执行线先拿掉：接着线的端口怎样都看得见。 */
function loopCanvas(): CanvasDocument {
  const value: CanvasDocument = structuredClone(demoDraft('canvas', 'build-loop'));
  value.graph = { ...value.graph, edges: value.graph.edges.filter(edge => edge.kind !== 'control') };
  value.editorState = { ...value.editorState, viewport: { x: 0, y: 0, zoom: 1 } }; delete value.editorState.groups;
  return value;
}
function mount(start: CanvasDocument) {
  let value = start, props: Partial<TeachingCanvasProps> = { portLevel: 3 };
  const ui = () => <CanvasSurroundings.Provider value={{}}><TeachingCanvas {...value} documentKey="refit" level={4} onChange={next => { value = next; }} {...props} /></CanvasSurroundings.Provider>, view = render(ui());
  const settle = (next: Partial<TeachingCanvasProps> = {}) => { props = { ...props, ...next }; for (let i = 0; i < 4; i++) view.rerender(ui()); };
  settle();
  const node = (kind: string) => value.graph.nodes.find(item => item.kind === kind)!.id;
  /** 每一块现在在屏幕上占到哪儿。 */
  const boxes = () => { const { x, y, zoom } = value.editorState.viewport, shapes = projectNodes(value.graph, value.editorState.displayNames, props.portLevel! >= 4, zoom, props.portLevel); return value.graph.nodes.map(item => { const at = value.editorState.positions[item.id]!, shape = shapes.get(item.id)!; return { id: item.id, left: at.x * zoom + x, top: at.y * zoom + y, right: (at.x + shape.width) * zoom + x, bottom: (at.y + shape.height) * zoom + y }; }); };
  const outside = () => boxes().filter(box => box.left < 0 || box.top < 0 || box.right > size.width || box.bottom > size.height - TOOLBAR).map(box => box.id);
  return { view, settle, node, boxes, outside, viewport: () => value.editorState.viewport, get value() { return value; }, change(next: CanvasDocument) { value = next; settle(); } };
}
/** 摆成一排，正好贴着工具条上沿：再高一行就放不下。 */
function tight(value: CanvasDocument, zoom: number): CanvasDocument {
  const shapes = projectNodes(value.graph, value.editorState.displayNames, false, zoom, 3), tallest = Math.max(...[...shapes.values()].map(shape => shape.height));
  const positions = Object.fromEntries(value.graph.nodes.map((node, i) => [node.id, { x: 40 + i * 420, y: (size.height - TOOLBAR) / zoom - tallest - 2 }]));
  return { ...value, graph: { ...value.graph, edges: [] }, editorState: { ...value.editorState, positions, edgeCurves: {} } };
}

it.each([[1400, 700], [1000, 560], [2200, 900]])('执行线的口露出来，方块变高：%i×%i 的画布里还是一块都没被挡住，不小于 50%', (width, height) => {
  size = { width, height }; const page = mount(loopCanvas()), before = page.viewport(), small = page.boxes().map(box => (box.bottom - box.top) / before.zoom);
  if (before.zoom > 0.5) expect(page.outside()).toEqual([]);
  page.settle({ portLevel: 4 }); const after = page.viewport();
  expect(page.boxes().some((box, i) => (box.bottom - box.top) / after.zoom > small[i]!)).toBe(true);
  expect(after.zoom).toBeLessThanOrEqual(before.zoom); expect(after.zoom).toBeGreaterThanOrEqual(0.5); if (after.zoom > 0.5) expect(page.outside()).toEqual([]);
});
it('原来刚好放得下，高出一行就放不下：缩小到每一块都露出来', () => {
  size = { width: 4000, height: 340 }; const page = mount(tight(loopCanvas(), 1));
  expect(page.outside()).toEqual([]); const first = page.viewport().zoom;
  page.settle({ portLevel: 4 }); const { zoom } = page.viewport(); expect(zoom).toBeLessThan(first - 0.05); expect(zoom).toBeGreaterThanOrEqual(0.5); expect(page.outside()).toEqual([]);
});
it('放组件时画布替他挪过视野，不算他自己动过：方块变高照样重新看', () => {
  size = { width: 1000, height: 400 }; const start = loopCanvas(), page = mount({ ...start, graph: { ...start.graph, nodes: [], edges: [] }, editorState: { ...start.editorState, positions: {} } });
  for (const kind of ['input.current', 'llm.call', 'output', 'tools.execute']) { fireEvent.click(page.view.container.querySelector(`[data-add="${kind}"]`)!); page.settle(); }
  const moved = page.viewport(); expect(moved).not.toEqual({ x: 0, y: 0, zoom: 1 });
  page.settle({ portLevel: 4 }); expect(page.viewport().zoom).toBeLessThan(moved.zoom); expect(page.outside()).toEqual([]);
});
it('学习者自己缩放过，方块变高也不替他动；点“整理”叫画布重新摆好，那以后又会替他看', () => {
  size = { width: 1400, height: 560 }; const page = mount(loopCanvas()); fireEvent.click(page.view.getByRole('button', { name: '放大画布' })); page.settle(); const own = page.viewport();
  page.settle({ portLevel: 4 }); expect(page.outside().length).toBeGreaterThan(0); expect(page.viewport()).toEqual(own);
  // 退回没露口的时候，整理一下，再露一次。
  page.settle({ portLevel: 3 }); fireEvent.click(page.view.getByRole('button', { name: '整理布局' })); page.settle(); expect(page.outside()).toEqual([]);
  page.settle({ portLevel: 4 }); expect(page.outside()).toEqual([]);
});
const WIRE = { from: { kind: 'llm.call', port: 'next' }, to: { kind: 'output', port: 'enter' } };
it('学习者自己动过视野，引导要接的组件被工具条挡住：只把画布往上挪到它露出来，不改缩放、不左右挪；没要接线就不动', () => {
  const start = tight(loopCanvas(), 1), own = { x: -10, y: 0, zoom: 1 }; start.editorState = { ...start.editorState, viewport: own };
  const page = mount(start), call = () => page.boxes().find(box => box.id === page.node('llm.call'))!, floor = size.height - TOOLBAR;
  page.settle({ portLevel: 4 }); expect(call().bottom).toBeGreaterThan(floor + 1); expect(page.viewport()).toEqual(own);
  page.settle({ hintWire: WIRE }); expect(call().bottom).toBeCloseTo(floor); expect(page.viewport()).toEqual({ ...own, y: page.viewport().y }); expect(page.viewport().y).toBeLessThan(0);
  // 已经露着了，换下一根线也不再动。
  const after = page.viewport(); page.settle({ hintWire: { from: WIRE.to, to: WIRE.from } }); expect(page.viewport()).toEqual(after);
});
it('要接的两样隔得太远、一屏放不下：先让被挡住的那样露出来，它的上边也不出去', () => {
  size = { width: 1400, height: 420 }; const start = tight(loopCanvas(), 1); start.editorState = { ...start.editorState, viewport: { x: -10, y: 0, zoom: 1 } };
  const call = start.graph.nodes.find(node => node.kind === 'llm.call')!.id, output = start.graph.nodes.find(node => node.kind === 'output')!.id;
  start.editorState.positions = { ...start.editorState.positions, [output]: { x: 900, y: -200 }, [call]: { x: 460, y: 200 } };
  const page = mount(start); page.settle({ portLevel: 4, hintWire: WIRE }); const box = page.boxes().find(item => item.id === call)!;
  // 这么矮的画布，LLM Call 连整个都放不下：上边对齐引导留出来的那条线。
  expect(box.top).toBeCloseTo(84); expect(page.viewport().zoom).toBe(1);
});
it('正在看教学时先不动，看完再动；方块没变高，一次都不改', () => {
  size = { width: 4000, height: 340 }; const page = mount(tight(loopCanvas(), 1)), before = page.viewport();
  page.settle({ hintWire: WIRE }); expect(page.viewport()).toEqual(before);
  page.settle({ portLevel: 4, interactionSuspended: true }); expect(page.viewport()).toEqual(before);
  page.settle({ interactionSuspended: false }); expect(page.viewport().zoom).toBeLessThan(before.zoom); expect(page.outside()).toEqual([]);
});
it('接上的线绕到了右边引导底下，看不见另一头：缩小一点，整根都露出来，撤销一起退回；本来就看得全的，画面不动', () => {
  const start = { ...loopCanvas(), graph: demoGraph('build-loop') }, kinds = ['history.loop', 'llm.call', 'round.append'], shapes = projectNodes(start.graph, {}, true, 1, 4), handle = createRef<CanvasTransactionHandle>();
  const nodes = kinds.map(kind => start.graph.nodes.find(node => node.kind === kind)!), positions = Object.fromEntries(nodes.map((node, i) => [node.id, { x: 60 + i * 420, y: 140 }])), [loop, call, append] = nodes.map(node => node.id) as [string, string, string];
  // 最右边那张卡离引导只有 8：从它右边绕回来的线一定露不全。
  size = { width: positions[append]!.x + shapes.get(append)!.width + 8, height: 800 };
  const page = mount({ ...start, graph: { ...start.graph, nodes, edges: [], entryNodeId: null }, editorState: { ...start.editorState, positions, viewport: { x: 0, y: 1, zoom: 1 } } }); page.settle({ portLevel: 4, transactionRef: handle });
  const join = (from: string, port: string, to: string, into: string) => { act(() => handle.current!.connect({ nodeId: from, port }, { nodeId: to, port: into })); page.settle(); }, own = page.viewport();
  /** 每根线最右边到哪（屏幕上）。 */
  const right = (view = page.viewport()) => Math.max(...[...routeCanvas(page.value.graph, page.value.editorState, projectNodes(page.value.graph, {}, true, view.zoom, 4)).edges.values()].flatMap(route => route.points.map(point => point.x * view.zoom + view.x)));
  join(loop, 'next', call, 'enter'); expect(page.value.graph.edges).toHaveLength(1); expect(page.viewport()).toEqual(own);
  join(append, 'next', loop, 'repeat'); expect(page.value.graph.edges).toHaveLength(2); expect(right(own)).toBeGreaterThan(size.width); expect(right()).toBeLessThanOrEqual(size.width); expect(page.outside()).toEqual([]); expect(page.viewport().zoom).toBeLessThan(1);
  fireEvent.click(page.view.getByRole('button', { name: '撤销' })); page.settle(); expect(page.value.graph.edges).toHaveLength(1); expect(page.viewport()).toEqual(own);
});
