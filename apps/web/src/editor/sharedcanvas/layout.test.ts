import { expect, it } from 'vitest';
import type { CanvasGraph } from '@agent-learning/contracts';
import { demoGraph } from '../../demo/graphs';
import { FLOW_GAP, ROOM, arrangeCanvas, roomOnLeft, rowSpot } from './layout';
import { projectNodes } from './geometry';
import { gatherModules } from '../modules';
import { moduleScene } from './module-display';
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

it('整理布局顺着线从左往右排：四关搭好的方案都是给数据的在左、用数据的在右，只有接回循环历史的线往回走', () => {
  expect(columns(demoGraph('connect-model'), 1).ids).toEqual([['current'], ['call'], ['output']]);
  expect(columns(demoGraph('compose-messages'), 2).ids).toEqual([['system', 'past', 'current'], ['compose'], ['call'], ['output']]);
  expect(columns(demoGraph('call-tools'), 3).ids).toEqual([['system', 'past', 'current'], ['compose', 'definitions'], ['call'], ['tool'], ['output']]);
  for (const [graph, level] of [[demoGraph('connect-model'), 2], [demoGraph('compose-messages'), 3], [demoGraph('call-tools'), 4], [demoGraph('build-loop'), 4]] as const) {
    const { boxes, routes } = columns(graph, level), at = new Map(boxes.map(b => [b.id, b]));
    for (const edge of graph.edges) {
      expect(routes.edges.get(edge.id)!.degraded, edge.id).toBe(false);
      if (edge.to.port !== 'repeat') expect(at.get(edge.to.nodeId)!.x, `${edge.id} 往右走`).toBeGreaterThan(at.get(edge.from.nodeId)!.x);
    }
  }
});
it('“更新”只有执行线、还没接圆口时也跟着上游，顺序与先拿哪张卡无关', () => {
  const graph = without(demoGraph('build-loop'), 'response-append', 'results-append');
  const expected = [['system', 'past', 'current'], ['compose', 'round'], ['history', 'definitions'], ['call'], ['said'], ['predicate'], ['tool', 'output'], ['got']];
  expect(columns(graph, 4).ids).toEqual(expected);
  expect(columns({ ...graph, nodes: graph.nodes.toReversed(), edges: graph.edges.toReversed() }, 4).ids).toEqual(expected);
});
it('整理时顺着执行线读第四关：两份上下文交给循环，记完请求再判断，有请求走上路，回信走下路', () => {
  const { graph, projection } = loopBoard(0.8);
  const at = arrangeCanvas(graph, {}, projection), center = (id: string) => at[id]!.y + projection.get(id)!.height / 2;
  const chain = ['module-context', 'history', 'call', 'said', 'predicate', 'tool', 'got'];
  for (const [i, id] of chain.slice(1).entries()) {
    const before = chain[i]!;
    expect(at[id]!.x, before + ' → ' + id).toBeGreaterThan(at[before]!.x + projection.get(before)!.width);
  }
  expect(at.round!.x).toBe(at['module-context']!.x); expect(at.round!.y).toBeGreaterThan(at['module-context']!.y);
  expect(at.definitions!.x).toBe(at.history!.x); expect(at.definitions!.y).toBeGreaterThan(at.history!.y);
  expect(at.output!.x).toBe(at.tool!.x);
  expect(center('tool')).toBeLessThan(center('predicate')); expect(center('output')).toBeGreaterThan(center('predicate'));
  expect(Math.abs(center('tool') - center('got'))).toBeLessThan(50);
});
it('正在改执行线时，保留同一个模型的请求、判断和两条去路，不给学习者补线', () => {
  const { graph, projection } = loopBoard(0.5);
  for (const id of ['c6', 'c7', 'c8', 'yes', 'no', 'c9', 'repeat']) {
    const draft = without(graph, id), before = structuredClone(draft);
    for (const width of [2520, 1860, 1380]) {
      const positions = arrangeCanvas(draft, {}, projection, width);
      const route = routeCanvas(draft, { positions, edgeCurves: {} }, projection);
      expect(positions.predicate!.x, id).toBeGreaterThan(positions.said!.x);
      expect(positions.tool!.x, id).toBeGreaterThan(positions.predicate!.x);
      expect(positions.output!.x, id).toBe(positions.tool!.x);
      expect(positions.output!.y, id).toBeGreaterThan(positions.tool!.y);
      expect([...route.edges.values()].some(edge => edge.degraded), id).toBe(false);
      expect(positions, '同一份接线在不同窗口保持相同的列').toEqual(arrangeCanvas(draft, {}, projection));
    }
    expect(draft).toEqual(before);
  }
});
it('第四关只剩数据线时，新增上下文仍从左侧送入，两张更新仍跟在各自的来源右侧', () => {
  const { graph, projection } = loopBoard(0.5);
  const partial = { ...graph, edges: graph.edges.filter(edge => edge.kind === 'data') };
  const at = arrangeCanvas(partial, {}, projection, 640);
  expect(at).toEqual(arrangeCanvas(graph, {}, projection, 2600));
  expect(at.round!.x).toBeLessThan(at.history!.x);
  expect(at.said!.x).toBeGreaterThan(at.call!.x);
  expect(at.got!.x).toBeGreaterThan(at.tool!.x);
});

it('分支按实际接线的端口排序，互换上下两条线时工具和出口也跟着换', () => {
  const { graph, projection } = loopBoard(0.5);
  const swapped: CanvasGraph = { ...graph, edges: graph.edges.map(e => e.from.nodeId === 'predicate'
    ? { ...e, from: { ...e.from, port: e.from.port === 'true' ? 'false' : 'true' } } : e) };
  for (const width of [2520, 1870, 1550]) {
    const at = arrangeCanvas(swapped, {}, projection, width);
    expect(at.output!.y).toBeLessThan(at.tool!.y);
    expect(at.got!.x).toBeGreaterThanOrEqual(at.tool!.x);
  }
});
it('先试跑一条直线时，“本轮新增上下文”靠着第一张更新，等接上循环再移到循环历史左边', () => {
  const start = demoGraph('call-tools'), loop = demoGraph('build-loop');
  const trial: CanvasGraph = {
    ...start,
    nodes: [...start.nodes, ...loop.nodes.filter(n => ['round.context', 'round.append'].includes(n.kind))],
    edges: [
      ...start.edges.filter(e => e.kind === 'data'),
      ...loop.edges.filter(e => ['response-append', 'results-append', 'c7', 'c9'].includes(e.id)),
      { id: 'first', kind: 'control', from: { nodeId: 'said', port: 'next' }, to: { nodeId: 'tool', port: 'enter' } },
      { id: 'second', kind: 'control', from: { nodeId: 'got', port: 'next' }, to: { nodeId: 'output', port: 'enter' } },
    ],
  };
  const plan = columns(trial, 4).ids;
  expect(plan.slice(-5)).toEqual([['call'], ['said', 'round'], ['tool'], ['got'], ['output']]);
  expect(columns({ ...trial, nodes: trial.nodes.toReversed(), edges: trial.edges.toReversed() }, 4).ids).toEqual(plan);
});
it('无论画布多窄，没收成模块的输入仍在消息组装前，两次更新各自紧跟上游', () => {
  const graph = demoGraph('build-loop');
  for (const width of [2700, 1850, 1576, 1340, 600]) {
    const board = columns(graph, 4, width);
    expect(board.ids).toEqual([['system', 'past', 'current'], ['compose', 'round'], ['history', 'definitions'], ['call'], ['said'], ['predicate'], ['tool', 'output'], ['got']]);
    expect([...board.routes.edges.values()].some(edge => edge.degraded)).toBe(false);
  }
});
it('刚断开历史上下文时，消息组装和本轮新增上下文仍留在循环入口左边', () => {
  const graph = without(demoGraph('build-loop'), 'initial');
  const { ids } = columns(graph, 4, 1380);
  expect(ids[0]).toEqual(['system', 'past', 'current']);
  expect(ids[1]).toEqual(['compose', 'round']);
  expect(ids[2]).toContain('history');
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
function loopBoard(zoom: number, collectTools = false) {
  const full = demoGraph('build-loop'), groups = gatherModules(full, []).filter(group => collectTools || group.module === 'context');
  return moduleScene(full, { positions: {}, groups }, projectNodes(full, {}, true, zoom, 4), { inside: null, level: 4, round: 2, zoom });
}
it('窄屏依然保留七列，先后步骤从左到右，两条分支才上下排列', () => {
  for (const width of [2520, 2020, 1880, 1576, 1400, 1260]) {
    const { graph, projection } = loopBoard(0.5);
    const at = arrangeCanvas(graph, {}, projection, width), { bounds, edges } = routeCanvas(graph, { positions: at, edgeCurves: {} }, projection);
    expect(at.predicate!.x, '先记请求，再判断').toBeGreaterThan(at.said!.x);
    expect(at.tool!.x).toBeGreaterThan(at.predicate!.x); expect(at.tool!.x).toBe(at.output!.x);
    expect(at.tool!.y).toBeLessThan(at.predicate!.y); expect(at.output!.y).toBeGreaterThan(at.predicate!.y);
    expect(at.got!.x).toBeGreaterThan(at.tool!.x);
    expect(at.round!.x).toBeLessThan(at.history!.x);
    expect(at.history!.x).toBeLessThan(at.call!.x);
    expect(at.call!.x).toBeLessThan(at.said!.x);
    expect(new Set(bounds.map(b => b.x)).size).toBe(7);
    for (const [i, a] of bounds.entries()) for (const b of bounds.slice(i + 1)) expect(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y, a.id + ' 压着 ' + b.id).toBe(true);
    expect(at).toEqual(arrangeCanvas(graph, {}, projection, Infinity));
    expect([...edges].filter(([, line]) => line.degraded).map(([id]) => id)).toEqual([]);
  }
});
it('回到“再次执行”的线从卡片上方绕回去，收起工具和窄屏时也不钻过分支', () => {
  for (const collectTools of [false, true]) for (const width of [2520, 2020, 1880, 1576, 1400, 1290]) {
    const { graph, projection } = loopBoard(0.5, collectTools);
    const positions = arrangeCanvas(graph, {}, projection, width), { bounds, edges } = routeCanvas(graph, { positions, edgeCurves: {} }, projection);
    const text = graph.edges.find(e => e.to.nodeId === 'output' && e.to.port === 'text')!;
    const branch = bounds.find(b => b.id === 'predicate')!, middle = branch.x + branch.width / 2;
    const reply = edges.get(text.id)!.points;
    expect(reply.some((p, i) => i > 0 && p.x >= middle && reply[i - 1]!.x < middle && p.y > branch.y + branch.height), '送到出口的回信从判断下方走 ' + width).toBe(true);
    const key = graph.edges.find(edge => edge.to.port === 'repeat')!.id;
    const line = edges.get(key)!.points, top = Math.min(...bounds.map(b => b.y));
    const x = positions.predicate!.x;
    expect(line.some((p, i) => i > 0 && p.x <= x && line[i - 1]!.x > x && p.y < top), (collectTools ? '已收工具' : '工具展开') + ' ' + width).toBe(true);
    expect(positions).toEqual(arrangeCanvas(graph, {}, projection, Infinity));
    expect([...edges].filter(([, e]) => e.degraded).map(([id]) => id)).toEqual([]);
    const tool = positions[collectTools ? 'module-tools' : 'tool']!;
    expect(tool.x).toBe(positions.output!.x); expect(tool.y).toBeLessThan(positions.output!.y);
  }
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
  // 第一张的预定落点能放下，但后两张会撞上现有卡片。宁可挪动第一张，也让三张保持一排。
  const preferred = { x: 0, y: 160 }, inWay = [{ x: 336, y: 160, ...card }];
  expect(rowSpot(inWay, [], [card, card, card], seen, near, preferred)!.y).toBeGreaterThanOrEqual(400 + ROOM);
  expect(rowSpot([], [], [card, card, card], seen, near, preferred)).toEqual(preferred);
  expect(rowSpot(inWay, [], [card, card, card], { ...seen, width: 650 }, near, preferred)).toEqual(preferred);
});
