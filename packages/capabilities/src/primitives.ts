import { z } from 'zod';
import { AssistantMessageSchema, JsonObjectSchema, JsonValueSchema, MessageSchema, ModelResponseSchema, ToolRequestSchema, ToolResultSchema } from '@agent-learning/contracts';
import type { CapabilityExecutor, JsonValue, StepResult, ToolResult } from '@agent-learning/contracts';
import { BranchConfig, LoopToolsConfig, MessagesConfig, ModelConfig, parseArguments, StateConfig, ToolsConfig } from './schema';

const messages = z.array(MessageSchema);
const requests = z.array(ToolRequestSchema);
const results = z.array(ToolResultSchema);
function step(outputs: unknown, exit = 'next'): StepResult { return { outputs: JsonObjectSchema.parse(outputs), exit, stateChanges: [] }; }

export const buildMessages: CapabilityExecutor = (raw, inputs) => {
  const config = MessagesConfig.parse(raw);
  if (config.mode === 'provided') return step({ messages: structuredClone(messages.parse(inputs.messages)) });
  const history = inputs.history === undefined ? [] : messages.parse(inputs.history);
  const system = inputs.system === undefined ? undefined : z.string().parse(inputs.system);
  const currentInput = z.string().parse(inputs.currentInput);
  return step({ messages: [...(system === undefined ? [] : [{ role: 'system', content: system }]), ...structuredClone(history), { role: 'user', content: currentInput }] });
};

export const callModel: CapabilityExecutor = async (raw, inputs, context) => {
  const config = ModelConfig.parse(raw);
  const response = ModelResponseSchema.parse(await context.model.callModel({ ...config, messages: messages.parse(inputs.messages) }));
  return step({ response, message: response.message, text: response.message.content ?? '' });
};

export const extractRequests: CapabilityExecutor = (_config, inputs) => {
  const response = ModelResponseSchema.parse(inputs.response);
  if (response.completion !== 'complete') return step({ requests: [] });
  return step({ requests: structuredClone(response.message.tool_calls ?? []) });
};

function protocolFault(code: string, message: string, source: 'protocol' | 'limit' = 'protocol'): Error {
  return Object.assign(new Error(message), { diagnostic: { code, message, source, severity: 'error', path: [], retryable: false } });
}
export const extractLoopRequests: CapabilityExecutor = (_config, inputs) => {
  const response = ModelResponseSchema.parse(inputs.response);
  if (response.finishReason === 'length') throw protocolFault('MODEL_OUTPUT_LENGTH', 'Model output reached its public output limit.', 'limit');
  if (response.completion !== 'complete') throw protocolFault('MODEL_RESPONSE_INCOMPLETE', 'Incomplete responses cannot choose the successful no-tools branch.');
  if (!['stop', 'tool_calls'].includes(response.finishReason ?? '')) throw protocolFault('MODEL_FINISH_REASON', 'Model response has an unsupported completion reason.');
  const batch = response.message.tool_calls ?? [];
  if (new Set(batch.map(request => request.id)).size !== batch.length) throw protocolFault('DUPLICATE_TOOL_CALL_ID', 'Original request identities must be unique.');
  return step({ requests: structuredClone(batch) });
};
export const executeLoopTools: CapabilityExecutor = async (raw, inputs, context) => {
  const config = LoopToolsConfig.parse(raw);
  if (!context.tools.executeBatch) throw protocolFault('TOOL_BATCH_HANDLE', 'Controlled batch processing is unavailable.');
  return step({ results: await context.tools.executeBatch(ModelResponseSchema.parse(inputs.response), requests.parse(inputs.requests), config.bindings, config.maxRequests) });
};
export const appendLoopToolResults: CapabilityExecutor = (_config, inputs, context) => {
  if (!context.tools.appendResults) throw protocolFault('TOOL_APPEND_HANDLE', 'Controlled result group append is unavailable.');
  return step({ messages: context.tools.appendResults(ModelResponseSchema.parse(inputs.response), messages.parse(inputs.messages), results.parse(inputs.results)) });
};

function requestError(id: string, code: string, message: string): ToolResult {
  return { status: 'error', tool_call_id: id, error: { code, message, source: 'solution', severity: 'error', path: ['requests'], retryable: false } };
}

export const executeTools: CapabilityExecutor = async (raw, inputs, context) => {
  const config = ToolsConfig.parse(raw);
  const batch = requests.parse(inputs.requests);
  const duplicate = new Set(batch.map(request => request.id)).size !== batch.length;
  const preflight = batch.map(request => {
    const binding = config.bindings.find(candidate => candidate.name === request.function.name);
    if (batch.length > config.maxRequests) return requestError(request.id, 'TOO_MANY_TOOL_REQUESTS', `At most ${config.maxRequests} tool request(s) are allowed`);
    if (duplicate) return requestError(request.id, 'DUPLICATE_TOOL_CALL_ID', 'Tool request IDs must be unique');
    if (!binding) return requestError(request.id, 'UNKNOWN_TOOL', `Unknown tool: ${request.function.name}`);
    if (parseArguments(request.function.arguments, binding.parameters) === undefined) return requestError(request.id, 'TOOL_ARGUMENTS', 'Arguments do not match the declared tool schema');
    return null;
  });
  if (preflight.some(Boolean)) return step({ results: preflight.map((error, i) => error ?? requestError(batch[i]!.id, 'TOOL_BATCH_REJECTED', 'No requests execute when any request in the batch is invalid')) });
  const output: ToolResult[] = [];
  for (const request of batch) {
    context.signal.throwIfAborted();
    const binding = config.bindings.find(candidate => candidate.name === request.function.name)!;
    const result = ToolResultSchema.parse(await context.tools.invokeTool({ bindingId: binding.bindingId, request }));
    if (result.tool_call_id !== request.id) throw new Error('TOOL_RESULT_ID: tool result does not match its request');
    output.push(result);
  }
  return step({ results: output });
};

export const appendToolResults: CapabilityExecutor = (_config, inputs) => {
  const history = messages.parse(inputs.messages);
  const assistant = AssistantMessageSchema.parse(inputs.assistant);
  const toolResults = results.parse(inputs.results);
  const calls = assistant.tool_calls ?? [];
  const ids = new Set(calls.map(call => call.id));
  if (ids.size !== calls.length || new Set(toolResults.map(result => result.tool_call_id)).size !== toolResults.length || toolResults.length !== calls.length || toolResults.some(result => !ids.has(result.tool_call_id))) throw new Error('TOOL_RESULT_ID: every assistant request requires exactly one matching result');
  const ordered = calls.map(call => toolResults.find(result => result.tool_call_id === call.id)!);
  return step({ messages: [...structuredClone(history), assistant, ...ordered.map(result => ({ role: 'tool', tool_call_id: result.tool_call_id, content: JSON.stringify(result.status === 'success' ? result.value : { error: result.error }) }))] });
};

export const writeState: CapabilityExecutor = (raw, inputs) => {
  const config = StateConfig.parse(raw);
  const value: JsonValue = config.operation === 'set' ? JsonValueSchema.parse(inputs.value) : null;
  return { outputs: { value }, exit: 'next', stateChanges: [config.operation === 'set' ? { operation: 'set', key: config.key, value } : { operation: 'delete', key: config.key }] };
};

export const branch: CapabilityExecutor = (raw, inputs) => {
  const { predicate } = BranchConfig.parse(raw);
  const value = JsonValueSchema.parse(inputs.value);
  let matched: boolean;
  if (predicate.kind === 'hasToolRequests') matched = requests.parse(value).length > 0;
  else if (predicate.kind === 'resultStatus') {
    const result = ToolResultSchema.parse(value);
    matched = result.status === predicate.equals;
  } else {
    const count = Array.isArray(value) ? value.length : z.number().finite().parse(value);
    const compare = { eq: count === predicate.value, ne: count !== predicate.value, lt: count < predicate.value, lte: count <= predicate.value, gt: count > predicate.value, gte: count >= predicate.value };
    matched = compare[predicate.operator];
  }
  return step({ value }, matched ? 'true' : 'false');
};

export const finish: CapabilityExecutor = (_config, inputs) => step({ result: inputs.value ?? null }, 'done');
