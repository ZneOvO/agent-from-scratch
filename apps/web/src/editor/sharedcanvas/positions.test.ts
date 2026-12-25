import { expect, it } from 'vitest';
import { demoGraph } from '../../demo/graphs';
import { cardOrigin, placed, shiftedRight } from './positions';

it('几张一起往右挪：别的不动；两头都挪了的线，放好的控制点跟着走，只挪了一头的留在原处', () => {
  const graph = demoGraph('call-tools'), positions = Object.fromEntries(graph.nodes.map((node, index) => [node.id, { x: index * 300, y: 50 }])), edgeCurves = { 'tool-output': [{ x: 640, y: 50 }], 'call-tool': [{ x: 300, y: -50 }] };
  for (const id of Object.keys(edgeCurves)) expect(graph.edges.map(edge => edge.id)).toContain(id);
  const next = shiftedRight(graph, { positions, edgeCurves }, ['tool', 'output'], 336);
  for (const { id } of graph.nodes) expect(next.positions[id], id).toEqual({ x: positions[id]!.x + (['tool', 'output'].includes(id) ? 336 : 0), y: 50 });
  expect(next.edgeCurves).toEqual({ 'tool-output': [{ x: 976, y: 50 }], 'call-tool': [{ x: 300, y: -50 }] });
});
it('没存位置的按先后排在第一行，模块卡放在里面几样的左上角', () => {
  const graph = demoGraph('connect-model'), at = placed(graph, { call: { x: 7, y: 90 } });
  expect(at).toEqual({ current: { x: 40, y: 40 }, call: { x: 7, y: 90 }, output: { x: 600, y: 40 } }); expect(cardOrigin(['call', 'output'], at)).toEqual({ x: 7, y: 40 }); expect(cardOrigin([], at)).toEqual({ x: 40, y: 40 });
});
