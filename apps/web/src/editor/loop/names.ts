import type { DraftSolution, InputRef } from '@agent-learning/contracts';
import { compactionNodeIds } from '../../../../../packages/authoring/src';
import { componentTitle, portName } from '../sharedcanvas/visual-model';

/** Level five adds these components with fixed ids. */
const byId: Record<string, string> = {
  'session-load': '载入会话',
  'session-next': '检查下一任务',
};
/** Saving and reading supplements happen twice, once per loop exit; their ids say which (session-save-tool, takeAnswer…). */
const perExit: Record<string, string> = { 'session.save': '保存会话', 'session.readSupplements': '读取补充' };
/** “更新本轮上下文”有好几张，名字后面写它加的是哪一样。加补充的那两张，编号说得出在哪条路上。 */
function updateName(node: Node, nodes: readonly Node[]) {
  const route = node.id === 'round-append-tool' ? '工具这一圈的补充' : node.id === 'round-append-answer' ? '最终回答的补充' : null;
  const from = node.inputs.content, giver = from?.kind === 'output' ? nodes.find(item => item.id === from.nodeId)?.kind : undefined;
  const what = route ?? (giver === 'llm.call' ? '她的话' : giver === 'tools.execute' ? '工具结果' : giver === 'session.readSupplements' ? '补充' : null);
  return `更新本轮上下文${what ? ` · ${what}` : ''}`;
}
const byKind: Record<string, string> = {
  'history.read': '循环历史',
  'tools.requests': '读取工具请求',
  branch: '是否有工具请求',
  finish: '实际输出',
  'state.write': '保存循环消息',
  'session.load': '载入会话',
  'session.save': '保存会话',
  'session.readSupplements': '读取补充',
  'session.nextTask': '检查下一任务',
  'session.control': '会话与运行控制',
  'context.read': '读取上下文',
  'context.split': '划分历史',
  'context.update': '更新上下文',
  'context.check': '检查用量',
  'context.management': '上下文管理',
  'skills.list': 'Skill 清单',
  'memory.notes': '记忆',
  'tools.permissions': '权限设置',
  'skills.resources': 'Skill',
  'memory.longTerm': '长期记忆',
  'coding.guarded': '编程工具与门禁',
};
type Node = DraftSolution['agents'][number]['flow']['nodes'][number];
function baseName(node: Node, _at: number, nodes: readonly Node[]) {
  if (node.kind === 'round.append') return updateName(node, nodes);
  if (byId[node.id]) return byId[node.id]!;
  const twice = perExit[node.kind];
  if (twice && /tool/i.test(node.id)) return `${twice} · 工具这一圈`;
  if (twice && /answer/i.test(node.id)) return `${twice} · 最终回答`;
  // The level-four loop history compiles into a reader plus writers named <id>/init, <id>/update and <id>/empty.
  if (node.kind === 'state.write' && node.id.endsWith('/init')) return '循环历史 · 存入历史上下文';
  if (node.kind === 'state.write' && node.id.endsWith('/update')) return '循环历史 · 存入新增上下文';
  if (node.kind === 'state.write' && node.id.endsWith('/empty')) return '循环历史 · 清空本轮新增上下文';
  const title = componentTitle(node.kind);
  return title !== node.kind ? title : byKind[node.kind] ?? node.kind;
}
/** Learner-facing names for every component, numbered when two would read the same. */
export function componentNames(solution: DraftSolution): Record<string, string> {
  const nodes = solution.agents[0]?.flow.nodes ?? [];
  const group = new Set(compactionNodeIds(solution)), plain = nodes.map(baseName), result: Record<string, string> = {};
  // 压缩组件群里用的是学过的组件，和主流程里的重名时加上“压缩”。
  const names = plain.map((name, index) => group.has(nodes[index]!.id) && plain.some((other, at) => other === name && !group.has(nodes[at]!.id)) ? `${name} · 压缩` : name);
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
    // 存入新增上下文是接在后面，路径指到组件的设置上，不是哪个端口。
    case 'STATE_NOT_AVAILABLE': return d.path?.includes('config') ? `${name}要接在循环里的消息后面，但有的路线上还没存过。` : `${name}的${port}要读循环里的消息，但有的路线上还没存进去。`;
    case 'OUTPUT_NOT_GUARANTEED': return `${name}的${port}接的数据不是每次都有，换一个来源。`;
    case 'INPUT_TYPE': return `${name}的${port}接的数据类型不对。`;
    case 'OUTPUT_REFERENCE': return `${name}的${port}接的来源已经不在了，重新接一下。`;
    case 'MODEL_BINDING': return `${name}还没连接模型。`;
    case 'MODEL_CAPABILITY_REQUIREMENT': return `${name}连接的模型不支持这里需要的能力，换一个连接。`;
    case 'GROUP_ENTRY': return '压缩用的这组组件，要从“读取上下文”开始，一路接到“更新上下文”。';
    case 'GROUP_EXIT': return `${name}的执行线接到了压缩组件群外面。只有“更新上下文”可以接到外面。`;
    case 'GROUP_MODEL_CALL': return '压缩用的这组组件里，要正好有一个 LLM Call。';
    case 'GROUP_OLD_CONTENT': return `${name}的“旧内容”还没接出去，写摘要的模型读不到它。`;
    case 'GROUP_TASK_INPUT': return `${name}的${port}接了这次运行的任务。压缩单独运行时没有任务，换一个来源。`;
    case 'CAPABILITY_NOT_ALLOWED': return `${name}这一轮还不能用。`;
    case 'TOOL_NOT_ALLOWED': return `${name}里有这一关不能用的工具。`;
    default: return /[一-鿿]/.test(d.message) ? d.message : `${name ? `${name}：` : ''}这里有个问题。打开“显示开发信息”可以看到原始说明。`;
  }
}
/** 上下文组件的设置，一句话。别的组件没有这一行。 */
export function contextSettingText(node: Node): string | null {
  if (node.kind === 'context.split') return `保留最近 ${String(node.config.keepRecentTokens)} token，${node.config.keepUserMessages ? '保留' : '不保留'}用户原话`;
  if (node.kind === 'context.check') return `阈值：教学窗口的 ${String(node.config.thresholdPercent)}%`;
  return null;
}
/** Where a data input comes from, in words. */
export function sourceText(solution: DraftSolution, ref: InputRef) {
  if (ref.kind === 'output') return `来自${endpointName(solution, ref.nodeId, ref.port)}`;
  if (ref.kind === 'state') return '来自循环里存的消息';
  if (ref.kind === 'input') return '来自这次运行的任务';
  return '固定的值';
}
