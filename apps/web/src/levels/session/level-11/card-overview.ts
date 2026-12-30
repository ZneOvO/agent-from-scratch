// 毕业方案的四个模块都收好时，分三层排。中间是历史、模型和判断，上下分别是答复和工具。
// 这里仅指定每类节点的位置与走线过道，实际画哪些组件、哪些边始终由学习者的方案决定。
import type { CanvasEdge } from '@agent-learning/contracts';
import type { DiagramCard, DiagramBox, DiagramLayout, DiagramWire } from './card-diagram';
import { curvePath, flatten, rounded } from '../../../editor/sharedcanvas/curves';

type Point = readonly [number, number];
const slots: Readonly<Record<string, Point>> = {
  'module.context': [0, 26], 'module.compaction': [111, 26], 'module.answer': [219, 0], output: [327, 26],
  'history.loop': [0, 103], 'llm.call': [216, 99], 'branch.tools': [438, 103],
  'round.context': [0, 180], 'tools.define': [111, 180], 'module.tools': [219, 206], 'round.append': [327, 180],
};

// 每条过道的两头落在对应卡片的边框上。答复和工具的回线分走上、下边缘。
const channels: Readonly<Record<string, readonly Point[]>> = {
  'module.context>history.loop': [[30, 78], [30, 103]],
  'round.context>history.loop': [[30, 180], [30, 155]],
  'history.loop>module.compaction': [[92, 120], [173, 120], [173, 78]],
  'module.compaction>history.loop': [[139, 78], [139, 110], [92, 110]],
  'history.loop>llm.call': [[92, 131], [216, 131]],
  'module.compaction>llm.call': [[203, 64], [237, 64], [237, 99]],
  'tools.define>llm.call': [[203, 194], [237, 194], [237, 159]],
  'llm.call>module.answer': [[265, 99], [265, 52]],
  'llm.call>module.tools': [[265, 159], [265, 206]],
  'llm.call>branch.tools': [[314, 131], [438, 131]],
  'llm.call>output': [[293, 99], [293, 64], [327, 64]],
  'llm.call>round.append': [[314, 147], [373, 147], [373, 180]],
  'round.append>branch.tools': [[419, 204], [462, 204], [462, 155]],
  'branch.tools>module.answer': [[490, 103], [490, 12], [311, 12]],
  'branch.tools>module.tools': [[490, 155], [490, 246], [311, 246]],
  'module.answer>output': [[311, 39], [327, 39]],
  'module.answer>history.loop': [[219, 12], [101, 12], [101, 90], [66, 90], [66, 103]],
  'module.tools>history.loop': [[219, 246], [101, 246], [101, 168], [66, 168], [66, 155]],
};

/** 组件有增减、同类放了两张或连法不同，就交回通用排版，不能遗漏连线。 */
export function overviewLayout(nodes: readonly DiagramCard[], edges: readonly CanvasEdge[], wrapPortrait?: (name: string) => string[]): DiagramLayout | null {
  if (nodes.length !== Object.keys(slots).length || new Set(nodes.map(n => n.kind)).size !== nodes.length) return null;
  const boxes: DiagramBox[] = [], wires: DiagramWire[] = [];
  // 竖屏把中轴转成从上向下读。卡、走线和标签共用这次换算，字和图标始终正向。
  const project = ([x, y]: Point) => wrapPortrait ? { x: y * 1.5, y: x * 0.8 } : { x, y };
  const kinds = new Map(nodes.map(node => [node.id, node.kind]));
  for (const node of nodes) {
    if (!Object.hasOwn(slots, node.kind) || Array.from(node.name).length > 8) return null;
    const origin = project(slots[node.kind]!), model = node.kind === 'llm.call';
    const size = project(model ? [98, 60] : [92, 52]);
    boxes.push({ id: node.id, kind: node.kind, ...origin, width: size.x, height: size.y,
      color: node.module?.color ?? null, lines: wrapPortrait ? wrapPortrait(node.name) : [node.name], note: node.module ? `${node.module.count} 样` : null });
  }
  for (const edge of edges) {
    const from = edge.from.nodeId, to = edge.to.nodeId, kind = kinds.get(from);
    const channel = channels[`${kind}>${kinds.get(to)}`];
    if (!channel) return null;
    const points = channel.map(project), end = points.at(-1)!, prev = points.at(-2)!;
    const curve = rounded(points, 8);
    const wire: DiagramWire = { from, to, kind: edge.kind, path: curvePath(curve), points: flatten(curve), angle: Math.atan2(end.y - prev.y, end.x - prev.x) * 180 / Math.PI };
    if (kind === 'branch.tools' && (edge.from.port === 'true' || edge.from.port === 'false')) {
      const a = points[0]!, b = points[1]!;
      wire.label = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, text: edge.from.port === 'true' ? '是' : '否' };
    }
    wires.push(wire);
  }
  const size = project([530, 258]);
  return { boxes, wires, x: 0, y: 0, width: size.x, height: size.y };
}
