// 第十关“子 Agent：委托与并行”的页面：文字在 copy.ts，任务在 tasks.ts，员工的反应在 progress.ts，
// 加“派发子代理”的那一块、“对照”多出的几块、作品怎么显示在 SubagentsLesson.tsx；帮手页、会话页的帮手、项目页的副本各在自己的文件里；
// 引导里打开的两个窗口：三本意见簿（YearEndBooks.tsx）、任务 4 的冲突回放（ConflictReplay.tsx）；任务 1 的“对照”自己一个窗口（HandsCompare.tsx）。
import { HELPER_EXAMPLES } from '../../../../../../packages/levels/src/roster-settings';
import { subagentsDefinition } from '../../../../../../packages/levels/src/subagents-level';
import type { SessionLevelPage } from '../page';
import { ConflictReplayView } from './ConflictReplay';
import { CHECKED, GENERAL_HELP, LOOKUP, ROUND_COPY } from './copy';
import { HandsCompareDialog } from './HandsCompare';
import { reaction } from './progress';
import { DELEGATE_OFFERS, readSubagentsWorks, SubagentsCompareExtra, SubagentsWorkView } from './SubagentsLesson';
import { besideRun, RESTORE_PROMPT, TASK_DRAFTS } from './tasks';
import { YearEndBooks } from './YearEndBooks';

const { reader, fees, report } = HELPER_EXAMPLES;

export const levelTenPage: SessionLevelPage = {
  definition: subagentsDefinition, number: 10,
  rounds: ROUND_COPY, generalHelp: GENERAL_HELP, lookup: LOOKUP,
  tutorialTopics: { 1: 'subagents-hire', 2: 'subagents-together', 3: 'subagents-failed', 4: 'subagents-split', 5: 'subagents-delivery' },
  // 这一关不用接线，组件箱里没有新的。
  canvas: { from: '第九关', shelf: () => ({}), opened: () => [], owns: () => false, tools: DELEGATE_OFFERS },
  works: { read: readSubagentsWorks, View: SubagentsWorkView, freshSession: true },
  side: ['helpers', 'changes', 'context'],
  project: { drafts: TASK_DRAFTS, restorePrompt: RESTORE_PROMPT, permissionsFromRound: 1, CompareExtra: ({ now, run }) => <SubagentsCompareExtra now={now} run={run} beside={besideRun(now, run)} /> },
  // 「读书的」自己写，任务 4、5 再给两张改程序的，点一下加进来（任务从 1 数，导入也算）。
  helpers: { fromRound: 1, sample: reader, examples: [[reader], [reader], [reader], [reader], [reader, fees, report], [reader, fees, report]] },
  story: { opening: 'level-10/opening', closing: 'level-10/closing', reaction },
  views: {
    books: { label: '看意见簿', title: '三本意见簿', View: YearEndBooks },
    replay: { label: '看回放', title: '回放：两个帮手的权限一样大', View: ConflictReplayView },
  },
  compareWindows: { hands: HandsCompareDialog },
  // 演示里「修周报的」改 src/report.py 来问时，替您点“只允许这一次”（细案第十二节）。
  demoAnswer: 'once',
  rewards: ['帮手：委托与并行'], madeIn: '任务 5', checked: CHECKED,
};
