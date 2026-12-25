import type { CanvasGraph, ModuleKind } from '@agent-learning/contracts';
import { moduleHolding } from '../../../../../packages/levels/src/module-wires';
import { layerSpot, moduleHelp, moduleLayer, takeLayer } from '../guide/module-steps';
import type { LayerSpot, ModuleSight } from '../guide/module-steps';
import { missingKinds } from './guide';
import type { GuideStep } from './guide';

/** 这一步要学习者打开哪种组件的详情、看哪一页；不用打开组件的步骤是 null。
 * 页面拿它在画布上把那个组件圈出来（experience-interview.md 第四节第 13 条），双击圈出来的组件直接到这一页。 */
export interface StepSpot { readonly kind: string; readonly tab: 'configuration' | 'latest'; readonly label: string }
export function stepSpot(step: GuideStep | undefined): StepSpot | null {
  const help = step?.help;
  if (!help) return null;
  const spot = (kind: string, tab: StepSpot['tab']): StepSpot => ({ kind, tab, label: tab === 'latest' ? '双击这里，看本轮详情' : '双击这里，打开设置' });
  if (help.does === 'open') return spot(help.kind, help.tab);
  // 写工牌、填 key、勾模型能力，都要先打开那个组件的设置。
  if (help.does === 'write') return spot(help.kind, 'configuration');
  if (help.does === 'connect' || help.does === 'capability') return spot('llm.call', 'configuration');
  return null;
}
/** 合组那一步要点的几样里，还没点中的。画布上圈出来，点中一个少一个（experience-interview.md 第十节第 10 条）。
 * 整串交给画布一起圈。pick：是要他选中的，不是叫他打开看的。 */
export function groupSpots(step: GuideStep | undefined, graph: CanvasGraph, selected: readonly string[]): readonly { readonly nodeId: string; readonly label: string; readonly pick: true }[] {
  if (step?.help.does !== 'group') return [];
  return step.help.kinds.flatMap(kind => { const node = graph.nodes.find(item => item.kind === kind); return node && !selected.includes(node.id) ? [{ nodeId: node.id, label: '按住 Shift 点它', pick: true }] : []; });
}
/** 合组那一步，要点的几样都选中了，就轮到“合成一组”按钮：挂一块“点这里”，起名框里先填好这一组的名字（experience-interview.md 第十一节第 8 条）。
 * 没选齐、有一样不在画布上、不在这一步，都是 null。 */
export function groupHint(step: GuideStep | undefined, graph: CanvasGraph, selected: readonly string[]): { readonly label: string; readonly name: string } | null {
  if (step?.help.does !== 'group' || !step.help.kinds.every(kind => graph.nodes.some(node => node.kind === kind)) || groupSpots(step, graph, selected).length) return null;
  return { label: '点这里', name: step.help.name };
}
/** 这一步在哪一层动手：在哪个模块里，还是在外面（null）。inside 是人现在在哪一层：要拿的几样分在几处时，先拿眼前这一层的。
 * 接线、删线的两头在哪，画布自己认；用不着动画布的步骤、要动的卡不在画布上，都说不准。这些是 undefined。 */
export function stepLayer(step: GuideStep | undefined, graph: CanvasGraph, sight: ModuleSight, inside: ModuleKind | null = null): ModuleKind | null | undefined {
  const help = step?.help, module = moduleHelp(help), spot = stepSpot(step);
  if (module) return moduleLayer(module, sight);
  if (spot) { const node = graph.nodes.find(item => item.kind === spot.kind); return node && moduleHolding(sight.groups, node.id); }
  if (help?.does === 'add') return takeLayer(missingKinds(graph, help.kinds), graph, sight.groups, inside);
  return help?.does === 'group' || help?.does === 'peek' ? null : undefined;
}
/** 要动手的地方和人不在一层：先圈该进的模块，或者“回到上一层”。在一层是 null，照常圈这一步要点的。 */
export const layerCall = (step: GuideStep | undefined, graph: CanvasGraph, sight: ModuleSight, inside: ModuleKind | null): LayerSpot | null => layerSpot(stepLayer(step, graph, sight, inside), inside, graph, sight.groups);
