// @vitest-environment jsdom
// 存着旧的组、存着模块和只接了一头的线、存着对不上的线，都打得开，不白屏：旧的组还是一张组卡片，模块是一张模块卡。
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';
import type { CanvasEditorState, EditorGroup } from '@agent-learning/contracts';
import { moduleWires } from '../../../../packages/levels/src/module-wires';
import { gatherModules } from './groups';
import { foldSession } from './session-canvas/fold';
import { definitions, openRound } from './session-canvas/harness/fixture';
import { openSessionCanvas } from './session-canvas/state';
import { SessionCanvas } from './session-canvas/SessionCanvas';

beforeEach(() => { vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} }); vi.stubGlobal('DOMMatrixReadOnly', class { m22 = 1; }); HTMLElement.prototype.setPointerCapture = () => {}; });
afterEach(() => { cleanup(); localStorage.clear(); vi.unstubAllGlobals(); });

const { solution, editorState, session } = openRound(5), graph = foldSession(solution), modules = gatherModules(graph, []);
/** 存过、刷新以后再打开。 */
function reopen(groups: readonly EditorGroup[] | undefined) {
  const { groups: _groups, ...rest } = editorState, saved = JSON.parse(JSON.stringify({ ...rest, ...(groups ? { groups } : {}) })) as CanvasEditorState, state = openSessionCanvas(solution, { fieldValues: { sessionCanvas: saved as never } });
  const view = render(<SessionCanvas documentKey="old" solution={solution} editorState={state} definitions={definitions} session={session} onInspectNode={vi.fn()} onChange={vi.fn()} />);
  return { groups: state.groups, shown: [...view.container.querySelectorAll<HTMLElement>('.react-flow__node')].map(node => node.dataset.id!), view };
}
const half = { kind: 'data' as const, from: { nodeId: 'call', port: 'response' }, to: { nodeId: 'module-tools', port: 'response' } };
it.each<[string, readonly EditorGroup[] | undefined, readonly string[]]>([
  ['没有组', undefined, []],
  ['旧的组：随便圈的几样，名字是自己起的', [{ id: 'group-1', name: '我的一组', nodeIds: ['current', 'call'], collapsed: true }, { id: 'group-2', name: '叠好的消息', nodeIds: ['system', 'compose'], collapsed: false, opened: true }], ['group:group-1']],
  ['四个模块都收着', modules, modules.map(group => group.id)],
  // 旧的组只剩一张就不画成卡片了，模块还画：它是哪个模块、口在哪都没变。
  ['模块里只剩一张，还有只接了一头的线', [{ id: 'module-tools', name: '工具执行', nodeIds: ['tool'], collapsed: true, module: 'tools', segments: [half] }], ['module-tools']],
  ['存着的线和卡早就对不上了', [{ id: 'module-tools', name: '工具执行', nodeIds: ['tool', 'gone'], collapsed: true, module: 'tools', segments: [half, { ...half, from: { nodeId: 'gone', port: 'response' } }, { ...half, to: { nodeId: 'module-tools', port: 'nothing' } }] }], ['module-tools']],
])('%s：打得开，存着的组原样还在', (_name, groups, cards) => {
  const { groups: kept, shown, view } = reopen(groups);
  expect(kept).toEqual(groups); expect(shown.filter(id => /^(group:|module-)/.test(id)).sort()).toEqual([...cards].sort()); expect(shown.length).toBeGreaterThan(5);
  expect(() => moduleWires({ graph, groups: kept ?? [] })).not.toThrow();
  if (cards[0]) { fireEvent.doubleClick(view.container.querySelector(`.react-flow__node[data-id="${cards[0]}"]`)!); expect(view.container.querySelector('.react-flow__node')).toBeTruthy(); expect(Boolean(view.container.querySelector('.canvas-module-bar'))).toBe(cards[0].startsWith('module-')); }
});
