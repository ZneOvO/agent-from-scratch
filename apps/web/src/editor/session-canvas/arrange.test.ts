// 会话关的“整理”：二十来张卡固定六列，谁也不压着谁。细案第二节“整理要改”，附录三 layout.ts 那一行。
import { expect, it } from 'vitest';
import type { SolutionSpec } from '@agent-learning/contracts';
import { groupDisplay } from '../sharedcanvas/group-display';
import { projectNodes } from '../sharedcanvas/geometry';
import { arrangeCanvas } from '../sharedcanvas/layout';
import { canvasBounds } from '../sharedcanvas/routing';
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
/** 排好以后每一列有哪些卡，从上到下。folded 是“叠好的消息”收着。 */
function arrange(round: SessionRound, folded: boolean, opened: Pick<ReturnType<typeof openRound>, 'solution' | 'editorState'> = openRound(round)) {
  const { solution, editorState } = opened, graph = foldSession(solution), scene = groupDisplay(graph, { ...editorState, groups: folded ? editorState.groups! : [] }, projectNodes(graph, editorState.displayNames), 0.67, (id, port) => `${id} · ${port}`);
  const positions = arrangeCanvas(scene.graph, scene.editor.positions, scene.projection, 1240 / 0.67), boxes = canvasBounds(scene.graph, positions, scene.projection);
  return { boxes, columns: [...new Set(boxes.map(box => box.x))].sort((a, b) => a - b).map(x => boxes.filter(box => box.x === x).sort((a, b) => a.y - b.y).map(box => box.id)) };
}
it.each(([1, 2, 3, 4, 5] as const).flatMap(round => [[round, true], [round, false]] as const))('任务 %i 接好以后整理，没有一张压着另一张（“叠好的消息”收着：%s）', (round, folded) => {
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
it.each([true, false])('第六关接好以后整理：照细案说的六列排，没有一张压着另一张，1080 高的屏幕上一眼看得全（“叠好的消息”收着：%s）', folded => {
  const five = openRound(5), solution = contextReference(wiredTo(5) as SolutionSpec, 4), sixth = openSessionCanvas(solution, { fieldValues: { sessionCanvas: JSON.parse(JSON.stringify(five.editorState)) } }), { boxes, columns } = arrange(5, folded, { solution, editorState: sixth });
  for (const [i, a] of boxes.entries()) for (const b of boxes.slice(i + 1)) expect(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y, `${a.id} 压着 ${b.id}`).toBe(true);
  if (!folded) return;
  expect(columns.map(column => [...column].sort())).toEqual(SIXTH.map(column => [...column].sort()));
  // 细案第七节量的：1080 高的窗口里画到 64%，画布上用得上的高是 633、宽是 1240。
  const [top, left] = [Math.min(...boxes.map(box => box.y)), Math.min(...boxes.map(box => box.x))];
  expect((Math.max(...boxes.map(box => box.y + box.height)) - top) * 0.64).toBeLessThanOrEqual(640); expect((Math.max(...boxes.map(box => box.x + box.width)) - left) * 0.64).toBeLessThanOrEqual(1240);
});

/** 第七到第十关接好以后。joined：点了“收进这一组”。第九关的权限设置不进组，摆在执行工具旁边；第十关不多接组件，画布和第九关一样大。 */
function withPlugs(level: 7 | 8 | 9 | 10, joined: boolean) {
  const five = openRound(5), six = contextReference(wiredTo(5) as SolutionSpec, 5), seven = skillsReference(six, 3), eight = memoryReference(seven, 4), nine = codingReference(eight, 5), solution = level === 7 ? seven : level === 8 ? eight : level === 9 ? nine : subagentsReference(nine, 5), graph = foldSession(solution);
  const editorState = openSessionCanvas(solution, { fieldValues: { sessionCanvas: JSON.parse(JSON.stringify(five.editorState)) } }), dataOnly = new Set(graph.nodes.filter(node => isDataOnlyKind(node.kind)).map(node => node.id)), list = graph.nodes.find(node => node.kind === 'skills.list')!.id;
  const into = joinable(editorState.groups!, list, canvasLinks(graph), dataOnly)!;
  return { solution, into, editorState: joined ? { ...editorState, groups: joinGroup(editorState.groups!, into.group.id, into.nodeIds) } : editorState };
}
it.each([[7, false, true], [7, true, true], [7, true, false], [8, false, true], [8, true, true], [8, true, false], [9, false, true], [9, true, true], [9, true, false], [10, false, true], [10, true, true], [10, true, false]] as const)('第 %i 关接好以后整理，没有一张压着另一张，画布不低于 60%%（收进这一组：%s；“叠好的消息”收着：%s）', (level, joined, folded) => {
  const opened = withPlugs(level, joined), { boxes } = arrange(5, folded, opened);
  for (const [i, a] of boxes.entries()) for (const b of boxes.slice(i + 1)) expect(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y, `${a.id} 压着 ${b.id}`).toBe(true);
  const [top, left] = [Math.min(...boxes.map(box => box.y)), Math.min(...boxes.map(box => box.x))], zoom = Math.min(633 / (Math.max(...boxes.map(box => box.y + box.height)) - top), 1240 / (Math.max(...boxes.map(box => box.x + box.width)) - left));
  // “叠好的消息”展开着排不下 60%，那时只要求不压着。
  if (folded) expect(zoom).toBeGreaterThanOrEqual(0.6);
});
