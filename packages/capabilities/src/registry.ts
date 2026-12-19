import { z } from 'zod';
import { AssistantMessageSchema, JsonObjectSchema, JsonValueSchema, MessageSchema, ModelResponseSchema, ToolRequestSchema, ToolResultSchema, TOOL_LOOP_VERSION, validateCapabilityRegistration, VERSIONS } from '@agent-learning/contracts';
import type { CapabilityDefinition, CapabilityExecutor, CapabilityRegistration, CapabilityRegistry, JsonObject, JsonSchema, JsonValue, PortDefinition, Validator } from '@agent-learning/contracts';
import { appendLoopToolResults, appendToolResults, branch, buildMessages, callModel, executeLoopTools, executeTools, extractLoopRequests, extractRequests, finish, writeState } from './primitives';
import { BranchConfig, ConversationConfig, EmptyConfig, javascriptLiteral, LoopToolsConfig, MessagesConfig, ModelConfig, StateConfig, ToolLoopConfig, ToolsConfig } from './schema';
import { presentation, publicSchema } from './metadata';
import { contextRegistrations } from './context';
import { sessionRegistrations } from './session';
import { memoryRegistrations } from './memory';
import { skillRegistrations } from './skills';
import { teachingRegistrations } from './teaching';
import { permissionRegistrations } from './permissions';
import { subagentRegistrations } from './subagents';

type Port = [string, PortDefinition['dataType'], boolean, Validator<unknown>, JsonSchema?];
const json = JsonValueSchema;
const messageList = z.array(MessageSchema);
const toolRequests = z.array(ToolRequestSchema);
const toolResults = z.array(ToolResultSchema);
function jsonValidator(validator: Validator<unknown>): Validator<JsonValue> {
  return { safeParse(value) { const checked = validator.safeParse(value); return checked.success ? JsonValueSchema.safeParse(value) : checked; } };
}
function objectValidator(validator: Validator<unknown>): Validator<JsonObject> {
  return { safeParse(value) { const checked = validator.safeParse(value); return checked.success ? JsonObjectSchema.safeParse(value) : checked; } };
}

function primitive(id: string, title: string, configValidator: Validator<unknown>, inputs: Port[], outputs: Port[], execute: CapabilityExecutor, exits = ['next'], configSchema: JsonSchema = publicSchema(configValidator)): CapabilityRegistration {
  const convert = (ports: Port[]): PortDefinition[] => ports.map(([name, dataType, required, validator, schema]) => ({ name, dataType, required, schema: schema ?? publicSchema(validator) }));
  return {
    definition: { id, version: VERSIONS.capability, kind: 'primitive', title, description: title, configSchema, inputs: convert(inputs), outputs: convert(outputs), exits, requiredModelCapabilities: [], presentation: presentation(configSchema) },
    configValidator: objectValidator(configValidator), inputValidators: Object.fromEntries(inputs.map(([name, _type, _required, validator]) => [name, jsonValidator(validator)])), outputValidators: Object.fromEntries(outputs.map(([name, _type, _required, validator]) => [name, jsonValidator(validator)])), execute,
    projectNode(node, context) {
      const config = javascriptLiteral(node.config, 2);
      const expressions = Object.entries(context.inputExpressions).map(([port, expression]) => `${JSON.stringify(port)}: ${expression}`).join(', ');
      return { code: `return await helpers.step(${JSON.stringify(node.kind)}, ${JSON.stringify(node.version)}, ${config}, { ${expressions} }, context);`, outputExpressions: Object.fromEntries(outputs.map(([port]) => [port, `result.outputs[${JSON.stringify(port)}]`])) };
    }
  };
}

export function builtinRegistrations(): CapabilityRegistration[] {
  const definitions = [
    primitive('messages.build', '按角色和顺序组装消息', MessagesConfig, [['messages', 'messages', false, messageList], ['system', 'string', false, z.string()], ['history', 'messages', false, messageList], ['currentInput', 'string', false, z.string()]], [['messages', 'messages', true, messageList]], buildMessages),
    primitive('llm.call', '调用模型一次', ModelConfig, [['messages', 'messages', true, messageList]], [['response', 'modelResponse', true, ModelResponseSchema], ['message', 'json', true, AssistantMessageSchema], ['text', 'string', true, z.string()]], callModel),
    primitive('tools.requests', '读取完整模型工具请求', EmptyConfig, [['response', 'modelResponse', true, ModelResponseSchema]], [['requests', 'toolRequests', true, toolRequests]], extractRequests),
    primitive('tools.execute', '显式执行工具请求', ToolsConfig, [['requests', 'toolRequests', true, toolRequests]], [['results', 'toolResults', true, toolResults]], executeTools),
    primitive('messages.appendToolResults', '显式追加工具请求和关联结果', EmptyConfig, [['messages', 'messages', true, messageList], ['assistant', 'json', true, AssistantMessageSchema], ['results', 'toolResults', true, toolResults]], [['messages', 'messages', true, messageList]], appendToolResults),
    primitive('state.write', '显式写入当前角色状态', StateConfig, [['value', 'json', false, json]], [['value', 'json', true, json]], writeState),
    primitive('branch', '有限谓词分支', BranchConfig, [['value', 'json', true, json]], [['value', 'json', true, json]], branch, ['true', 'false']),
    primitive('finish', '结束并提供产物', EmptyConfig, [['value', 'json', false, json]], [['result', 'json', true, json]], finish, ['done'])
  ];
  const composite = primitive('conversation.call', '消息组装后调用一次模型（可展开）', ConversationConfig, definitions[0]!.definition.inputs.map(port => [port.name, port.dataType, port.required, definitions[0]!.inputValidators[port.name]!, port.schema]), definitions[1]!.definition.outputs.map(port => [port.name, port.dataType, port.required, definitions[1]!.outputValidators[port.name]!, port.schema]), finish);
  composite.definition.kind = 'composite';
  delete composite.execute;
  composite.expand = raw => {
    const config = ConversationConfig.parse(raw);
    return {
      flow: { entryNodeId: 'messages', nodes: [{ id: 'messages', kind: 'messages.build', version: VERSIONS.capability, config: JsonObjectSchema.parse(config.messages), inputs: {} }, { id: 'call', kind: 'llm.call', version: VERSIONS.capability, config: JsonObjectSchema.parse(config.model), inputs: { messages: { kind: 'output', nodeId: 'messages', port: 'messages' } } }], edges: [{ from: 'messages', exit: 'next', to: 'call' }] },
      inputTargets: Object.fromEntries(composite.definition.inputs.map(port => [port.name, [{ nodeId: 'messages', port: port.name }]])),
      outputSources: Object.fromEntries(composite.definition.outputs.map(port => [port.name, { nodeId: 'call', port: port.name }])),
      exitSources: { next: [{ nodeId: 'call', exit: 'next' }] }
    };
  };
  const versioned = (registration: CapabilityRegistration) => { registration.definition.version = TOOL_LOOP_VERSION; return registration; };
  const loopRequests = versioned(primitive('tools.requests', '检查完整模型响应并读取工具请求', EmptyConfig, [['response', 'modelResponse', true, ModelResponseSchema]], [['requests', 'toolRequests', true, toolRequests]], extractLoopRequests));
  const loopExecute = versioned(primitive('tools.execute', '按顺序处理本批工具请求', LoopToolsConfig, [['response', 'modelResponse', true, ModelResponseSchema], ['requests', 'toolRequests', true, toolRequests]], [['results', 'toolResults', true, toolResults]], executeLoopTools));
  loopExecute.definition.presentation.fields = loopExecute.definition.presentation.fields.map(field => field.path === 'maxRequests' ? { ...field, help: '每响应最多两个，整次最多处理四个请求；可关联的参数错误也占一次额度。' } : field);
  const loopAppend = versioned(primitive('messages.appendToolResults', '一次回传原助手消息和完整正文结果', EmptyConfig, [['messages', 'messages', true, messageList], ['response', 'modelResponse', true, ModelResponseSchema], ['results', 'toolResults', true, toolResults]], [['messages', 'messages', true, messageList]], appendLoopToolResults));
  const loop = versioned(primitive('tool.loop', '实际通过的工具循环（可展开）', ToolLoopConfig, [], [['result', 'json', true, json]], finish, ['done']));
  loop.definition.kind = 'composite';
  delete loop.execute;
  loop.expand = raw => {
    const config = ToolLoopConfig.parse(raw);
    return { flow: structuredClone(config.flow), inputTargets: {}, outputSources: { result: { nodeId: config.resultNodeId, port: 'result' } }, exitSources: { done: [{ nodeId: config.resultNodeId, exit: 'done' }] } };
  };
  return [...definitions, composite, loopRequests, loopExecute, loopAppend, loop, ...sessionRegistrations(), ...contextRegistrations(), ...skillRegistrations(), ...memoryRegistrations(), ...teachingRegistrations(primitive), ...permissionRegistrations(primitive), ...subagentRegistrations(primitive)];
}

/** Mutable registration occurs only at construction; production has no test fixture registrations. */
export class StaticCapabilityRegistry implements CapabilityRegistry {
  private readonly registrations: Map<string, CapabilityRegistration>;
  constructor(registrations: CapabilityRegistration[]) {
    this.registrations = new Map();
    for (const registration of registrations) {
      const diagnostics = validateCapabilityRegistration(registration);
      if (diagnostics.length) throw new Error(diagnostics.map(diagnostic => diagnostic.code).join(', '));
      const key = `${registration.definition.id}@${registration.definition.version}`;
      if (this.registrations.has(key)) throw new Error(`DUPLICATE_CAPABILITY: ${key}`);
      this.registrations.set(key, registration);
    }
  }
  getRegistration(id: string, version: string): CapabilityRegistration | undefined { return this.registrations.get(`${id}@${version}`); }
  getDefinition(id: string, version: string): CapabilityDefinition | undefined { return this.getRegistration(id, version)?.definition; }
  listDefinitions(): CapabilityDefinition[] { return [...this.registrations.values()].map(registration => structuredClone(registration.definition)); }
}
export function createCapabilityRegistry(): CapabilityRegistry { return new StaticCapabilityRegistry(builtinRegistrations()); }
