import { expect, it } from 'vitest';
import type { CanvasGraph } from '@agent-learning/contracts';
import { demoGraph } from '../../demo/graphs';
import { FLOW_GAP, ROOM, arrangeCanvas, roomOnLeft, rowSpot } from './layout';
import { projectNodes } from './geometry';
import { canvasBounds, routeCanvas } from './routing';
import type { NodeBounds } from './routing';

/** 排好以后从左到右每一列有哪些组件，从上到下。 */
function columns(graph: CanvasGraph, level: number, maxWidth?: number) {
  const projection = projectNodes(graph, {}, level === 4, 0.8, level), positions = arrangeCanvas(graph, {}, projection, maxWidth), boxes = canvasBounds(graph, positions, projection);
  for (const [i, a] of boxes.entries()) for (const b of boxes.slice(i + 1)) expect(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y, `${a.id} 压着 ${b.id}`).toBe(true);
  const routes = routeCanvas(graph, { positions, edgeCurves: {} }, projection);
  return { boxes, routes, ids: [...new Set(boxes.map(b => b.x))].sort((a, b) => a - b).map(x => boxes.filter(b => b.x === x).sort((a, b) => a.y - b.y).map(b => b.id)) };
}
const without = (graph: CanvasGraph, ...edges: string[]): CanvasGraph => ({ ...graph, edges: graph.edges.filter(edge => !edges.includes(edge.id)) });

it('整理布局顺着线从左往右排：四关搭好的方案都是给数据的在左、用数据的在右，只有接回循环历史的线往回走；两张“更新”叠在给它们东西的那张下面', () => {
  expect(columns(demoGraph('connect-model'), 1).ids).toEqual([['current'], ['call'], ['output']]);
  expect(columns(demoGraph('compose-messages'), 2).ids).toEqual([['system', 'past', 'current'], ['compose'], ['call'], ['output']]);
  expect(columns(demoGraph('call-tools'), 3).ids).toEqual([['system', 'past', 'current'], ['compose', 'definitions'], ['call'], ['tool'], ['output']]);
  for (const [graph, level] of [[demoGraph('connect-model'), 2], [demoGraph('compose-messages'), 3], [demoGraph('call-tools'), 4], [demoGraph('build-loop'), 4]] as const) {
    const { boxes, routes } = columns(graph, level), at = new Map(boxes.map(b => [b.id, b]));
    for (const edge of graph.edges) {
      expect(routes.edges.get(edge.id)!.degraded, edge.id).toBe(false);
      if (edge.kind === 'data' && !['update', 'content'].includes(edge.to.port)) expect(at.get(edge.to.nodeId)!.x, `${edge.id} 往右走`).toBeGreaterThan(at.get(edge.from.nodeId)!.x);
    }
  }
});
it('第四关：“更新本轮上下文”紧跟在给它东西的那张下面，“本轮新增上下文”在循环历史下面，都不另占一列', () => {
  const { ids } = columns(demoGraph('build-loop'), 4), below = (id: string) => ids.flatMap(column => column.includes(id) ? [column[column.indexOf(id) + 1]] : [])[0];
  expect(ids).toHaveLength(6); expect([below('call'), below('tool'), below('history')]).toEqual(['said', 'got', 'round']);
  // 刚放上来、线还没接：“更新”还不知道跟着谁，排在 Tool Use 和出口之间，不和别的卡叠在一起。
  const loose = without(demoGraph('build-loop'), 'response-append', 'results-append'), at = columns(loose, 4).ids.findIndex(column => column.includes('said')); expect(columns(loose, 4).ids[at]).toContain('got');
});
it('只有一张的列顶边对齐，第一关的三样排成一行', () => {
  const { boxes } = columns(demoGraph('connect-model'), 2);
  expect(new Set(boxes.map(b => b.y)).size).toBe(1);
  const [current, call] = boxes as [NodeBounds, NodeBounds]; expect(call.x - current.x - current.width).toBe(FLOW_GAP);
});
it('线还没接全也照接好以后的先后排：没接上的组件、断成两截的方案都不会跑到最左边', () => {
  const graph = demoGraph('compose-messages'), whole = [['system', 'past', 'current'], ['compose'], ['call'], ['output']], names = (ids: string[][]) => ids.map(column => [...column].sort());
  expect(names(columns(without(graph, 'compose-call'), 2).ids)).toEqual(names(whole));
  expect(names(columns({ ...graph, edges: [] }, 2).ids)).toEqual(names(whole));
  // 第二关删旧线以前：信还直通着 LLM Call。
  const old = { ...graph, edges: [...without(graph, 'compose-call').edges, { id: 'old', kind: 'data' as const, from: { nodeId: 'current', port: 'text' }, to: { nodeId: 'call', port: 'text' } }] };
  expect(names(columns(old, 2).ids)).toEqual(names(whole));
});
it('缩到最小也放不下：先收窄空隙，再把多出来的列叠到最后一列下面，最少留五列', () => {
  // 1576 是 1440 宽的窗口开着引导、缩到 50% 时画布露出来的宽度。
  const graph = demoGraph('build-loop'), wide = columns(graph, 4), narrow = columns(graph, 4, 1576);
  expect(columns(graph, 4, 1850).ids).toHaveLength(6); expect(columns(graph, 4, 600).ids).toEqual(narrow.ids);
  expect(wide.ids).toHaveLength(6); expect(narrow.ids).toHaveLength(5);
  expect(narrow.ids.at(-1)).toEqual(expect.arrayContaining(['got', 'output'])); expect(Math.max(...narrow.boxes.map(b => b.x + b.width)) - Math.min(...narrow.boxes.map(b => b.x))).toBeLessThanOrEqual(1576);
});
it('没有组件、线转成圈也排得出来', () => {
  const loop: CanvasGraph = { ...demoGraph('connect-model'), nodes: ['a', 'b', 'c'].map(id => ({ id, kind: 'llm.call', version: '2.0.0', config: {} })), edges: [['a', 'b'], ['b', 'c'], ['c', 'a']].map(([from, to]) => ({ id: `${from}${to}`, kind: 'data', from: { nodeId: from!, port: 'text' }, to: { nodeId: to!, port: 'text' } })) };
  expect(columns(loop, 2).ids).toEqual([['a'], ['b'], ['c']]); expect(arrangeCanvas({ ...loop, nodes: [], edges: [] }, {})).toEqual({});
});

const box = (id: string, x: number, y = 100): NodeBounds => ({ id, x, y, width: 264, height: 160 });
it('左边放不下，就把右边的一起往右挪同样远；放得下谁也不挪', () => {
  const size = { width: 264, height: 234 }, bounds = [box('current', 0), box('call', 336), box('output', 672), box('above', 336, -300), box('far', -400, 900)];
  const { point, moved, shift } = roomOnLeft(bounds, bounds[1]!, size);
  expect(point).toEqual({ x: 336, y: 100 }); expect(shift).toBe(336);
  // 左边的和左下角的不动；LLM Call 上面那张跟着走，免得排好的样子散了。
  expect(moved).toEqual({ call: { x: 672, y: 100 }, output: { x: 1008, y: 100 }, above: { x: 672, y: -300 } });
  // 左边有一截空地，只补差的那一段。
  expect(roomOnLeft([box('current', 0), box('call', 500)], box('call', 500), size)).toMatchObject({ point: { x: 336, y: 100 }, shift: 172 });
  expect(roomOnLeft([box('current', -400), box('call', 336)], box('call', 336), size)).toEqual({ point: { x: 0, y: 100 }, moved: {}, shift: 0 });
});
it('新拿的卡在看得见的地方找一排空位：后面还要拿的一起算进去，不碰别的卡；一排放不下就少算一张，一张都放不下就不给', () => {
  const seen = { x: 0, y: 0, width: 1200, height: 900 }, card = { width: 264, height: 240 }, taken = [{ x: 0, y: 260, width: 1200, height: 300 }], near = { x: 600, y: 500 };
  const spot = rowSpot(taken, [], [card, card, card], seen, near)!; expect(spot.y).toBe(560 + ROOM); expect(spot.x + 3 * card.width + 2 * FLOW_GAP).toBeLessThanOrEqual(1200);
  // 下面横着一根线，上面放得下，就放上面。
  expect(rowSpot(taken, [[{ x: 0, y: 700 }, { x: 1200, y: 700 }]], [card, card, card], { ...seen, y: -20 }, { x: 600, y: 300 })!.y).toBeLessThan(260 - card.height);
  // 右边只剩两张的地方。
  const narrow = [...taken, { x: 0, y: 560, width: 560, height: 340 }, { x: 0, y: 0, width: 1200, height: 260 }], two = rowSpot(narrow, [], [card, card, card], seen, near)!; expect(two.x).toBeGreaterThanOrEqual(560 + ROOM); expect(two.x + 2 * card.width + FLOW_GAP).toBeLessThanOrEqual(1200);
  expect(rowSpot([seen], [], [card], seen, near)).toBeUndefined();
});
