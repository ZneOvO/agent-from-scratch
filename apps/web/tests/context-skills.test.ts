// 上下文页里和 Skill 有关的两块：系统提示里的“Skill 清单”，和 read_skill 读回来的“Skill 正文”。
import { describe, expect, it } from 'vitest';
import { skillListText } from '@agent-learning/contracts';
import type { Message, ModelRequest, ModelResponse } from '@agent-learning/contracts';
import { contextUsage, readSkillBody, skillBodyName, splitSkillList } from '../src/context/context-usage';

const SKILLS = [{ name: 'notice-card', description: '把资料写成告示。' }, { name: 'faq-card', description: '把资料写成问答。' }], list = skillListText(SKILLS);
const request = (messages: Message[]): ModelRequest => ({ bindingId: 'model', messages, maxOutputTokens: 100, tools: [], requiredCapabilities: [] });
const usage: ModelResponse['usage'] = { inputTokens: 1000, outputTokens: 10, totalTokens: null };
const system: Message = { role: 'system', content: `你是驿站的员工。\n\n${list}` }, user: Message = { role: 'user', content: '写一张告示' };
const asks = (...ids: string[]): Message => ({ role: 'assistant', content: null, tool_calls: ids.map(id => ({ id, type: 'function', function: { name: 'read_skill', arguments: '{"name":"notice-card"}' } })) });
const body = (id: string, skill = 'notice-card'): Message => ({ role: 'tool', tool_call_id: id, content: JSON.stringify({ skill, body: '# 写告示\n\n先读资料。' }) });
const page: Message = { role: 'tool', tool_call_id: 'p1', content: JSON.stringify({ title: '驿站须知', content: '营业时间……' }) };
const labels = (messages: Message[], sent?: Pick<ModelRequest, 'messages'> | null) => contextUsage(request(messages), usage, request(messages), sent).parts.map(part => part.label);

describe('Skill 清单', () => {
  it('从系统提示里单独分出来，前面那段还是系统提示', () => {
    const result = contextUsage(request([system, user]), usage);
    expect(result.parts.map(part => part.label)).toEqual(['系统提示', 'Skill 清单', '用户消息']);
    expect(result.parts[0]!.messages).toEqual([{ role: 'system', content: '你是驿站的员工。' }]); expect(result.parts[1]!.messages).toEqual([{ role: 'system', content: list }]);
    expect(result.parts.reduce((sum, part) => sum + part.tokens, 0)).toBe(1000);
  });
  it('没接系统提示时，整条都是 Skill 清单', () => {
    expect(labels([{ role: 'system', content: list }, user])).toEqual(['Skill 清单', '用户消息']);
  });
  it('认的是组件接上去的写法：固定的一句开头，后面每份一行', () => {
    expect(splitSkillList(`你是驿站的员工。\n\n${list}`)).toEqual({ before: '你是驿站的员工。', list });
    expect(splitSkillList('你是驿站的员工。')).toBeNull();
    // 学员自己在系统提示里提到这句话，后面不是清单，不拆。
    expect(splitSkillList(`${list}\n\n最后再检查一遍。`)).toBeNull(); expect(splitSkillList(`前面的话${list}`)).toBeNull();
  });
  it('不用 Skill 的请求，和以前分得一样', () => {
    expect(labels([{ role: 'system', content: '你是驿站的员工。' }, user, asks('p1'), page])).toEqual(['系统提示', '用户消息', '模型回答', '工具结果']);
  });
});
describe('Skill 正文', () => {
  it('read_skill 的结果标出是哪一份，不混进工具结果', () => {
    expect(labels([system, user, asks('s1', 'p1'), body('s1'), page])).toEqual(['系统提示', 'Skill 清单', '用户消息', '模型回答', '工具结果', 'Skill 正文：notice-card']);
    expect(readSkillBody(body('s1'))).toEqual({ skill: 'notice-card', body: '# 写告示\n\n先读资料。' });
    expect(readSkillBody({ role: 'tool', tool_call_id: 's1', content: '{"skill":"x","body":"正文","extra":0}' })).toBeNull();
    expect(skillBodyName(body('s1'))).toBe('notice-card'); expect(skillBodyName(page)).toBeNull(); expect(skillBodyName(user)).toBeNull();
    expect(skillBodyName({ role: 'tool', tool_call_id: 'x', content: '不是 JSON' })).toBeNull();
    expect(skillBodyName({ role: 'tool', tool_call_id: 'x', content: JSON.stringify({ error: { code: 'SKILL_NOT_FOUND' } }) })).toBeNull();
  });
  it('读了两份：两个名称都列出来', () => {
    expect(labels([system, user, asks('s1', 's2'), body('s1'), body('s2', 'faq-card')]).at(-1)).toBe('Skill 正文：notice-card、faq-card');
  });
  it('同一份读了不止一次：标“重复读取”', () => {
    expect(labels([system, user, asks('s1'), body('s1'), asks('s2', 's3'), body('s2'), body('s3', 'faq-card')]).at(-1)).toBe('Skill 正文：notice-card（重复读取）、faq-card');
  });
  it('已经读到、还没随请求发给模型：标“尚未发送”；发过的不标', () => {
    const now = [system, user, asks('s1'), body('s1'), asks('s2'), body('s2', 'faq-card')];
    expect(labels(now, request([system, user, asks('s1'), body('s1')])).at(-1)).toBe('Skill 正文：notice-card、faq-card（尚未发送）');
    expect(labels(now, request(now)).at(-1)).toBe('Skill 正文：notice-card、faq-card'); expect(labels(now, null).at(-1)).toBe('Skill 正文：notice-card、faq-card');
  });
});
