// 会话关的“整理”：二十来张卡固定六列，谁也不压着谁。细案第二节“整理要改”，附录三 layout.ts 那一行。
import { expect, it } from 'vitest';
import type { SolutionSpec } from '@agent-learning/contracts';
import { groupDisplay, plugPorts } from '../sharedcanvas/group-display';
import { projectNodes } from '../sharedcanvas/geometry';
import { arrangeCanvas } from '../sharedcanvas/layout';
import { canvasBounds, routeCanvas } from '../sharedcanvas/routing';
import { foldSession } from './fold';
import { codingReference, contextReference, memoryReference, skillsReference, subagentsReference } from '../../../../../packages/levels/src';
import { joinGroup, joinable } from '../groups';
import { canvasLinks } from '../sharedcanvas/group-display';
import { isDataOnlyKind } from '../../../../../packages/capabilities/src';
import { openSessionCanvas } from './state';
import { openRound, wiredTo } from './harness/fixture';
import type { SessionRound } from '../../../../../packages/levels/src';

/** 第六关的六列，照 level-06-canvas-spec.md 第七节那张表。后两列和第五关一样。 */
const SIXTH = [
  ['group:group-1', 'session-load', 'definitions'], ['history', 'round', 'context-check', 'compact-split'], ['call', 'said', 'compact-call'], ['predicate', 'tool', 'got', 'compact-update'],
  ['session-save-answer', 'session-save-tool', 'session-read-tool', 'round-append-tool'], ['session-read-answer', 'round-append-answer', 'session-next', 'output'],
];
/** 排好以后每一列有哪些卡，从上到下。folded 是“上下文组装”收着。 */
function arrange(round: SessionRound, folded: boolean, opened: Pick<ReturnType<typeof openRound>, 'solution' | 'editorState'> = openRound(round), zoom = 0.67) {
  const { solution, editorState } = opened, graph = foldSession(solution), scene = groupDisplay(graph, { ...editorState, groups: folded ? editorState.groups! : [] }, projectNodes(graph, editorState.displayNames, true, zoom), zoom, (id, port) => `${id} · ${port}`);
  const positions = arrangeCanvas(scene.graph, scene.editor.positions, scene.projection, 1240 / 0.67), boxes = canvasBounds(scene.graph, positions, scene.projection), wires = [...routeCanvas(scene.graph, { positions, edgeCurves: {} }, scene.projection).edges.entries()];
  return { boxes, wires, columns: [...new Set(boxes.map(box => box.x))].sort((a, b) => a - b).map(x => boxes.filter(box => box.x === x).sort((a, b) => a.y - b.y).map(box => box.id)) };
}
it.each(([1, 2, 3, 4, 5] as const).flatMap(round => [[round, true], [round, false]] as const))('任务 %i 接好以后整理，没有一张压着另一张（“上下文组装”收着：%s）', (round, folded) => {
  const { boxes, columns } = arrange(round, folded); expect(columns.length).toBeLessThanOrEqual(6);
  for (const [i, a] of boxes.entries()) for (const b of boxes.slice(i + 1)) expect(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y, `${a.id} 压着 ${b.id}`).toBe(true);
});
it.each([4, 5] as const)('任务 %i：“更新”跟着给它东西的那张，取资料那条路上的“读取补充”叠在“保存会话”下面；寄出去的路在上，取资料的在下', round => {
  const { columns, boxes } = arrange(round, true), at = (id: string) => columns.findIndex(column => column.includes(id)), below = (id: string) => columns[at(id)]![columns[at(id)]!.indexOf(id) + 1], y = (id: string) => boxes.find(box => box.id === id)!.y;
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
it.each([true, false])('第六关接好以后整理：照细案说的六列排，没有一张压着另一张，1080 高的屏幕上一眼看得全（“上下文组装”收着：%s）', folded => {
  const five = openRound(5), solution = contextReference(wiredTo(5) as SolutionSpec, 4), sixth = openSessionCanvas(solution, { fieldValues: { sessionCanvas: JSON.parse(JSON.stringify(five.editorState)) } }), { boxes, columns } = arrange(5, folded, { solution, editorState: sixth });
  for (const [i, a] of boxes.entries()) for (const b of boxes.slice(i + 1)) expect(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y, `${a.id} 压着 ${b.id}`).toBe(true);
  if (!folded) return;
  expect(columns.map(column => [...column].sort())).toEqual(SIXTH.map(column => [...column].sort()));
  // 细案第七节量的：1080 高的窗口里画到 64%，画布上用得上的高是 633、宽是 1240。
  const [top, left] = [Math.min(...boxes.map(box => box.y)), Math.min(...boxes.map(box => box.x))];
  expect((Math.max(...boxes.map(box => box.y + box.height)) - top) * 0.64).toBeLessThanOrEqual(640); expect((Math.max(...boxes.map(box => box.x + box.width)) - left) * 0.64).toBeLessThanOrEqual(1240);
});

/** 第七到第十关接好以后。joined：点了“收进这一组”。第九关的权限策略不进组，摆在执行工具旁边；第十关不多接组件，画布和第九关一样大。 */
function withPlugs(level: 7 | 8 | 9 | 10, joined: boolean) {
  const five = openRound(5), six = contextReference(wiredTo(5) as SolutionSpec, 5), seven = skillsReference(six, 3), eight = memoryReference(seven, 4), nine = codingReference(eight, 5), solution = level === 7 ? seven : level === 8 ? eight : level === 9 ? nine : subagentsReference(nine, 5), graph = foldSession(solution);
  const editorState = openSessionCanvas(solution, { fieldValues: { sessionCanvas: JSON.parse(JSON.stringify(five.editorState)) } }), dataOnly = new Set(graph.nodes.filter(node => isDataOnlyKind(node.kind)).map(node => node.id)), list = graph.nodes.find(node => node.kind === 'skills.list')!.id;
  const into = joinable(editorState.groups!, list, canvasLinks(graph), dataOnly)!;
  return { solution, into, editorState: joined ? { ...editorState, groups: joinGroup(editorState.groups!, into.group.id, into.nodeIds) } : editorState };
}
/** 1920×1080 里量的：组件箱、引导都开着，工具条上面，四边各留 28，画布上用得上的有这么大。 */
const ROOM = { width: 1268, height: 863 };
/** 缩小以后端口的行距变大，卡会变高：照缩到的那个大小重新排，排到不用再缩，和页面上一样。 */
function fitted(opened: Parameters<typeof arrange>[2], folded: boolean) {
  for (let zoom = 0.67; ;) {
    const result = arrange(5, folded, opened, zoom), { boxes, wires } = result, points = [...boxes.flatMap(box => [{ x: box.x, y: box.y }, { x: box.x + box.width, y: box.y + box.height }]), ...wires.flatMap(([, wire]) => wire.points)], xs = points.map(point => point.x), ys = points.map(point => point.y);
    const next = Math.min(0.67, ROOM.width / (Math.max(...xs) - Math.min(...xs)), ROOM.height / (Math.max(...ys) - Math.min(...ys))); if (next > zoom - 0.002) return { ...result, zoom: next }; zoom = next;
  }
}
it.each(([7, 8, 9, 10] as const).flatMap(level => [[level, true, true], [level, false, true], [level, false, false]] as const))('第 %i 关接好以后整理，1080 高的屏幕上一眼看得全，没有一张压着另一张（收进这一组：%s；“上下文组装”收着：%s）', (level, joined, folded) => {
  const { boxes, wires, columns, zoom } = fitted(withPlugs(level, joined), folded);
  for (const [i, a] of boxes.entries()) for (const b of boxes.slice(i + 1)) expect(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y, `${a.id} 压着 ${b.id}`).toBe(true);
  // 都收进去的不低于 60%。有几张在外面的多给一列，可以再小一点；再小字就看不清了。
  expect(zoom).toBeGreaterThanOrEqual(joined ? 0.6 : 0.56); expect(columns.length).toBe(joined ? 6 : 7);
  // 多给一列的，线也要绕得过去，不从卡片底下斜穿。
  if (!joined) expect(wires.filter(([, wire]) => wire.degraded).map(([id]) => id)).toEqual([]);
});
it('“上下文组装”没收着的时候，系统提示后面那几张和消息组装叠成一列，照先后从上往下', () => {
  for (const level of [8, 9] as const) { const { columns } = fitted(withPlugs(level, false), false); expect(columns[0]).toEqual(expect.arrayContaining(['system', 'current', 'past', 'definitions'])); expect(columns[1]).toEqual(['skill-list', 'memory', 'compose']); }
  // 收着、可清单和长期记忆还在外面：跟在那一组下面，也照先后。
  for (const level of [8, 9] as const) expect(fitted(withPlugs(level, false), true).columns[1]!.slice(1)).toEqual(['skill-list', 'memory']);
});
it('第六关做完、直接打开后面演示的：位置都没有，照收着的样子排，第七关卡片上多露两个口也不压着底下那张', () => {
  const solution = contextReference(wiredTo(5) as SolutionSpec, 5), graph = foldSession(solution), { groups } = openRound(5).editorState, state = openSessionCanvas(solution, { fieldValues: { sessionCanvas: { version: '2.0.0', positions: {}, viewport: { x: 0, y: 0, zoom: 1 }, edgeCurves: {}, selectedNodeIds: [], selectedEdgeIds: [], displayNames: {}, groups: JSON.parse(JSON.stringify(groups)) } } });
  const scene = groupDisplay(graph, state, projectNodes(graph, {}, true, 0.62), 0.62, (id, port) => `${id} · ${port}`, plugPorts(graph)), boxes = canvasBounds(scene.graph, scene.editor.positions, scene.projection); expect(boxes.some(box => box.id.startsWith('group:'))).toBe(true);
  for (const [i, a] of boxes.entries()) for (const b of boxes.slice(i + 1)) expect(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y, `${a.id} 压着 ${b.id}`).toBe(true);
});
