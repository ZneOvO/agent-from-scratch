// 演示工作区的准备工作。不运行任何东西：第一关从空画布开始，第二关从第一关搭好的三样开始，自己搭，或者点“帮我做这一步”。
// 还没换成新形式的关（第 3、4 关）没有“帮我做这一步”，所以先摆好参考方案，点运行就能看回放。
import { CANVAS_LEVEL_IDS, COMPOSE_LETTERS, TOOL_LETTERS, getCanvasTaskSet } from '../../../../packages/levels/src/canvas-tasks';
import type { CanvasLevelId } from '../../../../packages/levels/src/canvas-tasks';
import { SESSION_LEVELS } from '../../../../packages/levels/src/session-levels';
import type { CanvasGraph } from '@agent-learning/contracts';
import { officialConnection } from '../credentials/connection-controller';
import { emptyCanvas } from '../editor/sharedcanvas';
import { arrangeCanvas } from '../editor/sharedcanvas/layout';
import { getLevelTutorial } from '../tutorials/catalog';
import type { TutorialProgressStore } from '../tutorials/progress-store';
import { newCanvasLearningDraft } from '../workspace/canvas-store';
import type { CanvasLearningDraft, CanvasWorkspaceStore } from '../workspace/canvas-store';
import { planBudgetMigration } from '../workspace/output-budget-migration';
import type { SavedConnection } from '../workspace/page-bridge';
import { demoSecret } from './entry';
import { demoGraph } from './graphs';

export interface DemoPreparation {
  /** 发往 /api/v1 的请求交给谁。页面里是本地后端。 */
  transport: (input: string, init?: RequestInit) => Promise<Response>;
  drafts: Pick<CanvasWorkspaceStore, 'load' | 'save'>;
  tutorials: Pick<TutorialProgressStore, 'load' | 'save'>;
  /** 把演示连接存进连接保存模块。第二关起的草稿认它，打开就自动接上。 */
  saveConnection(connection: SavedConnection, secret: string): Promise<unknown>;
}
/** 第一次进演示就备好草稿的关。第一关不在里面：它从空画布开始。 */
export const DEMO_READY_LEVELS = CANVAS_LEVEL_IDS.filter(id => id !== 'connect-model');

/** 画布上摆好位置的参考方案。 */
export function demoDocument(graph: CanvasGraph) {
  const { editorState } = emptyCanvas();
  return { graph, editorState: { ...editorState, positions: arrangeCanvas(graph, {}) } };
}
/** 演示里这一关打开时的草稿：参考方案已经连好，停在第一道正式题上，模型用保存好的演示连接。 */
export function demoDraft(workspaceId: string, levelId: CanvasLevelId): CanvasLearningDraft {
  const set = getCanvasTaskSet(levelId)!, first = set.cases[0]!, connection = officialConnection();
  // 第二、三关跟着任务走：画布上是上一关搭好的方案，停在任务 1 的那封信上，下面自己搭，或者点“帮我做这一步”。
  // 这里不导入引导的代码：它连着台词，演示脚本这一边不能碰。任务 1 对着练习第 1 轮，和 levels/canvas 的 taskTarget 算的一样。
  // 第三关的工具定义要在任务 2 里填好再确认，所以开头不算确认过。
  const previous = levelId === 'compose-messages' ? 'connect-model' : levelId === 'call-tools' ? 'compose-messages' : null;
  const letter = levelId === 'compose-messages' ? COMPOSE_LETTERS.badge.text : TOOL_LETTERS.mailing.text;
  const start = previous ? { round: 1, caseId: null, currentInput: letter } : { round: set.teachingRounds, caseId: first.caseId, currentInput: String(first.input.task.currentInput) };
  const draft = newCanvasLearningDraft(connection, start.currentInput, demoDocument(demoGraph(previous ?? levelId)));
  const ready: CanvasLearningDraft = { ...draft, round: start.round, caseId: start.caseId, ...(previous ? { teachingState: { ...draft.teachingState, guide: { task: 1, looked: false, finished: false } } } : {}), tool: { ...draft.tool, confirmed: levelId !== 'call-tools' }, connectionSelections: { model: { connection, preference: { savedConnectionId: connection.id, autoRestore: true } } } };
  // 标明输出上限已经检查过。不标的话，页面第一次打开草稿会再检查一遍。
  return planBudgetMigration(ready, `${workspaceId}/${levelId}`, levelId) ?? ready;
}

export async function prepareDemo(options: DemoPreparation): Promise<{ workspaceId: string }> {
  const response = await options.transport('/api/v1/canvas/workspace', { method: 'GET' });
  if (response.status !== 200) throw new Error('演示准备没有完成。');
  const { workspaceId, origin } = await response.json() as { workspaceId: string; origin: string };
  // 演示只能跑在回放宿主上。万一接到了正式宿主，立刻停下，不往学习者的记录里写东西。
  if (origin !== 'test') throw new Error('演示工作区的来源不是 test，已停止准备。');
  await options.saveConnection(officialConnection(), demoSecret());
  // 草稿和教学页：第一次进演示时摆好；之后保留观看的人自己的改动。
  for (const levelId of DEMO_READY_LEVELS) if (!await options.drafts.load(workspaceId, levelId)) await options.drafts.save(workspaceId, levelId, demoDraft(workspaceId, levelId));
  for (const levelId of [...CANVAS_LEVEL_IDS, ...SESSION_LEVELS.map(item => item.level.id)]) {
    const tutorial = getLevelTutorial(levelId);
    if (!tutorial) continue;
    const scope = { workspaceId, origin: 'test' as const, levelId, introRevision: tutorial.introRevision };
    const current = await options.tutorials.load(scope, tutorial);
    if (current.progress.completedAt) continue;
    await options.tutorials.save(scope, tutorial, { visitedPageIds: tutorial.intro.map(page => page.id), currentPageId: tutorial.intro.at(-1)!.id, completedAt: new Date().toISOString(), topicPageIds: current.progress.topicPageIds });
  }
  return { workspaceId };
}
