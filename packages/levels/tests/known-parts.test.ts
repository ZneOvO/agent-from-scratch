// 存着的旧方案现在还认不认得：每一关每一轮的参考方案都认得；少了组件、少了口的认不得。
import { expect, it } from 'vitest';
import type { NodeSpec, SolutionSpec } from '@agent-learning/contracts';
import { recognised } from '../src/known-parts';
import { SESSION_LEVELS } from '../src/session-levels';
import { solvedBuildLoop } from '../../../tests/fixtures/level04/solved';

/** 从第四关通关的方案起，一关一关接着做，每一轮做完的样子。 */
function everyRound() {
  const rounds: [string, SolutionSpec][] = []; let solution = solvedBuildLoop();
  for (const definition of SESSION_LEVELS) {
    solution = definition.inherits.start(solution); rounds.push([`${definition.level.id} 开头`, solution]);
    for (const { round } of definition.rounds) { solution = definition.reference(solution, round); rounds.push([`${definition.level.id} ${round}`, solution]); }
  }
  return rounds;
}
const change = (source: SolutionSpec, edit: (nodes: NodeSpec[], flow: SolutionSpec['agents'][number]['flow']) => void) => { const next = structuredClone(source), { flow } = next.agents[0]!; edit(flow.nodes, flow); return next; };

it('现在做得出来的方案都认得', () => { const rounds = everyRound(); expect(rounds.length).toBeGreaterThan(25); for (const [name, solution] of rounds) expect(recognised(solution), name).toBe(true); });
it('用着已经没有的组件、没有的版本、没有的口，都认不得；没接完的不算', () => {
  const six = everyRound().find(([name]) => name === 'context-management 5')![1], call = six.agents[0]!.flow.nodes.find(node => node.kind === 'llm.call')!.id;
  // 第六关以前的“读取上下文”；换过版本的；收东西的口、交东西的口、出口改没了的。
  expect(recognised(change(six, nodes => { nodes.push({ id: 'context-read', kind: 'context.read', version: '1.0.0', config: {}, inputs: {} }); }))).toBe(false);
  expect(recognised(change(six, nodes => { nodes.find(node => node.id === call)!.version = '0.1.0'; }))).toBe(false);
  expect(recognised(change(six, nodes => { nodes.find(node => node.kind === 'context.split')!.inputs.messages = { kind: 'output', nodeId: call, port: 'response' }; }))).toBe(false);
  expect(recognised(change(six, nodes => { nodes.find(node => node.kind === 'session.save')!.inputs.response = { kind: 'output', nodeId: call, port: 'gone' }; }))).toBe(false);
  expect(recognised(change(six, (_nodes, flow) => { flow.edges.push({ from: call, exit: 'gone', to: call }); }))).toBe(false);
  expect(recognised(change(six, (nodes, flow) => { flow.edges = []; for (const node of nodes) node.inputs = {}; }))).toBe(true);
});
