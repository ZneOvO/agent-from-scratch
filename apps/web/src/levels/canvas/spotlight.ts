import type { CanvasGraph } from '@agent-learning/contracts';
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
