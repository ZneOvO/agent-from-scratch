// 压缩组件群：从“读取上下文”开始、到“更新上下文”结束的一组组件。
// 它可以和主流程不相连，这时只有点“压缩”才运行；也可以接进主流程，这时“压缩”照样只运行这一组。
// 群是从接线里认出来的，方案里没有另外的声明：从“更新上下文”沿执行线往回走到写摘要的 LLM Call，再加上它们要用的只给数据组件，就是这一组。
import type { CompactionRecord, ComponentGroup, Diagnostic, FlowSpec, NodeSpec, SolutionSpec, DraftSolution } from '@agent-learning/contracts';
import { CompactionSettingsSchema } from '@agent-learning/contracts';
import type { CompactionSettings } from '@agent-learning/contracts';
import { isDataOnlyKind } from '../../capabilities/src/teaching';
import { analyzeFlow, diagnostic } from './graph';

export const COMPACTION_GROUP = 'compaction';
const MEMBER_KINDS = ['context.read', 'context.split', 'context.update'];
type Fail = (code: string, nodeId: string, path: string[], message: string) => void;

export function reachableNodes(flow: FlowSpec, from = flow.entryNodeId): Set<string> {
  const seen = new Set<string>(), pending = [from];
  while (pending.length) { const id = pending.pop()!; if (seen.has(id)) continue; seen.add(id); pending.push(...flow.edges.filter(edge => edge.from === id).map(edge => edge.to)); }
  return seen;
}
/**
 * 从主流程走不到、又属于压缩组件群的组件。没接好也不影响主流程，只是“压缩”暂时不能用。
 * 按连线（执行线和数据线都算）分块，里面有压缩专用组件的那几块就是。“检查用量”不算：它只有接进主流程才有用，没接上要照常报错。
 */
export function detachedGroupNodes(flow: FlowSpec): Set<string> {
  const main = reachableNodes(flow), loose = new Map(flow.nodes.filter(node => !main.has(node.id) && node.kind !== 'context.check').map(node => [node.id, node]));
  const links = [...flow.edges.map(edge => [edge.from, edge.to]), ...flow.nodes.flatMap(node => Object.values(node.inputs).flatMap(ref => ref.kind === 'output' ? [[ref.nodeId, node.id]] : []))].filter(link => link.every(id => loose.has(id!))) as [string, string][];
  const result = new Set<string>(), seen = new Set<string>();
  for (const id of loose.keys()) {
    if (seen.has(id)) continue;
    const block = new Set<string>(), pending = [id];
    while (pending.length) { const next = pending.pop()!; if (block.has(next)) continue; block.add(next); seen.add(next); for (const [a, b] of links) if (a === next) pending.push(b); else if (b === next) pending.push(a); }
    if ([...block].some(member => MEMBER_KINDS.includes(loose.get(member)!.kind))) for (const member of block) result.add(member);
  }
  return result;
}
/**
 * 认组件群：从“更新上下文”沿执行线往回走，走到“检查用量”或者走不动为止；
 * 再加上这些组件要用、还没排进执行线的只给数据组件（方案里它们不接执行线，编译时才插进来）。
 * entries：执行线从群外进来、或者没有执行线进来的组件。编译排好以后正常只有一个，就是写摘要那串的头。
 */
function walkBack(flow: FlowSpec, exitNodeId: string): { members: Set<string>; entries: NodeSpec[] } {
  const byId = new Map(flow.nodes.map(node => [node.id, node]));
  const passes = (node: NodeSpec) => node.kind !== 'context.check';
  const walked = new Set<string>(), pending = [exitNodeId];
  while (pending.length) {
    const id = pending.pop()!; if (walked.has(id)) continue;
    const node = byId.get(id); if (!node || !passes(node)) continue; walked.add(id);
    pending.push(...flow.edges.filter(edge => edge.to === id).map(edge => edge.from));
  }
  const entries = [...walked].filter(id => !flow.edges.some(edge => edge.to === id && walked.has(edge.from))).map(id => byId.get(id)!);
  const touched = new Set(flow.edges.flatMap(edge => [edge.from, edge.to]));
  const members = new Set(walked), producers = [...walked];
  while (producers.length) {
    for (const ref of Object.values(byId.get(producers.pop()!)!.inputs)) {
      const producer = ref.kind === 'output' ? byId.get(ref.nodeId) : undefined;
      if (producer && !members.has(producer.id) && !touched.has(producer.id) && isDataOnlyKind(producer.kind)) { members.add(producer.id); producers.push(producer.id); }
    }
  }
  return { members, entries };
}
const updates = (flow: FlowSpec) => flow.nodes.filter(node => node.kind === 'context.update');

/** 认出压缩组件群，并检查它能不能自己运行。不能就把原因交给 fail，返回 undefined。 */
export function findCompactionGroup(flow: FlowSpec, agentSpecId: string, fail: Fail): { group: ComponentGroup; analysis: ReturnType<typeof analyzeFlow> } | undefined {
  const [exit, another] = updates(flow); if (!exit) return undefined;
  let complete = true; const problem: Fail = (...args) => { complete = false; fail(...args); };
  if (another) { problem('GROUP_EXIT', another.id, [], 'A solution has one compaction group, ending at a single context.update'); return undefined; }
  const { members, entries } = walkBack(flow, exit.id), nodes = flow.nodes.filter(node => members.has(node.id)), [entry] = entries;
  if (entries.length !== 1 || !nodes.some(node => node.kind === 'context.read')) { problem('GROUP_ENTRY', (entries[1] ?? exit).id, [], 'The compaction group must be entered through exactly one place and read the context'); return undefined; }
  for (const edge of flow.edges) if (members.has(edge.from) && edge.from !== exit.id && !members.has(edge.to)) problem('GROUP_EXIT', edge.from, ['edges', edge.exit], 'Only context.update may lead out of the compaction group');
  const calls = nodes.filter(node => node.kind === 'llm.call');
  if (calls.length !== 1) problem('GROUP_MODEL_CALL', (calls[1] ?? exit).id, [], 'The compaction group calls the model exactly once');
  for (const node of nodes) for (const [port, ref] of Object.entries(node.inputs)) if (ref.kind === 'input') problem('GROUP_TASK_INPUT', node.id, ['inputs', port], 'The compaction group runs without a task and cannot read the task input');
  const analysis = analyzeFlow({ entryNodeId: entry!.id, nodes, edges: flow.edges.filter(edge => edge.from !== exit.id && members.has(edge.from) && members.has(edge.to)) }, agentSpecId, problem);
  return complete ? { group: { groupId: COMPACTION_GROUP, agentSpecId, entryNodeId: entry!.id, exitNodeId: exit.id, nodeIds: nodes.map(node => node.id) }, analysis } : undefined;
}
/**
 * 组件群里少接了、但端口自己看不出来的两条线，编译时就说，不要等写完摘要才失败：
 * LLM Call 2.0.0 的两个输入都声明成可选；“划分历史”的“旧内容”没有接给谁，模型就读不到要整理的对话。
 */
export function checkGroupWires(flow: FlowSpec, fail: Fail): void {
  const [exit] = updates(flow); if (!exit) return;
  const { members } = walkBack(flow, exit.id), writes = flow.nodes.some(node => members.has(node.id) && node.kind === 'llm.call');
  for (const node of flow.nodes) {
    if (!members.has(node.id)) continue;
    if (node.kind === 'llm.call' && node.version === '2.0.0' && !node.inputs.messages && !node.inputs.text) fail('MISSING_INPUT', node.id, ['inputs', 'messages'], 'Required input is not connected');
    // 没有写摘要的模型时，说“少了模型调用”更有用，这一条不报。
    if (node.kind === 'context.split' && writes && !flow.nodes.some(item => members.has(item.id) && Object.values(item.inputs).some(ref => ref.kind === 'output' && ref.nodeId === node.id && ref.port === 'old'))) fail('GROUP_OLD_CONTENT', node.id, ['outputs', 'old'], 'The old content is not passed to the model that writes the summary');
  }
}
/** 组件群里的问题不挡主流程，所以记成提醒。 */
export const groupIssue = (code: string, path: string[], message: string): Diagnostic => ({ ...diagnostic(code, path, message), severity: 'warning' });

type AnySolution = SolutionSpec | DraftSolution;
const groupNodes = (solution: AnySolution): NodeSpec[] => { const flow = solution.agents[0]?.flow, [exit] = flow ? updates(flow) : []; if (!flow || !exit) return []; const { members } = walkBack(flow, exit.id); return flow.nodes.filter(node => members.has(node.id)); };
/** 压缩组件群里有哪些组件。没接完也能用。 */
export const compactionNodeIds = (solution: AnySolution): string[] => groupNodes(solution).map(node => node.id);
/** 一次压缩能调的全部设置：压缩要求（组件群里那个“系统提示”的文字）和“划分历史”的两项。 */
export interface CompactionOptions extends CompactionSettings { instructions: string }
/** 一份压缩当时用的设置。压缩要求是写摘要那次请求的最后一条消息。 */
export const compactionOptionsOf = (record: CompactionRecord): CompactionOptions => ({ ...record.settings, instructions: record.request.messages.at(-1)?.content ?? '' });
const settingNodes = (solution: AnySolution) => { const nodes = groupNodes(solution); return { split: nodes.find(node => node.kind === 'context.split'), prompt: nodes.find(node => node.kind === 'system.prompt') }; };
export function compactionOptions(solution: AnySolution): CompactionOptions | null {
  const { split, prompt } = settingNodes(solution), settings = CompactionSettingsSchema.safeParse(split?.config);
  return settings.success && typeof prompt?.config.text === 'string' ? { ...settings.data, instructions: prompt.config.text } : null;
}
/** 换一套设置，返回新方案。试压缩用它做出几个不同的方案；选定以后，也用它把设置写回学习者的方案。 */
export function withCompactionOptions<T extends AnySolution>(solution: T, options: CompactionOptions): T {
  const next = structuredClone(solution), { split, prompt } = settingNodes(next);
  if (!split || !prompt) throw new Error('方案里还没有接好的压缩组件群。');
  const { instructions, ...settings } = options; split.config = CompactionSettingsSchema.parse(settings); prompt.config = { text: instructions }; return next;
}
/** 主流程里接了“检查用量”的话，它的阈值是百分之几。没接进主流程就是 null：不会自动压缩。 */
export function automaticThreshold(solution: AnySolution): number | null {
  const flow = solution.agents[0]?.flow; if (!flow) return null;
  // 起点是“检查用量”、出口还没接，也不算接进了主流程。
  const main = reachableNodes(flow), percent = flow.nodes.find(node => node.kind === 'context.check' && main.has(node.id) && flow.edges.some(edge => edge.from === node.id && edge.exit === 'over'))?.config.thresholdPercent;
  return typeof percent === 'number' ? percent : null;
}
