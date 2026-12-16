import { describe, expect, it } from 'vitest';
import { checkSkillList, formatSkillFile, parseSkillFile, SKILL_LIMITS } from '@agent-learning/contracts';
import { EXAMPLE_SKILLS, getExampleSkill } from '../src/example-skills';

describe('第七关的两份示例 Skill', () => {
  it('是写告示和出问答两份，名称不重，能一起放进可用列表', () => {
    expect(EXAMPLE_SKILLS.map(item => [item.name, item.label])).toEqual([['notice-card', '写告示'], ['faq-card', '出问答']]);
    expect(checkSkillList([EXAMPLE_SKILLS[0]!.skill], EXAMPLE_SKILLS[1]!.name)).toEqual([]);
    expect(EXAMPLE_SKILLS.length).toBeLessThanOrEqual(SKILL_LIMITS.maxAvailable);
    expect(getExampleSkill('faq-card')).toBe(EXAMPLE_SKILLS[1]); expect(getExampleSkill('nope')).toBeUndefined();
  });
  it.each(EXAMPLE_SKILLS.map(item => [item.name, item] as const))('%s 的原文是一份合格的 SKILL.md，没有提醒，写回去一字不差', (_name, item) => {
    expect(parseSkillFile(item.file)).toEqual({ skill: item.skill, issues: [], notices: [] });
    expect(formatSkillFile(item.skill)).toBe(item.file);
    expect(item.skill.extra).toEqual([]);
  });
  // 细案第三节：两份示例连开头各约 450 字。正文短，才看得出“只发清单”和“读了正文”的差别。
  it.each(EXAMPLE_SKILLS.map(item => [item.name, item] as const))('%s 连开头 400 到 500 字', (_name, item) => {
    expect([...item.file].length).toBeGreaterThanOrEqual(400); expect([...item.file].length).toBeLessThanOrEqual(500);
  });
  it('两份都先读资料、只交一个 JSON；kind 和字段不一样，判定靠它分清读的是哪一份', () => {
    const [notice, faq] = EXAMPLE_SKILLS.map(item => item.skill.body);
    for (const body of [notice!, faq!]) { expect(body).toContain('read_webpage'); expect(body).toContain('只输出一个 JSON 对象'); expect(body).toContain('formatVersion：固定写 "1.0.0"'); }
    expect(notice).toContain('kind：固定写 "notice"'); expect(faq).toContain('kind：固定写 "faq"');
    for (const field of ['point', 'explain', 'example', 'source']) expect(notice).toContain(`  - ${field}：`);
    for (const field of ['question', 'answer', 'basis', 'source']) expect(faq).toContain(`  - ${field}：`);
    expect(faq).not.toContain('point'); expect(notice).not.toContain('basis');
  });
  it('用途一眼分得开：一份说告示，一份说问答', () => {
    expect(EXAMPLE_SKILLS[0]!.skill.description).toContain('告示'); expect(EXAMPLE_SKILLS[0]!.skill.description).not.toContain('问答');
    expect(EXAMPLE_SKILLS[1]!.skill.description).toContain('问答'); expect(EXAMPLE_SKILLS[1]!.skill.description).not.toContain('告示');
  });
});
