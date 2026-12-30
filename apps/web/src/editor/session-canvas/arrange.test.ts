// 开场没有窗口尺寸时沿用紧凑摆放。按下整理后，列数只由真实接线决定。
import { expect, it } from 'vitest';
import type { SolutionSpec } from '@agent-learning/contracts';
import { projectNodes } from '../sharedcanvas/geometry';
import { arrangeCanvas, compactLayout } from '../sharedcanvas/layout';
import { canvasBounds, routeCanvas } from '../sharedcanvas/routing';
import { foldSession } from './fold';
import { codingReference, contextReference, memoryReference, skillsReference, subagentsReference } from '../../../../../packages/levels/src';
import { addToModule, gatherModules } from '../modules';
import { moduleScene } from '../sharedcanvas/module-display';
import { openSessionCanvas } from './state';
import { openRound, wiredTo } from './harness/fixture';
import type { SessionRound } from '../../../../../packages/levels/src';

/** 第六关的六列，照 level-06-canvas-spec.md 第七节那张表。后两列和第五关一样。 */
const SIXTH = [
  ['module-context', 'session-load', 'definitions'], ['history', 'round', 'context-check', 'compact-split'], ['call', 'said', 'compact-call'], ['predicate', 'tool', 'got', 'compact-update'],
  ['session-save-answer', 'session-save-tool', 'session-read-tool', 'round-append-tool'], ['session-read-answer', 'round-append-answer', 'session-next', 'output'],
];
/** 排好以后每一列有哪些卡，从上到下。folded 是“上下文组装”收着。 */
function opening(round: SessionRound, folded: boolean, opened: Pick<ReturnType<typeof openRound>, 'solution' | 'editorState'> = openRound(round), zoom = 0.67) {
  const { solution, editorState } = opened, graph = foldSession(solution), scene = moduleScene(graph, { ...editorState, groups: folded ? editorState.groups! : [] }, projectNodes(graph, editorState.displayNames, true, zoom), { inside: null, level: 5, round: Infinity, zoom });
  const positions = compactLayout(scene.graph, scene.positions, scene.projection, 1240 / 0.67), boxes = canvasBounds(scene.graph, positions, scene.projection), wires = [...routeCanvas(scene.graph, { positions, edgeCurves: {} }, scene.projection).edges.entries()];
  return { boxes, wires, columns: [...new Set(boxes.map(box => box.x))].sort((a, b) => a - b).map(x => boxes.filter(box => box.x === x).sort((a, b) => a.y - b.y).map(box => box.id)) };
}
it.each(([1, 2, 3, 4, 5] as const).flatMap(round => [[round, true], [round, false]] as const))('任务 %i 未测量画布时的初始布局，没有一张压着另一张（“上下文组装”收着：%s）', (round, folded) => {
  const { boxes, columns } = opening(round, folded); expect(columns.length).toBeLessThanOrEqual(6);
  for (const [i, a] of boxes.entries()) for (const b of boxes.slice(i + 1)) expect(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y, `${a.id} 压着 ${b.id}`).toBe(true);
});
it.each([4, 5] as const)('任务 %i 的初始布局：“更新”跟着给它东西的那张，取资料那条路上的“读取补充”叠在“保存会话”下面；寄出去的路在上，取资料的在下', round => {
  const { columns, boxes } = opening(round, true), at = (id: string) => columns.findIndex(column => column.includes(id)), below = (id: string) => columns[at(id)]![columns[at(id)]!.indexOf(id) + 1], y = (id: string) => boxes.find(box => box.id === id)!.y;
  const said = foldSession(wiredTo(round)).edges.find(edge => edge.from.nodeId === 'call' && edge.to.port === 'content')!.to.nodeId, got = foldSession(wiredTo(round)).edges.find(edge => edge.from.nodeId === 'tool' && edge.to.port === 'content')!.to.nodeId;
  expect([below('call'), below('tool'), below('history'), below('session-save-tool'), below('session-read-tool')]).toEqual([said, got, 'round', 'session-read-tool', 'round-append-tool']);
  expect(at('session-save-answer')).toBeGreaterThanOrEqual(at('predicate')); if (at('session-save-answer') === at('session-save-tool')) expect(y('session-save-answer')).toBeLessThan(y('session-save-tool'));
  expect(at('output')).toBe(columns.length - 1);
});
it('刚拿出来还没接线的几张，也有自己的地方', () => {
  const graph = foldSession(wiredTo(3)); graph.nodes.push(...['session.readSupplements', 'session.readSupplements', 'round.append', 'session.nextTask'].map((kind, index) => ({ id: `fresh-${index}`, kind, version: '2.0.0' as const, config: {} })));
  const shapes = projectNodes(graph), boxes = canvasBounds(graph, arrangeCanvas(graph, {}, shapes), shapes);
  for (const [i, a] of boxes.entries()) for (const b of boxes.slice(i + 1)) expect(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y, `${a.id} 压着 ${b.id}`).toBe(true);
});
it.each([true, false])('第六关未测量画布时的初始布局：照细案说的六列排，没有一张压着另一张，1080 高的屏幕上一眼看得全（“上下文组装”收着：%s）', folded => {
  const five = openRound(5), solution = contextReference(wiredTo(5) as SolutionSpec, 4), sixth = openSessionCanvas(solution, { fieldValues: { sessionCanvas: JSON.parse(JSON.stringify(five.editorState)) } }), { boxes, columns } = opening(5, folded, { solution, editorState: sixth });
  for (const [i, a] of boxes.entries()) for (const b of boxes.slice(i + 1)) expect(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y, `${a.id} 压着 ${b.id}`).toBe(true);
  if (!folded) return;
  expect(columns.map(column => [...column].sort())).toEqual(SIXTH.map(column => [...column].sort()));
  // 细案第七节量的：1080 高的窗口里画到 64%，画布上用得上的高是 633、宽是 1240。
  const [top, left] = [Math.min(...boxes.map(box => box.y)), Math.min(...boxes.map(box => box.x))];
  expect((Math.max(...boxes.map(box => box.y + box.height)) - top) * 0.64).toBeLessThanOrEqual(640); expect((Math.max(...boxes.map(box => box.x + box.width)) - left) * 0.64).toBeLessThanOrEqual(1240);
});

/** 第七到第十关接好以后，清单、长期记忆都收在“上下文组装”里。第九关的权限策略摆在执行工具旁边；第十关不多接组件，画布和第九关一样大。 */
function withPlugs(level: 7 | 8 | 9 | 10) {
  const five = openRound(5), six = contextReference(wiredTo(5) as SolutionSpec, 5), seven = skillsReference(six, 3), eight = memoryReference(seven, 4), nine = codingReference(eight, 5), solution = level === 7 ? seven : level === 8 ? eight : level === 9 ? nine : subagentsReference(nine, 5);
  const editorState = openSessionCanvas(solution, { fieldValues: { sessionCanvas: JSON.parse(JSON.stringify(five.editorState)) } }), plugs = foldSession(solution).nodes.filter(node => ['skills.list', 'memory.notes'].includes(node.kind));
  return { solution, editorState: { ...editorState, groups: plugs.reduce((groups, { id }) => addToModule(groups, 'context', id), editorState.groups!) } };
}
/** 1920×1080 里量的：组件箱、引导都开着，工具条上面，四边各留 28，画布上用得上的有这么大。 */
const ROOM = { width: 1268, height: 863 };
/** 缩小以后端口的行距变大，卡会变高：照缩到的那个大小重新排，排到不用再缩，和页面上一样。 */
function fitted(opened: Parameters<typeof opening>[2], folded: boolean) {
  for (let zoom = 0.67; ;) {
    const result = opening(5, folded, opened, zoom), { boxes, wires } = result, points = [...boxes.flatMap(box => [{ x: box.x, y: box.y }, { x: box.x + box.width, y: box.y + box.height }]), ...wires.flatMap(([, wire]) => wire.points)], xs = points.map(point => point.x), ys = points.map(point => point.y);
    const next = Math.min(0.67, ROOM.width / (Math.max(...xs) - Math.min(...xs)), ROOM.height / (Math.max(...ys) - Math.min(...ys))); if (next > zoom - 0.002) return { ...result, zoom: next }; zoom = next;
  }
}
it.each(([7, 8, 9, 10] as const).flatMap(level => [[level, true], [level, false]] as const))('第 %i 关未测量画布时的初始布局，1080 高的屏幕上一眼看得全，没有一张压着另一张（“上下文组装”收着：%s）', (level, folded) => {
  const { boxes, wires, columns, zoom } = fitted(withPlugs(level), folded);
  for (const [i, a] of boxes.entries()) for (const b of boxes.slice(i + 1)) expect(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y, `${a.id} 压着 ${b.id}`).toBe(true);
  // 收着的不低于 60%。没收着的多给一列，可以再小一点；再小字就看不清了。
  expect(zoom).toBeGreaterThanOrEqual(folded ? 0.6 : 0.56); expect(columns.length).toBe(folded ? 6 : 7);
  // 多给一列的，线也要绕得过去，不从卡片底下斜穿。
  if (!folded) expect(wires.filter(([, wire]) => wire.degraded).map(([id]) => id)).toEqual([]);
});
it('初始布局中“上下文组装”没收着的时候，系统提示后面那几张和消息组装叠成一列，照先后从上往下', () => {
  for (const level of [8, 9] as const) { const { columns } = fitted(withPlugs(level), false); expect(columns[0]).toEqual(expect.arrayContaining(['system', 'current', 'past', 'definitions'])); expect(columns[1]).toEqual(['skill-list', 'memory', 'compose']); }
});
/** 所有画布使用真实的模块边界和端口。除了“再次执行”，每一条线都应指向右边。 */
it.each([5, 6, 7, 8, 9, 10] as const)('第 %i 关手动整理，模块收起或拆开都让每条前向线指向下游', level => {
  const start = wiredTo(5) as SolutionSpec;
  const solution = level === 5 ? start : level === 6 ? contextReference(start, 5) : withPlugs(level).solution;
  const full = foldSession(solution), all = gatherModules(full, []);
  for (const groups of [all, all.filter(group => group.module === 'context'), []]) {
    const scene = moduleScene(full, { positions: {}, groups }, projectNodes(full, {}, true, 0.3, level), { inside: null, level, round: Infinity, zoom: 0.3 });
    const at = arrangeCanvas(scene.graph, {}, scene.projection, 640);
    expect(at).toEqual(arrangeCanvas(scene.graph, scene.positions, scene.projection, 3200));
    for (const edge of scene.graph.edges) {
      const a = edge.from.nodeId, b = edge.to.nodeId;
      if (edge.to.port === 'repeat') expect(at[b]!.x).toBeLessThan(at[a]!.x);
      else expect(at[b]!.x, a + ' → ' + b).toBeGreaterThan(at[a]!.x + scene.projection.get(a)!.width);
    }
    const { bounds, edges } = routeCanvas(scene.graph, { positions: at, edgeCurves: {} }, scene.projection);
    expect([...edges].filter(([, path]) => path.degraded).map(([id]) => id)).toEqual([]);
    for (const [i, a] of bounds.entries()) for (const b of bounds.slice(i + 1)) expect(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y, a.id + ' 压着 ' + b.id).toBe(true);
  }
});

it('改接紫线时，压缩、两条分支和出口仍能沿数据线定位，整理不会替玩家接线', () => {
  const full = foldSession(withPlugs(10).solution), groups = gatherModules(full, []);
  const { graph, projection } = moduleScene(full, { positions: {}, groups }, projectNodes(full, {}, true, 0.3, 10), { inside: null, level: 10, round: Infinity, zoom: 0.3 });
  const expected = arrangeCanvas(graph, {}, projection, 3000);
  const controls = graph.edges.filter(edge => edge.kind === 'control');
  for (const edges of [graph.edges.filter(edge => edge.kind === 'data'), ...controls.map(removed => graph.edges.filter(edge => edge !== removed))]) {
    const draft = { ...graph, edges }, before = structuredClone(draft);
    const positions = arrangeCanvas(draft, {}, projection, 660);
    expect(positions).toEqual(expected);
    expect(draft).toEqual(before);
    expect(routeCanvas(draft, { positions, edgeCurves: {} }, projection).edges.size).toBe(edges.length);
  }
});

it.each([6, 7])('第 %i 关整理，入口在左，工具在上，答复在下，终点在右，回线走外围', level => {
  const start = wiredTo(5) as SolutionSpec, full = foldSession(level === 6 ? start : contextReference(start, 5)), groups = gatherModules(full, []);
  for (const zoom of [0.25, 0.5, 0.8]) {
    const scene = moduleScene(full, { positions: {}, groups }, projectNodes(full, {}, true, zoom, level), { inside: null, level, round: Infinity, zoom });
    const positions = arrangeCanvas(scene.graph, {}, scene.projection, 660);
    const { bounds, edges } = routeCanvas(scene.graph, { positions, edgeCurves: {} }, scene.projection);
    const columns = [...new Set(bounds.map(b => b.x))].sort((a, b) => a - b).map(x => bounds.filter(b => b.x === x).sort((a, b) => a.y - b.y).map(b => b.id));
    expect(columns).toEqual([
      ['module-context', 'round'], ...(level === 7 ? [['history'], ['module-compaction', 'definitions']] : [['history', 'definitions']]),
      ['call'], ['said'], ['predicate'], ['module-tools', 'module-answer'], ['output'],
    ]);
    const branch = positions.predicate!, answer = positions['module-answer']!;
    for (const id of ['module-compaction', 'module-answer']) {
      const exits = scene.projection.get(id)?.ports.filter(port => port.direction === 'output');
      if (exits) expect(exits.toSorted((a, b) => a.y - b.y)[0]!.name).toBe('done');
    }
    const atBranch = (id: string) => {
      const loop = scene.graph.edges.find(e => e.from.nodeId === id && e.to.port === 'repeat')!;
      return edges.get(loop.id)!.points.find(p => p.x <= branch.x + scene.projection.get('predicate')!.width / 2)!.y;
    };
    expect(atBranch('module-tools')).toBeLessThan(branch.y);
    expect(atBranch('module-answer')).toBeGreaterThan(branch.y + scene.projection.get('predicate')!.height);
    const reply = edges.get(scene.graph.edges.find(e => e.from.nodeId === 'call' && e.to.port === 'text')!.id)!.points;
    expect(reply.some((p, i) => i > 0 && reply[i - 1]!.x < answer.x && p.x >= answer.x && p.y > answer.y + scene.projection.get('module-answer')!.height)).toBe(true);
  }
});
it('第六关做完、直接打开后面演示的：位置都没有，照收着的样子排，模块卡不压着别的卡', () => {
  const solution = contextReference(wiredTo(5) as SolutionSpec, 5), graph = foldSession(solution), { groups } = openRound(5).editorState, state = openSessionCanvas(solution, { fieldValues: { sessionCanvas: { version: '2.0.0', positions: {}, viewport: { x: 0, y: 0, zoom: 1 }, edgeCurves: {}, selectedNodeIds: [], selectedEdgeIds: [], displayNames: {}, groups: JSON.parse(JSON.stringify(groups)) } } });
  const scene = moduleScene(graph, state, projectNodes(graph, {}, true, 0.62), { inside: null, level: 7, round: Infinity, zoom: 0.62 }), boxes = canvasBounds(scene.graph, scene.positions, scene.projection); expect(boxes.map(box => box.id)).toContain('module-context');
  for (const [i, a] of boxes.entries()) for (const b of boxes.slice(i + 1)) expect(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y, `${a.id} 压着 ${b.id}`).toBe(true);
});
