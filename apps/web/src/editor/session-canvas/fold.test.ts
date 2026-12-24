// 方案和图来回换：第五到十一关全部 31 轮，“刚开始”和“接好了”各换一次，换回来一个字不差；改了什么，就只有那几处变。
import { expect, it } from 'vitest';
import { CanvasEditorStateSchema, CanvasGraphSchema } from '@agent-learning/contracts';
import type { CanvasGraph, SolutionSpec } from '@agent-learning/contracts';
import { solvedBuildLoop, solvedSkeleton } from '../../../../../tests/fixtures/level04/solved';
import { connectCanvasEdge } from '../../../../../packages/capabilities/src';
import { contextReference, lastRound, sessionRoundReference, SESSION_LEVELS } from '../../../../../packages/levels/src';
import { addIndependentNode } from '../sharedcanvas/state';
import { cardOf, foldSession, rekeyWires, unfoldGroups, unfoldSession, wireId } from './fold';

const reference = (round: 1 | 2 | 3 | 4 | 5) => sessionRoundReference(solvedBuildLoop(), round), flow = (solution: { agents: SolutionSpec['agents'] }) => solution.agents[0]!.flow;
const edges = (solution: { agents: SolutionSpec['agents'] }) => flow(solution).edges.map(edge => `${edge.from}.${edge.exit}>${edge.to}`).sort();
const wire = (kind: 'data' | 'control', from: string, out: string, to: string, into: string): CanvasGraph['edges'][number] => ({ id: `edge-${from}-${out}`, kind, from: { nodeId: from, port: out }, to: { nodeId: to, port: into } });
const card = (graph: CanvasGraph, id: string, kind: string): CanvasGraph => ({ ...graph, nodes: [...graph.nodes, { id, kind, version: '2.0.0', config: {} }] });

it('31 轮，“刚开始”和“接好了”各换一次：62 次换回来都一字不差，图也都合规矩', () => {
  let solution = solvedBuildLoop(), rounds = 0; const checked: string[] = [];
  for (const definition of SESSION_LEVELS) {
    solution = definition.inherits.start(solution);
    for (let round = 1; round <= lastRound(definition); round++) {
      rounds++;
      for (const [name, value] of [['刚开始', definition.advance(solution, round)], ['接好了', definition.reference(solution, round)]] as const) {
        const graph = foldSession(value), at = `${definition.level.id} 第 ${round} 轮 ${name}`; checked.push(at);
        expect(JSON.stringify(unfoldSession(value, graph)), at).toBe(JSON.stringify(value));
        expect(CanvasGraphSchema.safeParse(graph).success, at).toBe(true); expect(new Set(graph.edges.map(edge => edge.id)).size, at).toBe(graph.edges.length);
        // 循环历史那几块都收进一张卡，没有一块单画出来。
        expect(graph.nodes.filter(node => ['state.write', 'history.read', 'finish'].includes(node.kind)), at).toEqual([]); expect(graph.nodes.filter(node => node.kind === 'history.loop'), at).toHaveLength(1);
      }
      solution = definition.reference(solution, round);
    }
  }
  expect([rounds, checked.length]).toEqual([31, 62]);
});
it('循环历史合成一张，口和第四关一样；一个入口画着好几根', () => {
  const graph = foldSession(reference(4)), into = (port: string) => graph.edges.filter(edge => edge.to.nodeId === 'history' && edge.to.port === port).map(edge => edge.from.nodeId).sort();
  expect(into('initial')).toEqual(['compose']); expect(into('update')).toEqual(['round']); expect(into('repeat')).toEqual(['round-append-answer', 'round-append-tool', 'session-read-tool']); expect(into('enter')).toEqual([]);
  expect(graph.edges.filter(edge => edge.from.nodeId === 'history').map(edge => edge.from.port).sort()).toEqual(['messages', 'next']);
  const card = cardOf(reference(4)); expect(['history/init', 'history/update', 'history/empty', 'history', 'call'].map(card)).toEqual(['history', 'history', 'round', 'history', 'call']);
});
it('改一根线，方案里只有那一处变；拔掉的就没有了；清空那一块怎么改都还在', () => {
  const solution = reference(2), graph = foldSession(solution), moved = connectCanvasEdge(graph, wire('control', 'session-save-answer', 'next', 'history', 'repeat'), undefined, { fanIn: true }), next = unfoldSession(solution, moved);
  expect(edges(next).filter(edge => !edges(solution).includes(edge))).toEqual(['session-save-answer.next>history/update']); expect(edges(solution).filter(edge => !edges(next).includes(edge))).toEqual(['session-save-answer.next>output']);
  const byId = (value: { agents: SolutionSpec['agents'] }) => [...flow(value).nodes].sort((a, b) => a.id < b.id ? -1 : 1); expect(byId(next)).toEqual(byId(solution)); expect(next.bindings).toEqual(solution.bindings);
  const cut = unfoldSession(solution, { ...graph, edges: graph.edges.filter(edge => edge.id !== wireId('data', { nodeId: 'call', port: 'response' }, { nodeId: 'session-save-tool', port: 'response' })) });
  expect(flow(cut).nodes.find(node => node.id === 'session-save-tool')!.inputs).toEqual({ results: { kind: 'output', nodeId: 'tool', port: 'results' } });
  const bare = unfoldSession(solution, { ...graph, edges: [] }); expect(edges(bare)).toEqual(['history/empty.next>history', 'history/init.next>history/empty', 'history/update.next>history/empty']); expect(flow(bare).nodes.find(node => node.id === 'history/empty')!.inputs).toEqual({ value: { kind: 'constant', value: [] } });
});
it('拿一张、删一张，都写得回去；“更新本轮上下文”加进哪一份状态，照画布上那张抄', () => {
  const solution = reference(1), added = card(card(foldSession(solution), 'session-save-1a2b3c4d', 'session.save'), 'round-append-5e6f7a8b', 'round.append'), next = unfoldSession(solution, added);
  expect(flow(next).nodes.filter(node => !flow(solution).nodes.some(item => item.id === node.id)).sort((a, b) => a.id < b.id ? 1 : -1)).toEqual([{ id: 'session-save-1a2b3c4d', kind: 'session.save', version: '1.0.0', config: {}, inputs: {} }, { id: 'round-append-5e6f7a8b', kind: 'round.append', version: '2.0.0', config: { key: flow(solution).nodes.find(node => node.id === 'round')!.config.key, operation: 'append' }, inputs: {} }]);
  expect(foldSession(next).nodes.map(node => node.id).sort()).toEqual(added.nodes.map(node => node.id).sort());
  // 删掉载入会话：它给出去的那根线也没了。
  const loaded = reference(3), graph = foldSession(loaded), without = unfoldSession(loaded, { ...graph, nodes: graph.nodes.filter(node => node.id !== 'session-load'), edges: graph.edges.filter(edge => edge.from.nodeId !== 'session-load') });
  expect(flow(without).nodes.some(node => node.id === 'session-load')).toBe(false); expect(flow(without).nodes.find(node => node.id === 'compose')!.inputs.history).toBeUndefined();
  expect(() => unfoldSession(solution, card(foldSession(solution), 'extra', 'tools.execute'))).toThrow('组件箱里没有');
});
it('删了再撤销、拔了再接回去，方案一字不差：做好的作品不会因此作废', () => {
  let solution = unfoldSession(reference(4), card(foldSession(reference(4)), 'session-save-spare', 'session.save'));
  const graph = foldSession(solution), wires = (id: string) => graph.edges.filter(edge => edge.from.nodeId !== id && edge.to.nodeId !== id), gone = unfoldSession(solution, { ...graph, nodes: graph.nodes.filter(node => node.id !== 'session-save-tool'), edges: wires('session-save-tool') });
  expect(flow(gone).nodes).toHaveLength(flow(solution).nodes.length - 1); expect(JSON.stringify(unfoldSession(gone, graph))).toBe(JSON.stringify(solution));
  solution = unfoldSession(solution, { ...graph, edges: graph.edges.filter(edge => edge.kind === 'data') }); expect(flow(unfoldSession(solution, graph)).edges).toEqual(flow(unfoldSession(gone, graph)).edges);
});
it('折不起来的形状（编号不是画布编出来的那一套、循环历史被改散了）照原样一块一块画，不报错，换回来也不变', () => {
  const old = solvedSkeleton(), graph = foldSession(old); expect(graph.nodes.map(node => node.id).sort()).toEqual(flow(old).nodes.map(node => node.id).sort()); expect(JSON.stringify(unfoldSession(old, graph))).toBe(JSON.stringify(old));
  const loose = reference(2); flow(loose).edges.find(edge => edge.from === 'history/init')!.to = 'call'; const drawn = foldSession(loose);
  expect(drawn.nodes.map(node => node.id)).toEqual(expect.arrayContaining(['history/init', 'history/update', 'history/empty'])); expect(JSON.stringify(unfoldSession(loose, drawn))).toBe(JSON.stringify(loose));
});
it('学习者新拉的线换了编号，拐点和选中跟着换；拔掉的那根不留', () => {
  const solution = reference(1), before = foldSession(solution), pulled = connectCanvasEdge(before, { ...wire('control', 'predicate', 'false', 'history', 'repeat'), id: 'edge-random' }, undefined, { fanIn: true }), after = foldSession(unfoldSession(solution, pulled));
  const old = wireId('control', { nodeId: 'predicate', port: 'false' }, { nodeId: 'output', port: 'enter' }), kept = wireId('control', { nodeId: 'got', port: 'next' }, { nodeId: 'history', port: 'repeat' }), now = wireId('control', { nodeId: 'predicate', port: 'false' }, { nodeId: 'history', port: 'repeat' });
  const editor = CanvasEditorStateSchema.parse({ version: '2.0.0', positions: { call: { x: 1, y: 2 } }, viewport: { x: 0, y: 0, zoom: 1 }, edgeCurves: { 'edge-random': [{ x: 5, y: 6 }], [old]: [{ x: 7, y: 8 }], [kept]: [{ x: 9, y: 9 }] }, selectedNodeIds: [], selectedEdgeIds: ['edge-random'], displayNames: {} });
  expect(rekeyWires(editor, pulled, after)).toEqual({ ...editor, edgeCurves: { [now]: [{ x: 5, y: 6 }], [kept]: [{ x: 9, y: 9 }] }, selectedEdgeIds: [now] });
});
it('从组件箱新拿一张 LLM Call：用的是主流程那张的模型和回复上限；自己换过模型的，删了再撤销还是换过的那个', () => {
  const five = reference(5), { config } = flow(five).nodes.find(node => node.id === 'call')!, graph = foldSession(five);
  // 画布拿出一张新的，会顺手给它配一个新的连接编号。方案里没有这个连接，照着存就跑不起来。
  const taken = addIndependentNode({ graph, editorState: CanvasEditorStateSchema.parse({ version: '2.0.0', positions: {}, viewport: { x: 0, y: 0, zoom: 1 }, edgeCurves: {}, selectedNodeIds: [], selectedEdgeIds: [], displayNames: {} }) }, { id: 'mine', kind: 'llm.call', version: '2.0.0', config: { bindingId: String(config.bindingId), maxOutputTokens: 1, tools: [], requiredCapabilities: [] } }, 'new', { 'llm.call': 3 }).graph;
  expect(taken.nodes.find(node => node.id === 'mine')!.config.bindingId).not.toBe(config.bindingId);
  const added = unfoldSession(five, taken) as SolutionSpec; expect(flow(added).nodes.find(node => node.id === 'mine')!.config).toMatchObject({ bindingId: config.bindingId, maxOutputTokens: config.maxOutputTokens, tools: [] }); expect(added.bindings).toEqual(five.bindings);
  const own = structuredClone(added); own.bindings.push({ ...structuredClone(own.bindings.find(binding => binding.bindingId === config.bindingId)!), bindingId: 'own-model' }); flow(own).nodes.find(node => node.id === 'mine')!.config.bindingId = 'own-model';
  const drawn = foldSession(own), gone = unfoldSession(own, { ...drawn, nodes: drawn.nodes.filter(node => node.id !== 'mine') }); expect(flow(unfoldSession(gone, drawn) as SolutionSpec).nodes.find(node => node.id === 'mine')!.config.bindingId).toBe('own-model');
});
it('带组去第六关的老接线页：组里的“循环历史”展开成那几块', () => {
  expect(unfoldGroups(reference(5), [{ id: 'g', name: '一圈', nodeIds: ['call', 'history'], collapsed: true }])).toEqual([{ id: 'g', name: '一圈', nodeIds: ['call', 'history/init', 'history/update', 'history/empty', 'history'], collapsed: true }]);
});
it('第六关改过的压缩要求和阈值，删了再撤销还是改过的；换上摘要、检查用量新拿一张也写得回去', () => {
  const solution = contextReference(reference(5), 4), node = flow(solution).nodes.find(item => item.kind === 'context.split')!; node.config = { ...node.config, instructions: '只留要求', keepRecentTokens: 800 };
  const graph = foldSession(solution), gone = unfoldSession(solution, { ...graph, nodes: graph.nodes.filter(item => item.id !== node.id), edges: graph.edges.filter(edge => edge.from.nodeId !== node.id && edge.to.nodeId !== node.id) }); expect(flow(gone as SolutionSpec).nodes.some(item => item.id === node.id)).toBe(false);
  expect(flow(unfoldSession(gone, graph) as SolutionSpec).nodes.find(item => item.id === node.id)!.config).toEqual(node.config);
  for (const kind of ['context.check', 'context.split', 'context.update', 'llm.call']) { const five = reference(5), added = unfoldSession(five, card(foldSession(five), 'mine', kind)); expect(flow(added as SolutionSpec).nodes.find(item => item.id === 'mine')?.kind).toBe(kind); expect(foldSession(added).nodes.filter(item => item.id === 'mine')).toHaveLength(1); }
});
