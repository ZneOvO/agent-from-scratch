// 第十一关“驿站周年庆”的页面：文字在 copy.ts，任务在 tasks.ts，员工的反应在 progress.ts，
// 题目页、会话页上方、项目页的三个样子、写死检查、“没人在旁边那组”、交付页、引导里的几个窗口都在 AnniversaryLesson.tsx；
// 背后那块板（练习和彩排的记录、交付那一轮）在 board.ts。交付不选会话里的作品，走 3 次 2 过的评测。
import { HELPER_EXAMPLES } from '../../../../../../packages/levels/src/roster-settings';
import { integratedDefinition } from '../../../../../../packages/levels/src/integrated-level';
import type { SessionLevelPage } from '../page';
import { SubagentsCompareExtra, SubagentsSettings } from '../level-10/SubagentsLesson';
import {
  AnniversaryCompareExtra, AnniversaryDeliveryPage, AnniversaryHelpers, AnniversaryKernel, AnniversaryProject, AnniversaryQuestions, AnniversaryBar, AnniversaryVerdict, platformSession,
  NotebookView, OpeningView, openPractice, ReplayView, startEvaluation, startRehearsal, VerdictView,
} from './AnniversaryLesson';
import { AnniversaryFreeRun, AnniversaryGraduation, roundGraduated } from './GraduationPanel';
import { anniversaryBoardFor } from '../lifetime';
import { GENERAL_HELP, LOOKUP, ROUND_COPY } from './copy';
import { reaction } from './progress';
import { practiceProject } from './routes';

const { reader, fees, report } = HELPER_EXAMPLES;
const CARDS = [reader, fees, report];

export const levelElevenPage: SessionLevelPage = {
  definition: integratedDefinition, number: 11,
  rounds: ROUND_COPY, generalHelp: GENERAL_HELP, lookup: LOOKUP, referenceLabels: {},
  tutorialTopics: { 1: 'integrated-carry', 2: 'integrated-unattended', 3: 'integrated-stations', 4: 'integrated-delivery' },
  inherited: '这是你第十关通过的方案，带着小本子、改程序的工具和三张帮手卡，没有带上第十关的对话。',
  // 交付不看会话里的作品（交付页走评测）。
  works: { read: () => [], View: () => null },
  side: ['verdict', 'helpers', 'changes', 'context'],
  // 导入和任务 1–4 都从练习那份项目开始，项目页换成三个样子，不问“恢复底稿再跑”。
  project: {
    drafts: ['draft-3', 'draft-3', 'draft-3', 'draft-3', 'draft-3'], restorePrompt: [false, false, false, false, false], permissionsFromRound: 1,
    Settings: SubagentsSettings, CompareExtra: props => <><SubagentsCompareExtra {...props} /><AnniversaryCompareExtra {...props} /></>,
  },
  helpers: { fromRound: 1, examples: [CARDS, CARDS, CARDS, CARDS, CARDS] },
  anniversary: {
    board: anniversaryBoardFor, projectKey: practiceProject,
    Questions: AnniversaryQuestions, Bar: AnniversaryBar, Verdict: AnniversaryVerdict, platformSession, Project: AnniversaryProject,
    Kernel: AnniversaryKernel, Helpers: AnniversaryHelpers, Delivery: AnniversaryDeliveryPage,
    Graduation: AnniversaryGraduation, FreeRun: AnniversaryFreeRun,
    practice: openPractice, rehearse: startRehearsal, evaluate: startEvaluation, graduated: roundGraduated,
  },
  pageNames: { delivery: '交付' },
  story: { opening: 'level-11/opening', closing: 'level-11/closing', reaction },
  demoAnswer: 'once',
  views: {
    verdict: { label: '看判定', title: '彩排的判定八条', View: VerdictView },
    opening: { label: '看开场', title: '下午的开场', View: OpeningView },
    notebook: { label: '看小本子', title: '彩排那本小本子', View: NotebookView },
    replay: { label: '看回放', title: '回放：方案里写死了本站的规矩', View: ReplayView },
  },
  rewards: ['毕业：周年庆'],
};
