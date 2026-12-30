// @vitest-environment jsdom
// 模块卡、收成模块、双击进到里面、里外接线（docs/plans/learner-experience/modules-tasks.md 第四节）。
// 只看画布自己：整张页面怎么一步一步走，在 apps/web/tests/modules-by-hand.test.tsx。
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { createRef, useState } from 'react';
import type { CanvasEdge, CanvasGraph, CanvasModule } from '@agent-learning/contracts';
import { codingReference, contextReference, memoryReference, skillsReference } from '../../../../../packages/levels/src';
import type { SolutionSpec } from '@agent-learning/contracts';
import { moduleWires } from '../../../../../packages/levels/src/module-wires';
import { demoGraph } from '../../demo/graphs';
import { gatherModules } from '../modules';
import { foldSession } from '../session-canvas/fold';
import { wiredTo } from '../session-canvas/harness/fixture';
import { TeachingCanvas } from './TeachingCanvas';
import type { CanvasTransactionHandle, TeachingCanvasProps } from './TeachingCanvas';
import { ModulePortFaults } from './ModuleViews';
import type { ModulePortFault } from './ModuleViews';
import { projectNodes } from './geometry';
import { componentTitle } from './visual-model';
import { arrangeCanvas } from './layout';
import { moduleScene } from './module-display';
import { routeCanvas } from './routing';
import { emptyCanvas } from './state';
import type { CanvasDocument } from './state';
import { wiresNear } from './wire-pick';

beforeEach(() => { vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} }); vi.stubGlobal('DOMMatrixReadOnly', class { m22 = 1; }); HTMLElement.prototype.setPointerCapture = () => {}; });
afterEach(() => { cleanup(); localStorage.clear(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

/** 第四关接好的画布：上下文组装、工具执行两个模块，编号就是演示那张的。 */
const four = () => demoGraph('build-loop');
/** 第九关接好的画布：四个模块都有。 */
const nine = () => foldSession(codingReference(memoryReference(skillsReference(contextReference(wiredTo(5) as SolutionSpec, 5), 3), 4), 5));
const documentOf = (graph: CanvasGraph, groups: CanvasModule[] = []): CanvasDocument => ({ graph, editorState: { ...emptyCanvas().editorState, positions: arrangeCanvas(graph, {}), ...(groups.length ? { groups } : {}) } });
const gathered = (graph: CanvasGraph) => documentOf(graph, gatherModules(graph, []));
/** 给画布一个大小。jsdom 里什么都是 0×0，要停到哪张卡上的那几样得知道有多大。 */
const measure = () => { vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1300); vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(800); };
/** 画布放在一个会存东西的页面里。 */
function show(start: CanvasDocument, props: Partial<TeachingCanvasProps> = {}) {
  const handle = createRef<CanvasTransactionHandle>(), state = { now: start, changes: 0 };
  let change: (props: Partial<TeachingCanvasProps>) => void = () => {};
  const Page = () => { const [value, setValue] = useState(start), [more, setMore] = useState(props); change = next => setMore(now => ({ ...now, ...next })); return <TeachingCanvas {...value} documentKey="modules" level={4} transactionRef={handle} onInspectNode={() => {}} {...more} onChange={next => { state.now = next; state.changes += 1; setValue(next); }} />; };
  const view = render(<Page />), all = (selector: string) => [...view.container.querySelectorAll<HTMLElement>(selector)], one = (selector: string) => view.container.querySelector<HTMLElement>(selector);
  const node = (id: string) => one(`.react-flow__node[data-id="${id}"]`), press = (name: string) => fireEvent.click(view.getByRole('button', { name }));
  return {
    view, handle, all, one, node, press, update: (next: Partial<TeachingCanvasProps>) => act(() => change(next)),
    doc: () => state.now, graph: () => state.now.graph, groups: () => state.now.editorState.groups ?? [], changes: () => state.changes,
    ids: () => all('.react-flow__node').map(item => item.dataset.id!), notice: () => one('.canvas-notice')?.textContent ?? '',
    enter: (kind: string) => fireEvent.doubleClick(node(`module-${kind}`)!), back: () => press('回到上一层'),
    wire: (from: string, to: string) => { fireEvent.click(view.getByLabelText(from)); fireEvent.click(view.getByLabelText(to)); },
    pick: (...ids: string[]) => { fireEvent.click(one('.react-flow__pane')!, { detail: 1, clientX: -4000, clientY: -4000 }); ids.forEach((id, index) => { if (index) fireEvent.keyDown(document, { key: 'Shift', code: 'ShiftLeft', shiftKey: true }); fireEvent.click(node(id)!, { shiftKey: index > 0 }); if (index) fireEvent.keyUp(document, { key: 'Shift', code: 'ShiftLeft' }); }); },
    /** 用鼠标点中这根线。jsdom 不画线，照画布现在的样子算出它在哪。 */
    clickWire: (edge: string) => {
      const [x, y, zoom] = one('.react-flow__viewport')!.style.transform.match(/-?[\d.]+/g)!.map(Number) as [number, number, number], { graph, editorState } = state.now, inside = handle.current!.currentModule();
      const scene = moduleScene(graph, editorState, projectNodes(graph, editorState.displayNames, true, zoom, props.level ?? 4), { inside, level: props.level ?? 4, round: props.round ?? Infinity, zoom }), routes = routeCanvas(scene.graph, { positions: scene.positions, edgeCurves: {} }, scene.projection).edges, own = routes.get(edge)!.points;
      const spots = own.slice(1).map((point, index) => ({ x: (point.x + own[index]!.x) / 2, y: (point.y + own[index]!.y) / 2 })), at = spots.find(spot => wiresNear(routes, spot, zoom)[0] === edge)!;
      fireEvent.click(one('.react-flow__pane')!, { detail: 1, clientX: at.x * zoom + x, clientY: at.y * zoom + y });
    },
    key: (key: string) => fireEvent.keyDown(one('.react-flow__pane')!, { key }),
    ports: (id: string) => all(`.react-flow__node[data-id="${id}"] .canvas-port-label`).map(item => item.textContent),
  };
}
const plain = (graph: CanvasGraph) => [...graph.edges].map(({ from, to }) => `${from.nodeId}.${from.port} → ${to.nodeId}.${to.port}`).sort();
const kindOf = (graph: CanvasGraph, kind: string) => graph.nodes.find(node => node.kind === kind)!.id;

it('外面：四个模块一种样子，写着名字、有几样，一排里面那几样的小图标；它管什么，停上去才显示；口用自己的名字，去同一个地方的几根线画成一根', () => {
  const page = show(gathered(nine()), { level: 5 });
  const cards = page.all('.canvas-module-card'), names = (id: string) => componentTitle(page.graph().nodes.find(node => node.id === id)!.kind);
  expect(cards.map(card => [card.querySelector('.canvas-folder-title')!.textContent, card.querySelector<HTMLElement>('.canvas-folder')!.title, card.querySelector('.canvas-folder-foot')!.textContent])).toEqual([
    ['上下文组装7 样', '把发给模型的消息备齐。双击进去，看看里面的组件', '双击进去看'], ['工具执行6 样', '执行工具，把结果带回来。双击进去，看看里面的组件', '双击进去看'],
    ['答复处理4 样', '存下答复，看补充和排队的。双击进去，看看里面的组件', '双击进去看'], ['上下文压缩4 样', '快放不下时，把旧的写成摘要。双击进去，看看里面的组件', '双击进去看'],
  ]);
  // 一样一个图标，停上去是它的名字；四张卡都不带模块自己的颜色，那句说明也不写在卡上。
  expect(cards.map(card => [...card.querySelectorAll('.canvas-folder-icons > span')].map(icon => icon.getAttribute('title')))).toEqual(cards.map(card => page.groups().find(group => group.module === card.dataset.module)!.nodeIds.map(names)));
  for (const card of cards) { expect(card.dataset.tone).toBeUndefined(); expect(card.textContent).not.toMatch(/备齐|带回来|存下答复|放不下/u); expect(card.querySelectorAll('.canvas-port-label small')).toHaveLength(0); }
  // 答复的回线从下口返回，压缩的回线从上口返回。各自与向右的执行线分开。
  expect(['context', 'tools', 'answer', 'compaction'].map(kind => page.ports(`module-${kind}`))).toMatchInlineSnapshot(`
    [
      [
        "消息列表",
      ],
      [
        "进入",
        "工具请求",
        "原始响应",
        "再转一圈",
      ],
      [
        "进入",
        "原始响应",
        "办完",
        "再转一圈",
      ],
      [
        "进入",
        "压缩完",
        "没超过",
      ],
    ]
  `);
  // 去同一个地方的几根画成一根：“消息列表”只有一头，“再转一圈”里面有好几张接过来。
  const graph = page.graph(), groups = page.groups(), outside = moduleWires({ graph, groups }).wires.filter(wire => !wire.inside), crossing = graph.edges.filter(edge => { const at = (id: string) => groups.find(group => group.nodeIds.includes(id))?.id; return !at(edge.from.nodeId) || at(edge.from.nodeId) !== at(edge.to.nodeId); });
  expect(outside.length).toBeLessThan(crossing.length); expect(new Set(outside.map(wire => `${wire.from.nodeId}.${wire.from.port}→${wire.to.nodeId}.${wire.to.port}`)).size).toBe(outside.length);
  expect(page.ids().filter(id => groups.some(group => group.nodeIds.includes(id)))).toEqual([]);
});
it('里面超过七样，图标画六个，末尾写还有几样；往里添一张，卡不变宽', () => {
  const start = gathered(nine()), wide = show(start, { level: 5 }), width = (page: typeof wide) => page.one('.canvas-module-card[data-module="context"]')!.style.width, seven = width(wide), icons = (page: typeof wide) => [page.all('.canvas-module-card[data-module="context"] .canvas-folder-icons > span').length, page.one('.canvas-module-card[data-module="context"] .canvas-folder-icons > em')?.textContent]; expect(icons(wide)).toEqual([7, undefined]); cleanup();
  const extra = ['more-1', 'more-2'].map(id => ({ id, kind: 'system.prompt', version: '2.0.0' as const, config: { text: '' } })), graph = { ...start.graph, nodes: [...start.graph.nodes, ...extra] }, page = show({ ...start, graph, editorState: { ...start.editorState, groups: start.editorState.groups!.map(group => group.module === 'context' ? { ...group, nodeIds: [...group.nodeIds, ...extra.map(node => node.id)] } : group) } }, { level: 5 });
  expect(icons(page)).toEqual([6, '+3']); expect(page.one('.canvas-module-card[data-module="context"] .canvas-folder-title')!.textContent).toBe('上下文组装9 样'); expect(width(page)).toBe(seven);
});
it('双击进去：只看得到里面那几张和输入块、输出块；左上角写着在哪，点“回到上一层”出来；进出都不改方案，也不能一步步撤销', () => {
  const page = show(gathered(four())), before = page.graph(), members = page.groups().find(group => group.module === 'tools')!.nodeIds, asked = page.view.getByRole('button', { name: '撤销' });
  page.enter('tools');
  expect(page.ids().sort()).toEqual([...members, 'module-tools:enter', 'module-tools:toolRequests', 'module-tools:again'].sort()); expect(page.all('.canvas-module-card')).toEqual([]);
  expect(page.one('.canvas-module-path')!.textContent).toBe('第四关›工具执行'); expect(page.notice()).toBe('进到“工具执行”里面了。左边是输入，右边是输出。');
  expect(page.all('.canvas-module-block').map(block => [block.dataset.role, block.textContent])).toEqual([['input', '输入进入'], ['input', '输入工具请求'], ['output', '输出再转一圈']]);
  page.back(); expect(page.one('.canvas-module-bar')).toBeNull(); expect(page.all('.canvas-module-card')).toHaveLength(2); expect(page.notice()).toBe('回到上一层了。');
  expect(page.graph()).toEqual(before); expect(page.groups().find(group => group.module === 'tools')).toMatchObject({ collapsed: true, opened: true }); expect((asked as HTMLButtonElement).disabled).toBe(true);
});
it('不用鼠标也进得去：焦点在模块卡上，按 Enter 或者空格', () => {
  const page = show(gathered(four()));
  for (const key of ['Enter', ' ']) { fireEvent.keyDown(page.node('module-tools')!, { key }); expect(page.one('.canvas-module-path')!.textContent).toBe('第四关›工具执行'); page.back(); }
});
it('选中几样，点“收成模块”：认出是哪一个，变成模块卡，方案一根线不变；没有“拆开”，刚收完撤得掉；选少了、选多了说清差什么', () => {
  const page = show(documentOf(four())), before = page.graph(), collect = () => page.press('收成模块'), use = kindOf(before, 'tools.execute'), got = before.edges.find(edge => edge.from.nodeId === use && edge.to.port === 'content')!.to.nodeId;
  page.pick(use); collect(); expect(page.groups()).toEqual([]); expect(page.notice()).toBe('按住 Shift 选中做同一件事的几样，再点“收成模块”。');
  page.pick(use, got, kindOf(before, 'llm.call')); collect(); expect(page.groups()).toEqual([]); expect(page.notice()).toContain('LLM Call');
  page.pick(use, got); collect();
  expect(page.notice()).toBe('已收成“工具执行”，里面有 2 样。双击可以进去看，运行结果都一样。可以撤销。'); expect(page.all('.canvas-module-card').map(card => card.dataset.module)).toEqual(['tools']); expect(page.graph()).toEqual(before);
  expect([...page.one('.canvas-module-card')!.querySelectorAll('.canvas-node-actions button')].map(button => button.textContent)).toEqual(['进去看']); expect(page.view.container.innerHTML).not.toContain('拆开');
  page.press('撤销'); expect(page.all('.canvas-module-card')).toEqual([]); expect(page.ids()).toEqual(expect.arrayContaining([use, got])); expect(page.graph()).toEqual(before); page.press('重做'); expect(page.all('.canvas-module-card')).toHaveLength(1);
});
it('里外各接各的：外面删掉一根，里面还在，写着“外面还没接”；接回来就通了，方案和原来一样', () => {
  const page = show(gathered(four())), before = plain(page.graph()), use = kindOf(page.graph(), 'tools.execute'), outer = moduleWires({ graph: page.graph(), groups: page.groups() }).wires.find(wire => !wire.inside && wire.to.port === 'toolRequests' && wire.to.nodeId === 'module-tools')!;
  page.clickWire(outer.id); expect(page.graph().edges).toHaveLength(before.length); page.key('Delete');
  expect(plain(page.graph())).toEqual(before.filter(line => !line.endsWith(`→ ${use}.toolRequests`))); const foot = () => page.one('.canvas-module-card[data-module="tools"] .canvas-folder-foot')!.textContent;
  expect(foot()).toBe('“工具请求”外面还没接'); expect(page.one('.canvas-module-card[data-module="tools"] .canvas-port[data-missing="outside"]')!.textContent).toBe('工具请求');
  page.enter('tools'); expect(page.one('.canvas-module-half')!.textContent).toBe('“工具执行”的“工具请求”，外面还没接。'); expect(page.one('.canvas-module-block[data-half="outside"]')!.textContent).toContain('工具请求'); page.back();
  const call = kindOf(page.graph(), 'llm.call'); page.wire(`${call} 输出 toolRequests`, '工具执行 输入 工具请求');
  expect(plain(page.graph())).toEqual(before); expect(foot()).toBe('双击进去看');
});
it('里面删掉一根，外面还在，写着“里面还没用上”；从输入块接回来就通了；一个输入块能接给好几张，好几张能接到同一个输出块', () => {
  const page = show(gathered(four())), before = plain(page.graph()), use = kindOf(page.graph(), 'tools.execute');
  page.enter('tools'); const inner = moduleWires({ graph: page.graph(), groups: page.groups() }).wires.find(wire => wire.inside === 'tools' && wire.from.port === 'toolRequests')!;
  page.clickWire(inner.id); page.key('Delete'); expect(plain(page.graph())).toEqual(before.filter(line => !line.endsWith(`→ ${use}.toolRequests`)));
  expect(page.one('.canvas-module-half')!.textContent).toBe('“工具执行”的“工具请求”，里面还没用上。'); page.back(); expect(page.one('.canvas-module-card[data-module="tools"] .canvas-folder-foot')!.textContent).toBe('“工具请求”里面还没用上'); page.enter('tools');
  page.wire('输入块 工具请求', `${use} 输入 toolRequests`); expect(plain(page.graph())).toEqual(before); expect(page.one('.canvas-module-half')).toBeNull();
});
it('在里面从组件箱拿的，直接算这个模块的；能删卡、整理、撤销；输入块、输出块删不掉', () => {
  const page = show(gathered(four())), tools = () => page.groups().find(group => group.module === 'tools')!, had = tools().nodeIds, use = kindOf(page.graph(), 'tools.execute'); page.enter('tools');
  fireEvent.click(page.one('[data-add="round.append"]')!); const mine = page.graph().nodes.at(-1)!.id; expect(tools().nodeIds).toEqual([...had, mine]); expect(page.node(mine)).toBeTruthy(); expect(page.one('.canvas-module-path')).toBeTruthy();
  page.wire(`${use} 输出 results`, `${mine} 输入 content`); expect(page.graph().edges.at(-1)).toMatchObject({ from: { nodeId: use, port: 'results' }, to: { nodeId: mine, port: 'content' } });
  // 点输入块不算选中组件，按 Delete 什么都不删。
  const count = page.graph().nodes.length; fireEvent.click(page.node('module-tools:enter')!); page.key('Delete'); expect(page.graph().nodes).toHaveLength(count); expect(page.node('module-tools:enter')).toBeTruthy(); expect(page.notice()).toBe('输入块和输出块是固定的，删不掉。');
  page.press('整理布局'); expect(page.ids()).toContain(mine); expect(Object.keys(page.doc().editorState.positions).filter(id => id.startsWith('module-'))).toEqual([]);
  fireEvent.click(page.one(`.canvas-node[data-node-id="${mine}"] .canvas-node-delete`)!); expect(tools().nodeIds).toEqual(had); expect(page.node(mine)).toBeNull(); page.press('撤销'); expect(tools().nodeIds).toEqual([...had, mine]); expect(page.node(mine)).toBeTruthy();
});
it('模块的名字是固定的：卡上、里面都没有改名，双击名字是进去', () => {
  const page = show(gathered(four())); fireEvent.click(page.node('module-tools')!); expect(page.view.container.innerHTML).not.toMatch(/改名|重命名/);
  fireEvent.doubleClick(page.one('.canvas-module-card[data-module="tools"] .canvas-folder-title strong')!); expect(page.handle.current!.currentModule()).toBe('tools'); expect(page.view.container.innerHTML).not.toMatch(/改名|重命名/); expect(page.groups().map(group => group.name).sort()).toEqual(['上下文组装', '工具执行']);
});

// —— 会话关（第五关起）——
const session = { limits: { 'round.append': 9, 'session.next': 9 }, from: '第四关', brought: [] as string[], opened: [], start: null };
it('会话关：好几张能接到同一个输出块，外面还是一根；带来的不能删，模块里有带来的，模块卡也不能整个删', () => {
  const graph = nine(), page = show(gathered(graph), { level: 5, session: { ...session, brought: graph.nodes.map(node => node.id) } }), wires = () => moduleWires({ graph: page.graph(), groups: page.groups() }).wires, into = wires().filter(wire => wire.inside === 'tools' && wire.to.nodeId === 'module-tools');
  expect(into.filter(wire => wire.to.port === 'again').length).toBeGreaterThan(1); expect(wires().filter(wire => !wire.inside && wire.from.nodeId === 'module-tools' && wire.from.port === 'again')).toHaveLength(1);
  fireEvent.click(page.node('module-tools')!); page.key('Delete'); expect(page.graph()).toEqual(graph); expect(page.notice()).toBe('“工具执行”里有前面几关搭好的，不能整个删。双击进去，可以删您自己放的。');
  page.enter('tools'); const card = page.groups().find(group => group.module === 'tools')!.nodeIds[0]!; fireEvent.click(page.node(card)!); page.key('Delete'); expect(page.graph()).toEqual(graph); expect(page.notice()).toBe('这是前面几关搭好的，这一关不用删。');
});
it('模块卡不能整个删，说清楚去哪删；一起选中的别的照删；里面一张一张删得掉，删到一张不剩，自己回到上一层', () => {
  const page = show(gathered(four())), before = page.graph(), had = page.groups().find(group => group.module === 'tools')!.nodeIds;
  fireEvent.click(page.node('module-tools')!); page.key('Delete'); expect(page.graph()).toEqual(before); expect(page.notice()).toBe('“工具执行”是模块，不能整个删。双击进去，可以删里面的。'); fireEvent.click(page.one('[data-action="delete-selection"]')!); expect(page.graph()).toEqual(before);
  const other = kindOf(before, 'tools.define'); page.pick('module-tools', other); page.key('Delete'); expect(page.graph().nodes.map(node => node.id)).toEqual(before.nodes.map(node => node.id).filter(id => id !== other)); expect(page.groups().find(group => group.module === 'tools')!.nodeIds).toEqual(had); page.press('撤销'); expect(page.graph()).toEqual(before);
  page.enter('tools'); for (const id of had) fireEvent.click(page.one(`.canvas-node[data-node-id="${id}"] .canvas-node-delete`)!);
  expect(page.handle.current!.currentModule()).toBeNull(); expect(page.notice()).toBe('“工具执行”里一张都没有了，已经回到上一层。可以撤销。'); page.press('撤销'); expect(page.groups().find(group => group.module === 'tools')?.nodeIds).toHaveLength(1);
});

// —— 说好给外面用的几样 ——
it('说好的第一样：在里面时换关、撤销“收成模块”，都回到外面，onModuleChange 说一声 null；在里面时整个画布收走也说一声', () => {
  const heard: (string | null)[] = [], ids = ['tool', 'got'], page = show(documentOf(four()), { onModuleChange: module => heard.push(module) }), into = () => { act(() => void page.handle.current!.enterModule('tools')); expect(heard.splice(0)).toEqual(['tools']); expect(page.one('.canvas-module-bar')).toBeTruthy(); }, out = () => { expect(heard.splice(0)).toEqual([null]); expect(page.one('.canvas-module-bar')).toBeNull(); expect(page.handle.current!.currentModule()).toBeNull(); };
  heard.length = 0; act(() => void page.handle.current!.collectModule(ids)); expect(heard).toEqual([]);
  into(); page.press('回到上一层'); out();
  into(); page.press('撤销'); out(); expect(page.groups()).toEqual([]);
  act(() => void page.handle.current!.collectModule(ids)); into(); page.update({ level: 5, documentKey: '下一关' }); out();
  into(); page.view.unmount(); expect(heard).toEqual([null]);
});
it('说好的第二样：location 说的是模块卡的编号，就先回到外面，停在那张模块卡上；说的是里面的卡，就进到里面停在那张', () => {
  measure(); const page = show(gathered(four())); page.enter('tools');
  page.update({ location: { nodeId: 'module-context', select: true } }); expect(page.handle.current!.currentModule()).toBeNull(); expect(page.one('.react-flow__node[data-id="module-context"]')!.className).toContain('selected');
  page.update({ location: { nodeId: 'got', select: true } }); expect(page.handle.current!.currentModule()).toBe('tools'); expect(page.doc().editorState.selectedNodeIds).toEqual(['got']);
  page.update({ location: { nodeId: 'module-tools' } }); expect(page.handle.current!.currentModule()).toBeNull();
  page.update({ location: { nodeId: 'call' } }); expect(page.handle.current!.currentModule()).toBeNull();
});
it('说好的第三样：commit 里带来的组照样存下；对不上的半段才去掉；人在这个模块里面时，外面那张模块卡不挪', () => {
  const page = show(gathered(four())), tools = () => page.groups().find(group => group.module === 'tools')!, corner = () => { const { positions } = page.doc().editorState, ids = tools().nodeIds; return { x: Math.min(...ids.map(id => positions[id]!.x)), y: Math.min(...ids.map(id => positions[id]!.y)) }; }, at = corner();
  // 先留一段只接了一头的，再从别处把方案整个换过。
  const outer = moduleWires({ graph: page.graph(), groups: page.groups() }).wires.find(wire => !wire.inside && wire.to.nodeId === 'module-tools' && wire.to.port === 'toolRequests')!; page.clickWire(outer.id); page.key('Delete'); expect(tools().segments).toHaveLength(1); page.enter('tools');
  const groups = page.groups().map(group => group.module === 'tools' ? { ...group, opened: true as const } : group), shifted = { ...page.doc().editorState.positions, tool: { x: -900, y: -700 } };
  act(() => page.handle.current!.commit(now => ({ ...now, editorState: { ...now.editorState, groups, positions: shifted } }), { reason: 'layout', semantic: false })); expect(page.groups()).toEqual(groups); expect(corner()).toEqual(at);
  // 换过方案：“工具请求”里外都接上了，半段不用再存；成员、名字照旧。
  const whole = four(); act(() => page.handle.current!.commit(now => ({ ...now, graph: { ...now.graph, edges: whole.edges } }), { reason: 'graph', semantic: true })); expect(tools()).toEqual({ id: 'module-tools', name: '工具执行', module: 'tools', nodeIds: groups.find(group => group.module === 'tools')!.nodeIds, collapsed: true, opened: true }); expect(page.handle.current!.currentModule()).toBe('tools');
});

// —— 跑起来、标红、只接了一头的、引导 ——
it('里面哪张在跑，模块卡跟着亮；里面有一张标红，模块卡写“需检查”，点一下进到那张', () => {
  const page = show(gathered(four())), node = (state: string) => ({ state, attempts: 1 });
  page.update({ decorationVisible: true, runtime: { nodes: { tool: node('running') }, steps: [], dataEdges: [], controlEdges: [], edgeSteps: {}, status: 'running', source: 'live', roundCount: 0 } as unknown as NonNullable<TeachingCanvasProps['runtime']> });
  expect(page.one('.canvas-module-card[data-module="tools"]')!.dataset.acting).toBe('true'); expect(page.one('.canvas-module-card[data-module="tools"] .canvas-folder-foot')!.textContent).toBe('Tool Use 执行中'); expect(page.one('.canvas-module-card[data-module="context"]')!.dataset.acting).toBe('false');
  // 在跑的那张，小图标也圈一下。同一种有好几张的，只圈正在跑的那张。
  const ringed = () => page.all('.canvas-module-card .canvas-folder-icons > [data-acting=true]').map(icon => icon.title); expect(ringed()).toEqual(['Tool Use']);
  const issue = { code: 'MISSING', source: 'solution' as const, severity: 'error' as const, path: [], retryable: false, nodeId: 'got', message: '没有接内容' };
  page.update({ runtime: undefined, diagnostics: [issue] } as unknown as Partial<TeachingCanvasProps>); expect(page.all('.canvas-module-failing').map(button => button.textContent)).toEqual(['需检查']);
  fireEvent.click(page.one('.canvas-module-failing')!); expect(page.handle.current!.currentModule()).toBe('tools'); expect(page.doc().editorState.selectedNodeIds).toEqual(['got']); expect(page.one('.canvas-node[data-node-id="got"]')!.textContent).toContain('需检查');
});
const ISSUE = { code: 'MISSING', source: 'solution' as const, severity: 'error' as const, path: [], retryable: false, nodeId: 'got', message: '没有接内容' };
it('标着“需检查”的模块卡：双击、按 Enter、点“进去看”、点“需检查”都一样，进去停在标红的那张，当场打开看哪里不对；没标的只进去', () => {
  const opened: string[] = [], page = show(gathered(four()), { onInspectNode: id => opened.push(id), diagnostics: [ISSUE] });
  for (const enter of [() => page.enter('tools'), () => fireEvent.keyDown(page.node('module-tools')!, { key: 'Enter' }), () => fireEvent.click(page.one('.canvas-module-card[data-module="tools"] .canvas-module-enter')!), () => fireEvent.click(page.one('.canvas-module-failing')!)]) {
    enter(); expect(page.handle.current!.currentModule()).toBe('tools'); expect(page.doc().editorState.selectedNodeIds).toEqual(['got']); expect(opened.splice(0)).toEqual(['got']); page.back();
  }
  page.enter('context'); expect(page.handle.current!.currentModule()).toBe('context'); expect(opened).toEqual([]); page.back();
  // 引导带他进去的，不替他打开。
  act(() => void page.handle.current!.enterModule('tools')); expect(opened).toEqual([]);
});
it('错的那根线在模块外面：双击进去，左上角一直写着为什么、到外面接到哪，那一块也标红；接对了就没有', () => {
  const start = gathered(four()), message = '“再转一圈”接到了 LLM Call 的“进入”，新添的几条没人收走。到外面，把它接到循环历史的“再次执行”。', opened: string[] = [];
  const page = (faults: readonly ModulePortFault[]) => <ModulePortFaults.Provider value={faults}><TeachingCanvas {...start} documentKey="fault" level={5} onInspectNode={id => opened.push(id)} onChange={() => {}} /></ModulePortFaults.Provider>;
  const view = render(page([{ nodeId: 'module-tools', port: 'again', message }])), find = (selector: string) => view.container.querySelector<HTMLElement>(selector); expect(find('.canvas-module-fault')).toBeNull();
  fireEvent.doubleClick(find('.react-flow__node[data-id="module-context"]')!); expect(find('.canvas-module-fault')).toBeNull(); fireEvent.click(view.getByRole('button', { name: '回到上一层' }));
  fireEvent.doubleClick(find('.react-flow__node[data-id="module-tools"]')!); expect(find('.canvas-module-path')!.textContent).toContain('工具执行'); expect(find('.canvas-module-fault')!.textContent).toBe(`需检查${message}`); expect(view.getByRole('alert').textContent).toContain('到外面'); expect(opened).toEqual([]);
  expect([...view.container.querySelectorAll('.canvas-module-block .canvas-port[data-fault]')].map(port => port.textContent)).toEqual(['再转一圈']);
  view.rerender(page([])); expect(find('.canvas-module-path')).toBeTruthy(); expect(find('.canvas-module-fault')).toBeNull(); expect(find('.canvas-port[data-fault]')).toBeNull();
});
it('没有口给它走的线：外面照样画出来，点得中、删得掉', () => {
  const graph = foldSession(wiredTo(5) as SolutionSpec), odd: CanvasEdge = { id: 'odd', kind: 'data', from: { nodeId: 'tool', port: 'results' }, to: { nodeId: 'output', port: 'toolResults' } }, page = show(gathered({ ...graph, edges: [...graph.edges, odd] }), { level: 5 });
  expect(page.one('.canvas-module-card[data-module="tools"] .canvas-port[data-stray]')).toBeTruthy(); expect(page.ports('module-tools')).toContain('没有口可走');
  page.clickWire('odd'); expect(page.doc().editorState.selectedEdgeIds).toEqual(['odd']); page.key('Delete'); expect(plain(page.graph())).toEqual(plain(graph)); expect(page.ports('module-tools')).not.toContain('没有口可走');
});
it('只接了一头的线：撤销、重做、重开画布都还在，方案里一直没有它', () => {
  const page = show(gathered(four())); page.enter('tools'); const inner = moduleWires({ graph: page.graph(), groups: page.groups() }).wires.find(wire => wire.inside === 'tools' && wire.from.port === 'toolRequests')!; page.clickWire(inner.id); page.key('Delete');
  const left = page.doc(), cut = plain(four()).filter(line => !line.endsWith('→ tool.toolRequests')); expect(plain(left.graph)).toEqual(cut); page.press('撤销'); expect(plain(page.graph())).toEqual(plain(four())); page.press('重做'); expect(page.doc().editorState.groups).toEqual(left.editorState.groups); page.view.unmount();
  const again = show(JSON.parse(JSON.stringify(left)) as CanvasDocument); expect(again.one('.canvas-module-card[data-module="tools"] .canvas-folder-foot')!.textContent).toBe('“工具请求”里面还没用上'); again.enter('tools'); again.wire('输入块 工具请求', 'tool 输入 toolRequests'); expect(plain(again.graph())).toEqual(plain(four()));
});
it('引导说要接的两张卡，一张在模块里：在外面先圈出那张模块卡，进去以后亮输入块；这一段接好了，外面那段在外面亮', () => {
  const page = show(gathered(four())), lit = () => page.all('.canvas-port[data-hinted=true]').map(port => [...port.querySelectorAll('[aria-label]')].map(item => item.getAttribute('aria-label')!).find(name => /输[入出]/.test(name))).sort(), hint = { from: { kind: 'llm.call', port: 'toolRequests' }, to: { kind: 'tools.execute', port: 'toolRequests' } };
  page.enter('tools'); const inner = moduleWires({ graph: page.graph(), groups: page.groups() }).wires.find(wire => wire.inside === 'tools' && wire.from.port === 'toolRequests')!; page.clickWire(inner.id); page.key('Delete'); page.back();
  page.update({ hintWire: hint }); expect(lit()).toEqual([]); expect(page.one('.react-flow__node[data-id="module-tools"]')!.textContent).toContain('双击进去'); expect(page.handle.current!.currentModule()).toBeNull();
  page.enter('tools'); expect(lit()).toEqual(['tool 输入 toolRequests', '输入块 工具请求']); page.wire('输入块 工具请求', 'tool 输入 toolRequests');
  page.back(); const outer = moduleWires({ graph: page.graph(), groups: page.groups() }).wires.find(wire => !wire.inside && wire.to.nodeId === 'module-tools' && wire.to.port === 'toolRequests')!; page.clickWire(outer.id); page.key('Delete'); expect(lit()).toEqual(['call 输出 toolRequests', '工具执行 输入 工具请求']);
  page.enter('tools'); expect(lit()).toEqual([]); expect(page.one('.canvas-module-back')!.dataset.spot).toBeTruthy();
});
it('要接的卡拿在了外面，没有口可走：圈住它，下面挂“收进‘上下文组装’”，不催他进模块；收进去再进去接，自始至终没有“没有口可走”', () => {
  const page = show(gathered(demoGraph('compose-messages')), { level: 3, hintWire: { from: { kind: 'system.prompt', port: 'text' }, to: { kind: 'messages.build', port: 'system' } } }), compose = kindOf(page.graph(), 'messages.build'), system = kindOf(page.graph(), 'system.prompt');
  page.enter('context'); fireEvent.click(page.one(`.canvas-node[data-node-id="${compose}"] .canvas-node-delete`)!); page.back(); fireEvent.click(page.one('[data-add="messages.build"]')!);
  const mine = page.graph().nodes.at(-1)!.id, button = () => page.node(mine)?.querySelector<HTMLElement>('.canvas-join'); expect(page.node(mine)!.className).toContain('spotlight'); expect(button()!.textContent).toBe('收进“上下文组装”'); expect(button()!.dataset.asked).toBe('true'); expect(page.node('module-context')!.className).not.toContain('spotlight');
  // 人在里面：叫他出来，说的是接下来在外面，不说这根线在外面接。
  page.enter('context'); expect(page.one('.canvas-module-bar')!.textContent).toContain('接下来在外面，先回到上一层'); page.back();
  fireEvent.click(button()!); expect(page.groups().find(group => group.module === 'context')!.nodeIds).toContain(mine); expect(page.notice()).toContain('已收进“上下文组装”');
  // 收东西的摆在里面最右边，线从左往右接。
  const { positions } = page.doc().editorState; for (const id of page.groups().find(group => group.module === 'context')!.nodeIds.filter(id => id !== mine)) expect(positions[mine]!.x).toBeGreaterThan(positions[id]!.x);
  expect(page.node('module-context')!.textContent).toContain('双击进去'); page.enter('context');
  page.wire(`${system} 输出 text`, `${mine} 输入 system`); expect(page.graph().edges.at(-1)).toMatchObject({ from: { nodeId: system }, to: { nodeId: mine, port: 'system' } }); page.back(); expect(page.ports('module-context')).toEqual(['消息列表']);
});
it('该放外面的拿在了模块里：不叫他进进出出，圈住它，挂“拿到外面”；拿出来不压着别的卡，模块卡不动，能撤销', () => {
  const page = show(gathered(demoGraph('compose-messages')), { level: 3, hintWire: { from: { kind: 'tools.define', port: 'tools' }, to: { kind: 'llm.call', port: 'tools' } } }), at = () => page.node('module-context')!.style.transform, was = at();
  page.enter('context'); fireEvent.click(page.one('[data-add="tools.define"]')!); const mine = page.graph().nodes.at(-1)!.id, button = () => page.node(mine)!.querySelector<HTMLElement>('.canvas-join'); expect(page.one('.canvas-module-back')!.dataset.spot).toBe('false'); expect(button()!.textContent).toBe('拿到外面');
  page.back(); expect(page.node('module-context')!.textContent).toContain('双击进去'); page.enter('context'); fireEvent.click(button()!); expect(page.node(mine)).toBeNull(); expect(page.notice()).toBe('“工具定义”已经拿到外面了。可以撤销。'); page.back(); expect(page.node(mine)).toBeTruthy(); expect(at()).toBe(was);
  expect(page.one('.canvas-port[data-hinted=true]')).toBeTruthy(); page.wire(`${mine} 输出 tools`, 'call 输入 tools'); expect(page.ports('module-context')).toEqual(['消息列表']);
  page.press('撤销'); page.press('撤销'); expect(page.groups().find(group => group.module === 'context')!.nodeIds).toContain(mine);
});
it('替他接跨着两层的线：没有口可走的，先把放错一层的那张挪过去，一步撤销', () => {
  const page = show(gathered(demoGraph('compose-messages')), { level: 3 }), compose = kindOf(page.graph(), 'messages.build'), system = kindOf(page.graph(), 'system.prompt'), context = () => page.groups().find(group => group.module === 'context')!.nodeIds;
  page.enter('context'); fireEvent.click(page.one(`.canvas-node[data-node-id="${compose}"] .canvas-node-delete`)!); fireEvent.click(page.one('[data-add="tools.define"]')!); const form = page.graph().nodes.at(-1)!.id; page.back(); fireEvent.click(page.one('[data-add="messages.build"]')!); const mine = page.graph().nodes.at(-1)!.id, connect = (from: string, port: string, to: string, into: string) => act(() => page.handle.current!.connect({ nodeId: from, port }, { nodeId: to, port: into }));
  connect(system, 'text', mine, 'system'); expect(context()).toContain(mine); expect(page.ports('module-context')).toEqual(['消息列表']); connect(form, 'tools', 'call', 'tools'); expect(context()).not.toContain(form); expect(page.ports('module-context')).toEqual(['消息列表']);
  page.press('撤销'); expect(context()).toContain(form); expect(page.graph().edges.some(edge => edge.from.nodeId === form)).toBe(false); page.press('撤销'); expect(context()).not.toContain(mine);
});
it('引导圈一张卡：它在模块里，外面就圈模块卡；人在别处，圈“回到上一层”；直接圈模块卡也行；“收成模块”按钮旁边能写一句', () => {
  const page = show(gathered(four())); page.update({ spotlight: { nodeId: 'got', label: '点开看这张' } }); expect(page.one('.react-flow__node[data-id="module-tools"]')!.textContent).toContain('要看的组件在这个模块里，先双击进去');
  page.enter('tools'); expect(page.node('got')!.textContent).toContain('点开看这张'); page.back(); page.enter('context'); expect(page.one('.canvas-module-bar')!.textContent).toContain('接下来在外面，先回到上一层'); page.back();
  page.update({ spotlight: { nodeId: 'module-context', label: '双击它进去' } }); expect(page.node('module-context')!.textContent).toContain('双击它进去');
  page.update({ spotlight: undefined, moduleHint: { label: '选好了，点这里' } } as unknown as Partial<TeachingCanvasProps>); expect(page.view.container.textContent).toContain('选好了，点这里');
});
it('第二关：引导叫他收的那一步，“收成模块”一直摆着，一样没选是灰的，没选齐点了说差哪几样；别的时候没有。选齐了才挂牌子', () => {
  const start = documentOf(demoGraph('compose-messages')), page = show(start, { level: 2 }), button = () => page.one('.canvas-module-collect') as HTMLButtonElement | null, tag = () => button()!.querySelector('.canvas-spot-tag'); expect(button()).toBeNull();
  page.update({ moduleHint: { label: '' } }); expect(button()!.disabled).toBe(true); expect(tag()).toBeNull();
  const [system, history, current, compose] = ['system.prompt', 'input.history', 'input.current', 'messages.build'].map(kind => kindOf(start.graph, kind)) as [string, string, string, string];
  page.pick(system, history); expect(button()!.disabled).toBe(false); fireEvent.click(button()!); expect(page.groups()).toEqual([]); expect(page.notice()).toContain('还差“消息组装”“本轮用户消息”');
  page.pick(system, history, current, compose); page.update({ moduleHint: { label: '点这里' } }); expect(tag()!.textContent).toBe('点这里'); fireEvent.click(button()!); expect(page.groups()).toHaveLength(1);
  page.update({ moduleHint: null }); expect(button()).toBeNull();
});
it('整个模块多选上了：叫他放掉的那句话写在模块卡上，按住 Shift 再点一下就放掉', () => {
  const start = gathered(nine()), page = show({ ...start, editorState: { ...start.editorState, groups: start.editorState.groups!.filter(group => group.module !== 'answer') } }, { level: 5 }), save = page.graph().nodes.find(node => node.kind === 'session.nextTask')!.id, inside = page.groups().find(group => group.module === 'tools')!.nodeIds;
  page.pick('module-tools', save); page.update({ spotlight: inside.map(nodeId => ({ nodeId, label: '它也选上了，按住 Shift 再点它一下', pick: true })) }); expect(page.node('module-tools')!.querySelector('.canvas-spot-tag')!.textContent).toBe('它也选上了，按住 Shift 再点它一下');
  fireEvent.keyDown(document, { key: 'Shift', code: 'ShiftLeft', shiftKey: true }); fireEvent.click(page.node('module-tools')!, { shiftKey: true }); fireEvent.keyUp(document, { key: 'Shift', code: 'ShiftLeft' }); expect(page.doc().editorState.selectedNodeIds).toEqual([save]);
});
it('收完模块、删完卡或线，键盘焦点掉到了页面上：Ctrl+Z 照样撤销，Ctrl+Y 重做，黑条不再写“已收成”；在输入框里打字、开着弹窗、画布藏在底下时不抢', () => {
  const page = show(documentOf(four())), before = page.graph(), toast = () => page.one('.canvas-toast')?.textContent, ctrl = (key: string, target: Element = document.body) => fireEvent.keyDown(target, { key, ctrlKey: true });
  page.pick('tool', 'got'); page.press('收成模块'); expect(page.groups()).toHaveLength(1); expect(toast()).toContain('已收成“工具执行”');
  const outer = document.createElement('div'); outer.innerHTML = '<input><textarea></textarea><button>旁边的按钮</button>'; document.body.append(outer);
  for (const field of outer.querySelectorAll('input, textarea')) { expect(ctrl('z', field)).toBe(true); expect(page.groups()).toHaveLength(1); }
  const dialog = document.createElement('dialog'); dialog.setAttribute('open', ''); document.body.append(dialog); ctrl('z'); expect(page.groups()).toHaveLength(1); dialog.remove();
  page.view.container.hidden = true; ctrl('z'); expect(page.groups()).toHaveLength(1); page.view.container.hidden = false;
  expect(ctrl('z')).toBe(false); expect(page.groups()).toEqual([]); expect(toast()).toBe('已撤销。'); ctrl('y'); expect(page.groups()).toHaveLength(1); expect(toast()).toBe('已重做。'); ctrl('z', outer.querySelector('button')!); expect(page.groups()).toEqual([]);
  fireEvent.click(page.node('output')!); fireEvent.click(page.one('[data-action="delete-selection"]')!); expect(page.graph().nodes).toHaveLength(before.nodes.length - 1); ctrl('z'); expect(page.graph()).toEqual(before);
  // 没有可撤的了，这几个键留给浏览器。
  expect(ctrl('z')).toBe(true); outer.remove();
});
it('进到没有输入的模块，不说“左边是输入”；这次运行走过的模块，写“已执行”', () => {
  const page = show(gathered(four())), foot = (module: string) => page.one(`.canvas-module-card[data-module="${module}"] .canvas-folder-foot`)!.textContent; page.enter('context'); expect(page.notice()).toBe('进到“上下文组装”里面了。它没有输入，右边是输出。'); page.back();
  const ran = (nodes: Record<string, unknown>) => page.update({ runtime: { nodes, steps: [], dataEdges: [], controlEdges: [], edgeSteps: {}, status: 'completed', source: 'live', roundCount: 0 } } as unknown as Partial<TeachingCanvasProps>);
  ran({ [kindOf(page.graph(), 'messages.build')]: { state: 'completed', activations: [] } }); expect(foot('context')).toBe('已执行 · 双击进去看'); expect(foot('tools')).toBe('双击进去看');
});
it('教学打开、只能看的时候：照样能进去看，不能收、删、接', () => {
  const page = show(gathered(nine()), { level: 5, session: { ...session, viewOnly: true }, semanticLocked: true }), before = page.graph(); expect(page.one('.canvas-module-collect')).toBeNull(); page.enter('tools'); expect(page.one('.canvas-module-path')!.textContent).toBe('第五关›工具执行'); page.back(); fireEvent.click(page.node('module-tools')!); page.key('Delete'); expect(page.graph()).toEqual(before);
  cleanup(); const taught = show(gathered(four()), { interactionSuspended: true }); act(() => { expect(taught.handle.current!.collectModule(['tool', 'got']).ok).toBe(false); }); expect(taught.groups()).toHaveLength(2);
});
