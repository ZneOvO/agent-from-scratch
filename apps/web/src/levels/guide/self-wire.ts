// 自己接自己的线：只给数据的卡，右边的口接回了它自己左边的口。接得上，不拦，让学习者自己排查（负责人 2026-12-25 定的）；
// 可是它等的是自己，什么都给不出来。“卡住了”里、点了运行以后，都用这里的话说清是哪张卡、哪两个口。
import type { CanvasGraph } from '@agent-learning/contracts';
import { isDataOnlyKind } from '../../../../../packages/capabilities/src';
import { componentTitle, portName } from '../../editor/sharedcanvas/visual-model';

type Graph = Pick<CanvasGraph, 'nodes' | 'edges'>;
/** from 是往外给的口，to 是收它的口。 */
export interface SelfWire { readonly nodeId: string; readonly kind: string; readonly from: string; readonly to: string }
export const selfWires = ({ nodes, edges }: Graph): SelfWire[] => edges.flatMap(({ kind, from, to }) => {
  const node = kind === 'data' && from.nodeId === to.nodeId ? nodes.find(item => item.id === from.nodeId) : undefined;
  return node && isDataOnlyKind(node.kind) ? [{ nodeId: node.id, kind: node.kind, from: from.port, to: to.port }] : [];
});
/** wrong 接在卡的名字后面；fix 是删掉以后两边该接什么，说不准就是空的；whole 是整句。 */
export function selfWireText({ kind, from, to }: SelfWire, { nodes }: Graph): { readonly wrong: string; readonly fix: string; readonly whole: string } {
  const has = (name: string) => nodes.some(node => node.kind === name), into = portName(kind, to), out = portName(kind, from);
  // 左右两个口同名的，说左边、右边。
  const wrong = out === into ? '的右边接到了它自己的左边' : `的“${out}”接到了它自己的“${into}”`;
  // 先后是定好的：系统提示、Skill 清单、长期记忆、消息组装。
  const fix = kind === 'skills.list' ? `左边接系统提示，右边接${has('memory.notes') ? '长期记忆' : '消息组装'}` : kind === 'memory.notes' ? `左边接${has('skills.list') ? ' Skill 清单' : '系统提示'}，右边接消息组装`
    : has('session.load') ? `“${into}”接载入会话` : has('input.history') ? `“${into}”接左边那张历史消息` : '';
  return { wrong, fix, whole: `“${componentTitle(kind)}”${wrong}。删掉这根线${fix && `，${fix}`}。` };
}
