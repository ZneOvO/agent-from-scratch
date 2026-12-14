import type { DraftSolution, InputRef } from '@agent-learning/contracts';
import { componentTitle, portName } from '../sharedcanvas/visual-model';

/** Level five adds these components with fixed ids. */
const byId: Record<string, string> = {
  'session-load': '载入会话',
  'session-write-supplements': '写回消息',
  'session-next': '检查下一任务',
};
/** Saving and reading supplements happen twice, once per loop exit; their ids say which (session-save-tool, takeAnswer…). */
const perExit: Record<string, string> = { 'session.save': '保存会话', 'session.takeSupplements': '读取补充' };
const byKind: Record<string, string> = {
  'history.read': '循环历史',
  'tools.requests': '读取工具请求',
  branch: '是否有工具请求',
  finish: '实际输出',
  'state.write': '保存循环消息',
  'session.load': '载入会话',
  'session.save': '保存会话',
  'session.takeSupplements': '读取补充',
  'session.nextTask': '检查下一任务',
  'session.control': '会话与运行控制',
};
type Node = DraftSolution['agents'][number]['flow']['nodes'][number];
function baseName(node: Node) {
  if (byId[node.id]) return byId[node.id]!;
  const twice = perExit[node.kind];
  if (twice && /tool/i.test(node.id)) return `${twice} · 工具这一圈`;
  if (twice && /answer/i.test(node.id)) return `${twice} · 最终回答`;
  // The level-four loop history compiles into a reader plus two writers named <id>/init and <id>/update.
  if (node.kind === 'state.write' && node.id.endsWith('/init')) return '循环历史 · 存入初始历史';
  if (node.kind === 'state.write' && node.id.endsWith('/update')) return '循环历史 · 存入更新历史';
  const title = componentTitle(node.kind);
  return title !== node.kind ? title : byKind[node.kind] ?? node.kind;
}
/** Learner-facing names for every component, numbered when two would read the same. */
export function componentNames(solution: DraftSolution): Record<string, string> {
  const nodes = solution.agents[0]?.flow.nodes ?? [];
  const names = nodes.map(baseName), result: Record<string, string> = {};
  nodes.forEach((node, index) => {
    const same = names.filter(name => name === names[index]!).length;
    result[node.id] = same > 1 ? `${names[index]} ${names.slice(0, index + 1).filter(name => name === names[index]!).length}` : names[index]!;
  });
  return result;
}
export function nodeKind(solution: DraftSolution, nodeId: string) { return solution.agents[0]?.flow.nodes.find(node => node.id === nodeId)?.kind; }
export function endpointName(solution: DraftSolution, nodeId: string, port: string) { return `“${componentNames(solution)[nodeId] ?? nodeId}”的“${portName(nodeKind(solution, nodeId), port)}”`; }
/** A compiler check in plain words. The English message stays for the developer-info view. */
export function loopDiagnosticText(d: { code: string; message: string; nodeId?: string | undefined; path?: readonly (string | number)[] | undefined }, solution: DraftSolution): string {
  const nodes = solution.agents[0]?.flow.nodes ?? [];
  const name = d.nodeId && nodes.some(node => node.id === d.nodeId) ? `“${componentNames(solution)[d.nodeId]}”` : '';
  const last = d.path?.at(-1), port = last !== undefined ? `“${portName(d.nodeId ? nodeKind(solution, d.nodeId) : undefined, String(last))}”` : '';
  switch (d.code) {
    case 'MISSING_INPUT': return `${name}的${port}还没接线。`;
    case 'EXIT_COVERAGE': return nodes.find(node => node.id === d.nodeId)?.kind === 'finish' ? `${name}是终点，它的出口不能再接线。` : `${name}的出口${port}还没接到下一个组件，或者接了不止一个。`;
    case 'UNKNOWN_EXIT': return `${name}没有${port}这个出口，把这根执行线断开。`;
    case 'UNREACHABLE_NODE': return `从起点出发走不到${name}。检查有没有执行线接到它的“进入”。`;
    case 'INPUT_NOT_AVAILABLE': return `${name}的${port}接的数据，有的路线上还没产生。换一个每条路线都会经过的来源。`;
    case 'STATE_NOT_AVAILABLE': return `${name}的${port}要读循环里的消息，但有的路线上还没存进去。`;
    case 'OUTPUT_NOT_GUARANTEED': return `${name}的${port}接的数据不是每次都有，换一个来源。`;
    case 'INPUT_TYPE': return `${name}的${port}接的数据类型不对。`;
    case 'OUTPUT_REFERENCE': return `${name}的${port}接的来源已经不在了，重新接一下。`;
    case 'MODEL_BINDING': return `${name}还没连接模型。`;
    case 'MODEL_CAPABILITY_REQUIREMENT': return `${name}连接的模型不支持这里需要的能力，换一个连接。`;
    case 'CAPABILITY_NOT_ALLOWED': return `${name}这一轮还不能用。`;
    case 'TOOL_NOT_ALLOWED': return `${name}里有这一关不能用的工具。`;
    default: return /[一-鿿]/.test(d.message) ? d.message : `${name ? `${name}：` : ''}这里有个问题。打开“显示开发信息”可以看到原始说明。`;
  }
}
/** Where a data input comes from, in words. */
export function sourceText(solution: DraftSolution, ref: InputRef) {
  if (ref.kind === 'output') return `来自${endpointName(solution, ref.nodeId, ref.port)}`;
  if (ref.kind === 'state') return '来自循环里存的消息';
  if (ref.kind === 'input') return '来自这次运行的任务';
  return '固定的值';
}
