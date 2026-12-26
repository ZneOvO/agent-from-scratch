// 收好模块以后，前面接好的线断了：补线的提示说的都是画布上看得见的，不说收在里面的那张卡。
import type { CanvasEndpoint } from '@agent-learning/contracts';
import { MODULES, moduleOfCard, modulePort } from '../../../../../packages/levels/src/modules';
import { moduleHolding } from '../../../../../packages/levels/src/module-wires';
import { boardEndpoint } from '../../editor/sharedcanvas/module-display';
import { sceneHint } from '../../editor/sharedcanvas/module-hint';
import { componentTitle, portName } from '../../editor/sharedcanvas/visual-model';
import { pickNode } from './guide';
import type { GuideSituation, GuideWire } from './guide';

/**
 * 这根线现在怎么补。收在模块里的那一头：外面断了，说模块卡的口；里面断了，叫人进去，说输入块、输出块。
 * 两头在同一层的是 null，照原来的提示说。差的是哪一段，和画布上亮的用同一套算法（sceneHint），两边不会对不上。
 */
export const seamHint = (wire: GuideWire) => ({ graph, groups }: Pick<GuideSituation, 'graph' | 'groups'>): string | null => {
  const from = pickNode(graph, wire.from), to = pickNode(graph, wire.to), board = { graph, groups };
  if (!from || !to || moduleHolding(groups, from) === moduleHolding(groups, to)) return null;
  const ends = { from: { ...wire.from, nodeId: from }, to: { ...wire.to, nodeId: to } }, outside = sceneHint(board, ends, null), inside = outside.enter ?? null;
  const { outputs: [out], inputs: [into] } = inside ? sceneHint(board, ends, inside) : outside;
  if (!out || !into) return null;
  const named = (end: CanvasEndpoint): string => {
    const { nodeId, port } = boardEndpoint(end), module = moduleOfCard(nodeId), at = module && modulePort(module, port);
    if (at) return `${module !== inside ? `“${MODULES[module].name}”` : at.direction === 'input' ? '输入块' : '输出块'}的“${at.name}”`;
    const kind = graph.nodes.find(node => node.id === nodeId)?.kind ?? '', title = componentTitle(kind);
    return `${title}${/\w$/.test(title) ? ' ' : ''}的“${portName(kind, port)}”`;
  };
  return `${inside ? `双击“${MODULES[inside].name}”进去，` : ''}${named(out)}→ ${named(into)}。`;
};
