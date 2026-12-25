// @vitest-environment jsdom
// 存着以前随便合的组、存着模块和只接了一头的线、存着对不上的线，都打得开，不白屏：旧的组丢掉，里面几张卡照样在画布上，模块是一张模块卡。
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';
import type { CanvasEditorState, CanvasModule } from '@agent-learning/contracts';
import { moduleWires } from '../../../../packages/levels/src/module-wires';
import { gatherModules } from './modules';
import { foldSession } from './session-canvas/fold';
import { definitions, openRound } from './session-canvas/harness/fixture';
import { openSessionCanvas } from './session-canvas/state';
import { SessionCanvas } from './session-canvas/SessionCanvas';

beforeEach(() => { vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} }); vi.stubGlobal('DOMMatrixReadOnly', class { m22 = 1; }); HTMLElement.prototype.setPointerCapture = () => {}; });
afterEach(() => { cleanup(); localStorage.clear(); vi.unstubAllGlobals(); });

const { solution, editorState, session } = openRound(5), graph = foldSession(solution), modules = gatherModules(graph, []);
/** 存过、刷新以后再打开。groups 是存档里那一栏原来的样子。 */
function reopen(groups: readonly unknown[] | undefined) {
  const { groups: _groups, ...rest } = editorState, saved = JSON.parse(JSON.stringify({ ...rest, ...(groups ? { groups } : {}) })) as CanvasEditorState, state = openSessionCanvas(solution, { fieldValues: { sessionCanvas: saved as never } });
  const view = render(<SessionCanvas documentKey="old" solution={solution} editorState={state} definitions={definitions} session={session} onInspectNode={vi.fn()} onChange={vi.fn()} />);
  return { groups: state.groups, positions: state.positions, shown: [...view.container.querySelectorAll<HTMLElement>('.react-flow__node')].map(node => node.dataset.id!), view };
}
const half = { kind: 'data' as const, from: { nodeId: 'call', port: 'response' }, to: { nodeId: 'module-tools', port: 'response' } };
const tools = (nodeIds: string[], more: Partial<CanvasModule> = {}): CanvasModule => ({ id: 'module-tools', name: '工具执行', nodeIds, collapsed: true, module: 'tools', ...more });
const old = [{ id: 'group-1', name: '我的一组', nodeIds: ['current', 'call'], collapsed: true }, { id: 'group-2', name: '叠好的消息', nodeIds: ['system', 'compose'], collapsed: false, opened: true }];
it.each<[string, readonly CanvasModule[] | undefined]>([
  ['一个都没收', undefined], ['四个模块都收着', modules],
  ['模块里只剩一张，还有只接了一头的线', [tools(['tool'], { segments: [half] })]],
  ['存着的线和卡早就对不上了', [tools(['tool', 'gone'], { segments: [half, { ...half, from: { nodeId: 'gone', port: 'response' } }, { ...half, to: { nodeId: 'module-tools', port: 'nothing' } }] })]],
])('%s：打得开，收着的原样还在', (_name, groups) => {
  const { groups: kept, shown, view } = reopen(groups);
  expect(kept).toEqual(groups); expect(shown.filter(id => id.startsWith('module-')).sort()).toEqual((groups ?? []).map(item => item.id).sort()); expect(shown.length).toBeGreaterThan(5);
  expect(() => moduleWires({ graph, groups: kept ?? [] })).not.toThrow();
  if (groups?.[0]) { fireEvent.doubleClick(view.container.querySelector(`.react-flow__node[data-id="${groups[0].id}"]`)!); expect(view.container.querySelector('.react-flow__node')).toBeTruthy(); expect(view.container.querySelector('.canvas-module-bar')).toBeTruthy(); }
});
it.each<[string, readonly unknown[], readonly CanvasModule[]]>([['只有旧的组', old, []], ['旧的组和模块都有', [old[0], tools(['tool']), old[1]], [tools(['tool'])]]])('%s：旧的组丢掉，里面几张卡都在原来的地方，一张不少；模块留着', (_name, groups, left) => {
  const { groups: kept, positions, shown, view } = reopen(groups), inside = left.flatMap(item => item.nodeIds);
  expect(kept).toEqual(left); expect([...shown].sort()).toEqual([...graph.nodes.map(node => node.id).filter(id => !inside.includes(id)), ...left.map(item => item.id)].sort());
  for (const id of old.flatMap(item => item.nodeIds)) expect(positions[id], id).toEqual(editorState.positions[id]);
  expect(view.container.textContent).not.toMatch(/我的一组|叠好的消息/); expect(document.querySelector('dialog[open]')).toBeNull();
});
