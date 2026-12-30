// @vitest-environment jsdom
// 收成模块以后怎么摆（docs/plans/learner-experience/modules-tasks.md 第四节、第六节）：外面一屏看得全、字够大，
// 里面输入块在左、输出块在右，谁也不压着谁。第五关到第十关接好的画布都量一遍。
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { createRef, useState } from 'react';
import type { CanvasGraph, ModuleKind, SolutionSpec } from '@agent-learning/contracts';
import { codingReference, contextReference, memoryReference, skillsReference, subagentsReference } from '../../../../../packages/levels/src';
import { moduleWires } from '../../../../../packages/levels/src/module-wires';
import { demoGraph } from '../../demo/graphs';
import { gatherModules } from '../modules';
import { foldSession } from '../session-canvas/fold';
import { wiredTo } from '../session-canvas/harness/fixture';
import { TeachingCanvas } from './TeachingCanvas';
import type { CanvasLocation, CanvasTransactionHandle } from './TeachingCanvas';
import { projectNodes } from './geometry';
import { arrangeInside, blockPositions, settleColumn } from './module-layout';
import { moduleScene } from './module-display';
import { emptyCanvas } from './state';
import type { CanvasDocument } from './state';

/** 1920×1080 的窗口里，会话关的画布有这么大（level-06-canvas-spec.md 第七节量的：用得上的是 1240×633）。 */
const SCREEN = { width: 1296, height: 765 }, SPARE = { side: 28, bottom: 76 };
beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} }); vi.stubGlobal('DOMMatrixReadOnly', class { m22 = 1; });
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(SCREEN.width); vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(SCREEN.height);
});
afterEach(() => { cleanup(); localStorage.clear(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const five = () => wiredTo(5) as SolutionSpec, six = () => contextReference(five(), 5), seven = () => skillsReference(six(), 3), eight = () => memoryReference(seven(), 4), nine = () => codingReference(eight(), 5);
const LEVELS: readonly (readonly [number, () => CanvasGraph])[] = [[4, () => demoGraph('build-loop')], [5, () => foldSession(five())], [6, () => foldSession(six())], [7, () => foldSession(seven())], [8, () => foldSession(eight())], [9, () => foldSession(nine())], [10, () => foldSession(subagentsReference(nine(), 5))]];
const session = { limits: {}, from: '第四关', brought: [], opened: [], start: null };

interface Box { id: string; x: number; y: number; width: number; height: number }
/** 打开这张画布，点一下“整理”。 */
function open(level: number, graph: CanvasGraph) {
  const handle = createRef<CanvasTransactionHandle>(), start: CanvasDocument = { graph, editorState: { ...emptyCanvas().editorState, groups: gatherModules(graph, []) } }; let now = start;
  let locate: (location: CanvasLocation) => void;
  const Page = () => { const [value, setValue] = useState(start), [location, setLocation] = useState<CanvasLocation>(); locate = setLocation; return <TeachingCanvas {...value} documentKey="layout" level={level} transactionRef={handle} {...(location ? { location } : {})} {...(level > 4 ? { session } : {})} onChange={next => { now = next; setValue(next); }} />; };
  const view = render(<Page />), tidy = () => fireEvent.click(view.getByRole('button', { name: '整理布局' }));
  tidy();
  /** 现在看的地方：里面那一层的视野不存进画布，得从画面上读。 */
  const seen = () => { const [x, y, zoom] = view.container.querySelector<HTMLElement>('.react-flow__viewport')!.style.transform.match(/-?[\d.]+/g)!.map(Number) as [number, number, number]; return { x, y, zoom }; };
  /** 画布上现在每一块在哪，照现在缩到的大小算。 */
  const boxes = (): Box[] => { const { editorState } = now, { zoom } = seen(), scene = moduleScene(now.graph, editorState, projectNodes(now.graph, editorState.displayNames, true, zoom, level), { inside: handle.current!.currentModule(), level, round: Infinity, zoom }); return scene.graph.nodes.map(node => ({ id: node.id, ...scene.positions[node.id]!, width: scene.projection.get(node.id)!.width, height: scene.projection.get(node.id)!.height })); };
  /** 点了红牌、“卡住了”里的名字。 */
  const jump = (nodeId: string) => act(() => locate({ nodeId, select: true }));
  /** 一路点“放大”，放到最大。 */
  const enlarge = () => { const button = view.getByRole('button', { name: '放大画布' }) as HTMLButtonElement; while (!button.disabled) fireEvent.click(button); };
  return { tidy, boxes, locate: jump, enlarge, handle: handle.current!, zoom: () => seen().zoom, doc: () => now, offscreen: () => { const { x, y, zoom } = seen(); return boxes().filter(box => box.x * zoom + x < 0 || (box.x + box.width) * zoom + x > SCREEN.width || box.y * zoom + y < 0 || (box.y + box.height) * zoom + y > SCREEN.height - SPARE.bottom + 1).map(box => box.id); } };
}
const overlaps = (boxes: readonly Box[]) => boxes.flatMap((a, i) => boxes.slice(i + 1).flatMap(b => a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y ? [] : [`${a.id} 压着 ${b.id}`]));

describe.each(LEVELS)('第 %i 关接好的画布，点“整理”', (level, build) => {
  it('外面按执行步骤横排，整张图可见，没有重叠', () => {
    const page = open(level, build()), boxes = page.boxes();
    expect(overlaps(boxes)).toEqual([]); expect(page.offscreen()).toEqual([]);
    if (level >= 5) {
      const path = ['module-context', 'history', ...(level >= 6 ? ['module-compaction'] : []), 'call', 'said', 'predicate', 'module-answer', 'output'];
      for (const [index, id] of path.slice(1).entries()) {
        const before = boxes.find(box => box.id === path[index])!;
        expect(boxes.find(box => box.id === id)!.x, id).toBeGreaterThan(before.x + before.width);
      }
      expect(page.zoom()).toBeGreaterThan(0.4);
    }
    // 第五节：第十关一打开是 11 张。
    if (level === 10) expect(page.boxes()).toHaveLength(11);
  });
  it('每个模块里面：没有一张压着另一张，一屏看得全；输入块对齐排在最左边，输出块对齐排在最右边', () => {
    const page = open(level, build());
    for (const { module } of page.doc().editorState.groups!) {
      act(() => void page.handle.enterModule(module!)); page.tidy();
      const boxes = page.boxes(), block = (id: string) => id.startsWith(`module-${module!}:`), cards = boxes.filter(box => !block(box.id)), wires = moduleWires({ graph: page.doc().graph, groups: page.doc().editorState.groups! }).wires.filter(wire => wire.inside === module);
      expect(overlaps(boxes), module).toEqual([]); expect(page.offscreen(), module).toEqual([]);
      for (const wire of wires) {
        const from = cards.find(card => card.id === wire.from.nodeId), to = cards.find(card => card.id === wire.to.nodeId);
        if (from && to && wire.to.port !== 'repeat') expect(to.x, from.id + ' → ' + to.id).toBeGreaterThan(from.x + from.width);
      }
      const left = Math.min(...cards.map(box => box.x)), right = Math.max(...cards.map(box => box.x + box.width)), inputs = boxes.filter(box => block(box.id) && box.x < left), outputs = boxes.filter(box => block(box.id) && box.x >= right);
      expect(inputs.length + outputs.length + cards.length, module).toBe(boxes.length); expect(new Set(inputs.map(box => box.x)).size, module).toBeLessThanOrEqual(1); expect(new Set(outputs.map(box => box.x)).size, module).toBeLessThanOrEqual(1);
      expect(inputs.every(box => wires.every(wire => `module-${module!}:${wire.to.port}` !== box.id || wire.to.nodeId !== `module-${module!}`)), module).toBe(true);
      // 外面那张模块卡没被里面的整理带着跑。
      act(() => page.handle.leaveModule()); expect(overlaps(page.boxes()), module).toEqual([]);
    }
  });
});

describe('进到模块里面', () => {
  /** 第六关接好的“上下文压缩”，里面几张散得很开：外面摆的是哪儿，收进来还是哪儿。 */
  function scattered() {
    const page = open(6, foldSession(six())), ids = page.doc().editorState.groups!.find(group => group.module === 'compaction')!.nodeIds, spread = Object.fromEntries(ids.map((id, index) => [id, { x: 400 + index * 700, y: index % 2 * 900 }])), graph = page.doc().graph;
    act(() => page.handle.commit(now => ({ ...now, editorState: { ...now.editorState, positions: { ...now.editorState.positions, ...spread } } }), { reason: 'layout', semantic: false }));
    const at = () => Object.fromEntries(ids.map(id => [id, page.doc().editorState.positions[id]!])), corner = () => ({ x: Math.min(...Object.values(at()).map(point => point.x)), y: Math.min(...Object.values(at()).map(point => point.y)) });
    return { ...page, ids, graph, at, corner, spread };
  }
  const undo = () => document.querySelector<HTMLButtonElement>('[aria-label="撤销"]')!;
  it('头一次进去就是整理好的：和点一下“整理”一样；方案不变，不占一步撤销，外面那张模块卡不动', () => {
    const page = scattered(), corner = page.corner(), steps = undo().disabled; act(() => void page.handle.enterModule('compaction'));
    const first = page.at(), zoom = page.zoom(); expect(first).not.toEqual(page.spread); expect(overlaps(page.boxes())).toEqual([]); expect(page.offscreen()).toEqual([]); expect(page.corner()).toEqual(corner); expect(page.doc().graph).toBe(page.graph); expect(undo().disabled).toBe(steps);
    page.tidy(); expect(page.at()).toEqual(first); expect(page.zoom()).toBeCloseTo(zoom, 2);
  });
  it('他在里面挪过的，出来再进去照他摆的；人还在里面就刷新，再进去也一样', () => {
    const page = scattered(); act(() => void page.handle.enterModule('compaction')); const id: string = 'compact-update', moved: ReturnType<typeof page.at> = { ...page.at(), [id]: { x: page.at()[id]!.x + 160, y: page.at()[id]!.y + 240 } }, move = () => act(() => page.handle.commit(now => ({ ...now, editorState: { ...now.editorState, positions: { ...now.editorState.positions, ...moved } } }), { reason: 'layout', semantic: false }));
    move(); const kept = JSON.parse(JSON.stringify(page.doc())) as CanvasDocument; act(() => page.handle.leaveModule()); act(() => void page.handle.enterModule('compaction')); expect(page.at()).toEqual(moved);
    cleanup(); const handle = createRef<CanvasTransactionHandle>(); let now = kept; render(<TeachingCanvas {...kept} documentKey="again" level={6} session={session} transactionRef={handle} onChange={next => { now = next; }} />); act(() => void handle.current!.enterModule('compaction')); for (const node of page.ids) expect(now.editorState.positions[node]).toEqual(moved[node]);
  });
  it('进去看过以后，在外面撤销前面的一步，里面还是摆好的', () => {
    const page = scattered(); act(() => page.handle.commit(now => ({ ...now, editorState: { ...now.editorState, displayNames: { call: '她' } } }), { reason: 'name', semantic: false })); act(() => void page.handle.enterModule('compaction')); const first = page.at(); act(() => page.handle.leaveModule());
    fireEvent.click(undo()); expect(page.doc().editorState.displayNames).toEqual({}); expect(page.at()).toEqual(first);
  });
  it('点名字跳进来，一屏放得下就整个放进来，再选中那张；已经在里面、看不全的，也一样', () => {
    const page = open(9, foldSession(nine())), whole = () => { expect(page.offscreen()).toEqual([]); };
    for (const { module, nodeIds } of page.doc().editorState.groups!) for (const id of [nodeIds[0]!, nodeIds.at(-1)!]) { page.locate(id); expect(page.handle.currentModule()).toBe(module); whole(); expect(page.doc().editorState.selectedNodeIds).toEqual([id]); act(() => page.handle.leaveModule()); }
    page.locate('tool'); page.enlarge(); expect(page.offscreen().length).toBeGreaterThan(0); page.locate('tool'); whole();
  });
});

const card = (id: string, x: number, y: number, ports: { name: string; direction: 'input' | 'output'; y: number }[], height = 200) => ({ id, x, y, geometry: { width: 240, height, labelInset: 0, ports: ports.map(port => ({ ...port, type: 'text', required: false, x: port.direction === 'input' ? 0 : 240 })) } }) as never;
const block = (id: string, direction: 'input' | 'output') => ({ id, geometry: { width: 160, height: 66, labelInset: 0, ports: [{ name: id, direction, type: 'text', required: false, x: 0, y: 33 }] } }) as never;
const wire = (from: string, out: string, to: string, port: string) => ({ id: `${from}${to}`, kind: 'data' as const, from: { nodeId: from, port: out }, to: { nodeId: to, port } });
it('输入块对着用它的那个口，先后和口的先后一样；没人用的排在最后', () => {
  const at = blockPositions([card('a', 0, 0, [{ name: 'one', direction: 'input', y: 50 }, { name: 'two', direction: 'input', y: 170 }])], [block('idle', 'output'), block('second', 'output'), block('first', 'output')], [wire('second', 'second', 'a', 'two'), wire('first', 'first', 'a', 'one')]);
  expect(at.first!.y + 33).toBe(50); expect(at.second!.y + 33).toBe(170); expect(at.idle!.y).toBeGreaterThan(at.second!.y + 66); expect(new Set(Object.values(at).map(point => point.x))).toEqual(new Set([-248]));
});
it('一列里几样都想待在同一个地方：不重叠，整块离想的地方最近', () => {
  const at = settleColumn([{ id: 'a', want: 100, height: 50 }, { id: 'b', want: 101, height: 50 }, { id: 'c', want: 400, height: 50 }], 10); expect(at.get('b')! - at.get('a')!).toBe(60); expect(Math.abs((at.get('a')! + at.get('b')!) / 2 - 100.5)).toBeLessThanOrEqual(1); expect(at.get('c')).toBe(400);
});
it('里面整理：接在一起的两张从左到右，还没接线的也有自己的地方', () => {
  const graph = foldSession(nine()), ids = gatherModules(graph, []).find(group => group.module === ('answer' satisfies ModuleKind))!.nodeIds, inner: CanvasGraph = { ...graph, nodes: [...graph.nodes.filter(node => ids.includes(node.id)), { id: 'fresh', kind: 'session.next', version: '2.0.0', config: {} }], edges: graph.edges.filter(edge => ids.includes(edge.from.nodeId) && ids.includes(edge.to.nodeId)) }, shapes = projectNodes(inner), at = arrangeInside(inner, shapes);
  expect(Object.keys(at).sort()).toEqual([...ids, 'fresh'].sort()); expect(overlaps(Object.entries(at).map(([id, point]) => ({ id, ...point, width: shapes.get(id)!.width, height: shapes.get(id)!.height })))).toEqual([]);
  const save = inner.nodes.find(node => node.kind === 'session.save')!.id; for (const edge of inner.edges.filter(edge => edge.from.nodeId === save)) expect(at[edge.to.nodeId]!.x).toBeGreaterThan(at[save]!.x);
});
