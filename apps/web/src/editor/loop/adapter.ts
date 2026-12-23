import type { CapabilityDefinition, DraftSolution, InputRef, JsonObject, PortDefinition } from '@agent-learning/contracts';
import { isDataOnlyKind } from '../../../../../packages/capabilities/src';
import { componentNames, endpointName } from './names';

export type Port = { nodeId: string; kind: 'input' | 'output' | 'exit' | 'entry'; port: string };
export interface ReferenceSource { id: string; label: string; dataType: PortDefinition['dataType']; ref: Exclude<InputRef, { kind: 'output' }> }
export type Source = Port | { referenceId: string };
export interface LoopScope {
  definitions: readonly CapabilityDefinition[];
  visibleNodeIds: readonly string[];
  /** 建议的排列顺序。学习者自己排过的，以自己排的为准。不写就照方案里的顺序。 */
  order?: readonly string[];
  /** Optional presentation subset; hidden endpoints cannot be selected or edited. */
  visiblePorts?: readonly Port[];
  /** Explicit edit allowlist. Omitting an endpoint makes it read-only. */
  editablePorts: readonly Port[];
  pendingPorts?: readonly Port[];
  references?: readonly ReferenceSource[];
  predicates?: Readonly<Record<string, readonly { id: string; label: string; config: JsonObject }[]>>;
  labels?: Readonly<Record<string, string>>;
}
export const portKey = (p: Port) => `${p.nodeId}:${p.kind}:${p.port}`;
export const samePort = (a: Port, b: Port) => portKey(a) === portKey(b);
export function definitionFor(solution: DraftSolution, scope: LoopScope, id: string) {
  const node = solution.agents[0]?.flow.nodes.find(n => n.id === id);
  return scope.definitions.find(d => d.id === node?.kind && d.version === node.version);
}
export function canEdit(scope: LoopScope, p: Port) { return scope.visibleNodeIds.includes(p.nodeId) && (!scope.visiblePorts || scope.visiblePorts.some(e => samePort(e, p))) && scope.editablePorts.some(e => samePort(e, p)); }
function checkPort(solution: DraftSolution, scope: LoopScope, p: Port) {
  const kind = solution.agents[0]?.flow.nodes.find(n => n.id === p.nodeId)?.kind;
  if ((p.kind === 'entry' || p.kind === 'exit') && kind && isDataOnlyKind(kind)) throw new Error(`“${componentNames(solution)[p.nodeId] ?? p.nodeId}”只给数据，不接执行线。`);
  if (!canEdit(scope, p)) throw new Error(`${endpointName(solution, p.nodeId, p.port)}这一轮不用改。`);
  const d = definitionFor(solution, scope, p.nodeId);
  if (!d) throw new Error(`找不到组件“${componentNames(solution)[p.nodeId] ?? p.nodeId}”。`);
  const valid = p.kind === 'entry' ? p.port === 'enter' : p.kind === 'exit' ? d.exits.includes(p.port) : d[p.kind === 'input' ? 'inputs' : 'outputs'].some(x => x.name === p.port);
  if (!valid) throw new Error(`组件“${componentNames(solution)[p.nodeId] ?? p.nodeId}”没有这个${p.kind === 'exit' ? '出口' : '端口'}。`);
  return d;
}
const typeName: Record<string, string> = { messages: '消息列表', modelResponse: '模型响应', toolRequests: '工具请求', toolResults: '工具结果', string: '文本', number: '数字', json: '数据', supplements: '补充', addition: '她的原始响应、工具结果或补充' };
/** 这个输入收哪几种。多数只收自己那一种，“新增内容”收三种，写在组件定义里。 */
const takes = (input: PortDefinition, type: PortDefinition['dataType']) => input.dataType === 'json' || (input.accepts ?? [input.dataType]).includes(type);
/** Pure edits; never repairs missing edges or keeps a second execution graph. */
export function connect(solution: DraftSolution, scope: LoopScope, source: Source, target: Port, replace = false): DraftSolution {
  const td = checkPort(solution, scope, target);
  const next = structuredClone(solution);
  const flow = next.agents[0]!.flow;
  if ('referenceId' in source) {
    const ref = scope.references?.find(r => r.id === source.referenceId);
    if (!ref) throw new Error('这一轮用不到这份数据。');
    if (target.kind !== 'input') throw new Error('这份数据只能接到圆的数据输入端口。');
    const input = td.inputs.find(p => p.name === target.port)!;
    if (!takes(input, ref.dataType)) throw new Error(`类型对不上：${typeName[ref.dataType] ?? ref.dataType}不能接到${typeName[input.dataType] ?? input.dataType}。`);
    const node = flow.nodes.find(n => n.id === target.nodeId)!;
    if (node.inputs[target.port] && !replace) throw new Error(`${endpointName(solution, target.nodeId, target.port)}已经接了线。要换的话，勾上“更换已有连接”，或者先断开。`);
    node.inputs[target.port] = structuredClone(ref.ref);
  } else {
    const sd = checkPort(solution, scope, source);
    if (source.kind === 'exit' && target.kind === 'entry') {
      if (flow.edges.some(e => e.from === source.nodeId && e.exit === source.port) && !replace) throw new Error(`${endpointName(solution, source.nodeId, source.port)}已经接了线。要换的话，勾上“更换已有连接”，或者先断开。`);
      flow.edges = flow.edges.filter(e => e.from !== source.nodeId || e.exit !== source.port);
      flow.edges.push({ from: source.nodeId, exit: source.port, to: target.nodeId });
    } else if (source.kind === 'output' && target.kind === 'input') {
      const output = sd.outputs.find(p => p.name === source.port)!;
      const input = td.inputs.find(p => p.name === target.port)!;
      if (!takes(input, output.dataType)) throw new Error(`类型对不上：${endpointName(solution, source.nodeId, source.port)}是${typeName[output.dataType] ?? output.dataType}，${endpointName(solution, target.nodeId, target.port)}要的是${typeName[input.dataType] ?? input.dataType}。`);
      const node = flow.nodes.find(n => n.id === target.nodeId)!;
      if (node.inputs[target.port] && !replace) throw new Error(`${endpointName(solution, target.nodeId, target.port)}已经接了线。要换的话，勾上“更换已有连接”，或者先断开。`);
      node.inputs[target.port] = { kind: 'output', nodeId: source.nodeId, port: source.port };
    } else throw new Error('数据输出要接数据输入，方的出口要接“进入”。两种线不能混着接。');
  }
  return next;
}
export function disconnect(solution: DraftSolution, scope: LoopScope, endpoint: Port): DraftSolution {
  checkPort(solution, scope, endpoint);
  const next = structuredClone(solution);
  const flow = next.agents[0]!.flow;
  if (endpoint.kind === 'input') delete flow.nodes.find(n => n.id === endpoint.nodeId)!.inputs[endpoint.port];
  else if (endpoint.kind === 'exit') flow.edges = flow.edges.filter(e => e.from !== endpoint.nodeId || e.exit !== endpoint.port);
  else throw new Error('断开时，请点数据输入旁边或执行线旁边的“断开”。');
  return next;
}
export function setPredicate(solution: DraftSolution, scope: LoopScope, nodeId: string, optionId: string): DraftSolution {
  const node = solution.agents[0]?.flow.nodes.find(n => n.id === nodeId);
  const option = scope.predicates?.[nodeId]?.find(p => p.id === optionId);
  if (!node || node.kind !== 'branch' || !scope.visibleNodeIds.includes(nodeId) || !option) throw new Error('这一轮不能选这个条件。');
  const next = structuredClone(solution);
  next.agents[0]!.flow.nodes.find(n => n.id === nodeId)!.config = structuredClone(option.config);
  return next;
}
export function describeRef(ref: InputRef): string {
  if (ref.kind === 'output') return `${ref.nodeId}.${ref.port}`;
  if (ref.kind === 'state') return `历史状态 · ${ref.key}`;
  if (ref.kind === 'input') return `运行输入 · ${ref.path.join('.')}`;
  return `固定数据 · ${JSON.stringify(ref.value)}`;
}
