import { describe, expect, it } from 'vitest';
import { type ModelBinding } from '@agent-learning/contracts';
import { describeChatBinding, READ_WEBPAGE_DECLARATION, serializeChatRequestBody } from '../src';
import { binding, FAKE_SECRET, harness, modelRequest, sse, textChunk, wire } from './fixtures';

const commandCode: ModelBinding = { ...binding, endpoint: 'https://api.commandcode.ai/provider/v1', model: 'deepseek/deepseek-v4.1-flash', options: {} };
const request = { ...modelRequest, maxOutputTokens: 4096, tools: [READ_WEBPAGE_DECLARATION], requiredCapabilities: ['streaming', 'toolCalls', 'jsonOutput'] as const };
const makeRequest = () => ({ ...request, requiredCapabilities: [...request.requiredCapabilities] });

describe('Command Code exact non-thinking Chat Completions support', () => {
  it.each(['/provider/v1', '/provider/v1/', '/provider/v1/chat/completions'])('supports only the catalogued model on %s and explicitly disables thinking', async path => {
    const selected = { ...commandCode, endpoint: `https://api.commandcode.ai${path}` };
    const h = harness(() => wire(sse(textChunk('{"ok":true}', 'stop'), { choices: [], usage: { prompt_tokens: 20, completion_tokens: 5, total_tokens: 25 } }, '[DONE]'), { chunkSize: 1 }), { modelBinding: selected });
    try {
      expect(describeChatBinding(selected)).toEqual({ bindingId: binding.bindingId, capabilities: { streaming: 'known', toolCalls: 'known', jsonOutput: 'known' }, diagnostics: [] });
      const response = await h.model.callModel(selected, makeRequest(), { ...h.context, limits: { ...h.context.limits, maxOutputTokens: 4096 } });
      expect(response).toMatchObject({ completion: 'complete', message: { content: '{"ok":true}' }, usage: { inputTokens: 20, outputTokens: 5, totalTokens: 25 } });
      expect(h.dispatch).toHaveBeenCalledTimes(1);
      const sent = h.dispatch.mock.calls[0]![0];
      expect(sent.url.href).toBe('https://api.commandcode.ai/provider/v1/chat/completions');
      expect(sent.headers.authorization).toBe(`Bearer ${FAKE_SECRET}`);
      expect(JSON.parse(sent.body!)).toEqual({ model: commandCode.model, messages: [{ role: 'user', content: 'Explain an agent.' }], stream: true, stream_options: { include_usage: true }, max_tokens: 4096, tools: [READ_WEBPAGE_DECLARATION], response_format: { type: 'json_object' }, reasoning_effort: 'off' });
      expect(sent.body).toBe(serializeChatRequestBody(selected, makeRequest()));
      expect(sent.body).toBe(serializeChatRequestBody({ ...selected, options: { thinking: 'disabled' } }, makeRequest()));
      expect(h.records.every(record => record.origin === 'test')).toBe(true);
    } finally { h.vault.disposeSession('session-1'); }
  });

  it.each([
    ['https://api.commandcode.ai', commandCode.model],
    ['https://api.commandcode.ai/v1', commandCode.model],
    ['https://api.commandcode.ai/provider/v1/other', commandCode.model],
    ['https://api.commandcode.ai/provider/v1/chat/completions/', commandCode.model],
    ['https://api.commandcode.ai/provider/v1?route=other', commandCode.model],
    ['https://api.commandcode.ai/provider/v1#other', commandCode.model],
    ['https://api.commandcode.ai.evil.example/provider/v1', commandCode.model],
    ['http://api.commandcode.ai/provider/v1', commandCode.model],
    [commandCode.endpoint, 'deepseek/deepseek-v4-flash'],
    [commandCode.endpoint, 'deepseek/deepseek-v4.1-flash-fast'],
    [commandCode.endpoint, 'deepseek-v4.1-flash'],
    ['https://compatible.example/provider/v1', commandCode.model],
    ['https://api.deepseek.com/custom', binding.model]
  ])('keeps unverified pair %s + %s unknown and does not inject provider options', (endpoint, model) => {
    const selected = { ...commandCode, endpoint, model };
    expect(describeChatBinding(selected).capabilities).toMatchObject({ toolCalls: 'unknown', jsonOutput: 'unknown' });
    const body = JSON.parse(serializeChatRequestBody(selected, makeRequest()));
    expect(body).not.toHaveProperty('thinking'); expect(body).not.toHaveProperty('reasoning_effort');
    expect(describeChatBinding({ ...selected, options: { thinking: 'disabled' } }).diagnostics).toContainEqual(expect.objectContaining({ code: expect.stringMatching(/^(PROVIDER_OPTION_UNKNOWN|MODEL_CONFIGURATION)$/) }));
  });

  it('continues an SSE tool call using null assistant content and matching tool result without a reasoning replay', async () => {
    let calls = 0;
    const h = harness(() => wire(calls++ === 0 ? sse(
      { choices: [{ index: 0, delta: { tool_calls: [{ index: 0, id: 'call-page', type: 'function', function: { name: 'read_', arguments: '{"url":' } }] }, finish_reason: null }] },
      { choices: [{ index: 0, delta: { tool_calls: [{ index: 0, function: { name: 'webpage', arguments: '"https://example.com"}' } }] }, finish_reason: 'tool_calls' }] }, '[DONE]'
    ) : sse(textChunk('{"summary":"page"}', 'stop'), '[DONE]'), { chunkSize: 1 }), { modelBinding: commandCode });
    const context = { ...h.context, contextMeasurement: 'wireMessages' as const, limits: { ...h.context.limits, maxOutputTokens: 4096 } };
    try {
      const first = await h.model.callModel(commandCode, makeRequest(), context);
      expect(first.message).toEqual({ role: 'assistant', content: null, tool_calls: [{ id: 'call-page', type: 'function', function: { name: 'read_webpage', arguments: '{"url":"https://example.com"}' } }] });
      const messages = [...modelRequest.messages, { ...first.message, messageId: 'internal-assistant' }, { role: 'tool' as const, content: 'full page', tool_call_id: 'call-page', messageId: 'internal-tool' }];
      expect(await h.model.callModel(commandCode, { ...makeRequest(), messages }, context)).toMatchObject({ completion: 'complete', finishReason: 'stop' });
      expect(h.dispatch).toHaveBeenCalledTimes(2);
      const body = JSON.parse(h.dispatch.mock.calls[1]![0].body!);
      expect(body.messages).toEqual([{ role: 'user', content: 'Explain an agent.' }, first.message, { role: 'tool', content: 'full page', tool_call_id: 'call-page' }]);
      expect(body.reasoning_effort).toBe('off'); expect(body.max_tokens).toBe(4096);
    } finally { h.vault.disposeSession('session-1'); }
  });

  it('rejects enabled thinking, excess tokens, unknown tools, private DNS and unfixed origin before dispatch', async () => {
    const h = harness(() => wire(sse(textChunk('ok', 'stop'), '[DONE]')), { modelBinding: commandCode });
    const context = { ...h.context, limits: { ...h.context.limits, maxOutputTokens: 4096 } };
    try {
      await expect(h.model.callModel({ ...commandCode, options: { thinking: 'enabled' } }, makeRequest(), context)).rejects.toMatchObject({ diagnostic: { code: 'THINKING_UNSUPPORTED' } });
      await expect(h.model.callModel(commandCode, { ...makeRequest(), maxOutputTokens: 4097 }, context)).rejects.toMatchObject({ diagnostic: { code: 'MODEL_REQUEST_LIMIT' } });
      await expect(h.model.callModel({ ...commandCode, model: 'other' }, makeRequest(), context)).rejects.toMatchObject({ diagnostic: { code: 'MODEL_CAPABILITY_UNKNOWN' } });
      await expect(h.model.callModel(binding, modelRequest, context)).rejects.toMatchObject({ diagnostic: { code: 'CREDENTIAL_NOT_FIXED' } });
      expect(h.dispatch).not.toHaveBeenCalled(); expect(h.dns).not.toHaveBeenCalled();
    } finally { h.vault.disposeSession('session-1'); }
    const blocked = harness(() => wire(''), { modelBinding: commandCode, dns: async () => [{ address: '127.0.0.1', family: 4 }] });
    try {
      await expect(blocked.model.callModel(commandCode, makeRequest(), { ...blocked.context, limits: context.limits })).rejects.toMatchObject({ diagnostic: { code: 'OUTBOUND_ADDRESS_BLOCKED' } });
      expect(blocked.dispatch).not.toHaveBeenCalled();
    } finally { blocked.vault.disposeSession('session-1'); }
  });

  it('retains provider rejection with no automatic retry', async () => {
    const h = harness(() => wire('{"error":{"code":"invalid_request_error"}}', { status: 400, headers: { 'content-type': 'application/json' } }), { modelBinding: commandCode });
    try {
      await expect(h.model.callModel(commandCode, makeRequest(), { ...h.context, limits: { ...h.context.limits, maxOutputTokens: 4096 } })).rejects.toMatchObject({ diagnostic: { code: 'PROVIDER_REQUEST_REJECTED', providerStatus: 400 } });
      expect(h.dispatch).toHaveBeenCalledTimes(1);
    } finally { h.vault.disposeSession('session-1'); }
  });
});
