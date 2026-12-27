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
import { ARRANGE_USED, coachSeen } from '../../ui/coach-tour';

/** 底下工具条占掉的高度，和 TeachingCanvas.tsx 里的 FIT_INSET.bottom 一样。 */
const TOOLBAR = 76;
let size = { width: 1400, height: 700 };
const resized: (() => void)[] = [];
beforeEach(() => {
  size = { width: 1400, height: 700 };
  resized.length = 0;
  // 只有画布自己那一份要跟着窗口变；画布组件库里的不管。
  vi.stubGlobal('ResizeObserver', class { report: () => void; constructor(report: () => void) { this.report = report; } observe(element: Element) { if (element.classList.contains('canvas-surface')) resized.push(this.report); } unobserve() {} disconnect() {} }); vi.stubGlobal('DOMMatrixReadOnly', class { m22 = 1; });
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
/** 三张卡一排，最右边那张离画布右边只有 8：从它右边绕回来的线一定有一截在外面。 */
function edged() {
  const start = { ...loopCanvas(), graph: demoGraph('build-loop') }, shapes = projectNodes(start.graph, {}, true, 1, 4), nodes = ['history.loop', 'llm.call', 'round.append'].map(kind => start.graph.nodes.find(node => node.kind === kind)!);
  const positions = Object.fromEntries(nodes.map((node, i) => [node.id, { x: 60 + i * 420, y: 140 }])), [loop, call, append] = nodes.map(node => node.id) as [string, string, string];
  size = { width: positions[append]!.x + shapes.get(append)!.width + 8, height: 800 };
  return { loop, call, append, start: { ...start, graph: { ...start.graph, nodes, edges: [], entryNodeId: null }, editorState: { ...start.editorState, positions, viewport: { x: 0, y: 1, zoom: 1 } } } };
}
it('接一根线，每张卡都露着，画面就一点不动，线绕到右边引导底下也不动（walk-8-fixes.md 第 13 条）', () => {
  const { loop, call, append, start } = edged(), handle = createRef<CanvasTransactionHandle>(), page = mount(start); page.settle({ portLevel: 4, transactionRef: handle });
  const join = (from: string, port: string, to: string, into: string) => { act(() => handle.current!.connect({ nodeId: from, port }, { nodeId: to, port: into })); page.settle(); }, own = page.viewport();
  join(loop, 'next', call, 'enter'); join(append, 'next', loop, 'repeat'); expect(page.value.graph.edges).toHaveLength(2);
  // 后接的这根真的绕到了外面。
  const right = Math.max(...[...routeCanvas(page.value.graph, page.value.editorState, projectNodes(page.value.graph, {}, true, own.zoom, 4)).edges.values()].flatMap(route => route.points.map(point => point.x * own.zoom + own.x)));
  expect(right).toBeGreaterThan(size.width); expect(page.outside()).toEqual([]); expect(page.viewport()).toEqual(own);
});

/** 刚打开的那一会儿过去了（TeachingCanvas.tsx 里的 OPENING_MS）。 */
const opened = () => new Promise(resolve => setTimeout(resolve, 520));
const resize = (width: number, height: number) => { size = { width, height }; act(() => { for (const report of resized) report(); }); };
/** 所有的卡左右、上下是不是居中。 */
const centred = (page: ReturnType<typeof mount>, width = size.width) => { const boxes = page.boxes(), left = Math.min(...boxes.map(box => box.left)), right = Math.max(...boxes.map(box => box.right)); return Math.abs(left - (width - right)) < 2; };
/** 第二关打开时那三样，从上一关带来的：一排，不接线，好算居中。 */
const carried = (): CanvasDocument => { const value = loopCanvas(), nodes = ['input.current', 'llm.call', 'output'].map(kind => value.graph.nodes.find(node => node.kind === kind)!); return { ...value, graph: { ...value.graph, nodes, edges: [], entryNodeId: null }, editorState: { ...value.editorState, positions: Object.fromEntries(nodes.map((node, i) => [node.id, { x: 40 + i * 360, y: 60 }])) } }; };
it('带着组件打开：先摆正一次；右边一栏晚一拍才量出宽度，重新摆正', () => {
  const page = mount(carried()); expect(centred(page)).toBe(true); const first = page.viewport();
  page.settle({ sideInset: 260 }); expect(page.viewport()).not.toEqual(first); expect(centred(page, size.width - 260)).toBe(true);
});
it('打开以后，窗口变大变小、右边一栏打开又关上：每张卡都露着就不动，盖住了才重新放，放完都露着', async () => {
  const page = mount(carried()), first = page.viewport(); await opened();
  for (const [width, height] of [[1700, 900], [1360, 640], [1400, 700]] as const) { resize(width, height); page.settle(); expect(page.outside()).toEqual([]); expect(page.viewport()).toEqual(first); }
  page.settle({ sideInset: 40 }); expect(page.viewport()).toEqual(first);
  // 右边一栏盖住了最右边那张。
  const right = Math.max(...page.boxes().map(box => box.right)), inset = Math.ceil(size.width - right) + 60; page.settle({ sideInset: inset }); expect(page.viewport()).not.toEqual(first); expect(Math.max(...page.boxes().map(box => box.right))).toBeLessThanOrEqual(size.width - inset); expect(page.outside()).toEqual([]);
  const beside = page.viewport(); page.settle({ sideInset: 0 }); expect(page.viewport()).toEqual(beside);
  // 窗口小到放不下：缩到全露着；再变大，照旧不动。
  resize(760, 420); page.settle(); expect(page.outside()).toEqual([]); const small = page.viewport(); expect(small.zoom).toBeLessThan(beside.zoom); resize(1700, 900); page.settle(); expect(page.viewport()).toEqual(small);
});
it('从空画布放起来的：放下以后都露着，窗口变大变小也不动，盖住了才缩小', async () => {
  const start = loopCanvas(), page = mount({ ...start, graph: { ...start.graph, nodes: [], edges: [] }, editorState: { ...start.editorState, positions: {} } }); await opened();
  for (const kind of ['llm.call', 'input.current', 'output']) { fireEvent.click(page.view.container.querySelector(`[data-add="${kind}"]`)!); page.settle(); expect(page.outside()).toEqual([]); }
  const own = page.viewport(); resize(1700, 900); page.settle(); expect(page.viewport()).toEqual(own);
  resize(700, 420); page.settle(); expect(page.outside()).toEqual([]); expect(page.viewport().zoom).toBeLessThan(own.zoom);
});
it('方块变高，还是每张都露着：贴着边也不动，不为留空隙挪一下', () => {
  const { start } = edged(), page = mount({ ...start, editorState: { ...start.editorState, viewport: { x: 0, y: 0, zoom: 1 } } }), small = page.boxes().map(box => box.bottom - box.top);
  // 替他摆好的那个视野，再把画布收窄到最右边那张只剩 4。
  resize(Math.ceil(Math.max(...page.boxes().map(box => box.right))) + 4, 800); page.settle(); const own = page.viewport();
  page.settle({ portLevel: 4 }); expect(page.boxes().some((box, i) => box.bottom - box.top > small[i]!)).toBe(true); expect(page.outside()).toEqual([]); expect(page.viewport()).toEqual(own);
});
it('点过“整理”就记一笔，第三关不再提它', () => {
  const page = mount(loopCanvas()); expect(coachSeen(ARRANGE_USED, false)).toBe(false); fireEvent.click(page.view.getByRole('button', { name: '整理布局' })); expect(coachSeen(ARRANGE_USED, false)).toBe(true);
});
it('“缩小”“放大”点一下看得出变化：66% 到 50%，不停在 65%', () => {
  const start = loopCanvas(), page = mount({ ...start, editorState: { ...start.editorState, viewport: { x: 5, y: 5, zoom: 0.66 } } }), press = (name: string) => { fireEvent.click(page.view.getByRole('button', { name })); page.settle(); return page.viewport().zoom; };
  expect(press('缩小画布')).toBe(0.5); expect(press('放大画布')).toBe(0.65); expect(press('放大画布')).toBe(0.8);
});
