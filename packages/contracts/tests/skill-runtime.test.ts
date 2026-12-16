// Skill 在运行时用到的部分：清单怎么写、一次运行存下的可用列表、read_skill 的结果怎么回传给模型。
import { describe, expect, it } from 'vitest';
import { projectToolResult, SKILL_LIMITS, SKILL_LIST_INTRO, SKILL_READ_ERROR, skillBodyReadable, skillListText, skillSnapshot, SkillSnapshotSchema, toolFailureDisposition, withSkillList } from '../src';
import type { Diagnostic, ToolResult } from '../src';

const notice = { name: 'notice-card', description: '把资料写成告示。', body: '# 写告示\n\n先读资料。' }, faq = { name: 'faq-card', description: '把资料写成问答。', body: '# 出问答' };
const failure = (code: string, source: Diagnostic['source']): Diagnostic => ({ code, source, severity: 'error', message: code, path: [], retryable: false });

describe('清单的写法', () => {
  it('固定的一句开头，后面每份一行：名称和用途，没有正文', () => {
    expect(SKILL_LIST_INTRO).toBe('你有下面这些 Skill。这里只有名称和用途。要用哪一份，先用 read_skill 读它的正文，再照正文做。');
    expect(skillListText([notice, faq])).toBe(`${SKILL_LIST_INTRO}\n- notice-card：把资料写成告示。\n- faq-card：把资料写成问答。`);
    expect(skillListText([notice, faq])).not.toContain('先读资料');
  });
  it('可用列表是空的：什么都不写', () => {
    expect(skillListText([])).toBe(''); expect(withSkillList('你是驿站的员工。', [])).toBe('你是驿站的员工。'); expect(withSkillList(undefined, [])).toBe('');
  });
  it('接在系统提示后面，中间空一行；没接系统提示就只有清单', () => {
    expect(withSkillList('你是驿站的员工。', [notice])).toBe(`你是驿站的员工。\n\n${skillListText([notice])}`);
    expect(withSkillList(undefined, [notice])).toBe(skillListText([notice])); expect(withSkillList('', [notice])).toBe(skillListText([notice]));
  });
});
describe('一次运行存下的可用列表', () => {
  it('只留名称、用途和正文三项', () => {
    expect(skillSnapshot([{ ...notice, extra: [{ key: 'license', value: 'MIT' }] } as never])).toEqual([notice]);
  });
  it(`最多 ${SKILL_LIMITS.maxAvailable} 份`, () => {
    const many = Array.from({ length: SKILL_LIMITS.maxAvailable + 1 }, (_item, index) => ({ ...notice, name: `skill-${index}` }));
    expect(SkillSnapshotSchema.safeParse(many.slice(0, SKILL_LIMITS.maxAvailable)).success).toBe(true); expect(SkillSnapshotSchema.safeParse(many).success).toBe(false);
  });
  it('正文是空的或者超过上限，算读不出来', () => {
    expect(skillBodyReadable('# 写告示')).toBe(true); expect(skillBodyReadable(' \n ')).toBe(false);
    expect(skillBodyReadable('字'.repeat(SKILL_LIMITS.maxBodyCharacters))).toBe(true); expect(skillBodyReadable('字'.repeat(SKILL_LIMITS.maxBodyCharacters + 1))).toBe(false);
  });
});
describe('read_skill 的结果', () => {
  it('回传给模型的只有名称和正文', () => {
    const result: ToolResult = { status: 'success', tool_call_id: 't1', callId: 'c1', value: { skill: 'notice-card', description: notice.description, body: notice.body, contentDigest: 'a'.repeat(64), callId: 'c1' } };
    expect(JSON.parse(projectToolResult(result))).toEqual({ skill: 'notice-card', body: notice.body });
  });
  it('别的工具结果照旧，不会被当成 Skill', () => {
    const result: ToolResult = { status: 'success', tool_call_id: 't1', callId: 'c1', value: { skill: 'notice-card', body: notice.body } };
    expect(JSON.parse(projectToolResult(result))).toEqual({ skill: 'notice-card', body: notice.body });
    expect(projectToolResult({ status: 'success', tool_call_id: 't1', callId: 'c1', value: { answer: 42 } })).toBe('{"answer":42}');
  });
  it('名称不对、正文读不出：回传给模型，运行继续', () => {
    expect(toolFailureDisposition(failure(SKILL_READ_ERROR.notFound, 'environment'))).toBe('recoverable');
    expect(toolFailureDisposition(failure(SKILL_READ_ERROR.unreadable, 'environment'))).toBe('recoverable');
    expect(JSON.parse(projectToolResult({ status: 'error', tool_call_id: 't1', callId: 'c1', error: failure(SKILL_READ_ERROR.notFound, 'environment') }))).toMatchObject({ error: { code: 'SKILL_NOT_FOUND' } });
  });
  it('这一关没有可用列表：不算能改的错误，运行停下', () => {
    expect(toolFailureDisposition(failure(SKILL_READ_ERROR.unavailable, 'configuration'))).toBe('failed');
  });
});
