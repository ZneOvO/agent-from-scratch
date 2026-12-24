import { z } from 'zod';
import { CANVAS_VERSION, FlowSpecSchema, IdSchema, InputConsumptionSchema, JsonObjectSchema, JsonValueSchema, MessageSchema, ModelResponseSchema, NextTaskIntentSchema, PERMISSION_COMPONENT, PERMISSION_PORT, SaveAcknowledgementSchema, SessionHistorySchema, SessionInputSchema, ToolResultSchema, SESSION_CONTROL_VERSION } from '@agent-learning/contracts';
import type { CanvasPort, CapabilityContext, CapabilityExecutor, CapabilityRegistration, JsonObject, JsonValue, PortDefinition, TeachingComponent, Validator } from '@agent-learning/contracts';
import { javascriptLiteral } from './schema';
import { presentation, publicSchema } from './metadata';

/**
 * 会话组件在画布上长什么样。只登记学习者要接的口：回执、版本号、读取记录这些不露。
 * 执行出口在这里也是一种口，所以出口不能和数据口重名。第 1–4 关的组件箱里没有它们（见 teaching.ts 的 CANVAS_COMPONENTS）。
 */
const port = (name: string, direction: CanvasPort['direction'], type: CanvasPort['type'], required = false): CanvasPort => ({ name, direction, type, required });
const card = (kind: string, title: string, ports: CanvasPort[]): TeachingComponent => ({ kind, version: CANVAS_VERSION, title, minimumLevel: 5, ports });
export const SESSION_COMPONENTS: readonly TeachingComponent[] = [
  card('session.save', '保存会话', [port('response', 'input', 'response', true), port('results', 'input', 'toolResults'), port('enter', 'input', 'control'), port('next', 'output', 'control')]),
  card('session.load', '载入会话', [port('history', 'output', 'messages')]),
  card('session.readSupplements', '读取补充', [port('supplements', 'output', 'supplements'), port('enter', 'input', 'control'), port('take', 'output', 'control'), port('empty', 'output', 'control')]),
  card('session.nextTask', '检查下一任务', [port('response', 'input', 'response', true), port('enter', 'input', 'control'), port('task', 'output', 'control'), port('empty', 'output', 'control')]),
  // 第六关的三样。“检查用量”看的是循环自己记下的用量，那个口不画。
  card('context.check', '检查用量', [port('enter', 'input', 'control'), port('under', 'output', 'control'), port('over', 'output', 'control')]),
  card('context.split', '划分历史', [port('old', 'output', 'messages'), port('recent', 'output', 'messages'), port('enter', 'input', 'control'), port('next', 'output', 'control')]),
  card('context.update', '应用摘要', [port('summary', 'input', 'text', true), port('recent', 'input', 'messages', true), port('enter', 'input', 'control'), port('next', 'output', 'control')]),
  // 第七、八关各一样，插在“系统提示”和“消息组装”中间，只给数据。进出两个口都叫 system，靠方向分。
  card('skills.list', 'Skill 清单', [port('system', 'input', 'text', true), port('system', 'output', 'text', true)]),
  card('memory.notes', '长期记忆', [port('system', 'input', 'text', true), port('system', 'output', 'text', true)]),
  // 第九关一样，只给数据。交出来的单独算一种（permissions），只有 Tool Use 的“权限”收得下，见 teaching.ts。
  card(PERMISSION_COMPONENT.kind, '权限策略', [port(PERMISSION_PORT, 'output', 'permissions')]),
];
const Empty = z.strictObject({});
export const SessionControlConfig = z.strictObject({ flow: FlowSpecSchema, resultNodeId: IdSchema }).superRefine((config, ctx) => {
  const supported = ['messages.build', 'llm.call', 'state.write', 'branch', 'finish', 'session.load', 'session.save', 'session.readSupplements', 'session.nextTask'];
  const canvasSupported = ['input.current', 'input.history', 'system.prompt', 'tools.define', 'tools.execute', 'history.read', 'branch.tools', 'round.context', 'round.append'];
  if (config.flow.nodes.some(node => !supported.includes(node.kind) && !(canvasSupported.includes(node.kind) && node.version === CANVAS_VERSION)) || config.flow.nodes.find(node => node.id === config.resultNodeId)?.kind !== 'finish') ctx.addIssue({ code: 'custom', message: 'SESSION_CONTROL_FLOW: supported primitives and actual finish required' });
  const has = (kind: string) => config.flow.nodes.some(node => node.kind === kind && node.version === SESSION_CONTROL_VERSION);
  if (!has('session.load') || !has('session.save') || !has('session.readSupplements') || !has('session.nextTask')) ctx.addIssue({ code: 'custom', message: 'SESSION_CONTROL_COMPONENT: reward must include every session primitive' });
});
function session(context: CapabilityContext) {
  if (!context.session) throw Object.assign(new Error('Controlled session handle required'), { diagnostic: { code: 'SESSION_PORT_REQUIRED', source: 'configuration', severity: 'error', message: 'Session capability requires the platform run-scoped port.', path: [], retryable: false } });
  return context.session;
}
export function step(outputs: unknown, exit = 'next') { return { outputs: JsonObjectSchema.parse(outputs), exit, stateChanges: [] }; }
type Port = [string, PortDefinition['dataType'], boolean, z.ZodType];
/** config：组件的设置。会话组件都没有设置，上下文组件有。 */
export function registration(id: string, title: string, inputs: Port[], outputs: Port[], execute: CapabilityExecutor, exits = ['next'], config: z.ZodType = Empty): CapabilityRegistration {
  const validator = (schema: z.ZodType): Validator<JsonValue> => ({ safeParse(value) { const result = schema.safeParse(value); return result.success ? JsonValueSchema.safeParse(value) : result; } });
  const ports = (entries: Port[]) => entries.map(([name, dataType, required, schema]) => ({ name, dataType, required, schema: publicSchema(schema) }));
  const configSchema = publicSchema(config);
  return {
    definition: { id, version: SESSION_CONTROL_VERSION, kind: 'primitive', title, description: title, configSchema, inputs: ports(inputs), outputs: ports(outputs), exits, requiredModelCapabilities: [], presentation: presentation(configSchema) },
    configValidator: config as Validator<JsonObject>, inputValidators: Object.fromEntries(inputs.map(([name, , , schema]) => [name, validator(schema)])), outputValidators: Object.fromEntries(outputs.map(([name, , , schema]) => [name, validator(schema)])), execute,
    projectNode(node, context) {
      const values = Object.entries(context.inputExpressions).map(([key, expression]) => `${JSON.stringify(key)}: ${expression}`).join(', ');
      return { code: `return await helpers.step(${JSON.stringify(node.kind)}, ${JSON.stringify(node.version)}, ${javascriptLiteral(node.config)}, { ${values} }, context);`, outputExpressions: Object.fromEntries(outputs.map(([name]) => [name, `outputs.${name}`])) };
    }
  };
}
export function sessionRegistrations(): CapabilityRegistration[] {
  const load = registration('session.load', '载入所选会话完整历史', [], [['history', 'messages', true, z.array(MessageSchema)], ['head', 'json', true, SessionHistorySchema]], async (_config, _inputs, context) => {
    const handle = session(context), head = await handle.load();
    // 压缩过的会话，交出去的是摘要和后面的对话；没压缩过，就是整段对话。
    return step({ history: handle.context ? await handle.context.read() : head.messages, head });
  });
  const save = registration('session.save', '持久保存完整问答或完整工具组', [['response', 'modelResponse', true, ModelResponseSchema], ['results', 'toolResults', false, z.array(ToolResultSchema)]], [['acknowledgement', 'json', true, SaveAcknowledgementSchema], ['revision', 'number', true, z.number().int().positive()]], async (_config, inputs, context) => { const acknowledgement = await session(context).save(ModelResponseSchema.parse(inputs.response), inputs.results === undefined ? undefined : z.array(ToolResultSchema).parse(inputs.results)); return step({ acknowledgement, revision: acknowledgement.revision }); });
  // 读取补充：什么都不用接，自己看她刚说完那段以后客人补了什么。交出来的单独算一种（supplements），只有“更新本轮上下文”收得下。
  // 出口不能和口同名，画布上分不清。
  const read = registration('session.readSupplements', '看客人刚补了什么', [], [['supplements', 'supplements', true, z.array(MessageSchema)], ['inputs', 'json', true, z.array(SessionInputSchema)], ['consumption', 'json', true, InputConsumptionSchema]], async (_config, _inputs, context) => { const output = await session(context).readSupplements(); return step(output, output.inputs.length ? 'take' : 'empty'); }, ['take', 'empty']);
  const next = registration('session.nextTask', '正常完成且保存确认后产生接续意图', [['response', 'modelResponse', true, ModelResponseSchema]], [['intent', 'json', true, NextTaskIntentSchema.nullable()]], async (_config, inputs, context) => { const intent = await session(context).nextTask(ModelResponseSchema.parse(inputs.response)); return step({ intent }, intent ? 'task' : 'empty'); }, ['task', 'empty']);
  const control = registration('session.control', '实际通过的会话与运行控制（可展开）', [], [['result', 'json', true, JsonValueSchema]], () => step({ result: null }, 'done'), ['done']);
  control.definition.kind = 'composite'; control.definition.configSchema = publicSchema(SessionControlConfig); control.definition.presentation = presentation(control.definition.configSchema);
  control.configValidator = { safeParse(value) { const result = SessionControlConfig.safeParse(value); return result.success ? JsonObjectSchema.safeParse(value) : result; } };
  delete control.execute;
  control.expand = raw => { const config = SessionControlConfig.parse(raw); return { flow: structuredClone(config.flow), inputTargets: {}, outputSources: { result: { nodeId: config.resultNodeId, port: 'result' } }, exitSources: { done: [{ nodeId: config.resultNodeId, exit: 'done' }] } }; };
  return [load, save, read, next, control];
}
