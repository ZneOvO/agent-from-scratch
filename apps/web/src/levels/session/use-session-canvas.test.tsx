// @vitest-environment jsdom
// 画布的样子什么时候存：点一下才变一次的当场存，一秒变几十次的停手再存，离开页面先补存，不许写的时候不写。
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { CanvasEditorState, Draft } from '@agent-learning/contracts';
import { gatherModules } from '../../editor/modules';
import { foldSession, openSessionCanvas, SESSION_CANVAS_FIELD } from '../../editor/session-canvas';
import { wiredTo } from '../../editor/session-canvas/harness/fixture';
import { useSessionCanvas } from './use-session-canvas';

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); });

const solution = wiredTo(1), graph = foldSession(solution), opened = openSessionCanvas(solution, { fieldValues: {} });
const start: CanvasEditorState = { ...opened, groups: gatherModules(graph, []) };
/** 只接了外面那一头：LLM Call 的原始响应 → 工具执行。 */
const half = (state: CanvasEditorState): CanvasEditorState => ({ ...state, groups: state.groups!.map(group => group.module === 'tools' ? { ...group, segments: [{ kind: 'data', from: { nodeId: 'call', port: 'response' }, to: { nodeId: 'module-tools', port: 'response' } }] } : group) });
const moved = (state: CanvasEditorState, x: number): CanvasEditorState => ({ ...state, viewport: { ...state.viewport, x } });
function mount(allowed = true) {
  const draft = { solution, editorState: { fieldValues: { [SESSION_CANVAS_FIELD]: start } } } as unknown as Draft, stored: CanvasEditorState[] = [], gate = { allowed };
  const save = vi.fn((view: CanvasEditorState) => { if (gate.allowed) stored.push(view); return gate.allowed; });
  const hook = renderHook(({ writable }) => useSessionCanvas({ enabled: true, draft, writable, save })!, { initialProps: { writable: allowed } });
  const change = (next: CanvasEditorState, saved = false) => act(() => hook.result.current.change(next, saved));
  return { stored, save, gate, change, state: () => hook.result.current.state, allow: (writable: boolean) => { gate.allowed = writable; hook.rerender({ writable }); }, wait: (ms: number) => act(() => { vi.advanceTimersByTime(ms); }), leave: (name: 'beforeunload' | 'pagehide') => act(() => { window.dispatchEvent(new Event(name)); }), hook };
}

it('只接了一头的线、收着的模块：一变就存，存的是新的那一份，不用再存第二遍', () => {
  const page = mount(); page.change(half(start)); expect(page.stored).toEqual([half(start)]); page.wait(2000); page.leave('pagehide'); expect(page.stored).toHaveLength(1);
  page.change({ ...half(start), groups: [] }); expect(page.stored).toHaveLength(2); expect(page.state().groups).toEqual([]);
});
it('缩放、拖画布、拖卡片、改名字：停手 0.4 秒才存一次，不跟着手一下一下存', () => {
  const page = mount(); for (let x = 1; x <= 30; x++) { page.change({ ...moved(start, x), positions: { ...start.positions, call: { x, y: 0 } }, displayNames: { call: `电话 ${x}` } }); page.wait(16); } expect(page.save).not.toHaveBeenCalled();
  page.wait(399); expect(page.stored).toHaveLength(1); expect(page.stored[0]!.viewport.x).toBe(30);
});
it('跟着方案一起存过了的，不单独再存', () => { const page = mount(); page.change(half(start), true); page.wait(2000); page.leave('beforeunload'); expect(page.save).not.toHaveBeenCalled(); });
it('还没停手就离开页面：刷新、关掉、切走，都先补存一次；没有欠着的就不存', () => {
  const page = mount(); page.leave('beforeunload'); expect(page.save).not.toHaveBeenCalled();
  page.change(moved(start, 5)); page.leave('beforeunload'); page.leave('pagehide'); expect(page.stored.map(view => view.viewport.x)).toEqual([5]);
  page.change(moved(start, 6)); page.leave('pagehide'); expect(page.stored.map(view => view.viewport.x)).toEqual([5, 6]);
  const hidden = vi.spyOn(document, 'visibilityState', 'get'); page.change(moved(start, 7)); hidden.mockReturnValue('visible'); act(() => { document.dispatchEvent(new Event('visibilitychange')); }); expect(page.stored).toHaveLength(2);
  hidden.mockReturnValue('hidden'); act(() => { document.dispatchEvent(new Event('visibilitychange')); }); expect(page.stored.map(view => view.viewport.x)).toEqual([5, 6, 7]); page.wait(2000); expect(page.stored).toHaveLength(3);
});
it('正在运行，不许写：一份也不写进去，离开页面也不硬写；跑完了再存，存的是最后的样子', () => {
  const page = mount(false); page.change({ ...start, groups: [] }); page.change(moved({ ...start, groups: [] }, 9)); page.wait(2000); page.leave('beforeunload'); page.leave('pagehide');
  expect(page.stored).toEqual([]); expect(page.state().viewport.x).toBe(9);
  page.allow(true); page.wait(400); expect(page.stored).toHaveLength(1); expect(page.stored[0]).toMatchObject({ groups: [], viewport: { x: 9 } });
});
it('前一份还在存的时候又接了一头：不等它，排在后面存', () => { const page = mount(); page.hook.rerender({ writable: false }); page.change(half(start)); expect(page.stored).toEqual([half(start)]); });
