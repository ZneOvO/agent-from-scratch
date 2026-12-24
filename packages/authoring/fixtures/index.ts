import { CANVAS_VERSION, INITIAL_LEVEL_LIMITS, JsonObjectSchema, VERSIONS } from '@agent-learning/contracts';
import type { BuildRules, FixedInput, FlowSpec, JsonObject, NodeSpec, SolutionSpec } from '@agent-learning/contracts';
import { createCapabilityRegistry } from '../../capabilities/src/index';

export const fixtureInput: FixedInput = { inputVersion: '1.0.0', task: { prompt: 'Hello', url: 'https://example.com/' }, messages: [{ role: 'user', content: 'Read https://example.com/' }], conversationRevisionId: null, conversationGeneration: null };
export const modelConfig: JsonObject = { bindingId: 'model', maxOutputTokens: 512, tools: [], requiredCapabilities: [] };
export const toolSchema = { type: 'object', properties: { url: { type: 'string' } }, required: ['url'], additionalProperties: false } as const;
export const toolModelConfig: JsonObject = { ...modelConfig, tools: [{ type: 'function', function: { name: 'read_webpage', description: 'Read the page at url', parameters: JsonObjectSchema.parse(toolSchema) } }], requiredCapabilities: ['toolCalls'] };
export const toolExecuteConfig: JsonObject = { bindings: [{ name: 'read_webpage', bindingId: 'web', parameters: JsonObjectSchema.parse(toolSchema) }] };
export function node(id: string, kind: string, config: JsonObject = {}, inputs: NodeSpec['inputs'] = {}): NodeSpec { return { id, kind, version: VERSIONS.capability, config: structuredClone(config), inputs }; }
/** 画布那一套版本的组件：工具、判断、本轮新增上下文只有这一套。 */
export const canvasNode = (...args: Parameters<typeof node>): NodeSpec => ({ ...node(...args), version: CANVAS_VERSION });
export function chain(nodes: NodeSpec[]): FlowSpec { return { entryNodeId: nodes[0]!.id, nodes, edges: nodes.slice(0, -1).map((item, index) => ({ from: item.id, exit: 'next', to: nodes[index + 1]!.id })) }; }
export function solution(flow: FlowSpec, withTool = false): SolutionSpec {
  return { schemaVersion: '1.0.0', entryAgentId: 'main', agents: [{ id: 'main', role: 'main', flow }], bindings: [{ bindingId: 'model', kind: 'model', endpoint: 'https://example.com/v1', model: 'test-only-model', options: {} }, ...(withTool ? [{ bindingId: 'web', kind: 'tool' as const, tool: 'read_webpage', version: '1.0.0', schema: { type: 'object' as const, properties: { url: { type: 'string' as const } }, required: ['url'], additionalProperties: false } }] : [])] };
}
export function fixtureRules(internalLoop = false): BuildRules {
  return { availableCapabilities: createCapabilityRegistry().listDefinitions().map(definition => ({ id: definition.id, version: definition.version })), editableSlots: [{ slotId: 'flow', path: ['agents', '0', 'flow'], label: 'Flow', control: 'flow' }, { slotId: 'bindings', path: ['bindings'], label: 'Bindings', control: 'json' }], limits: { ...INITIAL_LEVEL_LIMITS['call-tools'], ...(internalLoop ? { maxModelCalls: 4, maxToolCalls: 4, maxDurationMs: 180_000 } : {}) }, allowedBindingKinds: ['model', 'tool'], allowedTools: [{ id: 'read_webpage', version: '1.0.0' }], maxAgents: 1 };
}
export function connectModelFixture(): SolutionSpec {
  return solution(chain([node('messages', 'messages.build', { mode: 'compose', autoHistory: false }, { currentInput: { kind: 'input', path: ['task', 'prompt'] } }), node('call', 'llm.call', modelConfig, { messages: { kind: 'output', nodeId: 'messages', port: 'messages' } }), node('finish', 'finish', {}, { value: { kind: 'output', nodeId: 'call', port: 'text' } })]));
}
export function composeMessagesFixture(): SolutionSpec {
  const spec = connectModelFixture();
  spec.agents[0]!.flow.nodes[0]!.inputs = { system: { kind: 'constant', value: 'Keep roles and order.' }, history: { kind: 'constant', value: [{ role: 'user', content: 'First question' }, { role: 'assistant', content: 'First answer' }] }, currentInput: { kind: 'input', path: ['task', 'prompt'] } };
  return spec;
}
export function compositeFixture(): SolutionSpec {
  return solution(chain([node('conversation', 'conversation.call', { messages: { mode: 'compose', autoHistory: false }, model: modelConfig }, { currentInput: { kind: 'input', path: ['task', 'prompt'] } }), node('finish', 'finish', {}, { value: { kind: 'output', nodeId: 'conversation', port: 'text' } })]));
}
export function callToolsFixture(): SolutionSpec {
  return solution(chain([node('messages', 'messages.build', { mode: 'provided', autoHistory: false }, { messages: { kind: 'input', path: ['messages'] } }), node('call', 'llm.call', toolModelConfig, { messages: { kind: 'output', nodeId: 'messages', port: 'messages' } }), canvasNode('execute', 'tools.execute', toolExecuteConfig, { toolRequests: { kind: 'output', nodeId: 'call', port: 'response' } }), node('finish', 'finish', {}, { value: { kind: 'output', nodeId: 'execute', port: 'results' } })]), true);
}
/**
 * 一圈一圈叫模型的循环，和第四关学的是一个形状：她的话（said）和工具结果（got）各加一样进本轮新增上下文（round），
 * 转回来时一起接在循环消息后面（write），清空（empty），再叫一次。
 */
export function toolLoopFixture(): SolutionSpec {
  const output = (nodeId: string, port: string) => ({ kind: 'output' as const, nodeId, port });
  const update = (id: string, content: ReturnType<typeof output>) => canvasNode(id, 'round.append', { key: 'round', operation: 'append' }, { content });
  const flow: FlowSpec = { entryNodeId: 'init', nodes: [
    node('init', 'state.write', { key: 'messages', operation: 'set' }, { value: { kind: 'input', path: ['messages'] } }),
    node('empty', 'state.write', { key: 'round', operation: 'set' }, { value: { kind: 'constant', value: [] } }),
    node('call', 'llm.call', toolModelConfig, { messages: { kind: 'state', key: 'messages' } }),
    update('said', output('call', 'response')),
    canvasNode('branch', 'branch.tools', {}, { toolRequests: output('call', 'response') }),
    canvasNode('execute', 'tools.execute', toolExecuteConfig, { toolRequests: output('call', 'response') }),
    update('got', output('execute', 'results')),
    canvasNode('round', 'round.context', { key: 'round', operation: 'set' }, { messages: { kind: 'state', key: 'round' } }),
    node('write', 'state.write', { key: 'messages', operation: 'append' }, { value: output('round', 'messages') }),
    node('finish', 'finish', {}, { value: output('call', 'text') })
  ], edges: [{ from: 'init', exit: 'next', to: 'empty' }, { from: 'empty', exit: 'next', to: 'call' }, { from: 'call', exit: 'next', to: 'said' }, { from: 'said', exit: 'next', to: 'branch' }, { from: 'branch', exit: 'true', to: 'execute' }, { from: 'branch', exit: 'false', to: 'finish' }, { from: 'execute', exit: 'next', to: 'got' }, { from: 'got', exit: 'next', to: 'write' }, { from: 'write', exit: 'next', to: 'empty' }] };
  return solution(flow, true);
}
export function nestedLoopFixture(): SolutionSpec {
  const counter = (id: string, key: string, value: number) => node(id, 'state.write', { key, operation: 'set' }, { value: { kind: 'constant', value } });
  const condition = (id: string, key: string) => node(id, 'branch', { predicate: { kind: 'countCompare', input: 'value', operator: 'lt', value: 1 } }, { value: { kind: 'state', key } });
  return solution({ entryNodeId: 'init', nodes: [counter('init', 'outer', 0), condition('outer', 'outer'), counter('innerInit', 'inner', 0), condition('inner', 'inner'), counter('innerWrite', 'inner', 1), counter('outerWrite', 'outer', 1), node('finish', 'finish', {}, { value: { kind: 'state', key: 'outer' } })], edges: [{ from: 'init', exit: 'next', to: 'outer' }, { from: 'outer', exit: 'true', to: 'innerInit' }, { from: 'outer', exit: 'false', to: 'finish' }, { from: 'innerInit', exit: 'next', to: 'inner' }, { from: 'inner', exit: 'true', to: 'innerWrite' }, { from: 'inner', exit: 'false', to: 'outerWrite' }, { from: 'innerWrite', exit: 'next', to: 'inner' }, { from: 'outerWrite', exit: 'next', to: 'outer' }] });
}
