// 上下文页里和记忆有关的两块：系统提示最后的“站长的习惯”，和 remember、revise、forget 的结果。
import { describe, expect, it } from 'vitest';
import { memoryText, skillListText } from '@agent-learning/contracts';
import type { Message, ModelRequest, ModelResponse } from '@agent-learning/contracts';
import { contextUsage, memoryToolName, splitMemory } from '../src/context/context-usage';

const notes = [{ id: 'm1', content: '回复开头写“站长您好”。' }, { id: 'm2', content: '最后一行写“出处：”。' }], habits = memoryText(notes);
const list = skillListText([{ name: 'notice-card', description: '把资料写成告示。' }]);
const request = (messages: Message[]): ModelRequest => ({ bindingId: 'model', messages, maxOutputTokens: 100, tools: [], requiredCapabilities: [] });
const usage: ModelResponse['usage'] = { inputTokens: 1000, outputTokens: 10, totalTokens: null };
const user: Message = { role: 'user', content: '以后回复开头写站长您好' };
const asks = (...calls: [string, string][]): Message => ({ role: 'assistant', content: null, tool_calls: calls.map(([id, name]) => ({ id, type: 'function', function: { name, arguments: '{}' } })) });
const result = (id: string, message = '记好了：m1'): Message => ({ role: 'tool', tool_call_id: id, content: JSON.stringify({ result: message }) });
const labels = (messages: Message[]) => contextUsage(request(messages), usage).parts.map(part => part.label);

describe('站长的习惯', () => {
  it('从系统提示最后分出来，写明条数', () => {
    const parts = contextUsage(request([{ role: 'system', content: `你是驿站的员工。\n\n${habits}` }, user]), usage).parts;
    expect(parts.map(part => part.label)).toEqual(['系统提示', '站长的习惯（2 条）', '用户消息']);
    expect(parts[0]!.messages).toEqual([{ role: 'system', content: '你是驿站的员工。' }]); expect(parts[1]!.messages).toEqual([{ role: 'system', content: habits }]);
    expect(parts.reduce((sum, part) => sum + part.tokens, 0)).toBe(1000);
  });
  it('和 Skill 清单一起接：系统提示、清单、习惯三块', () => {
    expect(labels([{ role: 'system', content: `你是驿站的员工。\n\n${list}\n\n${habits}` }, user])).toEqual(['系统提示', 'Skill 清单', '站长的习惯（2 条）', '用户消息']);
    expect(labels([{ role: 'system', content: habits }, user])).toEqual(['站长的习惯（2 条）', '用户消息']);
  });
  it('认的是组件接上去的写法', () => {
    expect(splitMemory(`前面\n\n${habits}`)).toEqual({ before: '前面', memory: habits, count: 2 });
    expect(splitMemory('你是驿站的员工。')).toBeNull(); expect(splitMemory(`${habits}\n\n最后再检查一遍。`)).toBeNull(); expect(splitMemory(`前面的话${habits}`)).toBeNull();
  });
});
describe('记忆工具的结果', () => {
  it('按工具标“记一条、改一条、划一条”，不混进工具结果', () => {
    const messages = [{ role: 'system', content: '你是驿站的员工。' } as Message, user, asks(['a', 'remember'], ['b', 'fetch_webpage']), result('a'), result('b', '网页'), asks(['c', 'forget']), result('c', '划掉了：m1')];
    expect(labels(messages)).toEqual(['系统提示', '用户消息', '模型回答', '工具结果', '记一条、划一条']);
    expect(memoryToolName(result('a'), new Map([['a', 'remember']]))).toBe('remember'); expect(memoryToolName(result('b'), new Map([['b', 'fetch_webpage']]))).toBeNull(); expect(memoryToolName(user, new Map())).toBeNull();
  });
  it('同一种不止一次：写次数', () => {
    expect(labels([user, asks(['a', 'remember'], ['b', 'remember'], ['c', 'revise']), result('a'), result('b'), result('c', '改好了：m1')]).at(-1)).toBe('记一条（2 次）、改一条');
  });
});
