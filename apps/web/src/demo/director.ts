// 演示工作区的准备工作。不运行任何东西：第一关从空画布开始，自己搭，或者点“帮我做这一步”。
// 做完上一关再进下一关，带的是自己搭的画布，和正式模式一样。直接点进后面一关的，才用这里备好的画布。
import { CANVAS_LEVEL_IDS, COMPOSE_LETTERS, LOOP_LETTERS, TOOL_LETTERS, getCanvasTaskSet } from '../../../../packages/levels/src/canvas-tasks';
import type { CanvasLevelId } from '../../../../packages/levels/src/canvas-tasks';
import { COMPOSE_FORMAT } from '../../../../packages/levels/src/compose-messages';
import { SESSION_LEVELS } from '../../../../packages/levels/src/session-levels';
import { stableJson } from '../../../../packages/capabilities/src/schema';
import type { CanvasGraph, EditorGroup } from '@agent-learning/contracts';
import { officialConnection } from '../credentials/connection-controller';
import { mergeGroup } from '../editor/groups';
import { emptyCanvas } from '../editor/sharedcanvas';
import { projectNodes } from '../editor/sharedcanvas/geometry';
import { arrangeCanvas } from '../editor/sharedcanvas/layout';
import { BADGE_LINE, PLAIN_BADGE, STACK, STACK_NAME, isGivenBadge } from '../levels/canvas/handover';
import { withTrial } from '../levels/guide/trials';
import { getLevelTutorial } from '../tutorials/catalog';
import type { TutorialProgressStore } from '../tutorials/progress-store';
import { newCanvasLearningDraft } from '../workspace/canvas-store';
import type { CanvasLearningDraft } from '../workspace/canvas-store';
import { planBudgetMigration } from '../workspace/output-budget-migration';
import type { SavedConnection } from '../workspace/page-bridge';
import { demoSecret } from './entry';
import type { DemoOpening } from './entry';
import { DEMO_PLAN_SYSTEM, DEMO_READER_SYSTEM, demoGraph } from './graphs';
import { GUESS } from './script';

export interface DemoPreparation {
  /** 发往 /api/v1 的请求交给谁。页面里是本地后端。 */
  transport: (input: string, init?: RequestInit) => Promise<Response>;
  tutorials: Pick<TutorialProgressStore, 'load' | 'save'>;
  /** 把演示连接存进连接保存模块。备好的画布认它，打开就自动接上。 */
  saveConnection(connection: SavedConnection, secret: string): Promise<unknown>;
}
type ReadyLevel = Exclude<CanvasLevelId, 'connect-model'>;
/** 直接点进去时有备好的画布的关。第一关不在里面：它从空画布开始。 */
export const DEMO_READY_LEVELS = CANVAS_LEVEL_IDS.filter((id): id is ReadyLevel => id !== 'connect-model');
const isReady = (levelId: string): levelId is ReadyLevel => DEMO_READY_LEVELS.some(id => id === levelId);

/** 画布上摆好位置的参考方案。卡片多高看这一关露出哪些端口，照第几关算才和页面上画的一样；第三关结尾讲过执行线，接着执行线的画布从那时起也露出执行端口。 */
export function demoDocument(graph: CanvasGraph, level: number, groups: EditorGroup[] = []) {
  const { editorState } = emptyCanvas();
  return { graph, editorState: { ...editorState, ...(groups.length ? { groups } : {}), positions: arrangeCanvas(graph, {}, projectNodes(graph, {}, level === 4 || graph.edges.some(edge => edge.kind === 'control'), 0.8, level)) } };
}
/** 上一关做完时工牌上写的话：第二关写了名字，又接上登记单的格式；第三关导入时换成了平常的那一句，第四关没再动。 */
const badgeAfter = (previous: CanvasLevelId, staff: string): string | undefined => previous === 'compose-messages' ? `${BADGE_LINE}\n${COMPOSE_FORMAT}`.replaceAll('{员工}', staff) : previous === 'call-tools' || previous === 'build-loop' ? PLAIN_BADGE.replaceAll('{员工}', staff) : undefined;
/** 第三关导入时合好的“叠好的消息”。 */
function stacked(graph: CanvasGraph): EditorGroup[] {
  return mergeGroup([], STACK.map(kind => graph.nodes.find(node => node.kind === kind)!.id), STACK_NAME);
}
/** 没说员工叫什么时用的名字，就是默认那位。页面打开关卡时总会给现在的名字；这边不能碰台词，所以另写一份，测试看着两边一样。 */
export const FIRST_NAME = 'DeepSeek';
/** 直接点进这一关时的草稿：画布上是上一关搭好的方案，工牌上写着员工现在的名字，停在导入那封信上，模型用保存好的演示连接。 */
export function demoDraft(workspaceId: string, levelId: ReadyLevel, staff: string = FIRST_NAME): CanvasLearningDraft {
  const connection = officialConnection();
  // 这里不导入引导的代码：它连着台词，演示脚本这一边不能碰。导入借练习第 1 轮的位置，和 levels/canvas 的 taskTarget 算的一样。
  // 第三关的工具定义要在任务 2 里填好再确认，所以开头不算确认过。
  const previous = CANVAS_LEVEL_IDS[CANVAS_LEVEL_IDS.indexOf(levelId) - 1]!;
  const letter = levelId === 'compose-messages' ? COMPOSE_LETTERS.badge.text : levelId === 'call-tools' ? TOOL_LETTERS.mailing.text : LOOP_LETTERS.moving.text;
  const graph = demoGraph(previous, badgeAfter(previous, staff));
  const draft = newCanvasLearningDraft(connection, letter, demoDocument(graph, CANVAS_LEVEL_IDS.indexOf(levelId) + 1, levelId === 'build-loop' ? stacked(graph) : []));
  // 直接点进第四关的，没跑过第三关：把第三关没查资料那次的回答备好，任务 1 才有得比。从第三关走过来的用自己跑的那次。
  const teachingState = levelId === 'build-loop' ? withTrial(draft.teachingState, 'mailing', { runId: 'demo-call-tools-guess', text: GUESS }) : draft.teachingState;
  const ready: CanvasLearningDraft = { ...draft, round: 1, caseId: null, teachingState: { ...teachingState, guide: { task: 1, finished: false } }, tool: { ...draft.tool, confirmed: levelId !== 'call-tools' }, connectionSelections: { model: { connection, preference: { savedConnectionId: connection.id, autoRestore: true } } } };
  // 标明输出上限已经检查过。不标的话，页面第一次打开草稿会再检查一遍。
  return planBudgetMigration(ready, `${workspaceId}/${levelId}`, levelId) ?? ready;
}

const badgeOf = (draft: CanvasLearningDraft): string => { const text = draft.graph.nodes.find(node => node.kind === 'system.prompt')?.config.text; return typeof text === 'string' ? text : ''; };
/** 除了工牌上的字，画布上有什么、怎么接的。 */
const shape = ({ graph }: CanvasLearningDraft): string => stableJson({
  nodes: [...graph.nodes].sort((a, b) => a.id < b.id ? -1 : 1).map(({ id, kind, config }) => { const { text: _text, ...rest } = config; return { id, kind, config: kind === 'system.prompt' ? rest : config }; }),
  edges: graph.edges.map(({ kind, from, to }) => [kind, from.nodeId, from.port, to.nodeId, to.port].join(' ')).sort(),
});
/** 还是备好的那一张，看的人没有动过。以前的演示先把每一关都备好存了下来，那些也算。 */
function untouched(draft: CanvasLearningDraft, prepared: CanvasLearningDraft): boolean {
  const guide = draft.teachingState.guide as { task?: unknown; finished?: unknown } | undefined, badge = badgeOf(draft);
  return (guide?.task ?? 1) === 1 && guide?.finished !== true && shape(draft) === shape(prepared) && (badge === badgeOf(prepared) || badge === DEMO_PLAN_SYSTEM || badge === DEMO_READER_SYSTEM || isGivenBadge(badge));
}
/**
 * 演示里打开一关时用哪张画布。自己动过的，接着用。
 * 刚做完上一关的，不给备好的（返回 undefined），工作台就和正式模式一样，把上一关自己搭的画布带过来：工牌、名字、分组都在。
 * 直接点进来的，给备好的画布；后来换了员工，工牌上的名字跟着换。
 */
export const demoOpening: DemoOpening = ({ workspaceId, levelId, saved, passed, staff }) => {
  if (!isReady(levelId)) return saved;
  const prepared = demoDraft(workspaceId, levelId, staff);
  if (saved && !untouched(saved, prepared)) return saved;
  return passed ? undefined : saved && badgeOf(saved) === badgeOf(prepared) ? saved : prepared;
};

/**
 * 这一关做完时的样子：参考方案已经连好，停在那道题上。第五关在演示里接着第四关往下做时用它。
 * carried 是要带进第五关：第四关做完时“叠好的消息”是收着的，直接点进后面几关的，也照这个样子一路带过去。
 */
export function demoReferenceDraft(workspaceId: string, levelId: CanvasLevelId, staff?: string, carried = false): CanvasLearningDraft {
  const set = getCanvasTaskSet(levelId)!, first = set.cases[0]!, connection = officialConnection();
  const graph = demoGraph(levelId, staff === undefined ? undefined : badgeAfter(levelId, staff));
  const draft = newCanvasLearningDraft(connection, String(first.input.task.currentInput), demoDocument(graph, CANVAS_LEVEL_IDS.indexOf(levelId) + 1, carried && levelId === 'build-loop' ? stacked(graph) : []));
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
  // 教学页：第一次进演示时记成看过；之后保留观看的人自己的进度。画布等打开那一关时再定，见 demoOpening。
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
