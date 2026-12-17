// 模型适配器：检查请求、取 key、发请求、读流、留记录。接口有两种：OpenAI 用 Responses（./responses.ts），其余用 Chat Completions（这里）。
import { z } from 'zod';
import { ModelBindingSchema, ModelRequestSchema, ModelResponseSchema, measureContextCodePoints, type BindingDescription, type CredentialAuthorization, type ModelAdapter, type ModelBinding, type ModelRequest } from '@agent-learning/contracts';
import type { TransportCredentials } from './credential-access';
import type { EvidenceWriter } from './evidence';
import type { PublicResponse, PublicTransport } from './transport';
import { decodeUtf8, header, normalizePublicUrl, readBytes } from './transport';
import { createCall, timedSignal } from './call';
import { diagnostic, fault, IntegrationFault, lengthComplaint, providerFailure, safeFailure, type LengthComplaint } from './errors';
import { createReply, type Reply } from './reply';
import { responsesBody, responsesReader, usesResponses } from './responses';
import { chatMessages, thinkingParameters } from './thinking';
import { VERIFIED_MODEL_SERVICES } from './model-presets';
export { DEEPSEEK_SAMPLE } from './model-presets';
/** 小米 MiMo 的文档里只有 max_completion_tokens，没有 max_tokens。 */
const COMPLETION_TOKENS_ORIGINS: readonly string[] = ['https://api.xiaomimimo.com'];
/** 请求体。适配器和不带 key 的容量测算共用。 */
export function serializeModelRequestBody(binding: ModelBinding, request: ModelRequest): string { return usesResponses(binding) ? responsesBody(binding, request) : chatBody(binding, request); }
function chatBody(binding: ModelBinding, request: ModelRequest): string {
  return JSON.stringify({ model: binding.model, messages: chatMessages(binding, request.messages),
    stream: true, stream_options: { include_usage: true }, [COMPLETION_TOKENS_ORIGINS.includes(new URL(binding.endpoint).origin) ? 'max_completion_tokens' : 'max_tokens']: request.maxOutputTokens,
    ...(request.tools.length ? { tools: request.tools } : {}),
    ...(request.requiredCapabilities.includes('jsonOutput') ? { response_format: { type: 'json_object' } } : {}),
    ...(binding.options.temperature === undefined ? {} : { temperature: binding.options.temperature }),
    ...(binding.options.topP === undefined ? {} : { top_p: binding.options.topP }),
    ...thinkingParameters(binding) });
}
/** 只说明这个连接知道些什么，不拦没试过的服务：能不能用，由服务商的回复说了算。 */
export function describeChatBinding(binding: ModelBinding): BindingDescription {
  const parsed = ModelBindingSchema.safeParse(binding);
  if (!parsed.success) return { bindingId: binding.bindingId, capabilities: { streaming: 'unsupported', toolCalls: 'unknown', jsonOutput: 'unknown' }, diagnostics: [diagnostic('MODEL_CONFIGURATION', 'configuration', '请核对模型地址、型号及参数。', ['binding'])] };
  const url = new URL(binding.endpoint);
  const tried = VERIFIED_MODEL_SERVICES.some(service => new URL(service.endpoint).origin === url.origin && service.model === binding.model) ? 'known' : 'unknown';
  const diagnostics = [];
  try { normalizePublicUrl(binding.endpoint, url.origin); } catch (error) { diagnostics.push(safeFailure(error)); }
  return { bindingId: binding.bindingId, capabilities: { streaming: 'known', toolCalls: tried, jsonOutput: tried }, diagnostics };
}

const count = z.number().int().nonnegative();
const text = z.string().nullable().optional();
// 有的兼容服务在后续分片里把 role 写成空字符串或 null（阶跃星辰、阿里云百炼），把 tool_calls 写成 null。都当作没有写。
// 思考的三个字段各家不同，认不出的写法当作没有，不影响正文。
const ChunkSchema = z.object({
  choices: z.array(z.object({ index: count, delta: z.object({ role: z.enum(['assistant', '']).nullable().optional(), content: text,
    reasoning_content: text.catch(undefined), reasoning: text.catch(undefined), reasoning_details: z.array(z.json()).nullable().optional().catch(undefined),
    tool_calls: z.array(z.object({ index: count.nullable().optional(), id: text, type: text, function: z.object({ name: text, arguments: text }).nullable().optional(), extra_content: z.json().optional() })).nullable().optional() }), finish_reason: z.string().nullable().optional() })),
  usage: z.object({ prompt_tokens: count.nullable().optional(), completion_tokens: count.nullable().optional(), total_tokens: count.nullable().optional(),
    completion_tokens_details: z.object({ reasoning_tokens: count.nullable().optional() }).nullable().optional().catch(undefined) }).nullable().optional()
});

/** onBytes：每收到一段就调用一次，包括保持连接用的空行和注释。 */
async function* serverEvents(response: PublicResponse, onBytes: () => void): AsyncGenerator<string> {
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let pending = ''; let data: string[] = [];
  function line(value: string): string | undefined {
    if (value === '') { const event = data.length ? data.join('\n') : undefined; data = []; return event; }
    if (value.startsWith('data:')) data.push(value.slice(5).replace(/^ /, ''));
    return undefined;
  }
  for await (const chunk of response.body) {
    onBytes();
    pending += decoder.decode(chunk, { stream: true });
    for (;;) {
      const at = pending.search(/[\r\n]/); if (at < 0) break;
      if (pending[at] === '\r' && at === pending.length - 1) break;
      const skip = pending[at] === '\r' && pending[at + 1] === '\n' ? 2 : 1;
      const event = line(pending.slice(0, at)); pending = pending.slice(at + skip);
      if (event !== undefined) yield event;
    }
  }
  pending += decoder.decode();
  if (pending.endsWith('\r')) { const event = line(pending.slice(0, -1)); if (event !== undefined) yield event; }
  // An unterminated event is not a delivered SSE event.
}

/**
 * 一次模型回复最多接收多少字节，数的是整条流，不只是正文。DeepSeek 每个 token 的分片约 287 字节，
 * 写满 131072 个 token（思考也算在内）约 38 MB。它和运行上限里的 maxDownloadBytes 无关，那一项是读取网页的大小。
 */
const MODEL_STREAM_BYTES = 64 * 1024 * 1024;
const streamInvalid = () => fault('MODEL_STREAM_FORMAT', 'protocol', '模型流不符合支持的分片格式。');
/** 读 Chat Completions 的一个分片。它自己不说什么时候收完，以 [DONE] 或断流为准。 */
function chatReader(reply: Reply): (event: unknown) => boolean {
  return event => {
    const chunk = ChunkSchema.safeParse(event);
    if (!chunk.success) throw streamInvalid();
    const { choices, usage } = chunk.data;
    if (choices.length > 1 || choices.some(choice => choice.index !== 0)) throw fault('MODEL_MULTIPLE_CHOICES', 'protocol', '模型返回了未请求的多个候选回复。');
    if (usage) reply.usage({ inputTokens: usage.prompt_tokens ?? null, outputTokens: usage.completion_tokens ?? null, totalTokens: usage.total_tokens ?? null, ...(usage.completion_tokens_details?.reasoning_tokens == null ? {} : { reasoningTokens: usage.completion_tokens_details.reasoning_tokens }) });
    for (const { delta, finish_reason } of choices) {
      if (reply.finishReason() && (delta.content || delta.tool_calls?.length)) throw fault('MODEL_DATA_AFTER_FINISH', 'protocol', '模型在结束信号后仍返回内容。');
      if (delta.reasoning_content) reply.think(delta.reasoning_content, 'reasoning_content');
      if (delta.reasoning) reply.think(delta.reasoning, 'reasoning');
      if (delta.reasoning_details) reply.detail(delta.reasoning_details);
      if (delta.content) reply.say(delta.content);
      for (const piece of delta.tool_calls ?? []) reply.tool(piece.index, { id: piece.id, name: piece.function?.name, arguments: piece.function?.arguments, extra: piece.extra_content });
      if (finish_reason) reply.finish(finish_reason);
    }
    return false;
  };
}
const optionalText = z.string().nullable().optional().catch(undefined);
/** 服务商报的错，只取错误码、出错的参数名，和是不是在说长度。原文不留，也不给学习者看。 */
async function rejection(response: PublicResponse): Promise<{ code: string | undefined; param: string | undefined; about: LengthComplaint | undefined }> {
  try {
    const parsed = z.object({ error: z.object({ code: optionalText, param: optionalText, message: optionalText }) }).safeParse(JSON.parse(decodeUtf8(await readBytes(response.body))));
    const code = parsed.data?.error.code ?? undefined, param = parsed.data?.error.param ?? undefined;
    return { code, param, about: lengthComplaint({ code, param, message: parsed.data?.error.message ?? undefined }) };
  } catch { return { code: undefined, param: undefined, about: undefined }; }
}
export function createChatAdapter(dependencies: { origin: 'real' | 'test'; transport: PublicTransport; credentials: TransportCredentials; authorizations: readonly CredentialAuthorization[]; writer: EvidenceWriter }): ModelAdapter {
  const authorizations = structuredClone(dependencies.authorizations);
  return { origin: dependencies.origin, describeBinding: describeChatBinding, async callModel(binding, request, context) {
    const redactor = dependencies.credentials.redactor(context.sessionId);
    const call = createCall(context, binding.bindingId, 'model', dependencies.origin, { binding, request }, dependencies.writer, redactor);
    let response: PublicResponse | undefined;
    let timing: ReturnType<typeof timedSignal> | undefined;
    const reply = createReply(call.emit, redactor, context.contextMeasurement === 'wireMessages'), responses = usesResponses(binding);
    try {
      if (!ModelRequestSchema.safeParse(request).success || request.bindingId !== binding.bindingId) throw fault('MODEL_REQUEST_INVALID', 'solution', '模型请求与固定绑定不一致或参数无效。', ['request']);
      const description = describeChatBinding(binding);
      if (description.diagnostics.length) throw new IntegrationFault(description.diagnostics[0]!);
      for (const capability of new Set([...request.requiredCapabilities, ...(request.tools.length ? ['toolCalls' as const] : [])])) if (description.capabilities[capability] === 'unsupported') throw fault('MODEL_CAPABILITY_UNSUPPORTED', 'unsupported_capability', '这个连接不支持需要的能力，换一个连接。', ['model']);
      if (request.maxOutputTokens > context.limits.maxOutputTokens || measureContextCodePoints(request.messages, context.contextMeasurement) > context.limits.maxContextCodePoints) throw fault('MODEL_REQUEST_LIMIT', 'limit', '模型请求超过本关公开输入或输出限制。');
      const endpoint = new URL(binding.endpoint);
      const authorization = authorizations.find(item => item.sessionId === context.sessionId && item.bindingId === binding.bindingId && item.origin === endpoint.origin);
      if (!authorization) throw fault('CREDENTIAL_NOT_FIXED', 'configuration', '本次运行未固定该连接的凭据授权。', ['secret']);
      const acquired = dependencies.credentials.acquire(authorization);
      if (!acquired.ok) throw new IntegrationFault(acquired.diagnostics[0]!);
      timing = timedSignal(context.signal, context.limits.modelTimeoutMs, acquired.value.signal, context.contextMeasurement === 'wireMessages');
      const waiting = timing, progress = () => { context.progress?.(); waiting.restart(); };
      const path = responses ? '/responses' : '/chat/completions';
      if (!endpoint.pathname.endsWith(path)) endpoint.pathname = `${endpoint.pathname.replace(/\/(?:chat\/completions)?\/?$/, '')}${path}`;
      const { signal } = timing, send = (body: string) => dependencies.transport.open({ url: endpoint.href, method: 'POST', body, headers: { authorization: `Bearer ${acquired.value.secret}`, 'content-type': 'application/json', accept: 'text/event-stream' }, secretOrigin: authorization.origin, signal,
        maxDownloadBytes: MODEL_STREAM_BYTES, maxDecodedBytes: MODEL_STREAM_BYTES, maxRedirects: 0, onSent: call.sent });
      response = await send(serializeModelRequestBody(binding, request)); progress();
      let refused = response.status < 200 || response.status >= 300 ? await rejection(response) : null;
      // 没有验证过组织的 OpenAI 账号要不到思考摘要，请求会直接被拒绝，没有执行，也不收费。去掉摘要再发一次。
      // 除了这一种情况，一次调用只发一次请求，从不重试。
      if (responses && response.status === 400 && refused?.param === 'reasoning.summary') {
        await response.close().catch(() => {}); response = await send(responsesBody(binding, request, false)); progress();
        refused = response.status < 200 || response.status >= 300 ? await rejection(response) : null;
      }
      if (refused) throw new IntegrationFault(providerFailure(response.status, refused.code, refused.about));
      if (!/^text\/event-stream(?:;|$)/i.test(header(response.headers, 'content-type') ?? '')) throw fault('MODEL_CONTENT_TYPE', 'protocol', '模型没有一边生成一边返回（SSE 流）。', ['endpoint']);
      const read = responses ? responsesReader(reply, redactor, streamInvalid) : chatReader(reply);
      for await (const event of serverEvents(response, progress)) {
        signal.throwIfAborted();
        if (event === '[DONE]') break;
        let value: unknown; try { value = JSON.parse(event); } catch { throw fault('MODEL_STREAM_JSON', 'protocol', '模型流包含无效 JSON。'); }
        if (read(value)) break;
      }
      signal.throwIfAborted(); reply.flush(); reply.check();
      const finishReason = reply.finishReason();
      const result = ModelResponseSchema.parse(reply.response(call.callId, finishReason ? 'complete' : 'incomplete'));
      call.finish(result, finishReason, finishReason ? null : diagnostic('MODEL_STREAM_INCOMPLETE', 'protocol', '模型流结束但没有服务结束原因。'));
      return result;
    } catch (error) {
      reply.flush(); const failure = safeFailure(error, timing?.signal ?? context.signal, redactor);
      call.finish(reply.response(call.callId, 'incomplete'), reply.finishReason(), failure); throw new IntegrationFault({ ...failure, callId: call.callId });
    } finally { timing?.close(); await response?.close().catch(() => {}); }
  } };
}
