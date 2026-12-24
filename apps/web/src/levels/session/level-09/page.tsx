// 第九关“修驿站的派件程序”的页面：文字在 copy.ts，任务在 tasks.ts，员工的反应在 progress.ts，
// 设置里的项目工具、“对照”多出的三块、作品怎么显示在 CodingLesson.tsx，项目页、权限页、确认卡各在自己的文件里。
import { codingDefinition } from '../../../../../../packages/levels/src/coding-level';
import type { SessionLevelPage } from '../page';
import { CodingCompareExtra, CodingWorkView, ProjectToolsSettings, readCodingWorks } from './CodingLesson';
import { GENERAL_HELP, LOOKUP, ROUND_COPY } from './copy';
import { reaction } from './progress';
import { RESTORE_PROMPT, TASK_DRAFTS } from './tasks';

export const levelNinePage: SessionLevelPage = {
  definition: codingDefinition, number: 9,
  rounds: ROUND_COPY, generalHelp: GENERAL_HELP, lookup: LOOKUP, referenceLabels: {},
  tutorialTopics: { 1: 'coding-read', 2: 'coding-edit', 3: 'coding-deny', 4: 'coding-ask', 5: 'coding-delivery' },
  inherited: '这是你第八关通过的方案，带着读网页、读手册、记小本子的工具，没有带上第八关的对话。',
  works: { read: readCodingWorks, View: CodingWorkView },
  side: ['changes', 'context'],
  project: { drafts: TASK_DRAFTS, restorePrompt: RESTORE_PROMPT, permissionsFromRound: 3, Settings: ProjectToolsSettings, CompareExtra: CodingCompareExtra },
  story: { opening: 'level-09/opening', closing: 'level-09/closing', reaction },
  rewards: ['编程工具与门禁'],
};
