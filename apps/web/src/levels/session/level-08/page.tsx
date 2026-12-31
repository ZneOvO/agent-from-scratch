// 第八关“她又忘了站长的规矩”的页面：文字在 copy.ts，下一步和员工的反应在 progress.ts，
// 课程页的对照、回信怎么显示在 MemoryLesson.tsx，记忆页在 ../MemoryPanel.tsx，加记忆工具的那一块在 ../ToolOffers.tsx。
import type { MemoryTool, SessionArchive } from '@agent-learning/contracts';
import { isMemoryCard, MEMORY_PROMPT, MEMORY_TOOL_EXAMPLES, memoryDefinition, memoryOpened, memoryShelf, memoryToolDeclaration, memoryToolReady, withMemoryTool } from '../../../../../../packages/levels/src/memory-level';
import type { SessionLevelPage, SessionWork } from '../page';
import type { OfferedTool, ToolOffer } from '../ToolOffers';
import { sessionOutputs } from '../presentation';
import { CHECKED, GENERAL_HELP, LOOKUP, ROUND_COPY } from './copy';
import { LetterView, MemoryComparison, UmbrellaQuestion } from './MemoryLesson';
import { nextStep, reaction } from './progress';

const usedInput = (archive: SessionArchive, runId: string, text: string) => archive.inputs.some(input => input.consumedByRunId === runId && input.text.trim() === text);
/** 哪些回答算回信：用给定原文要来的。前几轮的回信不拿去评测。 */
export function readLetters(archive: SessionArchive): SessionWork[] {
  return sessionOutputs(archive).filter(output => usedInput(archive, output.runId, MEMORY_PROMPT)).map(output => ({ ...output, role: 'reply' }));
}
/** 示例写好了，点一下就加进来；加进来以后用途还能改。 */
const offered = (tool: MemoryTool): OfferedTool => ({ name: tool, example: MEMORY_TOOL_EXAMPLES[tool], read: solution => memoryToolDeclaration(solution, tool) ?? null, ready: solution => memoryToolReady(solution, tool), put: (solution, value) => withMemoryTool(solution, tool, value) });
/** 第十一关也给：去掉了还加得回来。 */
export const REMEMBER_OFFER: ToolOffer = { id: 'remember', how: 'add', from: 2, title: '记一条：remember', about: '您亲口交代的，她记下来，带着您的原话。', tools: [offered('remember')] };
export const levelEightPage: SessionLevelPage = {
  definition: memoryDefinition, number: 8,
  rounds: ROUND_COPY, generalHelp: GENERAL_HELP, lookup: LOOKUP,
  tutorialTopics: { 1: 'memory-gap', 2: 'memory-write', 3: 'memory-context', 4: 'memory-revise' },
  canvas: {
    from: '第七关', shelf: memoryShelf, opened: memoryOpened, owns: isMemoryCard,
    // 新给的排在前面，和第九关一样：加进来的那组带着框，排在它后面，要点的“都加进来”就掉到窗口底边上了。
    tools: [
      { id: 'change-notes', how: 'add', from: 4, title: '改一条、划一条：revise 和 forget', about: '改过的只递新的那版，划掉的不再递，旧的都留着能查。', tools: [offered('revise'), offered('forget')] },
      REMEMBER_OFFER,
    ],
  },
  works: { read: readLetters, View: LetterView, freshSession: true },
  side: ['context'],
  memory: { Compare: MemoryComparison },
  story: { opening: 'level-08/opening', closing: 'level-08/closing', reaction },
  nextStep,
  rewards: ['长期记忆'], madeIn: '任务 5', checked: CHECKED, AfterPass: UmbrellaQuestion,
};
