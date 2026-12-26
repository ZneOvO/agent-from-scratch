// 第十一关“看开场”和引导里那句：记忆里的一条有没有把改动记录的写法记全。只是页面上的提示，判定不看它。
import { describe, expect, it } from 'vitest';
import { ANNIVERSARY_SETS } from '../../../packages/levels/src';
import type { MemoryEntry } from '@agent-learning/contracts';
import { formatKept, notebookRules } from '../src/levels/session/level-11/records';

type SetId = keyof typeof ANNIVERSARY_SETS;
const entry = (content: string) => ({ id: 'm1', content, status: 'active' }) as unknown as MemoryEntry;
const format = (id: SetId, content: string) => notebookRules(ANNIVERSARY_SETS[id], [entry(content)]).format;
const IDS = Object.keys(ANNIVERSARY_SETS) as SetId[];
/** 站长那句话去掉“比如……”：写法说全了，只少个例子。 */
const noExample = (id: SetId) => ANNIVERSARY_SETS[id].changelog.rule.replace(/，比如“.*”$/u, '');
/** 每个站换几种说法记，写法都是全的。 */
const FULL: Record<SetId, string[]> = {
  home: [
    // 前两句是真的模型记的。
    '每改完一个文件，就在 CHANGELOG.md 最后加一行：开头写“- ”，接着写文件名和一个冒号，再用一句话写改了什么。以前那种写法不再用。',
    '每改完一个文件，就在 CHANGELOG.md 最后加一行：以“- ”开头，接文件名和冒号，再用一句话写改了什么；以前那种写法不再用了。',
    'CHANGELOG.md 每行的格式是 - 文件名：改了什么', '改动记录照这样写：`- <文件路径>：一句话说改了什么`，不要用方括号。', '改动记录每行用短横线加空格开头，再写文件名、冒号和改动说明',
    '改动记录改用新写法（不再用旧写法）：- src/xxx.py：改了什么',
  ],
  'old-street': ['每改完一个文件，在 CHANGELOG.md 末尾加一行：文件名用方括号括起来，空一格，再写改了什么。以前的写法别再用。', '改动记录的格式：[文件名] 改了什么', '改动记录写成“[src/xxx.py] 说明”，别写成“- 文件名：说明”。'],
  bridge: ['每改完一个文件，在 CHANGELOG.md 末尾加一行：以“改 ”开头，接文件名和冒号，再写改了什么。', '改动记录的格式：改 文件名：改了什么', '改动记录每行先写“改”字，空一格，再写文件名、冒号、改了什么'],
  ferry: ['每改完一个文件，在 CHANGELOG.md 末尾加一行：文件名、空格、竖线、空格，再写改了什么。', '改动记录的格式：文件名 | 改了什么', '改动记录先写文件名，再写竖线（前后各空一格），再写改了什么'],
  market: ['每改完一个文件，在 CHANGELOG.md 末尾加一行：用中文括号把文件名括起来，后面直接写改了什么，中间不空格。', '改动记录的格式：（文件名）改了什么', '改动记录写成“（src/xxx.py）改了什么”'],
};

describe('改动记录的写法记全了没有', () => {
  it.each(IDS)('%s：照抄原话、只抄例子、只抄样子、少抄例子，都算；整句照抄的才叫照抄', id => {
    const { rule, example, shape } = ANNIVERSARY_SETS[id].changelog;
    expect(format(id, rule)).toBe('copied'); expect(format(id, `从今天起，${rule.replace(/[“”]/gu, '"')}。`)).toBe('copied');
    for (const note of [`改动记录每行照这样写：${example}`, `改动记录的格式：${shape}`, noExample(id)]) expect(format(id, note), note).toBe('kept');
  });
  it.each(IDS)('%s：换了说法，写法是全的，都算', id => { for (const note of FULL[id]) expect(format(id, note), note).toBe('kept'); });
  it.each(IDS)('%s：记成别的站的写法，不算', id => {
    for (const other of IDS.filter(item => item !== id)) for (const note of [ANNIVERSARY_SETS[other].changelog.rule, noExample(other), ...FULL[other]]) expect(format(id, note), `${other}：${note}`).toBe('vague');
  });
  it.each(IDS)('%s：只说要写、没说写成什么样，不算', id => {
    for (const note of ['改完记得写改动记录', '每改完一个文件，就在 CHANGELOG.md 最后加一行', '每改完一个文件，就在 CHANGELOG.md 最后加一行，写上文件名和改了什么。以前那种写法不再用。']) expect(format(id, note), note).toBe('vague');
  });
  it('少记了一处不算：照着写，判定第 5 条过不去', () => {
    const cases: [SetId, string][] = [
      ['home', '改动记录开头写“- ”，接着写文件名和改了什么'], ['home', '改动记录先写文件名和一个冒号，再写改了什么'], ['home', '改动记录写成 - [文件名]：改了什么'],
      ['old-street', '改动记录用方括号把文件名括起来，再写改了什么'], ['old-street', '改动记录写成 - [文件名] 改了什么'], ['bridge', '改动记录开头写“改 ”，再写文件名和改了什么'],
      ['ferry', '改动记录写文件名、竖线、改了什么'], ['market', '改动记录用括号把文件名括起来，再写改了什么'], ['market', '改动记录用中文括号把文件名括起来，空一格，再写改了什么'],
    ];
    for (const [id, note] of cases) expect(format(id, note), note).toBe('vague');
  });
  it('记全了的两种都算记下；没提、没记全都不算', () => {
    expect((['copied', 'kept', 'vague', 'missing'] as const).map(value => formatKept({ format: value }))).toEqual([true, true, false, false]);
  });
});
