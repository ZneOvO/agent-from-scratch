import { describe, expect, it } from 'vitest';
import { estimateMessageTokens, estimateTextTokens, summaryMessage } from '@agent-learning/contracts';
import type { AssistantMessage, Message, ModelRequest, ModelResponse } from '@agent-learning/contracts';
import { contextUsage, formatShare, messageText, runUsage, withoutReasoning } from '../src/context/context-usage';

const declaration: ModelRequest['tools'][number] = { type: 'function', function: { name: 'read_webpage', description: '读取网页', parameters: { type: 'object' } } };
const request = (messages: Message[], tools: ModelRequest['tools'] = []): ModelRequest => ({ bindingId: 'model', messages, maxOutputTokens: 100, tools, requiredCapabilities: [] });
const usage = (inputTokens: number | null, outputTokens: number | null): ModelResponse['usage'] => ({ inputTokens, outputTokens, totalTokens: null });
const call: Message = { role: 'assistant', content: null, tool_calls: [{ id: 'call-1', type: 'function', function: { name: 'read_webpage', arguments: '{"url":"https://example.com"}' } }] };
const system: Message = { role: 'system', content: '一'.repeat(10) }, user: Message = { role: 'user', content: '二'.repeat(30) }, page: Message = { role: 'tool', tool_call_id: 'call-1', content: '三'.repeat(400) };

describe('上下文由哪些部分组成', () => {
  it('总数用服务商返回的真实值，各部分按估的 token 分，加起来正好是总数', () => {
    const result = contextUsage(request([system, user, call, page], [declaration]), usage(997, 20));
    expect(result).toMatchObject({ inputTokens: 997, outputTokens: 20, estimated: false });
    expect(result.parts.map(part => part.label)).toEqual(['系统提示', '工具定义', '用户消息', '模型回答', '工具结果']);
    expect(result.parts.reduce((sum, part) => sum + part.tokens, 0)).toBe(997);
    expect(result.parts.reduce((sum, part) => sum + part.share, 0)).toBeCloseTo(1);
    const tokens = estimateMessageTokens([system, user, call, page]) + estimateTextTokens(JSON.stringify([declaration]));
    expect(result.parts.at(-1)!.share).toBeCloseTo(300 / tokens);
  });
  it('同一句系统提示、同一份资料，工具定义占得多的那次和对话长的那次，分到的数一样', () => {
    // 工具定义全是英文，字多 token 少。按字数分的话，第一次的系统提示只有 6，第二次有 8。
    const first = [system, user], later = [...first, call, page], total = (messages: Message[]) => estimateMessageTokens(messages) + estimateTextTokens(JSON.stringify([declaration]));
    const parts = (messages: Message[]) => Object.fromEntries(contextUsage(request(messages, [declaration]), usage(total(messages), 1)).parts.map(part => [part.id, part.tokens]));
    expect(parts(first)).toMatchObject({ system: 8, user: 23 }); expect(parts(later)).toMatchObject({ system: 8, user: 23, toolResult: 300 }); expect(parts(first).tools).toBe(parts(later).tools);
  });
  it('中文和英文混着，服务商数的和课程估的又不一样：同一段中文，在英文少的和英文多的两次里，分到的数差不多', () => {
    // 假的服务商：一个汉字 0.62，一个英文字母 0.27。中文那段 400 字，真的是 248。
    const said: Message = { role: 'user', content: '说'.repeat(400) }, short: Message = { role: 'tool', tool_call_id: 'call-1', content: 'a'.repeat(100) }, long: Message = { role: 'tool', tool_call_id: 'call-1', content: 'a'.repeat(2100) };
    const chinese = (page: Message, total: number) => contextUsage(request([said, page]), usage(total, 1)).parts.find(part => part.id === 'user')!.tokens;
    const few = chinese(short, 248 + 27), many = chinese(long, 248 + 567); expect(few).toBeGreaterThan(240); expect(Math.abs(many - few) / few).toBeLessThan(0.1);
  });
  it('没有内容的部分不列出来', () => {
    expect(contextUsage(request([user]), usage(12, 3)).parts.map(part => part.id)).toEqual(['user']);
    expect(contextUsage(request([{ role: 'user', content: '' }]), usage(4, 3)).parts).toEqual([]);
  });
  it('工具请求算在模型回答里', () => {
    expect(messageText(call)).toBe('read_webpage{"url":"https://example.com"}');
    expect(contextUsage(request([user, call]), usage(50, 1)).parts.map(part => part.id)).toEqual(['user', 'assistant']);
  });
  it('摘要单独算一部分，不混进用户消息', () => {
    expect(contextUsage(request([summaryMessage('第一轮的事'), user]), usage(60, 1)).parts.map(part => part.label)).toEqual(['摘要', '用户消息']);
  });
  it('服务商没返回输入 token 时按字数估，并标出来', () => {
    expect(contextUsage(request([user]), null)).toMatchObject({ inputTokens: 23, outputTokens: null, estimated: true });
    expect(contextUsage(request([user]), usage(null, 5))).toMatchObject({ inputTokens: 23, outputTokens: 5, estimated: true });
  });
});
describe('之前的对话', () => {
  const before: Message[] = [{ role: 'user', content: '四'.repeat(50) }, { role: 'assistant', content: '五'.repeat(50) }];
  it('这次任务前面的消息算之前的对话，系统提示不算', () => {
    expect(contextUsage(request([system, ...before, { role: 'user', content: '六'.repeat(40) }]), usage(150, 1)).earlierTokens).toBe(100);
    expect(contextUsage(request([system, user]), usage(40, 1)).earlierTokens).toBe(0);
  });
  it('同一次运行的后几次调用，只认第一次调用时就有的对话', () => {
    const first = request([system, ...before, user]), later = request([...first.messages, call, page, { role: 'user', content: '补充' }]);
    const total = contextUsage(later, usage(1000, 1), first);
    expect(total.earlierTokens).toBe(Math.round(1000 * estimateMessageTokens(before) / estimateMessageTokens(later.messages)));
  });
});
describe('一次运行的用量', () => {
  const answer = (value: ModelResponse['usage']): ModelResponse => ({ callId: 'c', message: { role: 'assistant', content: '好的' }, completion: 'complete', finishReason: 'stop', usage: value });
  it('把每次调用加起来', () => {
    expect(runUsage([{ request: request([user]), response: answer(usage(350, 51)) }, { request: request([user, call, page]), response: answer(usage(4857, 400)) }])).toEqual({ inputTokens: 5207, outputTokens: 451, reasoningTokens: 0, estimated: false, calls: 2 });
  });
  it('有一次没返回真实数，就标成估的；没调用过就不显示', () => {
    expect(runUsage([{ request: request([user]), response: answer(null) }])).toEqual({ inputTokens: 23, outputTokens: 2, reasoningTokens: 0, estimated: true, calls: 1 });
    expect(runUsage([])).toBeNull();
  });
  it('思考单独算一部分；教学窗口里去掉它，其余的数不受影响', () => {
    const thinking: AssistantMessage = { role: 'assistant', content: '好'.repeat(40), reasoning_content: '想'.repeat(40) }, value = { inputTokens: 200, outputTokens: 90, totalTokens: 290, reasoningTokens: 60 };
    expect(contextUsage(request([user, thinking]), value)).toMatchObject({ inputTokens: 200, reasoningTokens: 60 });
    expect(contextUsage(request([user, thinking]), value).parts.map(part => [part.id, part.messages.length])).toEqual([['user', 1], ['reasoning', 1], ['assistant', 1]]);
    expect(runUsage([{ request: request([user]), response: { ...answer(value), message: thinking } }])).toMatchObject({ outputTokens: 90, reasoningTokens: 60 });
    // 40 个汉字的思考约 30 token。
    const plain = withoutReasoning({ request: request([user, thinking]), usage: value, firstRequest: request([user, thinking]) }), shown = contextUsage(plain.request, plain.usage);
    expect(shown).toMatchObject({ inputTokens: 170, outputTokens: 30, reasoningTokens: 0 }); expect(shown.parts.map(part => part.id)).toEqual(['user', 'assistant']);
  });
});
it('占比写法', () => { expect([formatShare(0.773), formatShare(0.0004), formatShare(1)]).toEqual(['77.3%', '<0.1%', '100.0%']); });
