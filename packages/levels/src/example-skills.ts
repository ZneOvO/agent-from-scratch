// 第七关的两份示例 Skill。原文就是一份完整的 SKILL.md，和细案第五节一字不差（docs/plans/browser-only/level-07-spec.md）。
// 两份的字段故意不一样：交出来的东西一眼看得出模型读的是哪一份。
// 改这里的字，等于改第七关的题目：判定（细案第七节）是照 faq-card 的格式写的。
// 现在还没有关卡用它。packages/levels/tests/example-skills.test.ts 守着格式和长度。
import { parseSkillFile, type Skill } from '@agent-learning/contracts';

const NOTICE_CARD = `---
name: notice-card
description: 把一份驿站资料写成贴给客人看的告示。客人要告示、提醒、要点的时候用。
---

# 写告示

## 步骤

1. 先用 read_webpage 读客人指定的资料。没读过资料，不要写。
2. 客人问几件事，就写几条要点，一件事一条，顺序和客人问的一样。
3. 每条先写结论，再用一句话解释，再举一个例子。例子里的数字要和资料一致。
4. 只写资料里有的内容。资料没写的，不要补。

## 产物

只输出一个 JSON 对象，不要代码围栏，不要别的文字。

- formatVersion：固定写 "1.0.0"
- kind：固定写 "notice"
- title：告示的标题，以“告示：”开头
- items：数组，每条有四个字段
  - point：要点，一句话，不超过 20 个字
  - explain：解释，一句话
  - example：一个例子
  - source：资料名
`;

const FAQ_CARD = `---
name: faq-card
description: 把一份驿站资料写成一问一答。客人要问答、常见问题、想考考别人的时候用。
---

# 出问答

## 步骤

1. 先用 read_webpage 读客人指定的资料。没读过资料，不要出题。
2. 客人问几件事，就出几道，一件事一道，顺序和客人问的一样。
3. 问题要像客人会问的话。回答的第一句先给结论，例如“可以”“3 天”“1 元”。
4. basis 照抄资料里能直接读出答案的那一句，一个字都不要改。

## 产物

只输出一个 JSON 对象，不要代码围栏，不要别的文字。

- formatVersion：固定写 "1.0.0"
- kind：固定写 "faq"
- title：标题，以“问答：”开头
- items：数组，每条有四个字段
  - question：问题
  - answer：回答，不超过 40 个字
  - basis：资料里的原句
  - source：资料名
`;

/** 一份示例。file 是 SKILL.md 的原文，预览和“恢复成示例”用；skill 是读出来的名称、用途和正文。 */
export interface ExampleSkill { name: string; label: string; file: string; skill: Skill }
const example = (label: string, file: string): ExampleSkill => {
  const { skill, issues } = parseSkillFile(file);
  if (!skill) throw new Error(`示例 Skill 不合格式：${issues.map(issue => issue.message).join(' ')}`);
  return Object.freeze({ name: skill.name, label, file, skill: Object.freeze({ ...skill, extra: Object.freeze([...skill.extra]) as unknown as string[] }) });
};

/** 平台给的两份示例，按第七关用到的顺序排。label 是界面上的中文叫法。 */
export const EXAMPLE_SKILLS: readonly ExampleSkill[] = Object.freeze([example('写告示', NOTICE_CARD), example('出问答', FAQ_CARD)]);
export const getExampleSkill = (name: string): ExampleSkill | undefined => EXAMPLE_SKILLS.find(item => item.name === name);
