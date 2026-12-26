// @vitest-environment jsdom
// 会话关的画布：组件箱、能动什么、一个入口收好几根、撤销。细案第二节，附录三“画布要加的”。
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { applySessionEditorCommand } from '../session/adapter';
import type { SessionRound } from '../../../../../packages/levels/src';
import { SessionCanvas } from './SessionCanvas';
import type { SessionCanvasChange } from './SessionCanvas';
import { foldSession } from './fold';
import { canvasScope } from './state';
import { definitions, openRound, wiredTo } from './harness/fixture';

beforeEach(() => { vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} }); vi.stubGlobal('DOMMatrixReadOnly', class { m22 = 1; }); HTMLElement.prototype.setPointerCapture = () => {}; });
afterEach(() => { cleanup(); localStorage.clear(); vi.unstubAllGlobals(); });
/** 像页面那样接：命令过一遍核对才存，存了再画。 */
function open(round: SessionRound, start = wiredTo(round), loose = true) {
  const opened = openRound(round, start), { session } = opened; let { solution, editorState } = opened; const changes: SessionCanvasChange[] = [];
  // 多半要直接碰到每一张：不收着模块。
  if (loose) editorState = { ...editorState, groups: [] };
  const element = () => <SessionCanvas documentKey="session" solution={solution} editorState={editorState} definitions={definitions} session={session} onInspectNode={vi.fn()} onChange={change => {
    changes.push(change); editorState = change.editorState;
    if (change.command) solution = applySessionEditorCommand(solution, canvasScope(solution, definitions, session.limits, session.brought, session.opened), change.command);
  }} />;
  const view = render(element()), act = (run: () => void) => { run(); view.rerender(element()); };
  const port = (id: string, side: '输入' | '输出', name: string) => view.getByLabelText(`${id} ${side} ${name}`);
  return {
    view, changes, graph: () => foldSession(solution), editor: () => editorState, session,
    add: (kind: string) => { const before = new Set(foldSession(solution).nodes.map(node => node.id)); act(() => fireEvent.click(view.container.querySelector(`[data-add="${kind}"]`)!)); return foldSession(solution).nodes.find(node => !before.has(node.id))?.id; },
    connect: (from: string, out: string, to: string, into: string) => { act(() => fireEvent.click(port(from, '输出', out))); act(() => fireEvent.click(port(to, '输入', into))); },
    enter: (module: string) => act(() => fireEvent.doubleClick(view.container.querySelector(`.react-flow__node[data-id="module-${module}"]`)!)),
    press: (name: string) => act(() => fireEvent.click(view.getByRole('button', { name }))), select: (nodes: string[], edges: string[] = []) => { editorState = { ...editorState, selectedNodeIds: nodes, selectedEdgeIds: edges }; view.rerender(element()); },
    into: (id: string, name: string) => foldSession(solution).edges.filter(edge => edge.to.nodeId === id && edge.to.port === name).map(edge => `${edge.from.nodeId}.${edge.from.port}`).sort(),
    says: () => view.container.querySelector('[role="status"]')!.textContent,
  };
}

it('组件箱只有这一关能拿的；带来的收成一行，点开能定位；任务 1 是空的，说不用接线', () => {
  const kinds = (canvas: ReturnType<typeof open>) => [...canvas.view.container.querySelectorAll('[data-add]')].map(item => item.getAttribute('data-add')).sort();
  const first = open(1); expect(kinds(first)).toEqual([]); expect(first.view.getByText('这个任务不用接线。')).toBeTruthy(); cleanup();
  const second = open(2, wiredTo(1)); expect(kinds(second)).toEqual(['round.append', 'session.save']); expect(second.view.getByText('这一关能拿的')).toBeTruthy();
  const brought = [...second.view.container.querySelectorAll<HTMLElement>('[data-locate-brought]')]; expect(second.view.getByText(`从第四关带来的 · ${brought.length} 样`)).toBeTruthy(); expect(brought.map(item => item.dataset.locateBrought).sort()).toEqual(second.graph().nodes.map(node => node.id).sort());
  cleanup(); expect(kinds(open(5, wiredTo(4)))).toEqual(['round.append', 'session.load', 'session.nextTask', 'session.readSupplements', 'session.save']);
});
it('拿满了就变灰，能定位；没满不说一共要几张', () => {
  const canvas = open(2, wiredTo(1)), button = () => canvas.view.container.querySelector<HTMLButtonElement>('[data-add="session.save"]')!;
  for (let count = 1; count <= 4; count++) { expect(button().disabled).toBe(false); expect(canvas.view.container.querySelector('.canvas-shelf-existing')).toBeNull(); canvas.add('session.save'); }
  expect(button().disabled).toBe(true); expect(button().title).toContain('最多放 4 张'); expect(canvas.view.getByText('已放置 4/4')).toBeTruthy(); expect(canvas.view.container.querySelectorAll('[data-locate-existing]')).toHaveLength(4);
  expect(canvas.graph().nodes.filter(node => node.kind === 'session.save')).toHaveLength(4);
});
it('一个入口收好几根：三根都留着，撤销一次退一根；从收着线的入口拉，是再加一根', () => {
  const canvas = open(2, wiredTo(1)), before = canvas.into('history', 'repeat'), extra = [canvas.add('round.append')!, canvas.add('round.append')!]; expect(before).toHaveLength(1);
  canvas.connect(extra[0]!, 'next', 'history', 'repeat'); canvas.connect(extra[1]!, 'next', 'history', 'repeat');
  expect(canvas.into('history', 'repeat')).toEqual([...before, `${extra[0]}.next`, `${extra[1]}.next`].sort());
  canvas.press('撤销'); expect(canvas.into('history', 'repeat')).toEqual([...before, `${extra[0]}.next`].sort());
  canvas.press('撤销'); expect(canvas.into('history', 'repeat')).toEqual(before);
  canvas.press('重做'); expect(canvas.into('history', 'repeat')).toHaveLength(2);
  // 从收着线的入口这头拿起来：手里是一根新的，一头就在这个入口上，原来的一根没拔。
  const third = canvas.add('session.save')!, held = () => canvas.view.container.querySelector('.canvas-port[data-fixed=true] [data-port]')?.getAttribute('data-port');
  fireEvent.pointerDown(canvas.view.getByLabelText('history 输入 repeat'), { button: 0, pointerId: 1, clientX: 5, clientY: 5 }); expect(held()).toBe('history:input:repeat'); expect(canvas.into('history', 'repeat')).toHaveLength(2); fireEvent.keyDown(canvas.view.getByLabelText('自由搭建画布'), { key: 'Escape' });
  // 一个出口还是只出一根。
  canvas.connect(third, 'next', 'history', 'repeat'); canvas.connect(third, 'next', 'output', 'enter'); expect(canvas.into('history', 'repeat')).toHaveLength(2); expect(canvas.into('output', 'enter')).toContain(`${third}.next`);
});
it('带来的删不掉，收数据的线拔不动；执行线随便删；自己拿的能删，撤销就回来', () => {
  const canvas = open(2), wire = (to: string, port: string) => canvas.graph().edges.find(edge => edge.to.nodeId === to && edge.to.port === port)!.id, before = canvas.graph();
  canvas.select(['call']); canvas.press('删除所选'); expect(canvas.says()).toBe('这是前面几关搭好的，这一关不用删。'); expect(canvas.graph()).toEqual(before);
  canvas.select([], [wire('call', 'messages')]); canvas.press('删除这根线'); expect(canvas.says()).toBe('这根是前面几关接好的，这一关不用动。'); expect(canvas.graph()).toEqual(before);
  canvas.press('重接终点'); expect(canvas.says()).toBe('这根是前面几关接好的，这一关不用动。');
  canvas.select(['call', 'session-save-tool']); canvas.press('删除所选'); expect(canvas.graph().nodes.map(node => node.id).sort()).toEqual(before.nodes.map(node => node.id).filter(id => id !== 'session-save-tool').sort());
  canvas.press('撤销'); expect(canvas.graph().nodes.map(node => node.id).sort()).toEqual(before.nodes.map(node => node.id).sort()); expect(canvas.graph().edges.map(edge => edge.id).sort()).toEqual(before.edges.map(edge => edge.id).sort());
  canvas.select([], [wire('call', 'enter')]); canvas.press('删除这根线'); expect(canvas.into('call', 'enter')).toEqual([]);
});
it('任务 3 起只有“历史消息”能换：进到“上下文组装”里拿一张“载入会话”，接上就换；任务 2 还不能动', () => {
  const canvas = open(3, wiredTo(2), false), compose = canvas.graph().nodes.find(node => node.kind === 'messages.build')!.id;
  canvas.enter('context'); const load = canvas.add('session.load')!; expect(canvas.editor().groups![0]!.nodeIds).toContain(load);
  canvas.connect(load, 'history', compose, 'history'); expect(canvas.into(compose, 'history')).toEqual([`${load}.history`]);
  cleanup(); const earlier = open(2, wiredTo(1), false), before = earlier.graph(); earlier.enter('context'); earlier.select([], [before.edges.find(edge => edge.to.nodeId === compose && edge.to.port === 'history')!.id]); earlier.press('删除这根线'); expect(earlier.says()).toBe('这根是前面几关接好的，这一关不用动。'); expect(earlier.graph()).toEqual(before);
});
it('刚拿出来一根线都没接的，是灰的，写“还没接通”；“起点”牌子还在原来那张上', () => {
  const canvas = open(4, wiredTo(3)), id = canvas.add('session.readSupplements')!, node = (nodeId: string) => canvas.view.container.querySelector<HTMLElement>(`[data-node-id="${nodeId}"]`)!;
  expect(node(id).dataset.unused).toBe('true'); expect(node(id).textContent).toContain('还没接通'); expect(canvas.view.getAllByText('起点')).toHaveLength(1); expect(node('history').parentElement!.textContent).toContain('起点');
});
it('位置、名字、收着的模块从第四关搬过来；新拉的线换了编号，选中和拐点跟着换', () => {
  const canvas = open(2, wiredTo(1), false); expect(canvas.editor().groups).toEqual([expect.objectContaining({ name: '上下文组装', collapsed: true })]); expect(Object.values(canvas.editor().displayNames)).toEqual(['站里的规矩']);
  const id = canvas.add('session.save')!; canvas.connect('call', 'response', id, 'response'); const last = canvas.changes.findLast(change => change.command)!, ids = canvas.graph().edges.map(edge => edge.id);
  expect(last.editorState.selectedEdgeIds.every(edge => ids.includes(edge))).toBe(true); expect(last.command!.operations).toEqual([{ type: 'input', nodeId: id, port: 'response', value: { kind: 'output', nodeId: 'call', port: 'response' } }]);
});
