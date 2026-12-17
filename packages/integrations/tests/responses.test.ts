import { describe, expect, it } from 'vitest';
import { MAX_MODEL_OUTPUT_TOKENS, usageWithoutReasoning } from '@agent-learning/contracts';
import type { AssistantMessage, JsonObject, Message, ModelBinding } from '@agent-learning/contracts';
import { READ_WEBPAGE_DECLARATION, serializeModelRequestBody } from '../src';
import { binding, FAKE_SECRET, harness, modelRequest, sse, wire } from './fixtures';

const openai = (options: ModelBinding['options'] = {}, endpoint = 'https://api.openai.com/v1'): ModelBinding => ({ ...binding, endpoint, model: 'gpt-x', options });
const bodyOf = (target: ModelBinding, messages: Message[] = modelRequest.messages) => JSON.parse(serializeModelRequestBody(target, { ...modelRequest, messages, tools: [READ_WEBPAGE_DECLARATION] }));
const reasoning = (id = 'rs_1', encrypted_content = 'gAAAA-secret-thoughts'): JsonObject => ({ type: 'reasoning', id, summary: [], encrypted_content });
const said = (text: string, more: JsonObject = {}): JsonObject => ({ type: 'message', id: 'msg_1', role: 'assistant', status: 'completed', content: [{ type: 'output_text', text, annotations: [] }], ...more });
const called = (id: string, args = '{"url":"https://example.com"}'): JsonObject => ({ type: 'function_call', id: `fc_${id}`, call_id: id, name: 'read_webpage', arguments: args, status: 'completed' });
const added = (output_index: number, item: JsonObject) => ({ type: 'response.output_item.added', output_index, item }), done = (output_index: number, item: JsonObject) => ({ type: 'response.output_item.done', output_index, item });
const text = (output_index: number, delta: string) => ({ type: 'response.output_text.delta', output_index, delta }), summary = (delta: string) => ({ type: 'response.reasoning_summary_text.delta', output_index: 0, summary_index: 0, delta });
const usage = { input_tokens: 30, output_tokens: 70, total_tokens: 100, output_tokens_details: { reasoning_tokens: 50 } };
const completed = { type: 'response.completed', response: { usage } };
const tool = (id: string) => ({ id, type: 'function' as const, function: { name: 'read_webpage', arguments: '{"url":"https://example.com"}' } });
async function run(events: unknown[], target = openai({ thinking: 'enabled' })) {
  const h = harness(() => wire(sse(...events), { chunkSize: 11 }), { modelBinding: target });
  try { const response = await h.model.callModel(target, { ...modelRequest, tools: [READ_WEBPAGE_DECLARATION] }, { ...h.context, contextMeasurement: 'wireMessages' }); return { ...h, response }; } finally { h.vault.disposeSession('session-1'); }
}

describe('OpenAI 走 Responses 接口：请求', () => {
  it('地址、消息、工具和上限都换成它的写法，不让它存对话', async () => {
    const { dispatch } = await run([text(0, '好'), done(0, said('好')), completed]), sent = dispatch.mock.calls[0]![0];
    expect(sent.url.href).toBe('https://api.openai.com/v1/responses'); expect(sent.headers.authorization).toBe(`Bearer ${FAKE_SECRET}`);
    const { type, function: declared } = READ_WEBPAGE_DECLARATION;
    expect(JSON.parse(sent.body!)).toEqual({ model: 'gpt-x', input: [{ role: 'user', content: 'Explain an agent.' }], stream: true, store: false, max_output_tokens: 512, tools: [{ type, ...declared, strict: false }], reasoning: { effort: 'medium', summary: 'auto' } });
  });
  it.each([['https://api.openai.com/v1/'], ['https://api.openai.com/v1/chat/completions'], ['https://api.openai.com/v1/responses']])('地址写成 %s 也一样', async endpoint => {
    const { dispatch } = await run([done(0, said('好')), completed], openai({}, endpoint)); expect(dispatch.mock.calls[0]![0].url.href).toBe('https://api.openai.com/v1/responses');
  });
  it.each<[ModelBinding['options'], object | undefined]>([[{}, undefined], [{ thinking: 'disabled', reasoningEffort: 'high' }, { effort: 'none' }], [{ reasoningEffort: 'xhigh' }, { effort: 'xhigh', summary: 'auto' }]])('思考设置 %j', (options, expected) => { expect(bodyOf(openai(options)).reasoning).toEqual(expected); });
  it('JSON 输出模式和随机程度', () => {
    const body = JSON.parse(serializeModelRequestBody(openai({ temperature: 0.2, topP: 0.5 }), { ...modelRequest, requiredCapabilities: ['jsonOutput'] }));
    expect(body).toMatchObject({ text: { format: { type: 'json_object' } }, temperature: 0.2, top_p: 0.5 }); expect(body).not.toHaveProperty('response_format'); expect(body).not.toHaveProperty('tools');
  });
  it('没有原始输出的消息按文字和工具请求重写，别家的思考不发给它', () => {
    const messages: Message[] = [{ role: 'system', content: '规则' }, { role: 'assistant', content: '先读', reasoning_content: '别家的思考', tool_calls: [{ ...tool('call-1'), extra_content: { google: 'x' } }] }, { role: 'tool', content: '正文', tool_call_id: 'call-1' }];
    expect(bodyOf(openai(), messages).input).toEqual([{ role: 'system', content: '规则' }, { role: 'assistant', content: '先读' }, { type: 'function_call', call_id: 'call-1', name: 'read_webpage', arguments: '{"url":"https://example.com"}' }, { type: 'function_call_output', call_id: 'call-1', output: '正文' }]);
  });
});

describe('OpenAI 走 Responses 接口：回复', () => {
  it('思考摘要、回答、用量分开；原始输出存下来，思考 token 记在消息上', async () => {
    const items = [reasoning(), said('好的')];
    const { response, deltas, records } = await run([{ type: 'response.created', response: {} }, added(0, reasoning()), { type: 'response.reasoning_summary_part.added', summary_index: 0 }, summary('先想'), { type: 'response.reasoning_summary_part.added', summary_index: 1 }, summary('再想'), done(0, items[0]!), added(1, said('')), text(1, '好'), text(1, '的'), { type: 'response.some_new_event', anything: 1 }, done(1, items[1]!), completed]);
    expect(response).toMatchObject({ completion: 'complete', finishReason: 'stop', usage: { inputTokens: 30, outputTokens: 70, totalTokens: 100, reasoningTokens: 50 } });
    expect(response.message).toEqual({ role: 'assistant', content: '好的', reasoning: '先想\n\n再想', output_items: items, reasoning_tokens: 50 });
    expect(deltas.filter(delta => delta.kind === 'reasoning').map(delta => delta.text).join('')).toBe('先想\n\n再想'); expect(deltas.filter(delta => delta.kind === 'text').map(delta => delta.text).join('')).toBe('好的');
    expect(records.map(record => record.status)).toEqual(['sent', 'completed']);
  });
  it('工具请求用 call_id 当编号；原样传回时思考在前、工具请求在后', async () => {
    const items = [reasoning(), called('call_a'), called('call_b')];
    const { response } = await run([added(0, reasoning()), done(0, items[0]!), added(1, called('call_a', '')), { type: 'response.function_call_arguments.delta', output_index: 1, delta: '{"url":' }, { type: 'response.function_call_arguments.delta', output_index: 1, delta: '"https://example.com"}' }, done(1, items[1]!), done(2, items[2]!), completed]);
    expect(response).toMatchObject({ finishReason: 'tool_calls', message: { content: null, tool_calls: [tool('call_a'), tool('call_b')] } });
    const history: Message[] = [response.message, { role: 'tool', content: '甲', tool_call_id: 'call_a' }, { role: 'tool', content: '乙', tool_call_id: 'call_b' }];
    expect(bodyOf(openai({ thinking: 'enabled' }), history).input).toEqual([...items, { type: 'function_call_output', call_id: 'call_a', output: '甲' }, { type: 'function_call_output', call_id: 'call_b', output: '乙' }]);
    // 换到别的服务，或者消息被改过，就不再用原始输出。
    expect(bodyOf({ ...binding, endpoint: 'https://api.moonshot.cn/v1', options: {} }, history).messages[0]).toEqual({ role: 'assistant', content: null, tool_calls: [tool('call_a'), tool('call_b')] });
    expect(bodyOf(openai(), [{ ...response.message, content: '改过' }]).input.map((item: JsonObject) => item.type ?? item.role)).toEqual(['assistant', 'function_call', 'function_call']);
  });
  it('中途说明算思考，不混进回答', async () => {
    const note = said('我先读一下资料。', { phase: 'commentary', id: 'msg_0' }), answer = said('{"ok":true}', { phase: 'final_answer' });
    const { response } = await run([added(0, { ...note, content: [] }), text(0, '我先读一下资料。'), done(0, note), added(1, { ...answer, content: [] }), text(1, '{"ok":true}'), done(1, answer), completed]);
    expect(response.message).toMatchObject({ content: '{"ok":true}', reasoning: '我先读一下资料。' }); expect(bodyOf(openai(), [response.message]).input).toEqual([note, answer]);
  });
  it('拒绝回答时显示它说的话', async () => {
    const item: JsonObject = { ...said(''), content: [{ type: 'refusal', refusal: '这个我不能帮忙。' }] };
    const { response } = await run([{ type: 'response.refusal.delta', output_index: 0, delta: '这个我不能帮忙。' }, done(0, item), completed]);
    expect(response.message.content).toBe('这个我不能帮忙。'); expect(bodyOf(openai(), [response.message]).input).toEqual([item]);
  });
  it('写到一半到了上限：算截断，没写完的输出不传回去', async () => {
    const { response } = await run([done(0, reasoning()), text(1, '写到一'), done(1, said('写到一', { status: 'incomplete' })), { type: 'response.incomplete', response: { incomplete_details: { reason: 'max_output_tokens' }, usage } }]);
    expect(response).toMatchObject({ completion: 'complete', finishReason: 'length', message: { content: '写到一' } }); expect(response.message).not.toHaveProperty('output_items');
  });
  it('断流算没收完；流里的报错归到已有的几类', async () => {
    expect((await run([text(0, '半')])).response).toMatchObject({ completion: 'incomplete', finishReason: null, message: { content: '半' } });
    for (const [event, code] of [[{ type: 'response.failed', response: { error: { code: 'rate_limit_exceeded', message: 'x' } } }, 'PROVIDER_RATE_LIMIT'], [{ type: 'response.failed', response: { error: { code: 'server_error' } } }, 'PROVIDER_HTTP_ERROR'], [{ type: 'error', code: 'invalid_prompt', message: 'x' }, 'PROVIDER_REQUEST_REJECTED'], [{ type: 'error', error: { code: 'insufficient_quota' } }, 'BALANCE_INSUFFICIENT']] as const) await expect(run([text(0, '半'), event]), code).rejects.toMatchObject({ diagnostic: { code } });
    await expect(run([{ type: 'response.output_text.delta', delta: 1 }])).rejects.toMatchObject({ diagnostic: { code: 'MODEL_STREAM_FORMAT' } });
  });
  it('密钥出现在回答里会抹掉；加密思考被抹过就不再传回', async () => {
    const leaked = await run([text(0, `key ${FAKE_SECRET}`), done(0, said(`key ${FAKE_SECRET}`)), completed]);
    expect(JSON.stringify([leaked.response, leaked.deltas, leaked.records])).not.toContain(FAKE_SECRET); expect(leaked.response.message.content).toBe('key [REDACTED]');
    const broken = await run([done(0, reasoning('rs_1', `gAAAA-${FAKE_SECRET}`)), text(1, '好'), done(1, said('好')), completed]);
    expect(broken.response.message).toEqual({ role: 'assistant', content: '好' });
  });
});

describe('没有验证过组织的账号', () => {
  const refusal = (param: string) => wire(JSON.stringify({ error: { message: 'must be verified', param, code: 'unsupported_value' } }), { status: 400, headers: { 'content-type': 'application/json' } });
  it('要不到思考摘要时去掉摘要再发一次，只留一条记录', async () => {
    const target = openai({ reasoningEffort: 'high' }), h = harness(input => JSON.parse(input.body!).reasoning.summary ? refusal('reasoning.summary') : wire(sse(text(0, '好'), done(0, said('好')), completed)), { modelBinding: target });
    expect(await h.model.callModel(target, modelRequest, h.context)).toMatchObject({ message: { content: '好' } });
    expect(h.dispatch.mock.calls.map(call => JSON.parse(call[0].body!).reasoning)).toEqual([{ effort: 'high', summary: 'auto' }, { effort: 'high' }]);
    expect(h.records.map(record => record.status)).toEqual(['sent', 'completed']); h.vault.disposeSession('session-1');
  });
  it('别的原因被拒绝，不会再发', async () => {
    const target = openai({ reasoningEffort: 'high' }), h = harness(() => refusal('reasoning.effort'), { modelBinding: target });
    await expect(h.model.callModel(target, modelRequest, h.context)).rejects.toMatchObject({ diagnostic: { code: 'PROVIDER_REQUEST_REJECTED' } }); expect(h.dispatch).toHaveBeenCalledTimes(1); h.vault.disposeSession('session-1');
  });
});

it('教学窗口：加密的思考按当时报的 token 去掉，只算这一轮的', () => {
  const answer = (reasoning_tokens: number): AssistantMessage => ({ role: 'assistant', content: '好', reasoning: '摘要', output_items: [reasoning()], reasoning_tokens });
  const messages: Message[] = [{ role: 'user', content: '一' }, answer(700), { role: 'user', content: '二' }, answer(300)];
  expect(usageWithoutReasoning(openai({ thinking: 'enabled' }), messages, { inputTokens: 2000, outputTokens: 90, totalTokens: null, reasoningTokens: 50 })).toEqual({ inputTokens: 1700, outputTokens: 40 });
});
it('写满单次回复上限的流也收得下', async () => {
  const pieces = Array.from({ length: MAX_MODEL_OUTPUT_TOKENS }, () => ({ ...text(0, '字'), item_id: `msg_${'a'.repeat(50)}`, content_index: 0, logprobs: [], sequence_number: 12345 }));
  const { response } = await run([...pieces, done(0, said('字'.repeat(MAX_MODEL_OUTPUT_TOKENS))), completed]); expect(response.message.content).toHaveLength(MAX_MODEL_OUTPUT_TOKENS);
});
