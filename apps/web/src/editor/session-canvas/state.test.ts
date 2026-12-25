// 打开时的样子、带来的有哪些、写回时的边界、亮灯。
import { expect, it } from 'vitest';
import type { DraftSolution, RunEvent, SolutionSpec } from '@agent-learning/contracts';
import { contextReference, isContextCard } from '../../../../../packages/levels/src';
import { fixtureCanvas } from '../../../../../tests/fixtures/canvas';
import { solvedBuildLoop } from '../../../../../tests/fixtures/level04/solved';
import { newSessionCard } from '../../../../../packages/levels/src/session-roles';
import { applySessionEditorCommand, wiringCommand } from '../session/adapter';
import { foldSession, unfoldSession, wireId } from './fold';
import { sessionRuntime } from './run-lights';
import { projectNodes } from '../sharedcanvas/geometry';
import { SESSION_ZOOM } from '../sharedcanvas/layout';
import { moduleScene } from '../sharedcanvas/module-display';
import { broughtCards, canvasScope, openSessionCanvas, settle } from './state';
import { definitions, levelFourCanvas, openRound, wiredTo } from './harness/fixture';

const flow = (solution: DraftSolution) => solution.agents[0]!.flow, ends = (graph: { edges: { kind: 'data' | 'control'; from: { nodeId: string; port: string }; to: { nodeId: string; port: string } }[] }) => graph.edges.map(edge => wireId(edge.kind, edge.from, edge.to)).sort();
const scopeOf = ({ solution, session }: ReturnType<typeof openRound>) => canvasScope(solution, definitions, session.limits, session.brought, session.opened);

it('第四关的画布编译成方案，再折回来，还是那张画布：组件、编号、每根线都一样', () => {
  const canvas = fixtureCanvas('build-loop'), folded = foldSession(solvedBuildLoop());
  expect(folded.nodes.map(node => [node.id, node.kind]).sort()).toEqual(canvas.nodes.map(node => [node.id, node.kind]).sort()); expect(ends(folded)).toEqual(ends(canvas));
});
it('第一次打开搬第四关的位置、名字、收着的模块；新来的几张找空地方；存过就照存的', () => {
  const before = levelFourCanvas(), { solution, editorState } = openRound(5), graph = foldSession(solution);
  for (const node of before.graph.nodes) expect(editorState.positions[node.id]).toEqual(before.editorState.positions[node.id]);
  expect(graph.nodes.every(node => editorState.positions[node.id])).toBe(true); expect(new Set(graph.nodes.map(node => JSON.stringify(editorState.positions[node.id]))).size).toBe(graph.nodes.length);
  expect([editorState.displayNames, editorState.groups, editorState.viewport]).toEqual([before.editorState.displayNames, before.editorState.groups, { x: 0, y: 0, zoom: 1 }]);
  const saved = { ...editorState, positions: { ...editorState.positions, call: { x: 1, y: 2 } }, groups: [] }; expect(openSessionCanvas(solution, { fieldValues: { sessionCanvas: JSON.parse(JSON.stringify(saved)) } })).toEqual(saved);
  // 旧浏览器里存着看不懂的东西，也打得开。
  expect(Object.keys(openSessionCanvas(solution, { fieldValues: { sessionCanvas: { broken: true }, canvasV2: 3 } }).positions)).toHaveLength(graph.nodes.length);
});
it('带来的照第四关那张画布认；没有那张画布，自己拿的几张也分得出来', () => {
  const { solution, session } = openRound(5), taken = foldSession(solution).nodes.map(node => node.id).filter(id => !session.brought.includes(id)).sort();
  expect(taken).toEqual(['round-append-answer', 'round-append-tool', 'session-load', 'session-next', 'session-read-answer', 'session-read-tool', 'session-save-answer', 'session-save-tool']);
  expect(broughtCards(solution, { fieldValues: {} }, session.limits).sort()).toEqual([...session.brought].sort());
});
it('加一张、删一张都写成命令，过得了核对；编号、种类、张数、设置、带来的，越界的都挡住', () => {
  const opened = openRound(2, wiredTo(1)), scope = scopeOf(opened), { solution } = opened, card = (id: string, kind = 'session.save') => newSessionCard(flow(solution), kind, id), add = (node: ReturnType<typeof card>) => ({ type: 'session.edit' as const, base: solution, operations: [{ type: 'add' as const, node }] });
  const graph = foldSession(solution), next = unfoldSession(solution, { ...graph, nodes: [...graph.nodes, { id: 'mine', kind: 'session.save', version: '2.0.0', config: {} }], edges: [...graph.edges, { id: 'one', kind: 'data', from: { nodeId: 'call', port: 'response' }, to: { nodeId: 'mine', port: 'response' } }, { id: 'two', kind: 'control', from: { nodeId: 'mine', port: 'next' }, to: { nodeId: 'history', port: 'repeat' } }] });
  const command = wiringCommand(solution, next, scope); expect(command.operations.map(operation => operation.type)).toEqual(['add', 'input', 'exit']); const applied = applySessionEditorCommand(solution, scope, command); expect(ends(foldSession(applied))).toEqual(ends(foldSession(next)));
  const back = wiringCommand(applied, solution, canvasScope(applied, definitions, opened.session.limits, opened.session.brought, [])); expect(back.operations).toEqual([{ type: 'remove', nodeId: 'mine' }]);
  expect(() => applySessionEditorCommand(solution, scope, add(card('mine', 'session.load')))).toThrow('不能加“载入会话”'); expect(() => applySessionEditorCommand(solution, scope, add({ ...card('mine'), kind: 'llm.call' }))).toThrow('不能加“LLM Call”');
  for (const id of ['a/b', 'a:b', 'call']) expect(() => applySessionEditorCommand(solution, scope, add(card(id)))).toThrow('编号不能用');
  expect(() => applySessionEditorCommand(solution, scope, add({ ...card('mine', 'round.append'), config: { key: 'other', operation: 'append' } }))).toThrow('别的设置');
  expect(() => applySessionEditorCommand(solution, scope, { ...command, operations: ['a', 'b', 'c', 'd', 'e'].map(id => ({ type: 'add', node: card(id) })) })).toThrow('最多放 4 张');
  expect(() => applySessionEditorCommand(solution, scope, { ...command, operations: [{ type: 'remove', nodeId: 'call' }] })).toThrow('不用删'); expect(() => applySessionEditorCommand(solution, scope, { ...command, operations: [{ type: 'remove', nodeId: 'history/empty' }] })).toThrow('不用删');
  // 没说能加能删的（现在的接线页），还是一样都不能动。
  const { cards: _cards, ...plain } = scope; expect(() => wiringCommand(solution, next, plain)).toThrow('不能增删组件'); expect(() => applySessionEditorCommand(solution, plain, add(card('mine')))).toThrow('不能加');
});
it('带来的收数据的口写不回去，只有任务 3 起的“历史消息”行；执行线都行；清空那一块动不了', () => {
  const second = openRound(2), swap = (opened: ReturnType<typeof openRound>, to: string, port: string, from: string, out: string) => { const graph = foldSession(opened.solution); return unfoldSession(opened.solution, { ...graph, edges: [...graph.edges.filter(edge => !(edge.to.nodeId === to && edge.to.port === port)), { id: 'x', kind: 'data', from: { nodeId: from, port: out }, to: { nodeId: to, port } }] }); };
  const compose = foldSession(second.solution).nodes.find(node => node.kind === 'messages.build')!.id, history = foldSession(second.solution).nodes.find(node => node.kind === 'input.history')!.id;
  expect(() => wiringCommand(second.solution, swap(second, 'history', 'initial', history, 'messages'), scopeOf(second))).toThrow();
  const third = openRound(3); expect(wiringCommand(third.solution, swap(third, compose, 'history', history, 'messages'), scopeOf(third)).operations).toHaveLength(1);
  const graph = foldSession(second.solution), cut = unfoldSession(second.solution, { ...graph, edges: graph.edges.filter(edge => edge.kind === 'data') }); expect(applySessionEditorCommand(second.solution, scopeOf(second), wiringCommand(second.solution, cut, scopeOf(second)))).toEqual(cut);
  const drained = structuredClone(second.solution); flow(drained).edges = flow(drained).edges.filter(edge => edge.from !== 'history/empty'); expect(() => wiringCommand(second.solution, drained, scopeOf(second))).toThrow();
});

const run = { schemaVersion: '1.0.0' as const, runId: 'run', timestamp: '2026-12-23T00:00:00.000Z' }, facts = { scope: { workspaceId: 'w', documentId: 'd', sessionId: 's', methodId: 'm' }, runId: 'run' };
/** 照方案的执行线走一串：每一块开始、做完，从哪个出口出去。 */
const walk = (path: readonly (readonly [string, string, Record<string, unknown>?])[]) => path.flatMap(([nodeId, exit, outputs = {}], index) => [
  { ...run, eventId: `s${index}`, seq: index * 2 + 1, type: 'node.started', nodeId, activationId: `a${index}`, payload: { kind: 'k', regionIterations: {} } }, { ...run, eventId: `c${index}`, seq: index * 2 + 2, type: 'node.completed', nodeId, activationId: `a${index}`, payload: { outputs, exit } }]) as unknown as RunEvent[];
it('亮灯：循环历史那几块都算在一张卡上，走过的执行线变绿，没走的不绿；“现在有几条”收走就回 0', () => {
  const solution = wiredTo(2), said = foldSession(solution).edges.find(edge => edge.from.nodeId === 'call' && edge.to.port === 'content')!.to.nodeId, entries = flow(solution).nodes.map(node => ({ nodeId: node.id, userNodeId: node.id }));
  const path = [['history/init', 'next'], ['history/empty', 'next'], ['history', 'next'], ['call', 'next'], [said, 'next', { count: 1 }], ['predicate', 'false'], ['session-save-answer', 'next']] as const;
  const live = sessionRuntime(solution, entries, { ...facts, status: 'running', events: walk(path.slice(0, 5)) }); expect(live.roundCount).toBe(1); expect(live.nodes.history?.state).toBe('completed'); expect(Object.keys(live.nodes).some(id => id.includes('/'))).toBe(false);
  const done = sessionRuntime(solution, entries, { ...facts, status: 'completed', events: walk(path) }), lit = foldSession(solution).edges.filter(edge => done.controlEdges.includes(edge.id)).map(edge => `${edge.from.nodeId}.${edge.from.port}`).sort();
  expect(lit).toEqual(['call.next', 'history.next', 'predicate.false', `${said}.next`, 'session-save-answer.next'].sort()); expect(done.dataEdges).toEqual([]);
});
it('第六关从第五关的画布开头：位置、名字、模块照搬，那二十几张都算带来的；自己拿的四张不算，删得掉', () => {
  const five = openRound(5), saved = { sessionCanvas: JSON.parse(JSON.stringify(five.editorState)) }, solution = contextReference(five.solution as SolutionSpec, 4), opened = openSessionCanvas(solution, { fieldValues: saved });
  for (const node of foldSession(five.solution).nodes) expect(opened.positions[node.id], node.id).toEqual(five.editorState.positions[node.id]);
  expect([opened.displayNames, opened.groups]).toEqual([five.editorState.displayNames, five.editorState.groups]);
  const brought = broughtCards(solution, { fieldValues: saved }, five.session.limits, isContextCard), own = foldSession(solution).nodes.map(node => node.id).filter(id => !brought.includes(id)).sort();
  expect(own).toEqual(['compact-call', 'compact-split', 'compact-update', 'context-check']); expect([...brought].sort()).toEqual(foldSession(five.solution).nodes.map(node => node.id).sort());
});
it('收成模块以后新来的卡：算在模块里的，挨着里面那几张，外面那张模块卡不动；外面的，把模块当一张卡片躲开', () => {
  const { solution, editorState } = openRound(5), graph = foldSession(solution), kind = (kind: string) => graph.nodes.filter(node => node.kind === kind).map(node => node.id);
  const inside = ['tool', 'round-append-tool', 'session-save-tool', 'session-read-tool', graph.edges.find(edge => edge.from.nodeId === 'tool' && edge.to.port === 'content')!.to.nodeId];
  const group = { id: 'module-tools', name: '工具执行', nodeIds: inside, collapsed: true, module: 'tools' as const, segments: [] }, groups = [...editorState.groups!, group];
  const without = (...ids: string[]) => ({ ...editorState, groups, positions: Object.fromEntries(Object.entries(editorState.positions).filter(([id]) => !ids.includes(id))) });
  const corner = (ids: readonly string[], positions: typeof editorState.positions) => [Math.min(...ids.map(id => positions[id]!.x)), Math.min(...ids.map(id => positions[id]!.y))], shapes = projectNodes(graph, editorState.displayNames);
  // 里面少一张：补上以后，别的卡一步没动，模块那张卡片的左上角也没动，里面谁也不压着谁。
  const old = inside.filter(id => id !== 'session-read-tool'), filled = settle(graph, without('session-read-tool'));
  expect(corner(inside, filled)).toEqual(corner(old, editorState.positions)); for (const node of graph.nodes) if (!inside.includes(node.id)) expect(filled[node.id], node.id).toEqual(editorState.positions[node.id]);
  const boxes = inside.map(id => ({ id, ...filled[id]!, ...shapes.get(id)! })); for (const [i, a] of boxes.entries()) for (const b of boxes.slice(i + 1)) expect(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y, `${a.id} 压着 ${b.id}`).toBe(true);
  // 外面少一张：补在外面，不压着模块卡，也不压着别的卡。
  const next = kind('session.nextTask')[0]!, laid = settle(graph, without(next)), outside = moduleScene(graph, { positions: laid, groups: [group] }, shapes, { inside: null, level: 5, round: Infinity, zoom: SESSION_ZOOM });
  const box = (id: string) => ({ ...outside.positions[id]!, ...outside.projection.get(id)! }), own = box(next); expect(outside.graph.nodes.map(node => node.id)).toContain('module-tools');
  for (const { id } of outside.graph.nodes) if (id !== next) { const b = box(id); expect(own.x + own.width <= b.x || b.x + b.width <= own.x || own.y + own.height <= b.y || b.y + b.height <= own.y, `${next} 压着 ${id}`).toBe(true); }
});
