// 第八关“她又忘了站长的规矩”的页面：文字在 copy.ts，下一步和员工的反应在 progress.ts，
// 设置里的记忆工具、课程页的对照、回信怎么显示在 MemoryLesson.tsx，记忆页在 MemoryPanel.tsx。
import type { SessionArchive } from '@agent-learning/contracts';
import { MEMORY_PROMPT, memoryDefinition, memoryToolsOfRound } from '../../../../../../packages/levels/src/memory-level';
import type { SessionLevelPage, SessionWork } from '../page';
import { sessionOutputs } from '../presentation';
import { GENERAL_HELP, LOOKUP, ROUND_COPY } from './copy';
import { LetterView, MemoryComparison } from './MemoryLesson';
import { nextStep, reaction } from './progress';

const usedInput = (archive: SessionArchive, runId: string, text: string) => archive.inputs.some(input => input.consumedByRunId === runId && input.text.trim() === text);
/** 哪些回答算回信：用给定原文要来的。前几轮的回信不拿去评测。 */
export function readLetters(archive: SessionArchive): SessionWork[] {
  return sessionOutputs(archive).filter(output => usedInput(archive, output.runId, MEMORY_PROMPT)).map(output => ({ ...output, role: 'reply' }));
}
export const levelEightPage: SessionLevelPage = {
  definition: memoryDefinition, number: 8,
  rounds: ROUND_COPY, generalHelp: GENERAL_HELP, lookup: LOOKUP, referenceLabels: {},
  tutorialTopics: { 1: 'memory-gap', 2: 'memory-write', 3: 'memory-context', 4: 'memory-revise' },
  inherited: '这是你第七关通过的方案，带着 Skill 可用列表，没有带上第七关的对话。',
  works: { read: readLetters, View: LetterView },
  side: ['context'],
  memory: { toolsOfRound: memoryToolsOfRound, Compare: MemoryComparison },
  story: { opening: 'level-08/opening', closing: 'level-08/closing', reaction },
  nextStep,
  rewards: ['长期记忆'],
};
