import { z } from 'zod';
import { JsonObjectSchema, JsonValueSchema, MessageSchema, ModelResponseSchema, ToolRequestSchema, ToolResultSchema } from '@agent-learning/contracts';
import type { CapabilityExecutor, JsonValue, ModelResponse, StepResult } from '@agent-learning/contracts';
import { BranchConfig, MessagesConfig, ModelConfig, StateConfig } from './schema';

const messages = z.array(MessageSchema);
const requests = z.array(ToolRequestSchema);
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

function protocolFault(code: string, message: string, source: 'protocol' | 'limit' = 'protocol'): Error {
  return Object.assign(new Error(message), { diagnostic: { code, message, source, severity: 'error', path: [], retryable: false } });
}
/** 她这次的话能不能往下走：要完整、正常结束，工具请求的编号不能重。 */
export function checkResponse(value: unknown): ModelResponse {
  const response = ModelResponseSchema.parse(value);
  if (response.finishReason === 'length') throw protocolFault('MODEL_OUTPUT_LENGTH', 'Model output reached its public output limit.', 'limit');
  if (response.completion !== 'complete') throw protocolFault('MODEL_RESPONSE_INCOMPLETE', 'Incomplete responses cannot choose the successful no-tools branch.');
  if (!['stop', 'tool_calls'].includes(response.finishReason ?? '')) throw protocolFault('MODEL_FINISH_REASON', 'Model response has an unsupported completion reason.');
  const batch = response.message.tool_calls ?? [];
  if (new Set(batch.map(request => request.id)).size !== batch.length) throw protocolFault('DUPLICATE_TOOL_CALL_ID', 'Original request identities must be unique.');
  return response;
}

export const writeState: CapabilityExecutor = (raw, inputs) => {
  const config = StateConfig.parse(raw);
  if (config.operation === 'delete') return { outputs: { value: null }, exit: 'next', stateChanges: [{ operation: 'delete', key: config.key }] };
  if (config.operation === 'append') {
    const value = z.array(JsonValueSchema).parse(inputs.value);
    return { outputs: { value }, exit: 'next', stateChanges: [{ operation: 'append', key: config.key, value }] };
  }
  const value: JsonValue = JsonValueSchema.parse(inputs.value);
  return { outputs: { value }, exit: 'next', stateChanges: [{ operation: 'set', key: config.key, value }] };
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
