// OpenAI 的 Responses 接口（/v1/responses）。GPT-5.4 起，Chat Completions 上开着思考就不能用工具，所以 OpenAI 走这里。
// 依据见 docs/research/thinking-mode.md。不让 OpenAI 存对话（store: false），每次把整段对话带上。
import { z } from 'zod';
import type { JsonObject, Message, ModelBinding, ModelRequest } from '@agent-learning/contracts';
import { IntegrationFault, lengthComplaint, providerFailure } from './errors';
import type { Redactor } from './redaction';
import type { Reply } from './reply';

const RESPONSES_ORIGINS: readonly string[] = ['https://api.openai.com'];
export const usesResponses = (binding: Pick<ModelBinding, 'endpoint'>): boolean => RESPONSES_ORIGINS.includes(new URL(binding.endpoint).origin);

type AssistantMessage = Extract<Message, { role: 'assistant' }>;
const object = (value: unknown): JsonObject => value && typeof value === 'object' && !Array.isArray(value) ? value as JsonObject : {};
const string = (value: unknown): string => typeof value === 'string' ? value : '';
/** 一条输出消息的正文。模型拒绝回答时，文字在 refusal 里。 */
const messageText = (item: JsonObject): string => (Array.isArray(item.content) ? item.content : []).map(part => string(object(part).text) || string(object(part).refusal)).join('');
/** 中途说明（commentary）不是回答，和思考放在一起显示。 */
const isCommentary = (item: JsonObject): boolean => item.phase === 'commentary';
/** 存下的原始输出和这条消息还是同一回事。消息被改过、或者密钥被抹掉过，就不能再用原始输出。 */
function matches(message: AssistantMessage, items: readonly JsonObject[]): boolean {
  const answer = items.filter(item => item.type === 'message' && !isCommentary(item)).map(messageText).join(''), calls = items.filter(item => item.type === 'function_call');
  return answer === (message.content ?? '') && calls.length === (message.tool_calls?.length ?? 0) && calls.every((item, index) => { const call = message.tool_calls![index]!; return item.call_id === call.id && item.name === call.function.name && item.arguments === call.function.arguments; });
}
/**
 * 对话换成 Responses 的输入。模型的消息优先用当时的原始输出：思考、工具请求要按原来的顺序成对传回，少一半就报错。
 * 没有原始输出（从别的服务换过来）就按文字和工具请求重新写，不带别家的思考。
 */
function responsesInput(messages: readonly Message[]): JsonObject[] {
  return messages.flatMap((message): JsonObject[] => {
    if (message.role === 'tool') return [{ type: 'function_call_output', call_id: message.tool_call_id, output: message.content }];
    if (message.role !== 'assistant') return [{ role: message.role, content: message.content }];
    const items = (message.output_items ?? []).map(object);
    if (items.length && matches(message, items)) return items;
    return [...message.content ? [{ role: 'assistant', content: message.content }] : [], ...(message.tool_calls ?? []).map(call => ({ type: 'function_call', call_id: call.id, name: call.function.name, arguments: call.function.arguments }))];
  });
}
/** 选了思考模式或强度才发。没选就不发：型号可能根本不会思考，发了会报错。summary 要的是思考摘要，OpenAI 不给原文。 */
function reasoning(binding: ModelBinding, summary: boolean): JsonObject {
  const { thinking, reasoningEffort } = binding.options;
  if (thinking === 'disabled') return { reasoning: { effort: 'none' } };
  return thinking || reasoningEffort ? { reasoning: { effort: reasoningEffort ?? 'medium', ...(summary ? { summary: 'auto' } : {}) } } : {};
}
export function responsesBody(binding: ModelBinding, request: ModelRequest, summary = true): string {
  return JSON.stringify({ model: binding.model, input: responsesInput(request.messages), stream: true, store: false, max_output_tokens: request.maxOutputTokens,
    // strict 不写的话，接口会自己试着改成严格模式。学习者写的参数说明要原样生效。
    ...(request.tools.length ? { tools: request.tools.map(tool => ({ type: 'function', name: tool.function.name, description: tool.function.description, parameters: tool.function.parameters, strict: false })) } : {}),
    ...(request.requiredCapabilities.includes('jsonOutput') ? { text: { format: { type: 'json_object' } } } : {}),
    ...(binding.options.temperature === undefined ? {} : { temperature: binding.options.temperature }),
    ...(binding.options.topP === undefined ? {} : { top_p: binding.options.topP }),
    ...reasoning(binding, summary) });
}

const count = z.number().int().nonnegative(), index = z.number().int().nonnegative(), item = z.record(z.string(), z.json());
const ended = z.object({ response: z.object({ incomplete_details: z.object({ reason: z.string().nullable().optional() }).nullable().optional(), error: z.object({ code: z.string().nullable().optional() }).nullable().optional(),
  usage: z.object({ input_tokens: count, output_tokens: count, total_tokens: count.nullable().optional(), output_tokens_details: z.object({ reasoning_tokens: count.nullable().optional() }).nullable().optional() }).nullable().optional() }) });
const events = {
  item: z.object({ output_index: index, item }), delta: z.object({ output_index: index, delta: z.string() }), part: z.object({ summary_index: index }), ended,
  error: z.object({ code: z.string().nullable().optional(), error: z.object({ code: z.string().nullable().optional() }).nullable().optional() }),
};
/** 流里报的错没有 HTTP 状态码，按错误码归到已有的几类。 */
function streamFailure(code: string | null | undefined): IntegrationFault {
  return new IntegrationFault(providerFailure(code === 'rate_limit_exceeded' ? 429 : !code || code === 'server_error' ? 500 : 400, code ?? undefined, lengthComplaint({ code: code ?? undefined })));
}
/** 读一次回复。每个事件调用一次，返回 true 就是收完了。不认识的事件跳过：接口会不断加新的。 */
export function responsesReader(reply: Reply, redactor: Redactor, invalid: () => Error): (event: unknown) => boolean {
  const items = new Map<number, JsonObject>(), commentary = new Set<number>();
  const parse = <T>(schema: z.ZodType<T>, event: unknown): T => { const parsed = schema.safeParse(event); if (!parsed.success) throw invalid(); return parsed.data; };
  const say = (event: unknown) => { const { output_index, delta } = parse(events.delta, event); if (commentary.has(output_index)) reply.think(delta, 'reasoning'); else reply.say(delta); };
  function close(event: unknown, reason: (value: z.infer<typeof ended>['response']) => string) {
    const { response } = parse(events.ended, event), spent = response.usage?.output_tokens_details?.reasoning_tokens ?? null, all = [...items.entries()].sort(([a], [b]) => a - b).map(([, value]) => value);
    if (response.usage) reply.usage({ inputTokens: response.usage.input_tokens, outputTokens: response.usage.output_tokens, totalTokens: response.usage.total_tokens ?? null, ...(spent === null ? {} : { reasoningTokens: spent }) });
    // 思考后面一定要跟着回答或工具请求，没写完的不能传回去。抹掉过内容的加密思考也不能用。
    const clean = redactor.redact(all) as JsonObject[], intact = all.every((value, at) => value.encrypted_content === clean[at]!.encrypted_content);
    const ending = reason(response); if (ending !== 'length' && all.length && all.at(-1)!.type !== 'reasoning' && intact) reply.keep(clean, spent ?? 0);
    reply.finish(ending); return true;
  }
  return event => {
    switch (object(event).type) {
      case 'response.output_item.added': {
        const { output_index, item } = parse(events.item, event); if (isCommentary(item)) commentary.add(output_index);
        if (item.type === 'function_call') reply.tool(output_index, { id: string(item.call_id), name: string(item.name), arguments: string(item.arguments) });
        return false;
      }
      case 'response.output_item.done': {
        const { output_index, item } = parse(events.item, event); items.set(output_index, item);
        // 参数以最后这份为准：前面一片一片到的是它的开头，缺的补上。
        if (item.type === 'function_call') { const seen = reply.argumentsOf(output_index), full = string(item.arguments); if (!full.startsWith(seen)) throw invalid(); reply.tool(output_index, { id: string(item.call_id), name: string(item.name), arguments: full.slice(seen.length) }); }
        return false;
      }
      case 'response.output_text.delta': case 'response.refusal.delta': say(event); return false;
      case 'response.reasoning_summary_part.added': if (parse(events.part, event).summary_index > 0) reply.think('\n\n', 'reasoning'); return false;
      case 'response.reasoning_summary_text.delta': case 'response.reasoning_text.delta': reply.think(parse(events.delta, event).delta, 'reasoning'); return false;
      case 'response.function_call_arguments.delta': { const { output_index, delta } = parse(events.delta, event); reply.tool(output_index, { arguments: delta }); return false; }
      case 'response.completed': return close(event, () => reply.hasTools() ? 'tool_calls' : 'stop');
      case 'response.incomplete': return close(event, response => response.incomplete_details?.reason === 'max_output_tokens' ? 'length' : response.incomplete_details?.reason ?? 'incomplete');
      case 'response.failed': throw streamFailure(parse(events.ended, event).response.error?.code);
      case 'error': { const { code, error } = parse(events.error, event); throw streamFailure(code ?? error?.code); }
      default: return false;
    }
  };
}
