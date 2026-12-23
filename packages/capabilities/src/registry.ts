import { z } from 'zod';
import { AssistantMessageSchema, JsonObjectSchema, JsonValueSchema, MessageSchema, ModelResponseSchema, validateCapabilityRegistration, VERSIONS } from '@agent-learning/contracts';
import type { CapabilityDefinition, CapabilityExecutor, CapabilityRegistration, CapabilityRegistry, JsonObject, JsonSchema, JsonValue, PortDefinition, Validator } from '@agent-learning/contracts';
import { branch, buildMessages, callModel, finish, writeState } from './primitives';
import { BranchConfig, ConversationConfig, EmptyConfig, javascriptLiteral, MessagesConfig, ModelConfig, StateConfig } from './schema';
import { presentation, publicSchema } from './metadata';
import { contextRegistrations } from './context';
import { sessionRegistrations } from './session';
import { memoryRegistrations } from './memory';
import { roundRegistrations } from './round';
import { skillRegistrations } from './skills';
import { teachingRegistrations } from './teaching';
import { permissionRegistrations } from './permissions';
import { subagentRegistrations } from './subagents';

type Port = [string, PortDefinition['dataType'], boolean, Validator<unknown>, JsonSchema?];
const json = JsonValueSchema;
const messageList = z.array(MessageSchema);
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
  return [...definitions, composite, ...sessionRegistrations(), ...contextRegistrations(), ...skillRegistrations(), ...memoryRegistrations(), ...teachingRegistrations(primitive), ...roundRegistrations(primitive), ...permissionRegistrations(primitive), ...subagentRegistrations(primitive)];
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
