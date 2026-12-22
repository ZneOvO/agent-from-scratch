// 演示工作区的准备工作。不运行任何东西：第一关从空画布开始，后面每关从上一关搭好的方案开始，自己搭，或者点“帮我做这一步”。
import { CANVAS_LEVEL_IDS, COMPOSE_LETTERS, LOOP_LETTERS, TOOL_LETTERS, getCanvasTaskSet } from '../../../../packages/levels/src/canvas-tasks';
import type { CanvasLevelId } from '../../../../packages/levels/src/canvas-tasks';
import { SESSION_LEVELS } from '../../../../packages/levels/src/session-levels';
import type { CanvasGraph } from '@agent-learning/contracts';
import { officialConnection } from '../credentials/connection-controller';
import { emptyCanvas } from '../editor/sharedcanvas';
import { projectNodes } from '../editor/sharedcanvas/geometry';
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
export const DEMO_READY_LEVELS = CANVAS_LEVEL_IDS.filter((id): id is Exclude<CanvasLevelId, 'connect-model'> => id !== 'connect-model');

/** 画布上摆好位置的参考方案。卡片多高看这一关露出哪些端口，照第几关算才和页面上画的一样；执行端口第四关才默认露出来。 */
export function demoDocument(graph: CanvasGraph, level: number) {
  const { editorState } = emptyCanvas();
  return { graph, editorState: { ...editorState, positions: arrangeCanvas(graph, {}, projectNodes(graph, {}, level === 4, 0.8, level)) } };
}
/** 演示里这一关打开时的草稿：画布上是上一关搭好的方案，停在导入那封信上，模型用保存好的演示连接。 */
export function demoDraft(workspaceId: string, levelId: Exclude<CanvasLevelId, 'connect-model'>): CanvasLearningDraft {
  const connection = officialConnection();
  // 这里不导入引导的代码：它连着台词，演示脚本这一边不能碰。导入借练习第 1 轮的位置，和 levels/canvas 的 taskTarget 算的一样。
  // 第三关的工具定义要在任务 2 里填好再确认，所以开头不算确认过。
  const previous = CANVAS_LEVEL_IDS[CANVAS_LEVEL_IDS.indexOf(levelId) - 1]!;
  const letter = levelId === 'compose-messages' ? COMPOSE_LETTERS.badge.text : levelId === 'call-tools' ? TOOL_LETTERS.mailing.text : LOOP_LETTERS.moving.text;
  const draft = newCanvasLearningDraft(connection, letter, demoDocument(demoGraph(previous), CANVAS_LEVEL_IDS.indexOf(levelId) + 1));
  const ready: CanvasLearningDraft = { ...draft, round: 1, caseId: null, teachingState: { ...draft.teachingState, guide: { task: 1, looked: false, finished: false } }, tool: { ...draft.tool, confirmed: levelId !== 'call-tools' }, connectionSelections: { model: { connection, preference: { savedConnectionId: connection.id, autoRestore: true } } } };
  // 标明输出上限已经检查过。不标的话，页面第一次打开草稿会再检查一遍。
  return planBudgetMigration(ready, `${workspaceId}/${levelId}`, levelId) ?? ready;
}

/** 这一关做完时的样子：参考方案已经连好，停在那道题上。第五关在演示里接着第四关往下做时用它。 */
export function demoReferenceDraft(workspaceId: string, levelId: CanvasLevelId): CanvasLearningDraft {
  const set = getCanvasTaskSet(levelId)!, first = set.cases[0]!, connection = officialConnection();
  const draft = newCanvasLearningDraft(connection, String(first.input.task.currentInput), demoDocument(demoGraph(levelId), CANVAS_LEVEL_IDS.indexOf(levelId) + 1));
  const ready: CanvasLearningDraft = { ...draft, round: set.teachingRounds, caseId: first.caseId, connectionSelections: { model: { connection, preference: { savedConnectionId: connection.id, autoRestore: true } } } };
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
