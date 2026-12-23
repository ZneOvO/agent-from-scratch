// 会话关的“整理”：二十来张卡固定六列，谁也不压着谁。细案第二节“整理要改”，附录三 layout.ts 那一行。
import { expect, it } from 'vitest';
import { groupDisplay } from '../sharedcanvas/group-display';
import { projectNodes } from '../sharedcanvas/geometry';
import { arrangeCanvas } from '../sharedcanvas/layout';
import { canvasBounds } from '../sharedcanvas/routing';
import { foldSession } from './fold';
import { openRound, wiredTo } from './harness/fixture';
import type { SessionRound } from '../../../../../packages/levels/src';

/** 排好以后每一列有哪些卡，从上到下。folded 是“叠好的消息”收着。 */
function arrange(round: SessionRound, folded: boolean) {
  const { solution, editorState } = openRound(round), graph = foldSession(solution), scene = groupDisplay(graph, { ...editorState, groups: folded ? editorState.groups! : [] }, projectNodes(graph, editorState.displayNames), 0.67, (id, port) => `${id} · ${port}`);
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
