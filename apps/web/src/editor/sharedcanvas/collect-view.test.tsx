// @vitest-environment jsdom
// 收成模块以后，画面看得全不全（docs/plans/learner-experience/modules-tasks.md 第六节任务 7）：有卡露不全，自己缩到露全；本来就露得全，画面别动。
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { createRef, useState } from 'react';
import type { CanvasGraph, ModuleKind, SolutionSpec } from '@agent-learning/contracts';
import { contextReference } from '../../../../../packages/levels/src';
import { moduleCardId, moduleParts } from '../../../../../packages/levels/src/modules';
import { demoGraph } from '../../demo/graphs';
import { gatherModules } from '../modules';
import { foldSession } from '../session-canvas/fold';
import { wiredTo } from '../session-canvas/harness/fixture';
import { TeachingCanvas } from './TeachingCanvas';
import type { CanvasTransactionHandle } from './TeachingCanvas';
import { projectNodes } from './geometry';
import { moduleScene } from './module-display';
import { emptyCanvas } from './state';
import type { CanvasDocument } from './state';

/** 1920×1080 的窗口里，第六关接线页的画布去掉右边的引导有这么大；底下工具条占掉 76，和 TeachingCanvas.tsx 里的 FIT_INSET.bottom 一样。 */
const SCREEN = { width: 1325, height: 995 }, TOOLBAR = 76;
beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} }); vi.stubGlobal('DOMMatrixReadOnly', class { m22 = 1; });
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(SCREEN.width); vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(SCREEN.height);
});
afterEach(() => { cleanup(); localStorage.clear(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const session = { limits: {}, from: '第五关', brought: [], opened: [], start: null };
/** 第六关任务 2：写摘要的那一串单独接好了，从第五关带来的三个模块收着。 */
const six = () => foldSession(contextReference(wiredTo(5) as SolutionSpec, 2));
/** 打开这张画布，点一下“整理”；要收的那个模块还没收。 */
function open(level: number, graph: CanvasGraph, module: ModuleKind) {
  const handle = createRef<CanvasTransactionHandle>(), groups = gatherModules(graph, []).filter(group => group.module !== module), start: CanvasDocument = { graph, editorState: { ...emptyCanvas().editorState, ...(groups.length ? { groups } : {}) } }; let now = start;
  const Page = () => { const [value, setValue] = useState(start); return <TeachingCanvas {...value} documentKey="collect-view" level={level} transactionRef={handle} {...(level > 4 ? { session } : {})} onChange={next => { now = next; setValue(next); }} />; };
  const view = render(<Page />), press = (name: string) => fireEvent.click(view.getByRole('button', { name })); press('整理布局');
  const seen = () => now.editorState.viewport;
  /** 露不全的几张，照现在缩到的大小量。 */
  const cut = () => {
    const { x, y, zoom } = seen(), scene = moduleScene(now.graph, now.editorState, projectNodes(now.graph, now.editorState.displayNames, true, zoom, level), { inside: null, level, round: Infinity, zoom });
    return scene.graph.nodes.filter(({ id }) => { const at = scene.positions[id]!, { width, height } = scene.projection.get(id)!; return at.x * zoom + x < 0 || at.y * zoom + y < 0 || (at.x + width) * zoom + x > SCREEN.width || (at.y + height) * zoom + y > SCREEN.height - TOOLBAR; }).map(({ id }) => id);
  };
  /** 把画面挪开这么多，缩放不动。 */
  const move = (x: number, y: number) => act(() => handle.current!.commit(value => ({ ...value, editorState: { ...value.editorState, viewport: { x: value.editorState.viewport.x + x, y: value.editorState.viewport.y + y, zoom: value.editorState.viewport.zoom } } }), { reason: 'test', semantic: false }));
  const collect = () => { act(() => { expect(handle.current!.collectModule(moduleParts(now.graph, module).needed).ok).toBe(true); }); expect(view.container.querySelector(`.react-flow__node[data-id="${moduleCardId(module)}"]`)).toBeTruthy(); };
  return { press, seen, cut, move, collect };
}

it('第六关收“上下文压缩”：最上面一排在画面外头，收完自己露全，不放大；撤销一下，画面也回去', () => {
  const page = open(6, six(), 'compaction'); expect(page.cut()).toEqual([]);
  page.move(0, -260); const before = page.seen(); expect(page.cut()).not.toEqual([]);
  page.collect(); expect(page.cut()).toEqual([]); expect(page.seen().zoom).toBeLessThanOrEqual(before.zoom);
  page.press('撤销'); expect(page.seen()).toEqual(before);
});
it('本来就露得全：画面一点不动，底下贴着工具条也不动', () => {
  const page = open(6, six(), 'compaction'), before = page.seen(); page.collect(); expect(page.cut()).toEqual([]); expect(page.seen()).toEqual(before);
  page.press('撤销'); let edge = page.seen(); for (let i = 0; i < 200 && !page.cut().length; i++) { edge = page.seen(); page.move(0, 1); }
  page.move(0, -1); expect(page.cut()).toEqual([]); expect(page.seen()).toEqual(edge); expect(edge.y).toBeGreaterThan(before.y);
  page.collect(); expect(page.seen()).toEqual(edge);
});
it('前四关第一次收模块也一样：左边露不全，收完露全', () => {
  const page = open(4, demoGraph('build-loop'), 'context'); page.move(-300, 0); expect(page.cut()).not.toEqual([]); page.collect(); expect(page.cut()).toEqual([]);
});
