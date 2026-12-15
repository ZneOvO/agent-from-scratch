import { z } from 'zod';
import { ModelBindingSchema, ModelRequestSchema, ModelResponseSchema, ToolRequestSchema, measureContextCodePoints, toWireMessages, type BindingDescription, type CredentialAuthorization, type ModelAdapter, type ModelBinding, type ModelRequest, type ModelResponse, type ToolRequest } from '@agent-learning/contracts';
import type { TransportCredentials } from './credential-access';
import type { EvidenceWriter } from './evidence';
import type { PublicResponse, PublicTransport } from './transport';
import { decodeUtf8, header, normalizePublicUrl, readBytes } from './transport';
import { createCall, timedSignal } from './call';
import { diagnostic, fault, IntegrationFault, providerFailure, safeFailure } from './errors';
import type { StreamRedactor } from './redaction';

import { DEEPSEEK_SAMPLE } from './model-presets';
export { DEEPSEEK_SAMPLE } from './model-presets';
const isDeepSeekFlashModel = (model: string) => model === DEEPSEEK_SAMPLE.model || model === 'deepseek-v4-flash';
/** Endpoint/model pairs have provider-specific non-thinking wire parameters. */
function nonThinkingParameters(binding: ModelBinding): { thinking: { type: 'disabled' } } | { reasoning_effort: 'off' } | undefined {
  const url = new URL(binding.endpoint);
  if (url.origin === DEEPSEEK_SAMPLE.endpoint && ['', '/', '/v1', '/v1/', '/chat/completions', '/v1/chat/completions'].includes(url.pathname) && isDeepSeekFlashModel(binding.model)) return { thinking: { type: 'disabled' } };
  // Command Code's own model registry supports "off" for this exact model;
  // use that provider value rather than DeepSeek's reasoning_effort: "none".
  if (url.origin === 'https://api.commandcode.ai' && ['/provider/v1', '/provider/v1/', '/provider/v1/chat/completions'].includes(url.pathname) && !url.search && !url.hash && binding.model === 'deepseek/deepseek-v4.1-flash') return { reasoning_effort: 'off' };
  return undefined;
}
/** 这两家的接口文档要求用 max_completion_tokens：OpenAI 的推理模型不收 max_tokens，小米 MiMo 的文档里没有 max_tokens。 */
const COMPLETION_TOKENS_ORIGINS: readonly string[] = ['https://api.openai.com', 'https://api.xiaomimimo.com'];
/** Pure body construction shared by the adapter and credential-free capacity measurements. */
export function serializeChatRequestBody(binding: ModelBinding, request: ModelRequest): string {
  return JSON.stringify({ model: binding.model, messages: toWireMessages(request.messages),
    stream: true, stream_options: { include_usage: true }, [COMPLETION_TOKENS_ORIGINS.includes(new URL(binding.endpoint).origin) ? 'max_completion_tokens' : 'max_tokens']: request.maxOutputTokens,
    ...(request.tools.length ? { tools: request.tools } : {}),
    ...(request.requiredCapabilities.includes('jsonOutput') ? { response_format: { type: 'json_object' } } : {}),
    ...(binding.options.temperature === undefined ? {} : { temperature: binding.options.temperature }),
    ...(binding.options.topP === undefined ? {} : { top_p: binding.options.topP }),
    ...nonThinkingParameters(binding) });
}
export function describeChatBinding(binding: ModelBinding): BindingDescription {
  const parsed = ModelBindingSchema.safeParse(binding);
  if (!parsed.success) return { bindingId: binding.bindingId, capabilities: { streaming: 'unsupported', toolCalls: 'unknown', jsonOutput: 'unknown' }, diagnostics: [diagnostic('MODEL_CONFIGURATION', 'configuration', '请核对模型地址、型号及参数。', ['binding'])] };
  const url = new URL(binding.endpoint);
  const supported = nonThinkingParameters(binding) !== undefined;
  const diagnostics = [];
  try { normalizePublicUrl(binding.endpoint, url.origin); } catch (error) { diagnostics.push(safeFailure(error)); }
  if (binding.options.thinking === 'enabled') diagnostics.push(diagnostic('THINKING_UNSUPPORTED', 'unsupported_capability', '当前支持清单仅验证关闭思考的 Chat Completions 请求。', ['options', 'thinking']));
  else if (!supported && binding.options.thinking !== undefined) diagnostics.push(diagnostic('PROVIDER_OPTION_UNKNOWN', 'unsupported_capability', '此服务的思考参数尚未核实。', ['options', 'thinking']));
  return { bindingId: binding.bindingId, capabilities: { streaming: 'known', toolCalls: supported ? 'known' : 'unknown', jsonOutput: supported ? 'known' : 'unknown' }, diagnostics };
}

const count = z.number().int().nonnegative();
// 有的兼容服务在后续分片里把 role 写成空字符串或 null（阶跃星辰、阿里云百炼），把 tool_calls 写成 null。都当作没有写。
const ChunkSchema = z.object({
  choices: z.array(z.object({ index: count, delta: z.object({ role: z.enum(['assistant', '']).nullable().optional(), content: z.string().nullable().optional(),
    tool_calls: z.array(z.object({ index: count, id: z.string().optional(), type: z.literal('function').optional(), function: z.object({ name: z.string().optional(), arguments: z.string().optional() }).optional() })).nullable().optional() }), finish_reason: z.string().nullable().optional() })),
  usage: z.object({ prompt_tokens: count.nullable().optional(), completion_tokens: count.nullable().optional(), total_tokens: count.nullable().optional() }).nullable().optional()
});

async function* serverEvents(response: PublicResponse): AsyncGenerator<string> {
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let pending = ''; let data: string[] = [];
  function line(value: string): string | undefined {
    if (value === '') { const event = data.length ? data.join('\n') : undefined; data = []; return event; }
    if (value.startsWith('data:')) data.push(value.slice(5).replace(/^ /, ''));
    return undefined;
  }
  for await (const chunk of response.body) {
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
 * 写满 8192 个 token 约 2.35 MB。这里不用运行上限里的 maxDownloadBytes：那一项是读取网页的大小（2 MiB），
 * 会进入方案身份，改了它，以前通过的方案就不能恢复。
 */
const MODEL_STREAM_BYTES = 4 * 1024 * 1024;
export function createChatAdapter(dependencies: { origin: 'real' | 'test'; transport: PublicTransport; credentials: TransportCredentials; authorizations: readonly CredentialAuthorization[]; writer: EvidenceWriter }): ModelAdapter {
  const authorizations = structuredClone(dependencies.authorizations);
  return { origin: dependencies.origin, describeBinding: describeChatBinding, async callModel(binding, request, context) {
    const redactor = dependencies.credentials.redactor(context.sessionId);
    const call = createCall(context, binding.bindingId, 'model', dependencies.origin, { binding, request }, dependencies.writer, redactor);
    let response: PublicResponse | undefined;
    let timing: ReturnType<typeof timedSignal> | undefined;
    let text = ''; let finishReason: string | null = null; let usage: ModelResponse['usage'] = null;
    const tools = new Map<number, ToolRequest>();
    const textStream = redactor.stream();
    const toolStreams = new Map<number, { id: StreamRedactor; name: StreamRedactor; arguments: StreamRedactor }>();
    function partial(completion: 'complete' | 'incomplete'): ModelResponse {
      const requests = [...tools.entries()].sort(([a], [b]) => a - b).map(([, value]) => ({ ...value, id: redactor.text(value.id), function: { name: redactor.text(value.function.name), arguments: redactor.text(value.function.arguments) } })).filter(value => ToolRequestSchema.safeParse(value).success);
      return { callId: call.callId, message: { role: 'assistant', content: !text && requests.length && context.contextMeasurement === 'wireMessages' ? null : redactor.text(text), ...(requests.length ? { tool_calls: requests } : {}) }, completion, finishReason, usage };
    }
    function flushDeltas() {
      const value = textStream.finish(); if (value) call.emit({ kind: 'text', text: value });
      for (const [index, streams] of toolStreams) {
        const id = streams.id.finish(), name = streams.name.finish(), args = streams.arguments.finish();
        if (id || name || args) call.emit({ kind: 'tool_call', index, ...(id ? { id } : {}), ...(name ? { name } : {}), ...(args ? { arguments: args } : {}) });
      }
    }
    try {
      if (!ModelRequestSchema.safeParse(request).success || request.bindingId !== binding.bindingId) throw fault('MODEL_REQUEST_INVALID', 'solution', '模型请求与固定绑定不一致或参数无效。', ['request']);
      const description = describeChatBinding(binding);
      if (description.diagnostics.length) throw new IntegrationFault(description.diagnostics[0]!);
      for (const capability of new Set([...request.requiredCapabilities, ...(request.tools.length ? ['toolCalls' as const] : [])])) if (description.capabilities[capability] !== 'known') throw fault('MODEL_CAPABILITY_UNKNOWN', 'unsupported_capability', '此型号的必要能力尚未核实，请选择支持清单中的模型。', ['model']);
      if (request.maxOutputTokens > context.limits.maxOutputTokens || measureContextCodePoints(request.messages, context.contextMeasurement) > context.limits.maxContextCodePoints) throw fault('MODEL_REQUEST_LIMIT', 'limit', '模型请求超过本关公开输入或输出限制。');
      const endpoint = new URL(binding.endpoint);
      const authorization = authorizations.find(item => item.sessionId === context.sessionId && item.bindingId === binding.bindingId && item.origin === endpoint.origin);
      if (!authorization) throw fault('CREDENTIAL_NOT_FIXED', 'configuration', '本次运行未固定该连接的凭据授权。', ['secret']);
      const acquired = dependencies.credentials.acquire(authorization);
      if (!acquired.ok) throw new IntegrationFault(acquired.diagnostics[0]!);
      timing = timedSignal(context.signal, context.limits.modelTimeoutMs, acquired.value.signal, context.contextMeasurement === 'wireMessages');
      if (!endpoint.pathname.endsWith('/chat/completions')) endpoint.pathname = `${endpoint.pathname.replace(/\/$/, '')}/chat/completions`;
      const body = serializeChatRequestBody(binding, request);
      response = await dependencies.transport.open({ url: endpoint.href, method: 'POST', body, headers: { authorization: `Bearer ${acquired.value.secret}`, 'content-type': 'application/json', accept: 'text/event-stream' }, secretOrigin: authorization.origin, signal: timing.signal,
        maxDownloadBytes: MODEL_STREAM_BYTES, maxDecodedBytes: MODEL_STREAM_BYTES, maxRedirects: 0, onSent: call.sent });
      if (response.status < 200 || response.status >= 300) {
        let code: string | undefined;
        try { const body: unknown = JSON.parse(decodeUtf8(await readBytes(response.body))); const parsed = z.object({ error: z.object({ code: z.string().optional() }) }).safeParse(body); if (parsed.success) code = parsed.data.error.code; } catch { /* Never expose vendor raw bodies; status remains a known fact. */ }
        throw new IntegrationFault(providerFailure(response.status, code));
      }
      if (!/^text\/event-stream(?:;|$)/i.test(header(response.headers, 'content-type') ?? '')) throw fault('MODEL_CONTENT_TYPE', 'protocol', '模型未返回 Chat Completions SSE 流。', ['endpoint']);
      for await (const event of serverEvents(response)) {
        timing.signal.throwIfAborted();
        if (event === '[DONE]') break;
        let value: unknown; try { value = JSON.parse(event); } catch { throw fault('MODEL_STREAM_JSON', 'protocol', '模型流包含无效 JSON。'); }
        const chunk = ChunkSchema.safeParse(value);
        if (!chunk.success) throw fault('MODEL_STREAM_FORMAT', 'protocol', '模型流不符合支持的 Chat Completions 分片格式。');
        if (chunk.data.choices.length > 1 || chunk.data.choices.some(choice => choice.index !== 0)) throw fault('MODEL_MULTIPLE_CHOICES', 'protocol', '模型返回了未请求的多个候选回复。');
        if (chunk.data.usage) { usage = { inputTokens: chunk.data.usage.prompt_tokens ?? null, outputTokens: chunk.data.usage.completion_tokens ?? null, totalTokens: chunk.data.usage.total_tokens ?? null }; call.emit({ kind: 'usage', usage }); }
        for (const choice of chunk.data.choices) {
          if (finishReason && (choice.delta.content || choice.delta.tool_calls?.length)) throw fault('MODEL_DATA_AFTER_FINISH', 'protocol', '模型在结束信号后仍返回内容。');
          if (choice.delta.content) { text += choice.delta.content; const clean = textStream.push(choice.delta.content); if (clean) call.emit({ kind: 'text', text: clean }); }
          for (const fragment of choice.delta.tool_calls ?? []) {
            const tool = tools.get(fragment.index) ?? { id: '', type: 'function', function: { name: '', arguments: '' } };
            tool.id += fragment.id ?? ''; tool.function.name += fragment.function?.name ?? ''; tool.function.arguments += fragment.function?.arguments ?? ''; tools.set(fragment.index, tool);
            const streams = toolStreams.get(fragment.index) ?? { id: redactor.stream(), name: redactor.stream(), arguments: redactor.stream() }; toolStreams.set(fragment.index, streams);
            const id = streams.id.push(fragment.id ?? ''), name = streams.name.push(fragment.function?.name ?? ''), args = streams.arguments.push(fragment.function?.arguments ?? '');
            if (id || name || args) call.emit({ kind: 'tool_call', index: fragment.index, ...(id ? { id } : {}), ...(name ? { name } : {}), ...(args ? { arguments: args } : {}) });
          }
          if (choice.finish_reason) { const cleanReason = redactor.text(choice.finish_reason); if (finishReason && finishReason !== cleanReason) throw fault('MODEL_FINISH_CONFLICT', 'protocol', '模型返回冲突的结束原因。'); finishReason = cleanReason; flushDeltas(); call.emit({ kind: 'finish', finishReason }); }
        }
      }
      timing.signal.throwIfAborted(); flushDeltas();
      if ([...tools.values()].some(value => !ToolRequestSchema.safeParse(value).success) || new Set([...tools.values()].map(value => value.id)).size !== tools.size) throw fault('MODEL_TOOL_INCOMPLETE', 'protocol', '工具调用的标识或名称未完整返回。');
      if ((partial('incomplete').message.tool_calls?.length ?? 0) !== tools.size) throw fault('MODEL_TOOL_SENSITIVE', 'protocol', '工具调用标识包含敏感内容，已停止该响应。');
      const result = ModelResponseSchema.parse(partial(finishReason ? 'complete' : 'incomplete'));
      call.finish(result, finishReason, finishReason ? null : diagnostic('MODEL_STREAM_INCOMPLETE', 'protocol', '模型流结束但没有服务结束原因。'));
      return result;
    } catch (error) {
      flushDeltas(); const failure = safeFailure(error, timing?.signal ?? context.signal, redactor);
      call.finish(partial('incomplete'), finishReason, failure); throw new IntegrationFault({ ...failure, callId: call.callId });
    } finally { timing?.close(); await response?.close().catch(() => {}); }
  } };
}
