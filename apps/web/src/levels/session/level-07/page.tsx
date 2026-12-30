// 第七关“客人的要求五花八门”的页面：文字在 copy.ts，下一步和员工的反应在 progress.ts，问答怎么显示在 Faq.tsx。
// Skill 页在 ../SkillPanel.tsx，写 read_skill 的那一块在 ../ToolOffers.tsx。
import type { SessionArchive } from '@agent-learning/contracts';
import { EXAMPLE_SKILLS } from '../../../../../../packages/levels/src/example-skills';
import { PARCELS_FAQ_PROMPT, parseParcelsFaq } from '../../../../../../packages/levels/src/parcels-faq';
import { isSkillsCard, onlyRun, READ_SKILL_EXAMPLE, readSkillDeclaration, readSkillReady, skillsDefinition, SKILLS_INPUTS, skillsOpened, skillsShelf, withReadSkill } from '../../../../../../packages/levels/src/skills-level';
import type { SessionLevelPage, SessionWork } from '../page';
import { sessionOutputs } from '../presentation';
import { CHECKED, FAQ_FORMAT, GENERAL_HELP, LOOKUP, ROUND_COPY } from './copy';
import { FaqBody, faqTitle, FaqView, readNoticeCard } from './Faq';
import { isFaq, nextStep, reaction } from './progress';

const usedInput = (archive: SessionArchive, runId: string, text: string) => archive.inputs.some(input => input.consumedByRunId === runId && input.text.trim() === text);
/** 哪些回答算问答：用给定原文要来的，或者写成了问答格式的。前两轮的回答不算。 */
export function readFaqs(archive: SessionArchive): SessionWork[] {
  return sessionOutputs(archive).filter(output => isFaq(output.raw) || usedInput(archive, output.runId, PARCELS_FAQ_PROMPT)).map(output => ({ ...output, role: 'faq' }));
}
/** 对照表的一列：最近一次用这段文字、而且正常完成的运行。 */
const latest = (text: string, fresh: boolean) => (archives: readonly SessionArchive[]) => {
  const found = archives.flatMap(archive => sessionOutputs(archive).filter(output => output.report.status === 'completed' && usedInput(archive, output.runId, text) && (!fresh || onlyRun(archive, output.runId))).map(output => ({ archive, runId: output.runId, output: output.raw, at: output.report.createdAt })))
    .sort((a, b) => a.at.localeCompare(b.at)).at(-1);
  return found ? { archive: found.archive, runId: found.runId, output: found.output } : null;
};
export const levelSevenPage: SessionLevelPage = {
  definition: skillsDefinition, number: 7,
  rounds: ROUND_COPY, generalHelp: GENERAL_HELP, lookup: LOOKUP,
  tutorialTopics: { 1: 'skills-list', 2: 'skills-read', 3: 'skills-switch' },
  canvas: {
    from: '第六关', shelf: skillsShelf, opened: skillsOpened, owns: isSkillsCard,
    tools: [{ id: 'read-skill', how: 'write', from: 2, title: '给 read_skill 写说明', about: '读手册的工具已经有了。您写的用途是给模型看的。模型说出手册名，Tool Use 就去取正文。', tools: [{ name: READ_SKILL_EXAMPLE.function.name, example: READ_SKILL_EXAMPLE, read: solution => readSkillDeclaration(solution) ?? null, ready: readSkillReady, put: withReadSkill }] }],
  },
  format: { fromRound: 3, title: '问答的格式', summary: FAQ_FORMAT, detail: () => EXAMPLE_SKILLS.find(item => item.name === 'faq-card')!.file },
  works: { read: readFaqs, View: FaqView, freshSession: true },
  chat: { work: { name: '问答', parses: raw => { const faq = parseParcelsFaq(raw); return faq.ok && faq.value.kind === 'faq'; } }, card: { title: faqTitle, Body: FaqBody }, notice: readNoticeCard },
  side: ['context'],
  skills: { examples: EXAMPLE_SKILLS, compareRound: 3, compare: [{ title: '糖糖的告示', find: latest(SKILLS_INPUTS.notice, false) }, { title: '周老师的问答', find: latest(PARCELS_FAQ_PROMPT, true) }] },
  story: { opening: 'level-07/opening', closing: 'level-07/closing', reaction },
  nextStep,
  rewards: ['Skill'], madeIn: '任务 3', checked: CHECKED,
};
