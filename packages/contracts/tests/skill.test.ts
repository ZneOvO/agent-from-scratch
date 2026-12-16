import { describe, expect, it } from 'vitest';
import { checkSkill, checkSkillList, formatSkillFile, parseSkillFile, SKILL_ISSUE, SKILL_LIMITS, SKILL_NOTICE, SkillSchema, skillNotices, tidySkill } from '../src';

const file = (head: string, body = '# 正文\n\n照这里做。') => `---\n${head}\n---\n\n${body}\n`;
const codes = (text: string) => parseSkillFile(text).issues.map(issue => issue.code);
const skill = { name: 'notice-card', description: '写告示的时候用。', body: '# 写告示', extra: [] };

describe('读一份 SKILL.md', () => {
  it('读出名称、用途和正文；正文两头的空行去掉', () => {
    const result = parseSkillFile(file('name: notice-card\ndescription: 把资料写成告示。客人要告示的时候用。'));
    expect(result).toEqual({ skill: { name: 'notice-card', description: '把资料写成告示。客人要告示的时候用。', body: '# 正文\n\n照这里做。', extra: [] }, issues: [], notices: [] });
  });
  it('带引号的值、Windows 换行和开头的 BOM 都能读', () => {
    const result = parseSkillFile(`\uFEFF${file('name: "faq-card"\ndescription: \'它说：\'\'可以\'\'。\'').replaceAll('\n', '\r\n')}`);
    expect(result.skill).toMatchObject({ name: 'faq-card', description: "它说：'可以'。", body: '# 正文\n\n照这里做。' });
    expect(parseSkillFile(file('name: a\ndescription: "带 \\"引号\\" 和 \\\\ 的用途"')).skill?.description).toBe('带 "引号" 和 \\ 的用途');
  });
  it('别的字段原样留着，不起作用；注释和空行不管', () => {
    const result = parseSkillFile(file('# 说明\nname: a\n\ndescription: 用途\nlicense: Apache-2.0\ncompatibility: 需要联网\nmetadata:\n  author: 老站长\n  version: "1.0"\nallowed-tools: Bash(git:*) Read'));
    expect(result.skill?.extra).toEqual(['license: Apache-2.0', 'compatibility: 需要联网', 'metadata:', '  author: 老站长', '  version: "1.0"', 'allowed-tools: Bash(git:*) Read']);
    expect(result.notices.map(notice => notice.code)).toEqual([SKILL_NOTICE.allowedTools]);
  });
  it('没有开头，或者开头没收尾，不收', () => {
    expect(codes('# 只有正文')).toEqual([SKILL_ISSUE.frontmatterMissing]);
    expect(codes('---\nname: a\ndescription: 用途\n\n# 正文')).toEqual([SKILL_ISSUE.frontmatterMissing]);
    expect(codes('')).toEqual([SKILL_ISSUE.frontmatterMissing]);
  });
  it.each([
    ['多行写法', 'name: a\ndescription: >\n  折起来的用途', 3],
    ['列表', 'name: a\ndescription: 用途\ntags:\n  - 告示', 4],
    ['metadata 写在一行里', 'name: a\ndescription: 用途\nmetadata: {author: x}', 4],
    ['metadata 下面有两层', 'name: a\ndescription: 用途\nmetadata:\n  a:\n    b: c', 5],
    ['没跟在 metadata 后面的缩进', 'name: a\n  description: 用途', 3],
    ['同一个键写了两次', 'name: a\nname: b\ndescription: 用途', 3],
    ['不是“键: 值”', 'name: a\ndescription: 用途\n随便一行', 4],
    ['引号没收尾', 'name: "a\ndescription: 用途', 2],
  ])('开头里%s：不收，并指出是第几行', (_label, head, line) => {
    expect(parseSkillFile(file(head)).issues).toEqual([expect.objectContaining({ code: SKILL_ISSUE.frontmatterUnreadable, line })]);
    expect(parseSkillFile(file(head)).issues[0]!.message).toContain(`第 ${line} 行`);
  });
  it('缺 name、缺 description、正文是空的，一次都说出来', () => {
    expect(codes('---\nlicense: MIT\n---\n')).toEqual([SKILL_ISSUE.nameMissing, SKILL_ISSUE.descriptionMissing, SKILL_ISSUE.bodyEmpty]);
    expect(parseSkillFile('---\nlicense: MIT\n---\n').issues[0]!.message).toBe('开头里没有 name。');
  });
  it('正文提到脚本或附带文件：收下，但提醒不支持', () => {
    expect(parseSkillFile(file('name: a\ndescription: 用途', '运行 scripts/extract.py，再看 references/REFERENCE.md。')).notices.map(notice => notice.code)).toEqual([SKILL_NOTICE.files]);
    expect(skillNotices({ body: '讲 JavaScripts/ 和 assets 的课', extra: [] })).toEqual([]);
  });
  it('写回去再读，和原来一样；用途里有冒号、井号、引号也一样', () => {
    for (const description of ['把资料写成告示。', '用途: 带冒号 #和井号', '"引号开头" 的用途', '- 横线开头', '反斜杠 \\ 和 "引号"']) {
      const original = { ...skill, description, extra: ['license: MIT', 'metadata:', '  author: x'] };
      expect(parseSkillFile(formatSkillFile(original)).skill, description).toEqual(original);
    }
  });
});

describe('名称、用途和正文的规则', () => {
  it.each(['a', 'notice-card', 'faq-card-2', '7', 'a'.repeat(64)])('名称 %s 可以', name => expect(checkSkill({ ...skill, name })).toEqual([]));
  it.each(['Notice', 'notice_card', '-notice', 'notice-', 'notice--card', '告示', 'notice card', 'a.b'])('名称 %s 不行', name => expect(checkSkill({ ...skill, name }).map(issue => issue.code)).toEqual([SKILL_ISSUE.nameInvalid]));
  it('名称最多 64 个字符，用途最多 1,024 个，正文最多 3,000 字；中文一个字算一个', () => {
    expect(checkSkill({ ...skill, name: 'a'.repeat(65) }).map(issue => issue.code)).toEqual([SKILL_ISSUE.nameTooLong]);
    expect(checkSkill({ ...skill, description: '用'.repeat(SKILL_LIMITS.maxDescriptionCharacters) })).toEqual([]);
    expect(checkSkill({ ...skill, description: '用'.repeat(SKILL_LIMITS.maxDescriptionCharacters + 1) }).map(issue => issue.code)).toEqual([SKILL_ISSUE.descriptionTooLong]);
    expect(checkSkill({ ...skill, body: '字'.repeat(SKILL_LIMITS.maxBodyCharacters) })).toEqual([]);
    expect(checkSkill({ ...skill, body: '字'.repeat(SKILL_LIMITS.maxBodyCharacters + 1) })).toEqual([{ code: SKILL_ISSUE.bodyTooLong, message: '正文最多 3,000 字，现在是 3,001 字。' }]);
  });
  it('只有空白的名称、用途、正文都算没写', () => {
    expect(checkSkill({ name: ' ', description: '\n', body: '  \n ' }).map(issue => issue.code)).toEqual([SKILL_ISSUE.nameMissing, SKILL_ISSUE.descriptionMissing, SKILL_ISSUE.bodyEmpty]);
  });
  it('存之前收拾：去掉两头空白，用途里的换行换成空格', () => {
    const tidy = tidySkill({ name: ' notice-card ', description: ' 第一行\n  第二行 ', body: '\n# 正文\r\n照做\n', extra: ['license: MIT'] });
    expect(tidy).toEqual({ name: 'notice-card', description: '第一行 第二行', body: '# 正文\n照做', extra: ['license: MIT'] });
    expect(SkillSchema.safeParse(tidy).success).toBe(true);
    expect(SkillSchema.safeParse({ ...tidy, description: '两行\n用途' }).success).toBe(false);
    expect(SkillSchema.safeParse({ ...tidy, other: 1 }).success).toBe(false);
  });
});

describe('可用列表', () => {
  const list = (...names: string[]) => names.map(name => ({ name }));
  it('不能重名；改自己不算重名', () => {
    expect(checkSkillList(list('a', 'b'), 'a').map(issue => issue.code)).toEqual([SKILL_ISSUE.nameTaken]);
    expect(checkSkillList(list('a', 'b'), 'a', 'a')).toEqual([]);
    expect(checkSkillList(list('a', 'b'), 'b', 'a').map(issue => issue.code)).toEqual([SKILL_ISSUE.nameTaken]);
  });
  it('最多 4 份；满了以后还能改已有的', () => {
    expect(checkSkillList(list('a', 'b', 'c'), 'd')).toEqual([]);
    expect(checkSkillList(list('a', 'b', 'c', 'd'), 'e').map(issue => issue.code)).toEqual([SKILL_ISSUE.listFull]);
    expect(checkSkillList(list('a', 'b', 'c', 'd'), 'e', 'd')).toEqual([]);
  });
});
