// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act as settle, cleanup, fireEvent, render } from '@testing-library/react';
import { CanvasSurroundings, TeachingCanvas } from './TeachingCanvas';
import { emptyCanvas, defaultConfig } from './state';
import type { CanvasDocument } from './state';
import { createRef } from 'react';
import type { CanvasTransactionHandle } from './TeachingCanvas';
import { applyConfigurationCommit, configurationCommitIsSemantic, configurationDraft, configurationRequest } from '../../workspace/component-details/configuration';
import { publishedPackages } from '../../../../../packages/levels/src';
import { RuntimeProjector } from '../../workspace/runtime-projection';
import { TEACHING_SINGLETON_KINDS } from '../../../../../packages/capabilities/src';
import { endAnimation } from '../../../tests/animation-end';
import { referenceDocument } from './harness/interaction-fixtures';
import { guidedLevel } from '../../levels/canvas';
import { routeCanvas } from './routing';
import { projectNodes } from './geometry';
import { wireMiddle } from './wire-pick';
import { CONTROLS_TAUGHT } from './visual-model';
import { demoDraft } from '../../demo/director';
import { demoGraph } from '../../demo/graphs';
import { paperPaths } from './PaperSheet';
import { setReduceMotion } from '../../ui/motion';
import { TURN_MS } from '../../workspace/runtime-projection';
import type { RuntimeProjection, RuntimeStep } from '../../workspace/runtime-projection';
beforeEach(() => { vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} }); vi.stubGlobal('DOMMatrixReadOnly', class { m22 = 1; }); });
afterEach(() => { cleanup(); localStorage.clear(); vi.unstubAllGlobals(); vi.useRealTimers(); setReduceMotion(null); });
it.each(TEACHING_SINGLETON_KINDS)('%s shelf and both copy controls reject repeat activation, locate independently, and delete/undo restores', kind => {
  let value = emptyCanvas();
  const component = (external = true) => <TeachingCanvas {...value} documentKey="singletons" level={4} onChange={next => { value = next; }} {...(external ? { onInspectNode: vi.fn() } : {})} />;
  const view = render(component()), add = view.container.querySelector<HTMLButtonElement>(`[data-add="${kind}"]`)!;
  fireEvent.click(add); fireEvent.click(add); // no controlled rerender between commands
  expect(value.graph.nodes).toHaveLength(1); const id = value.graph.nodes[0]!.id;
  view.rerender(component()); expect(add.disabled).toBe(true); expect(view.getByText('1/1')).toBeTruthy();
  const locate = view.getByRole('button', { name: '定位已有组件' }); expect(locate.hasAttribute('disabled')).toBe(false);
  fireEvent.click(locate); view.rerender(component()); expect(value.editorState.selectedNodeIds).toEqual([id]);
  expect(view.getByRole('button', { name: '复制所选组件' }).hasAttribute('disabled')).toBe(true);
  view.rerender(component(false)); fireEvent.doubleClick(view.container.querySelector('.react-flow__node')!);
  expect(view.getByRole('button', { name: '复制此组件' }).hasAttribute('disabled')).toBe(true);
  fireEvent.click(view.getByRole('button', { name: '删除所选' })); view.rerender(component(false)); expect(add.disabled).toBe(false);
  fireEvent.click(add); view.rerender(component(false)); expect(value.graph.nodes).toHaveLength(1);
  fireEvent.click(view.getByRole('button', { name: '撤销' })); view.rerender(component(false)); expect(value.graph.nodes).toHaveLength(0);
  fireEvent.click(view.getByRole('button', { name: '撤销' })); view.rerender(component(false)); expect(value.graph.nodes.map(n => n.id)).toEqual([id]);
});
it('marks what was just added or joined until its confirmation ends, and stays quiet when a document opens', () => {
  let value = emptyCanvas();
  const component = (key = 'landed') => <TeachingCanvas {...value} documentKey={key} level={1} onChange={next => { value = next; }} />;
  const view = render(component()), landed = () => [...view.container.querySelectorAll<HTMLElement>('.react-flow__node.landed')].map(node => node.dataset.id);
  const end = (animationName: string) => endAnimation(view.container.querySelector('.canvas-surface .react-flow')!, animationName);
  const add = (kind: string) => { fireEvent.click(view.container.querySelector(`[data-add="${kind}"]`)!); view.rerender(component()); return value.graph.nodes.at(-1)!.id; };
  const input = add('input.current'); expect(landed()).toEqual([input]);
  const model = add('llm.call'); expect(landed()).toEqual([model]);
  end('canvas-node-land'); expect(landed()).toEqual([model]); end('canvas-ring'); expect(landed()).toEqual([]);
  fireEvent.click(view.getByLabelText(`${input} 输出 text`)); fireEvent.click(view.getByLabelText(`${model} 输入 text`)); view.rerender(component());
  expect(value.graph.edges).toHaveLength(1);
  const ports = () => [...view.container.querySelectorAll('.canvas-port[data-landed=true] [data-port]')].map(port => port.getAttribute('data-port'));
  expect(ports()).toEqual([`${input}:output:text`, `${model}:input:text`]);
  end('canvas-wire-land'); expect(ports()).toEqual([]);
  add('output'); view.rerender(component('another-document')); expect(landed()).toEqual([]); expect(view.container.querySelectorAll('.react-flow__node')).toHaveLength(3);
});
it('Ctrl+Y redoes like Ctrl+Shift+Z, the toolbar carries host controls, and the inspected node is marked', () => {
  let value = emptyCanvas();
  const component = (inspected: string | null = null) => <TeachingCanvas {...value} documentKey="shortcuts" level={1} onChange={next => { value = next; }} onInspectNode={vi.fn()} inspectedNodeId={inspected} toolbarEnd={<button>结果</button>} />;
  const view = render(component()), surface = view.getByLabelText('自由搭建画布');
  fireEvent.click(view.container.querySelector('[data-add="llm.call"]')!); view.rerender(component());
  const id = value.graph.nodes[0]!.id;
  fireEvent.keyDown(surface, { key: 'z', ctrlKey: true }); view.rerender(component()); expect(value.graph.nodes).toHaveLength(0);
  fireEvent.keyDown(surface, { key: 'y', ctrlKey: true }); view.rerender(component()); expect(value.graph.nodes.map(n => n.id)).toEqual([id]);
  expect(view.getByRole('toolbar', { name: '画布工具' }).contains(view.getByRole('button', { name: '结果' }))).toBe(true);
  expect(view.container.querySelector('.react-flow__node.inspected')).toBeNull();
  view.rerender(component(id)); expect(view.container.querySelector<HTMLElement>('.react-flow__node.inspected')?.dataset.id).toBe(id);
});
it('renders historical execution failure separately from preflight configuration diagnostics and unknown Run failures', () => {
  const value = emptyCanvas(); value.graph.nodes = [{ id: 'model', kind: 'llm.call', version: '2.0.0', config: defaultConfig('llm.call') }];
  const issue = { code: 'FAILURE', source: 'provider' as const, severity: 'error' as const, path: [], retryable: false, nodeId: 'runtime-model', message: 'Actual execution failure' };
  const map = { version: '2.0.0' as const, nodes: [{ runtimeNodeId: 'runtime-model', userNodeId: 'model', role: 'component' }], ports: [], edges: [], dataEdges: [] };
  const p = new RuntimeProjector({ workspaceId: 'w', documentId: 'd', sessionId: 's', methodId: 'm' }, 'failed-history', map, 'failed', 'history');
  p.reconcile(null, 'failed', 0, [issue]);
  const props = { ...value, documentKey: 'failure-label', level: 1 as const, onChange: vi.fn(), diagnostics: [{ ...issue, nodeId: 'model' }] };
  const view = render(<TeachingCanvas {...props} runtime={p.snapshot()} />);
  expect(view.container.querySelector('.component-status')?.textContent).toBe('执行失败 · 双击查看');
  expect(view.container.querySelector('.component-status')?.getAttribute('data-diagnostic')).toBe('false');
  // 运行时在它身上出的错，没有运行投影（比如报错是工作台按“停在哪个组件”挂上来的）也标成执行失败。
  view.rerender(<TeachingCanvas {...props} />);
  expect(view.container.querySelector<HTMLElement>('.canvas-node')?.dataset.state).toBe('failed');
  view.rerender(<TeachingCanvas {...props} diagnostics={[{ ...issue, nodeId: 'model', source: 'configuration' }]} />);
  expect(view.container.querySelector('.component-status')?.textContent).toBe('需检查 · 双击查看');
  // 只是提醒的不标（experience-interview.md 第四节第 9 条）。
  for (const severity of ['warning', 'info'] as const) {
    view.rerender(<TeachingCanvas {...props} diagnostics={[{ ...issue, nodeId: 'model', source: 'configuration', severity }, { ...issue, nodeId: 'model', severity }]} />);
    expect(view.container.querySelector('.component-status')?.textContent).toBe('本轮未执行');
    expect(view.container.querySelector<HTMLElement>('.canvas-node')?.dataset.diagnostic).toBe('false');
  }
  const unknown = new RuntimeProjector(p.scope, 'unknown-failure', map, 'failed'); unknown.reconcile(null, 'failed', 0, [{ ...issue, nodeId: undefined }]);
  view.rerender(<TeachingCanvas {...props} diagnostics={[{ ...issue, nodeId: undefined }]} runtime={unknown.snapshot()} />);
  expect(view.container.querySelector('.component-status')?.textContent).toBe('本轮未执行');
});
it('external configuration commits one existing history transaction; names are nonsemantic and lock/base checks reject without history', () => {
  let value=emptyCanvas(); value.graph.nodes=[{id:'model',kind:'llm.call',version:'2.0.0',config:defaultConfig('llm.call')}];
  const original=structuredClone(value), handle=createRef<CanvasTransactionHandle>();
  const changed=vi.fn((next:CanvasDocument, _change:{semantic:boolean})=>{value=next;});
  const component=(locked=false)=><TeachingCanvas {...value} documentKey="same-document" level={1} semanticLocked={locked} transactionRef={handle} onChange={changed}/>;
  const view=render(component()), node=value.graph.nodes[0]!, limits=publishedPackages[0]!.level.challenge.limits;
  const commit=configurationRequest('scope',value,node,{...configurationDraft(value,node),displayName:'My model'},limits);
  if(typeof commit==='string') throw Error(commit);
  handle.current!.commit(doc=>applyConfigurationCommit('scope',doc,commit,false),{reason:'configuration',semantic:configurationCommitIsSemantic(commit)});
  view.rerender(component()); expect(changed).toHaveBeenCalledTimes(1); expect(changed.mock.calls[0]?.[1]).toMatchObject({semantic:false});
  fireEvent.click(view.getByRole('button',{name:'撤销'})); expect(value).toEqual(original);
  view.rerender(component()); fireEvent.click(view.getByRole('button',{name:'重做'})); expect(value.editorState.displayNames.model).toBe('My model');
  view.rerender(component(true)); const count=changed.mock.calls.length;
  expect(()=>handle.current!.commit(doc=>doc,{reason:'configuration',semantic:true})).toThrow('只读'); expect(changed).toHaveBeenCalledTimes(count);
  expect(()=>handle.current!.commit(doc=>applyConfigurationCommit('other-scope',doc,commit,false),{reason:'configuration',semantic:false})).toThrow('工作区'); expect(changed).toHaveBeenCalledTimes(count);
});
it('controlled keyboard ports reject messages/text mismatch, accept same-type connection, and lock semantic edits', () => {
  let value: CanvasDocument = emptyCanvas();
  value.graph.nodes = [{ id: 'a', kind: 'llm.call', version: '2.0.0', config: defaultConfig('llm.call') }, { id: 'b', kind: 'llm.call', version: '2.0.0', config: defaultConfig('llm.call') }];
  const onChange = vi.fn((next: CanvasDocument, _change: { semantic: boolean }) => { value = next; });
  const component = (locked = false, level: 1 | 2 = 2) => <TeachingCanvas {...value} documentKey="test" level={level} onChange={onChange} semanticLocked={locked} />;
  // Level one has not taught the message-list port yet, so it is not offered there.
  const first = render(component(false, 1)); expect(first.queryByLabelText('b 输入 messages')).toBeNull(); expect(first.getByLabelText('b 输入 text')).toBeTruthy(); first.unmount();
  const view = render(component());
  fireEvent.click(view.getByLabelText('紧凑端口'));
  fireEvent.click(view.getByLabelText('a 输出 text'));
  fireEvent.click(view.getByLabelText('b 输入 messages'));
  expect(value.graph.edges).toHaveLength(0); expect(view.getByRole('status').textContent).toContain('类型不一样');
  fireEvent.click(view.getByLabelText('b 输入 text'));
  expect(value.graph.edges).toHaveLength(1); expect(value.graph.edges[0]).toMatchObject({ from: { nodeId: 'a', port: 'text' }, to: { nodeId: 'b', port: 'text' } });
  view.rerender(component(true)); const count = onChange.mock.calls.length;
  fireEvent.click(view.getByLabelText('a 输出 text'));
  fireEvent.click(view.getByLabelText('b 输入 text'));
  expect(onChange.mock.calls.slice(count).every(call => !call[1].semantic)).toBe(true); expect(value.graph.edges).toHaveLength(1);
});
it('restores compact display per level without changing graph, layout or method', () => {
  const document = emptyCanvas(), onChange = vi.fn();
  const view = render(<TeachingCanvas {...document} documentKey="workspace:level:1" level={4} onChange={onChange} />);
  fireEvent.click(view.getByLabelText('紧凑端口')); expect(onChange).not.toHaveBeenCalled();
  view.unmount();
  const reopened = render(<TeachingCanvas {...document} documentKey="workspace:level:2" level={4} onChange={onChange} />);
  expect((reopened.getByLabelText('紧凑端口') as HTMLInputElement).checked).toBe(false);
  reopened.rerender(<TeachingCanvas {...document} documentKey="workspace:other:1" level={3} onChange={onChange} />);
  expect((reopened.getByLabelText('紧凑端口') as HTMLInputElement).checked).toBe(true); expect(onChange).not.toHaveBeenCalled();
});
it('changing document key clears undo history rather than restoring a different method snapshot', () => {
  let value = emptyCanvas(); const view = render(<TeachingCanvas {...value} documentKey="one" level={1} onChange={next => { value = next; }} />);
  fireEvent.click(view.container.querySelector('[data-add="llm.call"]')!);
  view.rerender(<TeachingCanvas {...value} documentKey="one" level={1} onChange={next => { value = next; }} />);
  expect(view.getByRole('button', { name: '撤销' }).hasAttribute('disabled')).toBe(false);
  view.rerender(<TeachingCanvas {...emptyCanvas()} documentKey="two" level={1} onChange={next => { value = next; }} />);
  expect(view.getByRole('button', { name: '撤销' }).hasAttribute('disabled')).toBe(true);
});

it('double-click and keyboard request details without editing or opening the fallback; rerenders retain node and focused port', () => {
  const value = emptyCanvas();
  value.graph.nodes = [{ id: 'model-instance', kind: 'llm.call', version: '2.0.0', config: defaultConfig('llm.call') }];
  const onChange = vi.fn(), onInspectNode = vi.fn();
  const view = render(<TeachingCanvas {...value} documentKey="stable" level={4} onChange={onChange} onInspectNode={onInspectNode} />);
  const node = view.container.querySelector<HTMLElement>('.react-flow__node')!;
  fireEvent.doubleClick(node);
  // No tab is named: the owner opens configuration, or keeps the tab of a panel that is already open.
  expect(onInspectNode).toHaveBeenLastCalledWith('model-instance', undefined);
  expect(view.queryByLabelText('节点属性和本次 I/O')).toBeNull();
  fireEvent.keyDown(node, { key: 'Enter' });
  expect(onInspectNode).toHaveBeenCalledTimes(2);
  const port = view.getByLabelText('model-instance 输出 text');
  port.focus();
  view.rerender(<TeachingCanvas {...structuredClone(value)} documentKey="stable" level={4} onChange={onChange} onInspectNode={onInspectNode} semanticLocked />);
  expect(view.container.querySelector('.react-flow__node')).toBe(node);
  expect(view.getByLabelText('model-instance 输出 text')).toBe(port);
  expect(onChange.mock.calls.every(call => call[1].semantic === false)).toBe(true);
});

it('interaction suspension preserves mounted nodes and selection, cancels a pending wire and guards all editor/transaction actions', () => {
  let value = emptyCanvas();
  value.graph.nodes = [{ id: 'model', kind: 'llm.call', version: '2.0.0', config: defaultConfig('llm.call') }];
  value.editorState.selectedNodeIds = ['model'];
  const handle = createRef<CanvasTransactionHandle>(), inspect = vi.fn(), changed = vi.fn((next: CanvasDocument) => { value = next; });
  const component = (suspended = false) => <TeachingCanvas {...value} documentKey="suspend" level={4} interactionSuspended={suspended} transactionRef={handle} onChange={changed} onInspectNode={inspect} />;
  const view = render(component()), mounted = view.container.querySelector('.react-flow__node')!;
  fireEvent.click(view.getByLabelText('model 输出 text'));
  const before = structuredClone(value);
  view.rerender(component(true)); changed.mockClear();
  expect(view.getByLabelText('自由搭建画布').hasAttribute('inert')).toBe(true);
  for (const name of ['整理布局', '适配画布', '配置详情', '撤销', '删除所选']) fireEvent.click(view.getByRole('button', { name }));
  for (const key of ['ArrowRight', 'Delete', 'Enter', 'z']) fireEvent.keyDown(mounted, { key, ctrlKey: key === 'z' });
  expect(() => handle.current!.commit(doc => doc, { reason: 'external-layout', semantic: false })).toThrow('只读');
  expect(changed).not.toHaveBeenCalled(); expect(inspect).not.toHaveBeenCalled(); expect(value).toEqual(before);
  expect(view.container.querySelector('.react-flow__node')).toBe(mounted);
  view.rerender(component());
  expect(view.container.querySelector('.react-flow__node')).toBe(mounted);
  fireEvent.click(view.getByLabelText('model 输入 text'));
  expect(value.graph.edges).toHaveLength(0); // The pending wire did not survive suspension.
});

it('moves an open panel with one click on another component, but not from its own node, a port, or with no panel open', () => {
  const value: CanvasDocument = emptyCanvas();
  value.graph.nodes = [{ id: 'a', kind: 'llm.call', version: '2.0.0', config: defaultConfig('llm.call') }, { id: 'b', kind: 'output', version: '2.0.0', config: defaultConfig('output') }];
  const inspect = vi.fn();
  const ui = (inspected: string | null) => <TeachingCanvas {...value} documentKey="switch" level={1} onChange={() => {}} onInspectNode={inspect} inspectedNodeId={inspected} />;
  const view = render(ui('a')), node = (id: string) => view.container.querySelector(`.react-flow__node[data-id="${id}"]`)!;
  fireEvent.click(node('a')); expect(inspect).not.toHaveBeenCalled();
  fireEvent.click(view.getByLabelText('b 输入 text')); expect(inspect).not.toHaveBeenCalled();
  // No tab is named: the owner keeps whichever tab the open panel shows.
  fireEvent.click(node('b')); expect(inspect).toHaveBeenCalledWith('b', undefined);
  inspect.mockClear(); view.rerender(ui(null)); fireEvent.click(node('b')); expect(inspect).not.toHaveBeenCalled();
});
it('两类组件一眼分得出：组件箱分“只给数据”和“做事”，起点自动挂牌子，没人用的只给数据组件是灰的', () => {
  const value = referenceDocument();
  value.graph.nodes.push({ id: 'spare', kind: 'system.prompt', version: '2.0.0', config: defaultConfig('system.prompt') }); value.editorState.positions.spare = { x: 40, y: 940 };
  const view = render(<TeachingCanvas {...value} documentKey="roles" level={4} onChange={() => {}} />);
  expect([...view.container.querySelectorAll('.canvas-shelf-role')].map(section => [section.getAttribute('data-role'), section.querySelector('h3')?.textContent])).toEqual([['data', '只给数据'], ['act', '做事']]);
  const card = (id: string) => view.container.querySelector<HTMLElement>(`.canvas-node[data-node-id="${id}"]`)!;
  expect(card('compose').classList.contains('role-data')).toBe(true); expect(card('llm').classList.contains('role-act')).toBe(true);
  // 循环历史没人接进“进入”，它就是起点；只挂一块牌子。
  expect([...view.container.querySelectorAll('.canvas-start-badge')].map(badge => badge.closest<HTMLElement>('.canvas-node')?.dataset.nodeId)).toEqual(['memory']);
  expect(card('spare').dataset.unused).toBe('true'); expect(card('system').dataset.unused).toBe('false');
  expect(card('spare').textContent).toContain('还没接通');
});
it('引导叫学习者打开的组件在画布上圈出来；它收在组里就圈那一组；右边浮着的一栏盖住多宽也告诉画布', () => {
  let value = emptyCanvas();
  const component = (spot: string | null, inset = 0) => <TeachingCanvas {...value} documentKey="spotlight" level={2} onChange={next => { value = next; }} onInspectNode={vi.fn()} sideInset={inset} spotlight={spot ? { nodeId: spot, label: '双击这里，看本轮详情' } : null} />;
  const view = render(component(null));
  for (const kind of ['llm.call', 'system.prompt']) { fireEvent.click(view.container.querySelector(`[data-add="${kind}"]`)!); view.rerender(component(null)); }
  const [model, badge] = value.graph.nodes.map(n => n.id) as [string, string], canvas = view.getByLabelText('自由搭建画布');
  expect(view.container.querySelector('.react-flow__node.spotlight')).toBeNull(); expect(view.container.querySelector('.canvas-spot-tag')).toBeNull(); expect(canvas.style.getPropertyValue('--side-inset')).toBe('');
  view.rerender(component(model, 312));
  const marked = view.container.querySelectorAll<HTMLElement>('.react-flow__node.spotlight'); expect([...marked].map(n => n.dataset.id)).toEqual([model]);
  expect(marked[0]!.querySelector('.canvas-spot-tag')?.textContent).toBe('双击这里，看本轮详情'); expect(canvas.style.getPropertyValue('--side-inset')).toBe('312px');
  // 收起的组里：组件本身不在画布上，圈的是那张组卡片。
  value = { ...value, editorState: { ...value.editorState, groups: [{ id: 'g1', name: '一组', nodeIds: [model, badge], collapsed: true }] } }; view.rerender(component(model, 312));
  const card = view.container.querySelector<HTMLElement>('.react-flow__node.spotlight')!; expect(card.querySelector('.canvas-group-card')).toBeTruthy(); expect(card.querySelector('.canvas-spot-tag')?.textContent).toContain('先双击展开');
  view.rerender(component(null)); expect(view.container.querySelector('.react-flow__node.spotlight')).toBeNull();
});
it('要一次选好几样：一起圈，点中一个少一个；直接点中的那一样也算第一样，按住 Shift 接着点不会把它放掉', () => {
  let value: CanvasDocument = levelOneRow(); const names = value.graph.nodes.map(n => n.id), want = names.slice(0, 2);
  const component = () => <TeachingCanvas {...value} documentKey="spots" level={3} onChange={next => { value = next; }} onInspectNode={vi.fn()} spotlight={want.filter(id => !value.editorState.selectedNodeIds.includes(id)).map(nodeId => ({ nodeId, label: '按住 Shift 点它', pick: true }))} />;
  const view = render(component()), ringed = () => { view.rerender(component()); return [...view.container.querySelectorAll<HTMLElement>('.react-flow__node.spotlight')].map(node => [node.dataset.id, node.querySelector('.canvas-spot-tag')?.textContent]); };
  const press = (id: string, shiftKey: boolean) => { if (shiftKey) fireEvent.keyDown(document, { key: 'Shift', code: 'ShiftLeft', shiftKey }); fireEvent.click(view.container.querySelector(`.react-flow__node[data-id="${id}"]`)!, { shiftKey }); if (shiftKey) fireEvent.keyUp(document, { key: 'Shift', code: 'ShiftLeft' }); };
  expect(ringed()).toEqual(want.map(id => [id, '按住 Shift 点它']));
  press(want[0]!, false); expect(ringed()).toEqual([[want[1], '按住 Shift 点它']]);
  press(want[1]!, true); expect(value.editorState.selectedNodeIds).toEqual(want); expect(ringed()).toEqual([]);
  // 其中一样收在别的组里：圈那张组卡片。
  value = { ...value, editorState: { ...value.editorState, selectedNodeIds: [], groups: [{ id: 'g1', name: '一组', nodeIds: names.slice(1), collapsed: true }] } };
  expect(ringed()).toEqual([[want[0], '按住 Shift 点它'], ['group:g1', '要点的组件在这一组里，先双击展开']]);
});
it('要点的几样选齐了：“合成一组”按钮上挂“点这里”，点牌子也算点按钮，起名框里先填好名字；平时这里是“收成模块”，不用起名', () => {
  let value: CanvasDocument = levelOneRow(); value.editorState.selectedNodeIds = ['input', 'call'];
  const component = (hint: { label: string; name: string } | null) => <CanvasSurroundings.Provider value={{ groupHint: hint }}><TeachingCanvas {...value} documentKey="group-hint" level={3} onChange={next => { value = next; }} /></CanvasSurroundings.Provider>, call = { label: '点这里', name: '上下文组装' };
  const view = render(component(null)), button = () => view.container.querySelector<HTMLButtonElement>('.canvas-group-action:not(.canvas-module-collect)')!, name = () => view.container.querySelector<HTMLInputElement>('.canvas-group-naming input')!;
  expect(button()).toBeNull(); expect(view.getByRole('button', { name: '收成模块' }).querySelector('.canvas-spot-tag')).toBeNull(); expect(name()).toBeNull();
  // 牌子不算按钮的名字，读屏念的还是“合成一组”。
  view.rerender(component(call)); expect(view.queryByRole('button', { name: '收成模块' })).toBeNull(); expect(button().querySelector('.canvas-spot-tag')?.textContent).toBe('点这里'); expect(view.getByRole('button', { name: '合成一组' })).toBe(button());
  fireEvent.click(button().querySelector('.canvas-spot-tag')!); expect(name().value).toBe('上下文组装'); expect(button().querySelector('.canvas-spot-tag')).toBeNull();
  // 想改就改；改完照改的来。
  fireEvent.change(name(), { target: { value: '寄出去的消息' } }); fireEvent.submit(name().closest('form')!); view.rerender(component(null));
  expect(value.editorState.groups).toEqual([{ id: 'group-1', name: '寄出去的消息', nodeIds: ['input', 'call'], collapsed: true }]);
});
/** 第一关搭好的三样，排成一行。 */
function levelOneRow() {
  const value = emptyCanvas();
  value.graph.nodes = [['input', 'input.current'], ['call', 'llm.call'], ['output', 'output']].map(([id, kind]) => ({ id: id!, kind: kind!, version: '2.0.0' as const, config: defaultConfig(kind!) }));
  value.graph.edges = [{ id: 'old', kind: 'data', from: { nodeId: 'input', port: 'text' }, to: { nodeId: 'call', port: 'text' } }, { id: 'answer', kind: 'data', from: { nodeId: 'call', port: 'text' }, to: { nodeId: 'output', port: 'text' } }];
  value.editorState.positions = { input: { x: 0, y: 100 }, call: { x: 336, y: 100 }, output: { x: 672, y: 100 } };
  return value;
}
it('灰的组件写“还没接通”：没接线的、接了一段但整条还没通的都是；接到做事的组件就不灰了', () => {
  const value = levelOneRow(); value.graph.edges = value.graph.edges.filter(edge => edge.id !== 'old');
  value.graph.nodes.push(...['system.prompt', 'messages.build'].map(kind => ({ id: kind, kind, version: '2.0.0' as const, config: defaultConfig(kind) }))); Object.assign(value.editorState.positions, { 'system.prompt': { x: -336, y: 400 }, 'messages.build': { x: 0, y: 400 } });
  const ui = () => <TeachingCanvas {...value} documentKey="unused" level={2} onChange={() => {}} />, view = render(ui());
  const gray = () => [...view.container.querySelectorAll<HTMLElement>('.canvas-node[data-unused="true"]')].map(item => { expect(item.querySelector('.component-status')?.textContent).toBe('还没接通'); return item.dataset.nodeId; });
  expect(gray()).toEqual(['input', 'system.prompt', 'messages.build']);
  value.graph = { ...value.graph, edges: [...value.graph.edges, { id: 'half', kind: 'data', from: { nodeId: 'system.prompt', port: 'text' }, to: { nodeId: 'messages.build', port: 'system' } }] }; view.rerender(ui()); expect(gray()).toEqual(['input', 'system.prompt', 'messages.build']);
  value.graph = { ...value.graph, edges: [...value.graph.edges, { id: 'whole', kind: 'data', from: { nodeId: 'messages.build', port: 'messages' }, to: { nodeId: 'call', port: 'messages' } }] }; view.rerender(ui()); expect(gray()).toEqual(['input']);
  expect(view.container.textContent).not.toContain('没人用');
});
it('“消息列表”晚点出现：先照第一关的样子，出现时卡片只往下长，谁的位置都不动，也不盖住别人；接了线就一直看得见', () => {
  // 演示备好的第二关画布，和学习者从第一关带来的是同一排三样。
  const value: CanvasDocument = demoDraft('canvas', 'compose-messages'), call = value.graph.nodes.find(node => node.kind === 'llm.call')!.id, change = vi.fn();
  const ui = (portLevel?: number) => <TeachingCanvas {...value} documentKey="late" level={2} {...(portLevel ? { portLevel } : {})} onChange={change} />, view = render(ui(1));
  const port = () => view.queryByLabelText(`${call} 输入 messages`), places = () => [...view.container.querySelectorAll<HTMLElement>('.react-flow__node')].map(node => [node.dataset.id, node.style.transform]);
  const before = places(); expect(before).toHaveLength(3); expect(port()).toBeNull(); expect(view.getByLabelText(`${call} 输入 text`)).toBeTruthy();
  view.rerender(ui(2)); expect(port()).toBeTruthy(); expect(places()).toEqual(before); expect(change).not.toHaveBeenCalled();
  view.rerender(ui()); expect(port()).toBeTruthy();
  const size = (level: number) => projectNodes(value.graph, value.editorState.displayNames, false, 0.8, level), small = size(1).get(call)!, tall = size(2).get(call)!; expect(tall.width).toBe(small.width); expect(tall.height).toBeGreaterThan(small.height);
  const boxes = value.graph.nodes.map(node => ({ ...value.editorState.positions[node.id]!, ...size(2).get(node.id)! }));
  for (const [i, a] of boxes.entries()) for (const b of boxes.slice(i + 1)) expect(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y).toBe(true);
  // 已经接上线的，不会因为翻回前面而藏起来。
  value.graph = { ...value.graph, edges: [...value.graph.edges.filter(edge => edge.to.nodeId !== call), { id: 'stack', kind: 'data', from: { nodeId: value.graph.nodes[0]!.id, port: 'text' }, to: { nodeId: call, port: 'messages' } }] }; view.rerender(ui(1)); expect(port()).toBeTruthy();
});
it('执行端口讲到才露面：没讲到时端口、“显示执行端口”勾选框和“方的端口”那句都没有，点“执行”也不露；讲到了都出来，还能自己收起；第三关也是讲到才有', () => {
  const value: CanvasDocument = demoDraft('canvas', 'build-loop'), node = value.graph.nodes.find(item => item.kind === 'llm.call')!.id;
  // 执行线先拿掉：接着线的端口怎样都看得见。
  value.graph = { ...value.graph, edges: value.graph.edges.filter(edge => edge.kind !== 'control') };
  const ui = (portLevel?: number, level: 3 | 4 = 4) => <TeachingCanvas {...value} documentKey="controls" level={level} {...(portLevel ? { portLevel } : {})} onChange={() => {}} />, view = render(ui(3));
  const port = () => view.queryByLabelText(`${node} 输入 enter`), box = () => view.queryByLabelText('显示执行端口'), tip = () => view.container.querySelector('.canvas-shelf-tip')!.textContent!;
  const hidden = () => { expect(port()).toBeNull(); expect(box()).toBeNull(); expect(tip()).not.toContain('方的端口'); };
  hidden(); fireEvent.click(view.getByRole('button', { name: '执行' })); hidden(); fireEvent.click(view.getByRole('button', { name: '全部' }));
  // 第三关讲到执行线、“原始响应”还没讲的那一档：执行端口都在，“原始响应”没有。
  view.rerender(ui(CONTROLS_TAUGHT)); expect(port()).toBeTruthy(); expect(view.queryByLabelText(`${node} 输出 response`)).toBeNull();
  view.rerender(ui(4)); expect(port()).toBeTruthy(); expect((box() as HTMLInputElement).checked).toBe(true); expect(tip()).toContain('方的端口接执行线');
  fireEvent.click(box()!); expect(port()).toBeNull(); expect(box()).toBeTruthy(); fireEvent.click(box()!); expect(port()).toBeTruthy();
  view.rerender(ui()); expect(port()).toBeTruthy(); view.rerender(ui(undefined, 3)); hidden(); view.rerender(ui(CONTROLS_TAUGHT, 3)); expect(port()).toBeTruthy(); expect(box()).toBeTruthy(); expect(tip()).toContain('方的端口接执行线');
});
it('卡片挨着、叠着，线绕不过去，也不冒出看不懂的橙色提示（“端口可能重叠……控制点”）', () => {
  const value: CanvasDocument = demoDraft('canvas', 'build-loop'); value.editorState = { ...value.editorState, positions: Object.fromEntries(value.graph.nodes.map((node, index) => [node.id, { x: 100 + index * 12, y: 100 }])) };
  for (const level of [1, 2, 3, 4] as const) { const view = render(<TeachingCanvas {...value} documentKey={`crowded-${level}`} level={level} onChange={() => {}} />); expect(view.container.textContent).not.toMatch(/重叠|控制点|间距/); view.unmount(); }
});
it.each(['compose-messages', 'call-tools', 'build-loop'])('%s：点一下“消息组装”，它落在 LLM Call 左边，右边的让开；撤销一次全都还原；自己拖上去的不挪别人', levelId => {
  let value: CanvasDocument = levelOneRow(); value.editorState.edgeCurves = { answer: [{ x: 640, y: 60 }], old: [{ x: 300, y: 60 }] };
  const before = structuredClone(value), component = () => <TeachingCanvas {...value} documentKey="room" level={4} placements={guidedLevel(levelId)!.placements} onChange={next => { value = next; }} />;
  const view = render(component()); fireEvent.click(view.container.querySelector('[data-add="messages.build"]')!); view.rerender(component());
  const { positions, edgeCurves } = value.editorState, compose = positions[value.graph.nodes.at(-1)!.id]!;
  expect(compose).toEqual({ x: 336, y: 100 }); expect(positions).toMatchObject({ input: { x: 0, y: 100 }, call: { x: 672, y: 100 }, output: { x: 1008, y: 100 } });
  // 两头都挪了的线，控制点跟着挪；只挪了一头的留在原处。
  expect(edgeCurves).toEqual({ answer: [{ x: 976, y: 60 }], old: [{ x: 300, y: 60 }] }); expect(view.getByRole('status').textContent).toContain('往右让了让');
  fireEvent.click(view.getByRole('button', { name: '撤销' })); expect(value.graph).toEqual(before.graph); expect(value.editorState.positions).toEqual(before.editorState.positions); expect(value.editorState.edgeCurves).toEqual(before.editorState.edgeCurves);
});
it('左边本来就空着，谁也不挪', () => {
  let value: CanvasDocument = levelOneRow(); value.editorState.positions.input = { x: -400, y: 100 };
  const view = render(<TeachingCanvas {...value} documentKey="free" level={2} placements={guidedLevel('compose-messages')!.placements} onChange={next => { value = next; }} />);
  fireEvent.click(view.container.querySelector('[data-add="messages.build"]')!);
  expect(value.editorState.positions).toMatchObject({ input: { x: -400, y: 100 }, call: { x: 336, y: 100 }, output: { x: 672, y: 100 } }); expect(value.editorState.positions[value.graph.nodes.at(-1)!.id]).toEqual({ x: 0, y: 100 });
});
/** 点线的测试用：按画布现在的样子算出每根线在哪。jsdom 里画布从 (0, 0) 开始，缩放是 1。 */
const middleOf = (value: CanvasDocument, id: string, level: 1 | 2) => wireMiddle(routeCanvas(value.graph, value.editorState, projectNodes(value.graph, {}, false, 1, level)).edges.get(id)!.points);
it('要删线的那一步：点在线附近就选中该删的那根，按 Delete 只删它；点它两头的端口也是选中，不会拿起一根新线，也不会选中组件', () => {
  let value: CanvasDocument = levelOneRow();
  const cut = { from: { kind: 'input.current', port: 'text' }, to: { kind: 'llm.call', port: 'text' }, cut: true };
  const component = (hint: typeof cut | undefined = cut) => <TeachingCanvas {...value} documentKey="cut" level={2} hintWire={hint} onChange={next => { value = next; }} />;
  const view = render(component()), pane = view.container.querySelector('.react-flow__pane')!, at = middleOf(value, 'old', 2);
  // 亮的是线，两头的端口不亮（端口亮是叫人去接）。
  expect(view.container.querySelectorAll('.canvas-port[data-hinted=true]')).toHaveLength(0);
  fireEvent.click(pane, { detail: 1, clientX: at.x, clientY: at.y + 26 }); view.rerender(component()); expect(value.editorState.selectedEdgeIds).toEqual(['old']);
  fireEvent.click(pane, { detail: 1, clientX: at.x, clientY: at.y + 300 }); view.rerender(component());
  for (const name of ['input 输出 text', 'call 输入 text']) {
    value = { ...value, editorState: { ...value.editorState, selectedEdgeIds: [] } }; view.rerender(component());
    const port = view.getByLabelText(name); port.setPointerCapture = () => {};
    fireEvent.pointerDown(port, { button: 0, pointerId: 1, clientX: 5, clientY: 5 }); fireEvent.pointerUp(window, { pointerId: 1, clientX: 5, clientY: 5 }); fireEvent.click(port, { detail: 1 }); view.rerender(component());
    expect(value.editorState.selectedEdgeIds, name).toEqual(['old']); expect(value.editorState.selectedNodeIds, name).toEqual([]); expect(view.getByLabelText('自由搭建画布').dataset.wiring, name).toBe('false');
  }
  fireEvent.keyDown(pane, { key: 'Delete' }); expect(value.graph.edges.map(edge => edge.id)).toEqual(['answer']); expect(value.graph.nodes).toHaveLength(3);
});
it('平时线挤在一起：选离鼠标最近的，在同一个地方再点就换旁边那根，双击不换', () => {
  let value: CanvasDocument = levelOneRow();
  value.graph.nodes.push({ id: 'compose', kind: 'messages.build', version: '2.0.0', config: {} }); value.editorState.positions.compose = { x: 336, y: 400 };
  value.graph.edges.push({ id: 'zz-new', kind: 'data', from: { nodeId: 'input', port: 'text' }, to: { nodeId: 'compose', port: 'currentInput' } });
  const component = () => <TeachingCanvas {...value} documentKey="near" level={2} onChange={next => { value = next; }} />, view = render(component()), pane = view.container.querySelector('.react-flow__pane')!;
  const click = (x: number, y: number, detail = 1) => { fireEvent.click(pane, { detail, clientX: x, clientY: y }); view.rerender(component()); return value.editorState.selectedEdgeIds; };
  // 两根线从同一个端口出来，起头那一段叠在一起。
  const start = routeCanvas(value.graph, value.editorState, projectNodes(value.graph, {}, false, 1, 2)).edges.get('old')!.points[0]!, x = start.x + 10, y = start.y;
  const first = click(x, y), second = click(x, y); expect(first).toHaveLength(1); expect([...first, ...second].sort()).toEqual(['old', 'zz-new']); expect(click(x, y)).toEqual(first); expect(click(x, y, 2)).toEqual(first);
  // 分开以后，离哪根近就选哪根。
  for (const id of ['old', 'zz-new', 'answer']) { const at = middleOf(value, id, 2); expect(click(at.x, at.y), id).toEqual([id]); }
  // 按着 Shift 是多选。
  const at = middleOf(value, 'old', 2); fireEvent.click(pane, { detail: 1, clientX: at.x, clientY: at.y, shiftKey: true }); view.rerender(component()); expect(value.editorState.selectedEdgeIds).toEqual(['answer', 'old']);
});
it('“整理布局”带文字，顺着线排成一行，一步能撤销', () => {
  let value: CanvasDocument = levelOneRow(); value.editorState.positions = { input: { x: 700, y: 500 }, call: { x: 20, y: 10 }, output: { x: 300, y: 300 } };
  const component = () => <TeachingCanvas {...value} documentKey="tidy" level={1} onChange={next => { value = next; }} />, before = structuredClone(value), view = render(component()), tidy = view.getByRole('button', { name: '整理布局' });
  expect(tidy.textContent).toBe('整理'); fireEvent.click(tidy);
  const { input, call, output } = value.editorState.positions; expect(input!.x).toBeLessThan(call!.x); expect(call!.x).toBeLessThan(output!.x); expect(new Set([input!.y, call!.y, output!.y]).size).toBe(1);
  view.rerender(component()); fireEvent.click(view.getByRole('button', { name: '撤销' })); expect(value.editorState.positions).toEqual(before.editorState.positions);
});
it('组是一个文件夹：收起时标题栏写名字和几样，下面一排里面那几样的图标，口的字写全；展开时标签上能收起、改名、拆开', () => {
  let value: CanvasDocument = levelOneRow();
  for (const [id, kind] of [['badge', 'system.prompt'], ['compose', 'messages.build']] as const) value.graph.nodes.push({ id, kind, version: '2.0.0', config: defaultConfig(kind) });
  value.graph.edges = [{ id: 'a', kind: 'data', from: { nodeId: 'badge', port: 'text' }, to: { nodeId: 'compose', port: 'system' } }, { id: 'b', kind: 'data', from: { nodeId: 'input', port: 'text' }, to: { nodeId: 'compose', port: 'currentInput' } }, { id: 'c', kind: 'data', from: { nodeId: 'compose', port: 'messages' }, to: { nodeId: 'call', port: 'messages' } }];
  value.editorState = { ...value.editorState, displayNames: { badge: '工牌' }, groups: [{ id: 'g1', name: '上下文组装', nodeIds: ['input', 'badge', 'compose'], collapsed: true }] };
  const component = () => <TeachingCanvas {...value} documentKey="folder" level={3} onChange={next => { value = next; }} />, view = render(component()), card = view.container.querySelector<HTMLElement>('.canvas-group-card')!;
  expect(card.querySelector('.canvas-folder-title')?.textContent).toBe('上下文组装3 样'); expect([...card.querySelectorAll('.canvas-folder-icons > span')].map(icon => [icon.getAttribute('title'), icon.className])).toEqual([['本轮用户消息', 'tone-data'], ['工牌', 'tone-control'], ['消息组装', 'tone-data']]);
  expect([...card.querySelectorAll('.canvas-group-port')].map(port => [port.querySelector('small')?.textContent, port.lastChild?.textContent])).toEqual([['消息组装', '消息列表']]);
  // 画布组件库给 group、input、output、default 这几个类型名配了黑边和内边距，我们的卡片不能叫这些名字。
  for (const node of view.container.querySelectorAll('.react-flow__node')) expect(node.className).not.toMatch(/react-flow__node-(group|input|output|default)(\s|$)/);
  fireEvent.doubleClick(card.closest('.react-flow__node')!); view.rerender(component());
  const frame = view.container.querySelector<HTMLElement>('.canvas-group-tab')!; expect(view.container.querySelector('.canvas-group-card')).toBeNull(); expect(view.container.querySelector('.canvas-group-frame')).toBeTruthy(); expect(frame.textContent).toBe('上下文组装3 样收起改名拆开');
  fireEvent.click([...frame.querySelectorAll('button')].find(button => button.textContent === '收起')!); view.rerender(component()); expect(view.container.querySelector('.canvas-group-card')).toBeTruthy();
});
it('组里装得多，图标只画前几个，后面写还有几样', () => {
  const value = referenceDocument(); value.editorState.groups = [{ id: 'g1', name: '很多', nodeIds: value.graph.nodes.slice(0, 9).map(node => node.id), collapsed: true }];
  const view = render(<TeachingCanvas {...value} documentKey="many" level={4} onChange={() => {}} />);
  expect(view.container.querySelectorAll('.canvas-folder-icons > span')).toHaveLength(6); expect(view.container.querySelector('.canvas-folder-icons > em')?.textContent).toBe('+3');
});
it('收着的组展开时，旁边的让开；收起就放回原处；中间自己挪过的不动；撤销一步还原；拆开也让', () => {
  let value: CanvasDocument = levelOneRow();
  value.graph.nodes.push({ id: 'compose', kind: 'messages.build', version: '2.0.0', config: {} }); value.graph.edges.push({ id: 'c', kind: 'data', from: { nodeId: 'input', port: 'text' }, to: { nodeId: 'compose', port: 'currentInput' } });
  // 组里两样横着摆，要占 600 宽；收着的卡片只有 264，LLM Call 挨着小卡片。
  value.editorState = { ...value.editorState, positions: { input: { x: 0, y: 100 }, compose: { x: 336, y: 100 }, call: { x: 336, y: 100 }, output: { x: 672, y: 100 } }, groups: [{ id: 'g1', name: '上下文组装', nodeIds: ['input', 'compose'], collapsed: true }] };
  const handle = createRef<CanvasTransactionHandle>(), component = () => <TeachingCanvas {...value} documentKey="room" level={3} transactionRef={handle} onChange={next => { value = next; }} />, view = render(component()), start = structuredClone(value.editorState.positions);
  const act = (name: string) => { fireEvent.click([...view.container.querySelectorAll('.canvas-group-card button, .canvas-group-tab button')].find(button => button.textContent === name)!); view.rerender(component()); return value.editorState; };
  const opened = act('展开'); expect(opened.positions).toEqual({ input: { x: 0, y: 100 }, compose: { x: 336, y: 100 }, call: { x: 672, y: 100 }, output: { x: 1008, y: 100 } }); expect(view.getByRole('status').textContent).toContain('旁边的组件让了让'); expect(opened.selectedNodeIds).toEqual([]);
  const closed = act('收起'); expect(closed.positions).toEqual(start); expect(closed.groups![0]).toMatchObject({ collapsed: true, opened: true });
  // 展开着的时候自己挪过：收起就不替他动。
  act('展开'); value = { ...value, editorState: { ...value.editorState, positions: { ...value.editorState.positions, output: { x: 1100, y: 300 } } } }; view.rerender(component());
  expect(act('收起').positions).toMatchObject({ call: { x: 672, y: 100 }, output: { x: 1100, y: 300 } });
  // 引导替他展开（帮我做这一步）走的是同一条路。
  value = { ...value, editorState: { ...value.editorState, positions: start } }; view.rerender(component()); expect(handle.current!.groups().map(group => group.id)).toEqual(['g1']);
  handle.current!.openGroup('g1', true); view.rerender(component()); expect(value.editorState.positions.call).toEqual({ x: 672, y: 100 });
  fireEvent.click(view.getByRole('button', { name: '撤销' })); view.rerender(component()); expect(value.editorState.positions).toEqual(start); expect(value.editorState.groups![0]!.collapsed).toBe(true);
  const apart = act('拆开'); expect(apart.groups).toEqual([]); expect(apart.positions.call).toEqual({ x: 672, y: 100 });
  fireEvent.click(view.getByRole('button', { name: '撤销' })); expect(value.editorState.positions).toEqual(start); expect(value.editorState.groups).toHaveLength(1);
});
it('只给数据的组件是一张折了右上角的纸，做事的还是矩形；端口的位置和线的走法和原来一样', () => {
  const value = levelOneRow(), view = render(<TeachingCanvas {...value} documentKey="paper" level={1} onChange={() => {}} />), card = (id: string) => view.container.querySelector<HTMLElement>(`.canvas-node[data-node-id="${id}"]`)!;
  expect(card('input').querySelector('.paper-sheet')).toBeTruthy(); for (const id of ['call', 'output']) expect(card(id).querySelector('.paper-sheet'), id).toBeNull();
  // 纸和卡片一样大，折角只在右上角：左边整条是直的，右边从折角往下是直的，端口都在直边上。
  const size = projectNodes(value.graph, {}, false, 1, 1).get('input')!, sheet = card('input').querySelector('.paper-sheet')!; expect([sheet.getAttribute('width'), sheet.getAttribute('height')]).toEqual([String(size.width), String(size.height)]);
  expect(paperPaths(200, 120).outline).toContain('H168L200 32V114'); for (const port of size.ports) expect(port.y).toBeGreaterThan(32);
  // 组件箱里跟着变：两组各用各的样子。
  expect([...view.container.querySelectorAll('.canvas-shelf-role')].map(section => section.getAttribute('data-role'))).toEqual(['data', 'act']);
});
/** 按着修饰键点组件：和真的按键一样，先 keydown 再点。 */
const pick = (view: ReturnType<typeof render>, id: string, key?: 'Shift' | 'Control' | 'Meta') => {
  const from = document.activeElement ?? document.body, held = key && { shiftKey: key === 'Shift', ctrlKey: key === 'Control', metaKey: key === 'Meta' };
  if (key) fireEvent.keyDown(from, { key, code: `${key}Left`, ...held });
  fireEvent.click(view.container.querySelector(`.react-flow__node[data-id="${id}"]`)!, held);
};
it('右边开着详情也能按住 Shift 多选：详情不换；只是看过的那个先放掉；自己点中的算第一样', () => {
  let value: CanvasDocument = levelOneRow(); const inspect = vi.fn();
  const component = (inspected: string | null) => <TeachingCanvas {...value} documentKey="pick" level={3} onChange={next => { value = next; }} onInspectNode={inspect} inspectedNodeId={inspected} />;
  const view = render(component(null));
  for (const key of ['Shift', 'Control', 'Meta'] as const) {
    // 双击 LLM Call 看详情，它还选着；接着按住 Shift 点另外两样。
    value = { ...value, editorState: { ...value.editorState, selectedNodeIds: [] } }; view.rerender(component(null));
    pick(view, 'call'); view.rerender(component(null)); fireEvent.doubleClick(view.container.querySelector('.react-flow__node[data-id="call"]')!); view.rerender(component('call')); expect(value.editorState.selectedNodeIds).toEqual(['call']); inspect.mockClear();
    pick(view, 'input', key); view.rerender(component('call')); expect(value.editorState.selectedNodeIds, key).toEqual(['input']);
    pick(view, 'output', key); view.rerender(component('call')); expect(value.editorState.selectedNodeIds, key).toEqual(['input', 'output']); expect(inspect).not.toHaveBeenCalled();
    // 真想把它也选上，按着再点它一次就行。
    pick(view, 'call', key); view.rerender(component('call')); expect(value.editorState.selectedNodeIds, key).toEqual(['input', 'output', 'call']);
    fireEvent.keyUp(document.body, { key, code: `${key}Left` });
  }
  // 没开详情，先点一样，再按住 Shift 点第二样：两样都在。
  value = { ...value, editorState: { ...value.editorState, selectedNodeIds: [] } }; view.rerender(component(null));
  pick(view, 'input'); view.rerender(component(null)); pick(view, 'output', 'Shift'); view.rerender(component(null)); expect(value.editorState.selectedNodeIds).toEqual(['input', 'output']); fireEvent.keyUp(document.body, { key: 'Shift', code: 'ShiftLeft' });
});
it('要删的那根线，牌子就贴在线的正中间，盖住组件也不挪开；点牌子也是选中这根线，再按 Delete 删掉', async () => {
  // 线要等组件量过大小才画出来；jsdom 不排版，替它报一个。
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(264); vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(160);
  let value: CanvasDocument = levelOneRow(); const cut = { from: { kind: 'input.current', port: 'text' }, to: { kind: 'llm.call', port: 'text' }, cut: true };
  const component = () => <TeachingCanvas {...value} documentKey="cut-tag" level={2} hintWire={cut} onChange={next => { value = next; }} />, view = render(component()), tag = () => view.container.querySelector<HTMLButtonElement>('.canvas-cut-tag')!;
  const onWire = () => { const at = middleOf(value, 'old', 2); expect(tag().style.transform).toContain(`translate(${at.x}px, ${at.y}px)`); };
  await vi.waitFor(() => expect(tag()).toBeTruthy()); onWire(); expect(tag().textContent).toBe('点这根，再按 Delete');
  // 两张卡挨得很近，线只剩一小截；上面还压着别的组件：牌子还在线上。
  value = { ...value, editorState: { ...value.editorState, positions: { ...value.editorState.positions, call: { x: 290, y: 100 }, output: { x: 200, y: -60 } } } }; view.rerender(component()); onWire();
  fireEvent.click(tag()); view.rerender(component()); expect(value.editorState.selectedEdgeIds).toEqual(['old']); expect(value.editorState.selectedNodeIds).toEqual([]); expect(tag().textContent).toBe('选中了，按 Delete 删掉');
  // 牌子的地方不再叠一个“加拐点”的把手。
  expect(view.container.querySelector('.canvas-curve')).toBeNull();
  fireEvent.keyDown(tag(), { key: 'Delete' }); expect(value.graph.edges.map(edge => edge.id)).toEqual(['answer']); vi.restoreAllMocks();
});
/** 第三关合好组的样子：三样消息收在一张卡片里，工具定义、Tool Use 在外面。 */
function groupedMessages(extra: Partial<CanvasDocument['graph']> = {}) {
  const value = levelOneRow();
  for (const [id, kind] of [['badge', 'system.prompt'], ['compose', 'messages.build'], ['past', 'input.history']] as const) value.graph.nodes.push({ id, kind, version: '2.0.0', config: defaultConfig(kind) });
  value.graph.edges = [{ id: 'a', kind: 'data', from: { nodeId: 'badge', port: 'text' }, to: { nodeId: 'compose', port: 'system' } }, { id: 'b', kind: 'data', from: { nodeId: 'input', port: 'text' }, to: { nodeId: 'compose', port: 'currentInput' } }, { id: 'c', kind: 'data', from: { nodeId: 'compose', port: 'messages' }, to: { nodeId: 'call', port: 'messages' } }, { id: 'answer', kind: 'data', from: { nodeId: 'call', port: 'text' }, to: { nodeId: 'output', port: 'text' } }];
  value.graph = { ...value.graph, ...extra };
  value.editorState = { ...value.editorState, positions: { input: { x: 0, y: 0 }, badge: { x: 0, y: 200 }, past: { x: 0, y: 400 }, compose: { x: 336, y: 0 }, call: { x: 800, y: 0 }, output: { x: 1136, y: 0 } }, groups: [{ id: 'g1', name: '上下文组装', nodeIds: ['input', 'badge', 'past', 'compose'], collapsed: true }] };
  return value;
}
it('组的卡片上露着的端口直接接：引导叫接它时不展开、在卡片上亮；从卡片上拿起线接到外面，接的是组里那个组件', () => {
  vi.useFakeTimers();
  // 消息组装 → LLM Call 的线还在（所以“消息列表”露在卡片上），再教接到 Tool Use 右边的另一个 LLM Call。
  let value: CanvasDocument = groupedMessages(); value.graph.nodes.push({ id: 'second', kind: 'llm.call', version: '2.0.0', config: defaultConfig('llm.call') }); value.editorState.positions.second = { x: 800, y: 500 };
  const hint = { from: { kind: 'messages.build', port: 'messages' }, to: { kind: 'llm.call', port: 'messages' } };
  const component = () => <TeachingCanvas {...value} documentKey="on-card" level={3} hintWire={hint} onChange={next => { value = next; }} />, view = render(component());
  settle(() => { vi.advanceTimersByTime(3000); }); view.rerender(component());
  expect(value.editorState.groups![0]!.collapsed).toBe(true); expect(view.container.querySelector('.canvas-group-card')).toBeTruthy(); expect(view.getByRole('status').textContent).not.toContain('展开了');
  const port = view.container.querySelector<HTMLElement>('.canvas-group-card .canvas-port.output')!; expect(port.dataset.hinted).toBe('true'); expect(port.dataset.member).toBe('compose');
  fireEvent.click(view.getByLabelText('compose 输出 messages')); fireEvent.click(view.getByLabelText('second 输入 messages')); view.rerender(component());
  expect(value.graph.edges.at(-1)).toMatchObject({ from: { nodeId: 'compose', port: 'messages' }, to: { nodeId: 'second', port: 'messages' } }); expect(value.editorState.groups![0]!.collapsed).toBe(true);
  settle(() => { vi.advanceTimersByTime(3000); }); view.rerender(component()); expect(view.container.querySelector('.canvas-group-card')).toBeTruthy();
});
it('要接的端口没露在卡片上，才替他展开；接好以后自己收回去，让开的组件放回原处；撤销只撤那根线', () => {
  vi.useFakeTimers();
  let value: CanvasDocument = groupedMessages(); const start = structuredClone(value), hint = { from: { kind: 'input.history', port: 'messages' }, to: { kind: 'messages.build', port: 'history' } };
  const component = (wire: typeof hint | null = hint) => <TeachingCanvas {...value} documentKey="buried" level={3} {...(wire ? { hintWire: wire } : {})} onChange={next => { value = next; }} />, view = render(component()); view.rerender(component());
  expect(value.editorState.groups![0]).toMatchObject({ collapsed: false }); expect(value.editorState.groups![0]!.opened, '不算他自己展开看过').toBeUndefined(); expect(view.getByRole('status').textContent).toContain('接好会收回去');
  // 还没接，等多久都开着。
  settle(() => { vi.advanceTimersByTime(5000); }); view.rerender(component()); expect(value.editorState.groups![0]!.collapsed).toBe(false);
  fireEvent.click(view.getByLabelText('past 输出 messages')); fireEvent.click(view.getByLabelText('compose 输入 history')); view.rerender(component(null)); expect(value.graph.edges).toHaveLength(5);
  // 引导翻到下一步了；先留一会儿让他看清线接上了，再收。
  expect(value.editorState.groups![0]!.collapsed).toBe(false); settle(() => { vi.advanceTimersByTime(800); }); view.rerender(component(null));
  expect(value.editorState.groups![0]!.collapsed).toBe(true); expect(value.editorState.positions).toEqual(start.editorState.positions); expect(view.getByRole('status').textContent).toContain('“上下文组装”收回去了');
  fireEvent.click(view.getByRole('button', { name: '撤销' })); expect(value.graph.edges).toHaveLength(4);
});
it('他自己展开的组，引导不替他收；手里还拿着线的时候也先不收', () => {
  vi.useFakeTimers();
  let value: CanvasDocument = groupedMessages(); const hint = { from: { kind: 'input.history', port: 'messages' }, to: { kind: 'messages.build', port: 'history' } };
  const component = (wire?: typeof hint) => <TeachingCanvas {...value} documentKey="own" level={3} hintWire={wire} onChange={next => { value = next; }} />, view = render(component());
  const press = (name: string) => { fireEvent.click([...view.container.querySelectorAll('.canvas-group-card button, .canvas-group-tab button')].find(button => button.textContent === name)!); view.rerender(component()); };
  press('展开'); view.rerender(component(hint)); view.rerender(component()); settle(() => { vi.advanceTimersByTime(3000); }); view.rerender(component()); expect(value.editorState.groups![0]!.collapsed).toBe(false);
  // 收起来，换引导替他开：做完那一步时他正拿着另一根线，先等他放下。
  press('收起'); view.rerender(component(hint)); view.rerender(component(hint)); expect(value.editorState.groups![0]!.collapsed).toBe(false);
  fireEvent.click(view.getByLabelText('call 输出 text')); view.rerender(component()); settle(() => { vi.advanceTimersByTime(3000); }); view.rerender(component()); expect(value.editorState.groups![0]!.collapsed).toBe(false);
  fireEvent.keyDown(view.getByLabelText('自由搭建画布'), { key: 'Escape' }); view.rerender(component()); settle(() => { vi.advanceTimersByTime(1500); }); view.rerender(component()); expect(value.editorState.groups![0]!.collapsed).toBe(true);
});
/** 一次运行的样子：按先后走过这些组件，最后一个停在 state。 */
function runtimeOf(path: readonly string[], status: RuntimeProjection['status'], last: RuntimeStep['state'] = 'completed'): RuntimeProjection {
  const steps = path.map((nodeId, i): RuntimeStep => ({ activationId: `run-${i}`, nodeId, state: i === path.length - 1 ? last : 'completed' }));
  const nodes = Object.fromEntries(steps.map(({ activationId, nodeId, state }) => [nodeId, { state, activations: [{ activationId, runtimeNodeId: nodeId, state }] }]));
  return { runId: 'run', scope: { workspaceId: 'w', documentId: 'd', sessionId: 's', methodId: 'm' }, source: 'live', cursor: path.length, status, connection: 'connected', continuity: 'continuous', pathEvidence: 'available', nodes, controlEdges: [], dataEdges: [], steps, roundCount: steps.findLast(step => step.roundCount !== undefined)?.roundCount ?? 0, edgeSteps: {} };
}
it('执行中一个接一个放，每个做事的组件至少 0.3 秒；结果先到，画面也照样放完；收在组里的由卡片替它亮', () => {
  vi.useFakeTimers();
  const value = groupedMessages(); value.editorState.groups = [{ id: 'g1', name: '出口', nodeIds: ['output', 'badge'], collapsed: true }];
  const component = (runtime?: RuntimeProjection) => <TeachingCanvas {...value} documentKey="turns" level={3} {...(runtime ? { runtime } : {})} onChange={() => {}} />, view = render(component());
  const lit = () => [...view.container.querySelectorAll<HTMLElement>('.canvas-node.role-act[data-state=running], .canvas-group-card[data-acting=true]')].map(node => node.dataset.nodeId ?? node.dataset.groupId);
  view.rerender(component(runtimeOf(['call', 'output'], 'completed'))); expect(lit()).toEqual(['call']);
  settle(() => { vi.advanceTimersByTime(TURN_MS - 10); }); expect(lit()).toEqual(['call']); settle(() => { vi.advanceTimersByTime(20); }); expect(lit()).toEqual(['g1']);
  expect(view.container.querySelector('.canvas-folder-foot')?.textContent).toBe('实际输出 执行中'); expect(view.container.querySelector('.canvas-folder-icons > [data-acting=true]')?.getAttribute('title')).toBe('实际输出');
  settle(() => { vi.advanceTimersByTime(TURN_MS + 10); }); expect(lit()).toEqual([]); expect(view.container.querySelector<HTMLElement>('.canvas-node[data-node-id="call"]')!.dataset.state).toBe('completed'); expect(view.container.querySelector('.canvas-folder-foot')?.textContent).toBe('双击展开');
});
it('点“停止”和出错马上反映，不等动效；打开“减少动态效果”也看得出轮到谁', () => {
  vi.useFakeTimers(); const value = levelOneRow(), component = (runtime?: RuntimeProjection) => <TeachingCanvas {...value} documentKey="stop" level={1} {...(runtime ? { runtime } : {})} onChange={() => {}} />, state = (view: ReturnType<typeof render>, id: string) => view.container.querySelector<HTMLElement>(`.canvas-node[data-node-id="${id}"]`)!.dataset.state;
  const view = render(component()); view.rerender(component(runtimeOf(['call', 'output'], 'running', 'running'))); expect([state(view, 'call'), state(view, 'output')]).toEqual(['running', 'idle']);
  view.rerender(component(runtimeOf(['call', 'output'], 'cancelled', 'interrupted'))); expect([state(view, 'call'), state(view, 'output')]).toEqual(['completed', 'interrupted']); view.unmount();
  const broken = render(component()); broken.rerender(component(runtimeOf(['call', 'output'], 'running', 'running'))); broken.rerender(component(runtimeOf(['call', 'output'], 'failed', 'failed'))); expect([state(broken, 'call'), state(broken, 'output')]).toEqual(['completed', 'failed']); broken.unmount();
  setReduceMotion(true);
  const calm = render(component()); calm.rerender(component(runtimeOf(['call', 'output'], 'completed'))); expect(state(calm, 'call')).toBe('running'); expect(calm.getByLabelText('自由搭建画布').dataset.decoration).toBe('false');
  settle(() => { vi.advanceTimersByTime(TURN_MS + 10); }); expect([state(calm, 'call'), state(calm, 'output')]).toEqual(['completed', 'running']);
});
it('“本轮新增上下文”和“更新本轮上下文”看得出是一对：点一张另一张亮边；更新那一下跟着闪，底下写着现在有几条；引导只亮说的那一张', () => {
  let value: CanvasDocument = referenceDocument(); const hint = { from: { kind: 'tools.execute', port: 'next' }, to: { kind: 'round.append', port: 'enter', nodeId: 'got' } };
  const component = (runtime?: RuntimeProjection, wire?: typeof hint) => <TeachingCanvas {...value} documentKey="round" level={4} hintWire={wire} {...(runtime ? { runtime } : {})} onChange={next => { value = next; }} />, view = render(component());
  const partners = () => [...view.container.querySelectorAll<HTMLElement>('.react-flow__node.partner .canvas-node')].map(node => node.dataset.nodeId).sort(), pick = (...ids: string[]) => { value = { ...value, editorState: { ...value.editorState, selectedNodeIds: ids } }; view.rerender(component()); return partners(); };
  expect(partners()).toEqual([]); expect(pick('said')).toEqual(['round']); expect(pick('round')).toEqual(['got', 'said']); expect(pick('llm')).toEqual([]);
  // “更新”是矮一点的卡，没有状态条；条数写在“本轮新增上下文”底下。
  const card = (id: string) => view.container.querySelector<HTMLElement>(`[data-node-id="${id}"]`)!, status = () => card('round').querySelector('.component-status')!.textContent;
  expect([card('said').querySelector('.component-status'), card('got').querySelector('.component-status')]).toEqual([null, null]); expect(status()).toBe('现在有 0 条');
  const running = (updating: RuntimeStep['state']) => { const base = runtimeOf(['memory', 'llm', 'said'], 'running', updating); return { ...base, source: 'history' as const, steps: base.steps.map((step, index) => index === 2 ? { ...step, roundCount: 1 } : step), roundCount: 1 }; };
  view.rerender(component(running('running'))); expect([card('round').dataset.updating, status()]).toEqual(['true', '现在有 1 条']);
  view.rerender(component(running('completed'))); expect([card('round').dataset.updating, status()]).toEqual(['false', '现在有 1 条']);
  view.rerender(component(undefined, hint)); expect([...view.container.querySelectorAll<HTMLElement>('[data-hinted=true]')].map(port => port.closest<HTMLElement>('.canvas-node')!.dataset.nodeId).sort()).toEqual(['got', 'tool']);
});
it('第四关的矮卡片“更新本轮上下文”，接错了也写得出来：需检查、执行失败，和别的卡一个说法', () => {
  const value: CanvasDocument = demoDraft('canvas', 'build-loop'); value.graph = demoGraph('build-loop');
  const issue = (source: 'solution' | 'protocol') => ({ code: 'ROUND_DUPLICATE', message: '加过了', source, severity: 'error' as const, path: [], retryable: false, nodeId: 'got' });
  const ui = (source?: 'solution' | 'protocol') => <TeachingCanvas {...value} documentKey="slim" level={4} diagnostics={source ? [issue(source)] : []} onChange={() => {}} />, view = render(ui()), card = () => view.container.querySelector('.canvas-node[data-node-id="got"] .component-assembly')!;
  expect(card().getAttribute('data-slim')).toBe('true'); expect(card().textContent).not.toContain('双击查看');
  view.rerender(ui('solution')); expect(card().textContent).toContain('需检查 · 双击查看'); view.rerender(ui('protocol')); expect(card().textContent).toContain('执行失败 · 双击查看');
});
