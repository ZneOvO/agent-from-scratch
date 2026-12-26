// 第九关“修驿站的派件程序”的页面：文字在 copy.ts，任务在 tasks.ts，员工的反应在 progress.ts，加工具的那一块在 ../ToolOffers.tsx，
// “对照”多出的三块、作品怎么显示在 CodingLesson.tsx，项目页、权限页、确认卡各在自己的文件里。
import { projectPath } from '@agent-learning/contracts';
import type { ProjectTool } from '@agent-learning/contracts';
import {
  codingDefinition, codingOpened, codingShelf, isPermissionCard, PROJECT_TOOL_EXAMPLES, PROJECT_TOOL_GROUPS, projectToolDeclaration, projectToolEnabled, withProjectToolDeclaration, withProjectToolEnabled
} from '../../../../../../packages/levels/src/coding-level';
import type { SessionLevelPage } from '../page';
import type { OfferedTool, ToolOffer } from '../ToolOffers';
import { CodingCompareExtra, CodingWorkView, readCodingWorks } from './CodingLesson';
import { GENERAL_HELP, LOOKUP, ROUND_COPY } from './copy';
import { reaction } from './progress';
import { RESTORE_PROMPT, TASK_DRAFTS } from './tasks';

/** 示例写好了，点一下就加进来：工具定义和执行工具一起。加进来以后用途还能改。 */
const offered = (tool: ProjectTool): OfferedTool => ({
  name: tool, example: PROJECT_TOOL_EXAMPLES[tool],
  read: solution => projectToolDeclaration(solution, tool) ?? null,
  ready: solution => !!projectToolDeclaration(solution, tool) && projectToolEnabled(solution, tool),
  put: (solution, value) => value ? withProjectToolEnabled(withProjectToolDeclaration(solution, tool, value), tool, true) : withProjectToolDeclaration(withProjectToolEnabled(solution, tool, false), tool, null),
});
const ABOUT = { read: '用多少次，程序都不会变。', write: '用一次，您这边的程序就真变了。' } as const;
/** 任务 1 起给看程序的三样，任务 2 起再给改程序的两样。新给的排在前面：加进来的那组带着几个框，很长，排在它后面就藏到弹框最底下去了。 */
export const PROJECT_TOOL_OFFERS: readonly ToolOffer[] = [...PROJECT_TOOL_GROUPS].reverse().map(group => ({ id: `project-${group.id}`, how: 'add', from: group.round, title: `${group.title}：${group.tools.join('、')}`, about: ABOUT[group.id], tools: group.tools.map(offered) }));
export const levelNinePage: SessionLevelPage = {
  definition: codingDefinition, number: 9,
  rounds: ROUND_COPY, generalHelp: GENERAL_HELP, lookup: LOOKUP, referenceLabels: {},
  tutorialTopics: { 1: 'coding-read', 2: 'coding-edit', 3: 'coding-deny', 4: 'coding-ask', 5: 'coding-delivery' },
  canvas: { from: '第八关', shelf: codingShelf, opened: codingOpened, owns: isPermissionCard, tools: PROJECT_TOOL_OFFERS },
  inherited: '这是您第八关通过的方案，带着读网页、读手册、记东西的工具，没有带上第八关的对话。',
  works: { read: readCodingWorks, View: CodingWorkView },
  side: ['changes', 'context'],
  project: { drafts: TASK_DRAFTS, restorePrompt: RESTORE_PROMPT, permissionsFromRound: 3, CompareExtra: CodingCompareExtra },
  story: { opening: 'level-09/opening', closing: 'level-09/closing', reaction },
  // 演示里她来问时替他点哪个：只有改 src/ 里的程序允许这一次。改派件记录、删文件、往项目外写，别的不认识的，一律拒绝。
  demoAnswer: ({ kind, path }) => { const file = projectPath(path ?? ''); return kind === 'edit' && file.ok && file.path.startsWith('src/') ? 'once' : 'deny'; },
  rewards: ['编程工具与权限'], madeIn: '任务 5',
};
