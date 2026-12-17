import { describe, expect, it, vi } from 'vitest';
import { MAX_MODEL_OUTPUT_TOKENS, ModelResponseSchema } from '@agent-learning/contracts';
import { binding, FAKE_SECRET, harness, modelRequest, sse, textChunk, vendorChunk, wire } from './fixtures';
import { describeChatBinding, READ_WEBPAGE_DECLARATION, serializeModelRequestBody } from '../src';
import { COMMON_MODEL_SERVICES, DEFAULT_MODEL_ORIGINS } from '../src/model-presets';

describe('Chat Completions adapter', () => {
  it('streams UTF-8 split across bytes, sends exactly once with disabled thinking and returns usage', async () => {
    const h = harness(() => wire(sse(textChunk('你'), textChunk('好', 'stop'), { choices: [], usage: { prompt_tokens: 12, completion_tokens: 2, total_tokens: 14 } }, '[DONE]'), { chunkSize: 1 }));
    const result = await h.model.callModel(binding, modelRequest, h.context);
    expect(result).toMatchObject({ message: { content: '你好' }, completion: 'complete', finishReason: 'stop', usage: { inputTokens: 12, outputTokens: 2, totalTokens: 14 } });
    expect(ModelResponseSchema.safeParse(result).success).toBe(true);
    expect(h.dispatch).toHaveBeenCalledTimes(1);
    const sent = h.dispatch.mock.calls[0]![0];
    expect(sent.url.href).toBe('https://api.deepseek.com/chat/completions');
    expect(sent.headers.authorization).toBe(`Bearer ${FAKE_SECRET}`);
    expect(JSON.parse(sent.body!)).toEqual({ model: 'deepseek-flash', messages: [{ role: 'user', content: 'Explain an agent.' }], stream: true, stream_options: { include_usage: true }, max_tokens: 512, thinking: { type: 'disabled' } });
    expect(h.deltas.filter(delta => delta.kind === 'text').map(delta => delta.text).join('')).toBe('你好');
    expect(h.records.map(record => record.status)).toEqual(['sent', 'completed']);
    expect(h.records.every(record => record.origin === 'test')).toBe(true);
    const source = h.host.evidence.forSession('session-1'); const record = source.getCallRecords('run-1')[0]!;
    expect(source.readContent(record.resultRef!)).toEqual(result);
    expect(h.host.evidence.getContent('session-2', 'run-1', record.resultRef!.contentId)).toBeUndefined();
    expect(h.host.evidence.getContent('session-1', 'other-run', record.resultRef!.contentId)).toBeUndefined();
    expect(source.readContent({ ...record.resultRef!, digest: 'forged' })).toBeUndefined();
    expect(h.host.evidence.getContent('session-1', 'run-1', record.resultRef!.contentId)?.value).toEqual(result);
    h.vault.disposeSession('session-1');
  });

  it('common services are plain https addresses that are described without being blocked', () => {
    expect(new Set(DEFAULT_MODEL_ORIGINS).size).toBe(DEFAULT_MODEL_ORIGINS.length);
    for (const { name, endpoint } of COMMON_MODEL_SERVICES) expect(describeChatBinding({ ...binding, endpoint, model: 'custom', options: {} }), name).toMatchObject({ capabilities: { streaming: 'known', toolCalls: 'unknown' }, diagnostics: [] });
  });

  it.each([['https://api.xiaomimimo.com/v1', 'max_completion_tokens', 'max_tokens'], ['https://api.moonshot.cn/v1', 'max_tokens', 'max_completion_tokens']])('%s gets the output limit as %s', (endpoint, sent, absent) => {
    const body = JSON.parse(serializeModelRequestBody({ ...binding, endpoint, model: 'custom', options: {} }, modelRequest));
    expect(body[sent]).toBe(512); expect(body).not.toHaveProperty(absent);
  });

  it('accepts an empty or null role and null tool calls in later chunks', async () => {
    const chunk = (delta: object, finish_reason: string | null) => ({ choices: [{ index: 0, delta, finish_reason }] });
    const h = harness(() => wire(sse(chunk({ role: 'assistant', content: '你' }, ''), chunk({ role: '', content: '好' }, ''), chunk({ role: null, content: '！', tool_calls: null }, null), chunk({ role: '', content: '' }, 'stop'), '[DONE]')));
    expect(await h.model.callModel(binding, modelRequest, h.context)).toMatchObject({ message: { content: '你好！' }, completion: 'complete', finishReason: 'stop' });
    h.vault.disposeSession('session-1');
  });

  it.each(['stop', 'length'])('preserves finish reason %s without judging nonempty text', async finish => {
    const h = harness(() => wire(sse(textChunk('', finish), '[DONE]')));
    expect(await h.model.callModel(binding, modelRequest, h.context)).toMatchObject({ completion: 'complete', finishReason: finish, message: { content: '' }, usage: null });
    expect(h.dispatch).toHaveBeenCalledTimes(1); h.vault.disposeSession('session-1');
  });

  it('assembles interleaved tool fragments without executing or repairing them', async () => {
    const h = harness(() => wire(sse({ choices: [{ index: 0, delta: { tool_calls: [{ index: 1, id: 'call-b', type: 'function', function: { name: 'read_', arguments: '{"url":' } }, { index: 0, id: 'call-a', type: 'function', function: { name: 'read_webpage', arguments: '{"url":"https://' } }] }, finish_reason: null }] }, { choices: [{ index: 0, delta: { tool_calls: [{ index: 0, function: { arguments: 'example.com"}' } }, { index: 1, function: { name: 'webpage', arguments: 'INVALID' } }] }, finish_reason: 'tool_calls' }] }, '[DONE]')));
    const result = await h.model.callModel(binding, { ...modelRequest, tools: [READ_WEBPAGE_DECLARATION] }, h.context);
    expect(result.message.tool_calls).toEqual([{ id: 'call-a', type: 'function', function: { name: 'read_webpage', arguments: '{"url":"https://example.com"}' } }, { id: 'call-b', type: 'function', function: { name: 'read_webpage', arguments: '{"url":INVALID' } }]);
    expect(h.deltas.some(delta => delta.kind === 'tool_call' && delta.arguments === 'example.com"}')).toBe(true);
    expect(h.dispatch).toHaveBeenCalledTimes(1); h.vault.disposeSession('session-1');
  });

  it('keeps tool response history roles and tool_call_id on the wire', async () => {
    const h = harness(() => wire(sse(textChunk('ok', 'stop'), '[DONE]')));
    const messages = [{ role: 'assistant' as const, content: null, tool_calls: [{ id: 'call-1', type: 'function' as const, function: { name: 'read_webpage', arguments: '{}' } }] }, { role: 'tool' as const, content: 'page', tool_call_id: 'call-1' }];
    await h.model.callModel(binding, { ...modelRequest, messages }, h.context);
    expect(JSON.parse(h.dispatch.mock.calls[0]![0].body!).messages).toEqual(messages); h.vault.disposeSession('session-1');
  });

  it.each([sse(textChunk('partial')), sse(textChunk('partial'), '[DONE]'), sse(textChunk('partial')) + 'data: ' + JSON.stringify(textChunk('', 'stop'))])('does not invent completion from an EOF or DONE without finish reason', async stream => {
    const h = harness(() => wire(stream)); const response = await h.model.callModel(binding, modelRequest, h.context);
    expect(response).toMatchObject({ completion: 'incomplete', finishReason: null, message: { content: 'partial' }, usage: null });
    expect(h.records.at(-1)).toMatchObject({ status: 'incomplete', error: { code: 'MODEL_STREAM_INCOMPLETE' } }); h.vault.disposeSession('session-1');
  });

  it('preserves absent individual usage fields', async () => {
    const h = harness(() => wire(sse(textChunk('ok', 'stop'), { choices: [], usage: { completion_tokens: 3 } }, '[DONE]')));
    expect((await h.model.callModel(binding, modelRequest, h.context)).usage).toEqual({ inputTokens: null, outputTokens: 3, totalTokens: null }); h.vault.disposeSession('session-1');
  });

  it.each([[401, 'unknown', 'CREDENTIAL_INVALID', 'secret'], [402, 'unknown', 'BALANCE_INSUFFICIENT', 'secret'], [400, 'model_not_found', 'MODEL_NOT_FOUND', 'model'], [404, 'unknown', 'PROVIDER_NOT_FOUND', 'endpoint'], [429, 'unknown', 'PROVIDER_RATE_LIMIT', undefined], [500, 'unknown', 'PROVIDER_HTTP_ERROR', undefined], [400, 'strange_error', 'PROVIDER_REQUEST_REJECTED', undefined]] as const)('maps HTTP %s / %s from known facts and never retries', async (status, code, expected, field) => {
    const h = harness(() => wire(JSON.stringify({ error: { code, message: `header Bearer ${FAKE_SECRET}` } }), { status, headers: { 'content-type': 'application/json' } }));
    await expect(h.model.callModel(binding, modelRequest, h.context)).rejects.toMatchObject({ diagnostic: { code: expected, source: 'provider', providerStatus: status, path: field ? [field] : [] } });
    expect(h.dispatch).toHaveBeenCalledTimes(1); expect(JSON.stringify(h.records)).not.toContain(FAKE_SECRET); h.vault.disposeSession('session-1');
  });

  it('redacts split secrets before deltas, evidence and cancellation errors are retained', async () => {
    const h = harness(() => wire(sse(textChunk('echo ' + FAKE_SECRET.slice(0, 18)), textChunk(FAKE_SECRET.slice(18) + ' safely', 'stop'), '[DONE]')));
    const result = await h.model.callModel(binding, modelRequest, h.context);
    expect(h.deltas.filter(delta => delta.kind === 'text').map(delta => delta.text).join('')).toBe('echo [REDACTED] safely');
    expect(result.message.content).toBe('echo [REDACTED] safely');
    expect(JSON.stringify(h.records)).not.toContain(FAKE_SECRET); h.vault.disposeSession('session-1');
  });

  it('cancels active response on credential replacement; partial text remains available', async () => {
    const h = harness(input => ({ ...wire(''), body: { async *[Symbol.asyncIterator]() {
      yield Buffer.from(sse(textChunk('before cancellation')));
      await new Promise<void>(resolve => input.signal.addEventListener('abort', () => resolve(), { once: true }));
      input.signal.throwIfAborted();
      yield Buffer.from(sse(textChunk('late', 'stop')));
    } } }));
    const context = { ...h.context, emitDelta: h.context.emitDelta.bind(h.context) };
    context.emitDelta = (id, delta) => { h.context.emitDelta(id, delta); if (delta.kind === 'text') h.vault.service.revoke('session-1', binding.bindingId); };
    await expect(h.model.callModel(binding, modelRequest, context)).rejects.toMatchObject({ diagnostic: { code: 'CREDENTIAL_REVOKED', source: 'cancellation' } });
    const record = h.host.evidence.forSession('session-1').getCallRecords('run-1')[0]!;
    expect(h.host.evidence.forSession('session-1').readContent(record.resultRef!)).toMatchObject({ completion: 'incomplete', message: { content: 'before cancellation' } });
    expect(h.authorize(binding.bindingId, 'model').ok).toBe(false); expect(h.dispatch).toHaveBeenCalledTimes(1); h.vault.disposeSession('session-1');
  });

  it('cancels a request that has not been answered yet, without a retry', async () => {
    const h = harness(input => new Promise((_resolve, reject) => { input.signal.addEventListener('abort', () => reject(input.signal.reason as Error), { once: true }); }));
    const result = h.model.callModel(binding, modelRequest, h.context); h.controller.abort();
    await expect(result).rejects.toMatchObject({ diagnostic: { source: 'cancellation' } });
    expect(h.dispatch.mock.calls.length).toBeLessThanOrEqual(1); h.vault.disposeSession('session-1');
  });

  it('rejects wrong binding, excess tokens and invalid stream without probing', async () => {
    const h = harness(() => wire('data: malicious non-json raw body\n\n'));
    await expect(h.model.callModel(binding, { ...modelRequest, bindingId: 'wrong' }, h.context)).rejects.toMatchObject({ diagnostic: { source: 'solution' } });
    expect(h.context.limits.maxOutputTokens).toBe(131072);
    await expect(h.model.callModel(binding, { ...modelRequest, maxOutputTokens: 131073 }, h.context)).rejects.toMatchObject({ diagnostic: { source: 'limit' } });
    const legacyContext = { ...h.context, limits: { ...h.context.limits, maxOutputTokens: 512 } };
    await expect(h.model.callModel(binding, { ...modelRequest, maxOutputTokens: 513 }, legacyContext)).rejects.toMatchObject({ diagnostic: { source: 'limit' } });
    expect(h.dispatch).not.toHaveBeenCalled();
    await expect(h.model.callModel(binding, modelRequest, h.context)).rejects.toMatchObject({ diagnostic: { code: 'MODEL_STREAM_JSON' } });
    expect(h.dispatch).toHaveBeenCalledTimes(1); h.vault.disposeSession('session-1');
  });
  it('never exposes a secret echoed as finish reason or tool identity', async () => {
    const h = harness(() => wire(sse({ choices: [{ index: 0, delta: { tool_calls: [{ index: 0, id: FAKE_SECRET, type: 'function', function: { name: 'read_webpage', arguments: '{}' } }] }, finish_reason: FAKE_SECRET }] }, '[DONE]')));
    await expect(h.model.callModel(binding, { ...modelRequest, tools: [READ_WEBPAGE_DECLARATION] }, h.context)).rejects.toMatchObject({ diagnostic: { code: 'MODEL_TOOL_SENSITIVE' } });
    const source = h.host.evidence.forSession('session-1');
    expect(JSON.stringify(h.deltas)).not.toContain(FAKE_SECRET);
    for (const record of source.getCallRecords('run-1')) { expect(JSON.stringify(record)).not.toContain(FAKE_SECRET); expect(JSON.stringify(source.readContent(record.resultRef!))).not.toContain(FAKE_SECRET); }
    h.vault.disposeSession('session-1');
  });
  it('applies the explicit public timeout to an unanswered request and does not auto retry', async () => {
    vi.useFakeTimers();
    const h = harness(input => new Promise((_resolve, reject) => { input.signal.addEventListener('abort', () => reject(input.signal.reason as Error), { once: true }); }));
    try {
      const call = h.model.callModel(binding, modelRequest, { ...h.context, limits: { ...h.context.limits, modelTimeoutMs: 60_000 } });
      const checked = expect(call).rejects.toMatchObject({ diagnostic: { code: 'EXTERNAL_TIMEOUT', source: 'network' } });
      await vi.advanceTimersByTimeAsync(60_000); await checked;
      expect(h.dispatch).toHaveBeenCalledTimes(1);
    } finally { h.vault.disposeSession('session-1'); vi.useRealTimers(); }
  });
  it('一直有新内容就不算超时，保持连接的空行也算；停下来满了时间才算', async () => {
    vi.useFakeTimers();
    const wait = (ms: number) => new Promise<void>(resolve => { setTimeout(resolve, ms); }), progress = vi.fn();
    const silent = (signal: AbortSignal) => new Promise<never>((_resolve, reject) => { signal.addEventListener('abort', () => reject(signal.reason as Error), { once: true }); });
    const reply = (stops: boolean) => harness(input => ({ ...wire(''), body: { async *[Symbol.asyncIterator]() {
      for (let i = 0; i < 5; i++) { await wait(10_000); yield Buffer.from(i % 2 ? ': keep-alive\n\n' : sse(textChunk('字'))); }
      if (stops) await silent(input.signal);
      yield Buffer.from(sse(textChunk('', 'stop'), '[DONE]'));
    } } }));
    try {
      // 一共 50 秒，远超 12 秒，但每次只隔 10 秒。
      const steady = reply(false), limits = { ...steady.context.limits, modelTimeoutMs: 12_000 }, done = steady.model.callModel(binding, modelRequest, { ...steady.context, limits, progress });
      await vi.advanceTimersByTimeAsync(50_000); expect(await done).toMatchObject({ completion: 'complete', message: { content: '字字字' } }); expect(progress.mock.calls.length).toBeGreaterThanOrEqual(6); steady.vault.disposeSession('session-1');
      const stuck = reply(true), failed = expect(stuck.model.callModel(binding, modelRequest, { ...stuck.context, limits })).rejects.toMatchObject({ diagnostic: { code: 'EXTERNAL_TIMEOUT' } });
      await vi.advanceTimersByTimeAsync(62_000); await failed; stuck.vault.disposeSession('session-1');
    } finally { vi.useRealTimers(); }
  });
  it.each([
    ['OpenAI 的写法', 400, { code: 'invalid_value', param: 'max_tokens', message: 'max_tokens is too large: 32768. This model supports at most 16384 completion tokens, whereas you provided 32768.' }, 'MODEL_OUTPUT_CAP'],
    ['阿里云百炼的写法', 400, { code: 'invalid_parameter_error', param: null, message: 'Range of max_tokens should be [1, 8192]' }, 'MODEL_OUTPUT_CAP'],
    ['对话装不下', 400, { code: 'context_length_exceeded', param: 'messages', message: "This model's maximum context length is 131072 tokens." }, 'MODEL_CONTEXT_FULL'],
    ['没有错误码，只有说明', 400, { message: "This model's maximum context length is 65536 tokens. However, you requested 70000 tokens." }, 'MODEL_CONTEXT_FULL'],
    ['余额不够预扣', 402, { code: 402, message: 'This request requires more credits, or fewer max_tokens.' }, 'BALANCE_INSUFFICIENT'],
    ['不认识这个参数名，不是长度的问题', 400, { code: 'unsupported_parameter', param: 'max_tokens', message: "Unsupported parameter: 'max_tokens' is not supported with this model." }, 'PROVIDER_REQUEST_REJECTED'],
    ['别的原因', 400, { code: 'invalid_request_error', message: 'Invalid value for reasoning_effort.' }, 'PROVIDER_REQUEST_REJECTED'],
  ] as const)('服务商说太长了，就告诉学习者改哪里：%s', async (_name, status, error, code) => {
    const h = harness(() => wire(JSON.stringify({ error }), { status, headers: { 'content-type': 'application/json' } }));
    const failure = await h.model.callModel(binding, modelRequest, h.context).then(() => null, (reason: { diagnostic: { code: string; message: string } }) => reason.diagnostic);
    expect(failure?.code).toBe(code); expect(failure?.message.includes('单次回复上限')).toBe(code !== 'PROVIDER_REQUEST_REJECTED');
    // 服务商的原文不留。
    expect(JSON.stringify([failure, h.records])).not.toContain(error.message); expect(h.dispatch).toHaveBeenCalledTimes(1); h.vault.disposeSession('session-1');
  });

  it('receives a reply that uses the whole output token limit, although its stream is larger than the webpage limit', async () => {
    const stream = sse(...Array.from({ length: MAX_MODEL_OUTPUT_TOKENS }, () => vendorChunk('字')), vendorChunk('', 'stop'), '[DONE]');
    const h = harness(() => wire(stream, { chunkSize: 16_384 }));
    // 前提：这条流确实比这次运行的网页大小上限大。
    expect(Buffer.byteLength(stream)).toBeGreaterThan(h.context.limits.maxDownloadBytes);
    const result = await h.model.callModel(binding, { ...modelRequest, maxOutputTokens: MAX_MODEL_OUTPUT_TOKENS }, h.context);
    expect(result).toMatchObject({ completion: 'complete', finishReason: 'stop' }); expect(result.message.content).toBe('字'.repeat(MAX_MODEL_OUTPUT_TOKENS));
    expect(h.records.at(-1)).toMatchObject({ status: 'completed', error: null }); h.vault.disposeSession('session-1');
  });
  it('still stops a model reply whose stream exceeds 64 MiB', async () => {
    const line = sse(vendorChunk('字')), repeat = (bytes: number) => line.repeat(Math.floor(bytes / Buffer.byteLength(line)));
    const ending = sse(vendorChunk('', 'stop'), '[DONE]'), limit = 64 * 1024 * 1024;
    const within = harness(() => wire(repeat(limit - Buffer.byteLength(ending)) + ending, { chunkSize: 16_384 }));
    expect(await within.model.callModel(binding, modelRequest, within.context)).toMatchObject({ completion: 'complete' }); within.vault.disposeSession('session-1');
    const beyond = harness(() => wire(repeat(limit) + line + ending, { chunkSize: 16_384 }));
    await expect(beyond.model.callModel(binding, modelRequest, beyond.context)).rejects.toMatchObject({ diagnostic: { code: 'DOWNLOAD_LIMIT', source: 'limit' } });
    expect(beyond.records.at(-1)).toMatchObject({ status: 'incomplete', error: { code: 'DOWNLOAD_LIMIT' } }); beyond.vault.disposeSession('session-1');
  });
});
