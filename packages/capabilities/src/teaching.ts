import { z } from 'zod';
import { CANVAS_VERSION, PERMISSION_COMPONENT, ROSTER_COMPONENT, MessageSchema, ModelResponseSchema, ToolDeclarationSchema, ToolResultSchema } from '@agent-learning/contracts';
import type { CanvasGraph, CanvasEdge, CanvasPort, TeachingComponent, CapabilityRegistration } from '@agent-learning/contracts';
import { ModelConfig, EmptyConfig, LoopToolsConfig, StateConfig } from './schema';
import { buildMessages, extractLoopRequests } from './primitives';
import { ROUND_COMPONENTS } from './round';
import { SESSION_COMPONENTS } from './session';

const data = (name: string, direction: CanvasPort['direction'], type: CanvasPort['type'], required = false): CanvasPort => ({ name, direction, type, required });
const input = (name: string, type: CanvasPort['type'], required = false) => data(name, 'input', type, required);
const output = (name: string, type: CanvasPort['type']) => data(name, 'output', type);
const control = [input('enter', 'control'), output('next', 'control')];
/**
 * 只给数据的组件：不调用模型、不用工具、不改状态、只有一个出口。它们没有执行端口，编译时谁要用就在谁动手前现做一份
 * （packages/authoring 的“排数据组件”）。其余的组件都是“做事的”，执行线只接它们。画布和会话页共用这一张单子。
 */
export const DATA_ONLY_KINDS: readonly string[] = Object.freeze([
  'input.current', 'input.history', 'system.prompt', 'messages.build', 'tools.define', 'messages.appendToolResults', 'tools.requests',
  'round.context', 'session.load', 'context.read', 'context.split', 'skills.list', 'memory.notes', PERMISSION_COMPONENT.kind, ROSTER_COMPONENT.kind
]);
export const isDataOnlyKind = (kind: string): boolean => DATA_ONLY_KINDS.includes(kind);
function component(kind: string, title: string, minimumLevel: TeachingComponent['minimumLevel'], ports: CanvasPort[]): TeachingComponent { return { kind, title, minimumLevel, version: CANVAS_VERSION, ports }; }
export const TEACHING_COMPONENTS: readonly TeachingComponent[] = [
  component('input.current', '本轮用户消息', 1, [output('text', 'text')]),
  component('input.history', '历史消息', 2, [output('messages', 'messages')]),
  component('system.prompt', '系统提示', 2, [output('text', 'text')]),
  component('messages.build', '消息组装', 2, [input('system', 'text'), input('history', 'messages'), input('currentInput', 'text', true), output('messages', 'messages')]),
  component('llm.call', 'LLM Call', 1, [input('messages', 'messages'), input('text', 'text'), input('tools', 'toolDefinitions'), output('text', 'text'), output('response', 'response'), output('toolRequests', 'toolRequests'), ...control]),
  component('tools.define', '工具定义', 3, [output('tools', 'toolDefinitions')]),
  component('tools.execute', 'Tool Use', 3, [input('toolRequests', 'toolRequests', true), output('results', 'toolResults'), ...control]),
  ...ROUND_COMPONENTS,
  component('history.loop', '循环历史', 4, [input('initial', 'messages', true), input('update', 'messages', true), output('messages', 'messages'), input('enter', 'control'), input('repeat', 'control'), output('next', 'control')]),
  component('branch.tools', '是否有工具请求', 4, [input('toolRequests', 'toolRequests', true), output('true', 'control'), output('false', 'control'), input('enter', 'control')]),
  component('output', '实际输出', 1, [input('text', 'text'), input('toolResults', 'toolResults'), input('enter', 'control')])
];
/** 画布画得出来的全部组件：第 1–4 关的，加上会话关的。前四关的组件箱、介绍页只用上面那张表。 */
export const CANVAS_COMPONENTS: readonly TeachingComponent[] = [...TEACHING_COMPONENTS, ...SESSION_COMPONENTS];
export function teachingComponent(kind: string, version: string): TeachingComponent | undefined { return version === CANVAS_VERSION ? CANVAS_COMPONENTS.find(item => item.kind === kind) : undefined; }
export function teachingComponentsForLevel(level: number): TeachingComponent[] { return structuredClone(TEACHING_COMPONENTS.filter(item => item.minimumLevel <= level)); }
export function canvasPort(graph: CanvasGraph, endpoint: CanvasEdge['from'], direction?: CanvasPort['direction']): CanvasPort | undefined {
  const node = graph.nodes.find(item => item.id === endpoint.nodeId);
  return node && teachingComponent(node.kind, node.version)?.ports.find(port => port.name === endpoint.port && (!direction || port.direction === direction));
}
/**
 * 起点自动定：画布上有执行线时，做事的组件里没有执行线接进“进入”的就是起点（“再次执行”不算）。
 * 正好一个才编得过；没有执行线时按数据线排先后，不找起点。编译和画布上的“起点”牌子用同一个算法。
 */
export function canvasStarts(graph: CanvasGraph): string[] {
  if (!graph.edges.some(edge => edge.kind === 'control')) return [];
  return graph.nodes.filter(node => !isDataOnlyKind(node.kind) && !graph.edges.some(edge => edge.kind === 'control' && edge.to.nodeId === node.id && edge.to.port === 'enter')).map(node => node.id);
}
/** 没人用的只给数据的组件：顺着数据线往下走不到任何做事的组件，这次不运行。 */
export function unusedDataComponents(graph: CanvasGraph): string[] {
  const used = new Set<string>(), kind = (id: string) => graph.nodes.find(node => node.id === id)?.kind ?? '';
  const visit = (id: string) => { if (used.has(id)) return; used.add(id); for (const edge of graph.edges) if (edge.kind === 'data' && edge.to.nodeId === id && isDataOnlyKind(kind(edge.from.nodeId))) visit(edge.from.nodeId); };
  for (const edge of graph.edges) if (edge.kind === 'data' && !isDataOnlyKind(kind(edge.to.nodeId)) && graph.nodes.some(node => node.id === edge.to.nodeId) && isDataOnlyKind(kind(edge.from.nodeId))) visit(edge.from.nodeId);
  return graph.nodes.filter(node => isDataOnlyKind(node.kind) && !used.has(node.id)).map(node => node.id);
}
/** 旧画布打开时用：只给数据的组件已经没有执行端口，接在它们上面的执行线和旧的起点标记都去掉，其余的线照旧。 */
export function dropStaleControl(graph: CanvasGraph): CanvasGraph {
  const stale = (id: string) => isDataOnlyKind(graph.nodes.find(node => node.id === id)?.kind ?? '');
  const edges = graph.edges.filter(edge => edge.kind !== 'control' || (!stale(edge.from.nodeId) && !stale(edge.to.nodeId)));
  return edges.length === graph.edges.length && graph.entryNodeId === null ? graph : { ...graph, edges, entryNodeId: null };
}
/**
 * 旧数据打开时用：Tool Use 的设置里以前有“单次工具请求上限”（maxRequests），2026-12-21 去掉了。
 * 存下来的旧值拿掉，别的不动；没有旧值的原样返回。画布和会话关卡的方案都能用。
 */
export function dropStaleRequestCap<G extends { nodes: readonly { kind: string; config: Record<string, unknown> }[] }>(holder: G): G {
  const stale = (node: G['nodes'][number]) => node.kind === 'tools.execute' && 'maxRequests' in node.config;
  if (!holder.nodes.some(stale)) return holder;
  return { ...holder, nodes: holder.nodes.map(node => stale(node) ? { ...node, config: Object.fromEntries(Object.entries(node.config).filter(([key]) => key !== 'maxRequests')) } : node) };
}
/** Editing permits incomplete graphs; it rejects direction/type errors before storing an edge. */
export function canvasConnectionError(graph: CanvasGraph, edge: CanvasEdge): string | null {
  const from = canvasPort(graph, edge.from, 'output') ?? canvasPort(graph, edge.from), to = canvasPort(graph, edge.to, 'input') ?? canvasPort(graph, edge.to);
  if (!from || !to) return 'UNKNOWN_PORT';
  if (from.direction !== 'output' || to.direction !== 'input') return 'PORT_DIRECTION';
  if (!(to.accepts ?? [to.type]).includes(from.type) || (edge.kind === 'control') !== (from.type === 'control')) return 'PORT_TYPE';
  return null;
}
export interface ConnectOptions {
  /** 执行线的入口能收好几根：几条路都走到同一个地方。会话关开着；第 1–4 关不开，新的一根换掉旧的。一个出口不管哪一关都只出一根。 */
  readonly fanIn?: boolean;
}
/** A successful reconnect atomically replaces the old single-source input; callers keep old graph on cancel/error. */
export function connectCanvasEdge(graph: CanvasGraph, edge: CanvasEdge, replacingEdgeId?: string, { fanIn = false }: ConnectOptions = {}): CanvasGraph {
  const error = canvasConnectionError(graph, edge);
  if (error) throw new Error(error);
  const shared = fanIn && edge.kind === 'control';
  return { ...graph, edges: [...graph.edges.filter(item => item.id !== edge.id && item.id !== replacingEdgeId && !(!shared && item.to.nodeId === edge.to.nodeId && item.to.port === edge.to.port) && !(edge.kind === 'control' && item.from.nodeId === edge.from.nodeId && item.from.port === edge.from.port)), structuredClone(edge)] };
}

export const CanvasModelConfig = ModelConfig.extend({ tools: z.array(ToolDeclarationSchema).length(0) });
export const CanvasSystemConfig = z.strictObject({ text: z.string() });
export const CanvasToolsConfig = z.strictObject({ tools: z.array(ToolDeclarationSchema) });
const messages = z.array(MessageSchema), results = z.array(ToolResultSchema);
/** Built using the same primitive factory as legacy capabilities, with a separate semantic version. */
export function teachingRegistrations(primitive: (id: string, title: string, config: z.ZodType, inputs: TeachingPort[], outputs: TeachingPort[], execute: NonNullable<CapabilityRegistration['execute']>, exits?: string[]) => CapabilityRegistration): CapabilityRegistration[] {
  const create: typeof primitive = (...args) => { const value = primitive(...args); value.definition.version = CANVAS_VERSION; return value; };
  const pass: NonNullable<CapabilityRegistration['execute']> = (_config, inputs) => ({ outputs: inputs, exit: 'next', stateChanges: [] });
  return [
    create('input.current', '本轮用户消息', EmptyConfig, [['text', 'string', true, z.string()]], [['text', 'string', true, z.string()]], pass),
    create('input.history', '明确的历史消息', EmptyConfig, [['messages', 'messages', true, messages]], [['messages', 'messages', true, messages]], pass),
    create('system.prompt', '系统提示', CanvasSystemConfig, [], [['text', 'string', true, z.string()]], config => ({ outputs: { text: CanvasSystemConfig.parse(config).text }, exit: 'next', stateChanges: [] })),
    create('messages.build', '按角色顺序组装消息', EmptyConfig, [['system', 'string', false, z.string()], ['history', 'messages', false, messages], ['currentInput', 'string', true, z.string()]], [['messages', 'messages', true, messages]], (_config, inputs, ctx) => buildMessages({ mode: 'compose', autoHistory: false }, inputs, ctx)),
    create('tools.define', '工具定义', CanvasToolsConfig, [], [['tools', 'json', true, z.array(ToolDeclarationSchema)]], config => ({ outputs: { tools: JSON.parse(JSON.stringify(CanvasToolsConfig.parse(config).tools)) }, exit: 'next', stateChanges: [] })),
    create('llm.call', '调用模型一次（消息或单轮文本）', CanvasModelConfig, [['messages', 'messages', false, messages], ['text', 'string', false, z.string()], ['tools', 'json', false, z.array(ToolDeclarationSchema)]], [['text', 'string', true, z.string()], ['response', 'modelResponse', true, ModelResponseSchema], ['toolRequests', 'modelResponse', true, ModelResponseSchema]], async (config, inputs, ctx) => {
      if ((inputs.messages === undefined) === (inputs.text === undefined)) throw new Error('LLM_INPUT_EXCLUSIVE');
      const model = CanvasModelConfig.parse(config);
      const response = ModelResponseSchema.parse(await ctx.model.callModel({ ...model, messages: inputs.messages === undefined ? [{ role: 'user', content: z.string().parse(inputs.text) }] : messages.parse(inputs.messages), tools: inputs.tools === undefined ? [] : z.array(ToolDeclarationSchema).parse(inputs.tools) }));
      await extractLoopRequests({}, { response: JSON.parse(JSON.stringify(response)) }, ctx);
      return { outputs: { text: response.message.content ?? '', response: JSON.parse(JSON.stringify(response)), toolRequests: JSON.parse(JSON.stringify(response)) }, exit: 'next', stateChanges: [] };
    }),
    create('tools.execute', '执行带模型响应身份的完整请求', LoopToolsConfig, [['toolRequests', 'modelResponse', true, ModelResponseSchema]], [['results', 'toolResults', true, results]], async (config, inputs, ctx) => {
      const response = ModelResponseSchema.parse(inputs.toolRequests), tools = LoopToolsConfig.parse(config);
      if (!ctx.tools.executeBatch) throw new Error('TOOL_BATCH_HANDLE');
      return { outputs: { results: JSON.parse(JSON.stringify(await ctx.tools.executeBatch(response, response.message.tool_calls, tools.bindings))) }, exit: 'next', stateChanges: [] };
    }),
    create('messages.appendToolResults', '这一圈新增的几条消息', EmptyConfig, [['response', 'modelResponse', true, ModelResponseSchema], ['results', 'toolResults', true, results]], [['messages', 'messages', true, messages]], (_config, inputs, ctx) => {
      if (!ctx.tools.appendResults) throw new Error('TOOL_APPEND_HANDLE');
      return { outputs: { messages: JSON.parse(JSON.stringify(ctx.tools.appendResults(ModelResponseSchema.parse(inputs.response), results.parse(inputs.results)))) }, exit: 'next', stateChanges: [] };
    }),
    create('history.read', '读取显式循环历史', StateConfig, [['messages', 'messages', true, messages]], [['messages', 'messages', true, messages]], pass),
    create('branch.tools', '是否有工具请求', EmptyConfig, [['toolRequests', 'modelResponse', true, ModelResponseSchema]], [], (_config, inputs) => ({ outputs: {}, exit: (ModelResponseSchema.parse(inputs.toolRequests).message.tool_calls?.length ?? 0) > 0 ? 'true' : 'false', stateChanges: [] }), ['true', 'false'])
  ];
}
type TeachingPort = [string, import('@agent-learning/contracts').PortDefinition['dataType'], boolean, z.ZodType];
