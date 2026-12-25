// 卡摆在哪：没存位置的先补一个，几张收成一张卡片时那张卡片放哪，几张一起挪。只算位置，不改方案。
import type { CanvasEditorState, CanvasGraph } from '@agent-learning/contracts';
import type { CanvasPoint } from './geometry';

/** 和画布、路线一样的默认位置：没存位置的组件按顺序排在第一行。 */
export const placed = (graph: CanvasGraph, positions: CanvasEditorState['positions']): CanvasEditorState['positions'] =>
  Object.fromEntries(graph.nodes.map((node, index) => [node.id, positions[node.id] ?? { x: 40 + index * 280, y: 40 }]));
/** 模块卡放在里面几样的左上角。 */
export function cardOrigin(nodeIds: readonly string[], positions: CanvasEditorState['positions']): CanvasPoint {
  const points = nodeIds.map(id => positions[id]).filter((point): point is CanvasPoint => Boolean(point));
  return points.length ? { x: Math.min(...points.map(p => p.x)), y: Math.min(...points.map(p => p.y)) } : { x: 40, y: 40 };
}
/** 这几样往右挪 by 那么远。两头都挪了的线，学习者放的控制点跟着一起挪。 */
export function shiftedRight(graph: CanvasGraph, { positions, edgeCurves }: Pick<CanvasEditorState, 'positions' | 'edgeCurves'>, nodeIds: Iterable<string>, by: number): Pick<CanvasEditorState, 'positions' | 'edgeCurves'> {
  const moved = new Set(nodeIds), at = placed(graph, positions), move = ({ x, y }: CanvasPoint) => ({ x: x + by, y });
  const along = new Set(graph.edges.filter(edge => moved.has(edge.from.nodeId) && moved.has(edge.to.nodeId)).map(edge => edge.id));
  return {
    positions: { ...positions, ...Object.fromEntries([...moved].flatMap(id => at[id] ? [[id, move(at[id])]] : [])) },
    edgeCurves: Object.fromEntries(Object.entries(edgeCurves).map(([id, points]) => [id, along.has(id) ? points.map(move) : points])),
  };
}
