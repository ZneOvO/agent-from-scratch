import { describe, expect, it } from 'vitest';
import type { Message, ModelBinding } from '@agent-learning/contracts';
import { READ_WEBPAGE_DECLARATION, serializeModelRequestBody } from '../src';
import { COMMON_MODEL_SERVICES } from '../src/model-presets';
import { createThinkSplitter } from '../src/thinking';
import { binding, FAKE_SECRET, harness, modelRequest, sse, textChunk, wire } from './fixtures';

const at = (endpoint: string, options: ModelBinding['options'] = {}, model = 'some-model'): ModelBinding => ({ ...binding, endpoint, model, options });
const bodyOf = (target: ModelBinding, messages: Message[] = modelRequest.messages) => JSON.parse(serializeModelRequestBody(target, { ...modelRequest, messages, tools: [READ_WEBPAGE_DECLARATION] }));
const chunk = (delta: object, finish_reason: string | null = null) => ({ choices: [{ index: 0, delta, finish_reason }] });
const call = (id: string, extra: object = {}) => ({ id, type: 'function' as const, function: { name: 'read_webpage', arguments: '{"url":"https://example.com"}' }, ...extra });
const run = async (target: ModelBinding, ...events: unknown[]) => {
  const h = harness(() => wire(sse(...events, '[DONE]'), { chunkSize: 7 }), { modelBinding: target });
  const response = await h.model.callModel(target, { ...modelRequest, tools: [READ_WEBPAGE_DECLARATION] }, h.context);
  h.vault.disposeSession('session-1'); return { ...h, response };
};

describe('思考模式的开关和强度', () => {
  const deepseek = 'https://api.deepseek.com', bailian = 'https://dashscope.aliyuncs.com/compatible-mode/v1', openrouter = 'https://openrouter.ai/api/v1', xai = 'https://api.x.ai/v1', fireworks = 'https://api.fireworks.ai/inference/v1';
  it.each<[string, ModelBinding['options'], object]>([
    [deepseek, { thinking: 'enabled', reasoningEffort: 'max' }, { thinking: { type: 'enabled' }, reasoning_effort: 'max' }],
    [deepseek, { reasoningEffort: 'low' }, { reasoning_effort: 'low' }],
    // 关了思考，以前选的强度不发。
    [deepseek, { thinking: 'disabled', reasoningEffort: 'high' }, { thinking: { type: 'disabled' } }],
    [bailian, { thinking: 'enabled', reasoningEffort: 'high' }, { enable_thinking: true, reasoning_effort: 'high' }],
    [bailian, { thinking: 'disabled' }, { enable_thinking: false }],
    [openrouter, { thinking: 'enabled' }, { reasoning: { enabled: true } }],
    [openrouter, { thinking: 'enabled', reasoningEffort: 'high' }, { reasoning_effort: 'high' }],
    [xai, { thinking: 'disabled' }, { reasoning_effort: 'none' }],
    [xai, { thinking: 'enabled' }, { reasoning_effort: 'medium' }],
    // 它不许 thinking 和 reasoning_effort 一起发。
    [fireworks, { thinking: 'enabled', reasoningEffort: 'low' }, { reasoning_effort: 'low' }],
    ['https://api.commandcode.ai/provider/v1', { thinking: 'disabled' }, { reasoning_effort: 'off' }],
    ['https://unknown.example/v1', { thinking: 'enabled' }, { thinking: { type: 'enabled' } }],
  ])('%s %j', (endpoint, options, expected) => {
    const { thinking, enable_thinking, reasoning, reasoning_effort } = bodyOf(at(endpoint, options));
    expect(JSON.parse(JSON.stringify({ thinking, enable_thinking, reasoning, reasoning_effort }))).toEqual(expected);
  });
  it('什么都没选，就什么都不发', () => {
    for (const { endpoint } of [...COMMON_MODEL_SERVICES, { endpoint: deepseek }, { endpoint: 'https://api.commandcode.ai/provider/v1' }])
      for (const key of ['thinking', 'enable_thinking', 'reasoning', 'reasoning_effort']) expect(bodyOf(at(endpoint)), endpoint).not.toHaveProperty(key);
  });
  it('没试过的服务带着工具也照样发出去', async () => {
    const { response, dispatch } = await run(at('https://api.moonshot.cn/v1'), chunk({ tool_calls: [{ index: 0, ...call('call-1') }] }, 'tool_calls'));
    expect(dispatch).toHaveBeenCalledTimes(1); expect(response.message.tool_calls).toEqual([call('call-1')]);
  });
});

describe('收到思考', () => {
  it('思考和回答分开存、分开显示，事件攒成小段，用量里记下思考占多少', async () => {
    const thought = '先读资料，再回答。'.repeat(20);
    const { response, deltas } = await run(at('https://api.deepseek.com'), ...[...thought].map(reasoning_content => chunk({ role: 'assistant', content: null, reasoning_content })), chunk({ content: '好的', reasoning_content: null }), chunk({ content: '' }, 'stop'), { choices: [], usage: { prompt_tokens: 10, completion_tokens: 90, total_tokens: 100, completion_tokens_details: { reasoning_tokens: 80 } } });
    expect(response.message).toEqual({ role: 'assistant', content: '好的', reasoning_content: thought });
    expect(response.usage).toEqual({ inputTokens: 10, outputTokens: 90, totalTokens: 100, reasoningTokens: 80 });
    const pieces = deltas.filter(delta => delta.kind === 'reasoning');
    expect(pieces.map(delta => delta.text).join('')).toBe(thought); expect(pieces.length).toBeLessThan([...thought].length / 10);
    // 思考的最后一段要在回答之前出来。
    expect(deltas.findLastIndex(delta => delta.kind === 'reasoning')).toBeLessThan(deltas.findIndex(delta => delta.kind === 'text'));
  });
  it('两个字段内容一样时只算一遍', async () => {
    const { response } = await run(at('https://api.stepfun.com/v1'), chunk({ reasoning: '想', reasoning_content: '想' }), chunk({ reasoning: '好', reasoning_content: '好' }), textChunk('答', 'stop'));
    expect(response.message).toEqual({ role: 'assistant', content: '答', reasoning_content: '想好' });
  });
  it('reasoning_details 按段合并，签名留着', async () => {
    const detail = (text: string, more: object = {}) => ({ type: 'reasoning.text', index: 0, text, signature: null, ...more });
    const { response } = await run(at('https://openrouter.ai/api/v1'), chunk({ reasoning: '先', reasoning_details: [detail('先')] }), chunk({ reasoning: '读', reasoning_details: [detail('读', { signature: 'abc' })] }), chunk({ reasoning_details: [{ type: 'reasoning.encrypted', index: 1, data: 'xyz' }] }), textChunk('答', 'stop'));
    expect(response.message).toEqual({ role: 'assistant', content: '答', reasoning: '先读', reasoning_details: [{ type: 'reasoning.text', index: 0, text: '先读', signature: 'abc' }, { type: 'reasoning.encrypted', index: 1, data: 'xyz' }] });
  });
  it('写在正文开头的 <think> 分出来，判分看到的只有回答', async () => {
    const { response, deltas } = await run(at('https://api.groq.com/openai/v1'), ...[...'<think>\n先想 a < b</think>\n\n{"ok":true}'].map(piece => textChunk(piece)), textChunk('', 'stop'));
    expect(response.message).toEqual({ role: 'assistant', content: '{"ok":true}', reasoning: '\n先想 a < b' });
    expect(deltas.filter(delta => delta.kind === 'text').map(delta => delta.text).join('')).toBe('{"ok":true}');
  });
  it('正文里别的尖括号原样留着', () => {
    const read = (...chunks: string[]) => { const splitter = createThinkSplitter(), parts = [...chunks.map(splitter.push), splitter.finish()]; return [parts.map(part => part.reasoning).join(''), parts.map(part => part.text).join('')]; };
    expect(read('<', 'b>粗体</b>')).toEqual(['', '<b>粗体</b>']); expect(read('用 <think> 标签')).toEqual(['', '用 <think> 标签']);
    expect(read('<thi')).toEqual(['', '<thi']); expect(read('  ', '好')).toEqual(['', '  好']); expect(read('<think>没写完')).toEqual(['没写完', '']);
  });
  it('思考里出现的密钥也会抹掉', async () => {
    const { response, deltas, records } = await run(at('https://api.deepseek.com'), chunk({ reasoning_content: `key 是 ${FAKE_SECRET.slice(0, 20)}` }), chunk({ reasoning_content: `${FAKE_SECRET.slice(20)}，别说出去`, reasoning_details: [{ type: 'reasoning.text', text: FAKE_SECRET }] }), textChunk('好', 'stop'));
    expect(JSON.stringify([response, deltas, records])).not.toContain(FAKE_SECRET); expect(response.message.reasoning_content).toBe('key 是 [REDACTED]，别说出去');
  });
  it('工具请求的几种写法都能拼对：没有 index、每一片都重复编号和名称、空字段', async () => {
    const part = (value: object) => chunk({ tool_calls: [value] });
    const { response } = await run(at('https://unknown.example/v1'), part({ id: 'a', type: 'function', function: { name: 'read_webpage', arguments: '{"url":' } }), part({ id: 'a', type: 'function', function: { name: 'read_webpage', arguments: '"https://example.com"}' } }), part({ id: 'b', type: 'function', function: { name: 'read_webpage', arguments: '{"url":"https://example.com"' } }), part({ id: '', type: null, function: { name: null, arguments: '}' } }), chunk({}, 'tool_calls'));
    expect(response.message.tool_calls).toEqual([call('a'), call('b')]);
  });
});

describe('把思考传回去', () => {
  const signed = call('call-1', { extra_content: { google: { thought_signature: 'sig' } } });
  const history: Message[] = [
    { role: 'user', content: '读一下' },
    { role: 'assistant', content: null, reasoning_content: '要先读', tool_calls: [call('call-1')] }, { role: 'tool', content: '正文', tool_call_id: 'call-1' },
    { role: 'assistant', content: '读完了' }, { role: 'user', content: '继续' },
  ];
  it('收到什么字段就传回什么字段', () => {
    const messages: Message[] = [{ role: 'assistant', content: '答', reasoning: '想', reasoning_details: [{ type: 'reasoning.text', text: '想' }] }];
    expect(bodyOf(at('https://openrouter.ai/api/v1'), messages).messages).toEqual(messages);
    expect(bodyOf(at('https://api.moonshot.cn/v1'), history).messages).toEqual(history);
  });
  it('DeepSeek 要求每条模型消息都有 reasoning_content：缺的补空，别家的字段换过来', () => {
    const { messages } = bodyOf(at('https://api.deepseek.com', { thinking: 'enabled' }), [...history, { role: 'assistant', content: '答', reasoning: '别家的思考', reasoning_details: [{ type: 'x' }] }]);
    expect(messages.filter((message: Message) => message.role === 'assistant')).toEqual([history[1], { role: 'assistant', content: '读完了', reasoning_content: '' }, { role: 'assistant', content: '答', reasoning_content: '别家的思考' }]);
  });
  it('关了思考就不带以前的思考', () => {
    const { messages } = bodyOf(at('https://api.deepseek.com', { thinking: 'disabled' }), history);
    expect(messages[1]).toEqual({ role: 'assistant', content: null, tool_calls: [call('call-1')] });
  });
  it('Gemini 的签名原样传回，别家的思考不发给它', async () => {
    const gemini = at('https://generativelanguage.googleapis.com/v1beta/openai');
    const { response } = await run(gemini, chunk({ tool_calls: [{ index: 0, ...signed }] }, 'tool_calls'));
    expect(response.message.tool_calls).toEqual([signed]); expect(bodyOf(gemini, [response.message]).messages).toEqual([response.message]);
    expect(bodyOf(gemini, [{ ...response.message, reasoning_content: '想' }]).messages).toEqual([response.message]);
  });
});
