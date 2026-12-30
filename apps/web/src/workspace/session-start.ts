// 会话关卡从哪里开始：继承的那一关通过了没有，和怎么用它的通过版开出这一关的第一份草稿。
// 只带方案和模型选择，不带对话、密钥。
import { CANVAS_CURRENT_BUDGET, CanvasEditorStateSchema, CanvasGraphSchema, DraftSchema, SolutionSpecSchema, VERSIONS, SESSION_CURRENT_BUDGET } from '@agent-learning/contracts';
import type { CanvasEditorState, CanvasGraph, CanvasLastPassedResponse, CompletionSnapshot, Draft, JsonObject, SolutionSpec } from '@agent-learning/contracts';
import { CANVAS_LEVEL_IDS, CANVAS_TASKSET_VERSION, getCanvasTaskSet } from '../../../../packages/levels/src/canvas-tasks';
import type { CanvasLevelId } from '../../../../packages/levels/src/canvas-tasks';
import { dropStaleRequestCap } from '../../../../packages/capabilities/src';
import { lifted } from '../../../../packages/levels/src/session-control';
import { contextSteps } from '../../../../packages/levels/src/context-roles';
import { recognised } from '../../../../packages/levels/src/known-parts';
import { carriedLoop, sessionSteps } from '../../../../packages/levels/src/session-roles';
import { systemSteps } from '../../../../packages/levels/src/system-chain';
import { guardSteps } from '../../../../packages/levels/src/permission-settings';
import { lastRound } from '../../../../packages/levels/src/session-level';
import type { SessionLevelDefinition } from '../../../../packages/levels/src/session-level';
import { getSessionLevel } from '../../../../packages/levels/src/session-levels';
import { FIRST_NAME, demoReferenceDraft } from '../demo/director';
import { emptyCanvas, preserveCanvasForSession, preservedCanvasFromSession } from '../editor/sharedcanvas';
import { gatherModules } from '../editor/modules';
import { foldSession } from '../editor/session-canvas/fold';
import { SESSION_CANVAS_FIELD } from '../editor/session-canvas/state';
import type { CanvasDocument } from '../editor/sharedcanvas';
import type { SavedConnection } from './page-bridge';
import { metadataForMethod, selectionFor } from '../credentials/connection-metadata';
import type { LegacyConnectionMetadata } from '../credentials/connection-metadata';
import { canvasApi } from './canvas-api';
import type { CanvasWorkspaceStore } from './canvas-store';
import type { IndexedWorkspace } from './store';

const canvasLevel = (id: string): CanvasLevelId | undefined => CANVAS_LEVEL_IDS.find(value => value === id);
const draftId = (definition: SessionLevelDefinition) => `draft-canvas-${definition.level.id}-${definition.level.version}`;
const startFields = (definition: SessionLevelDefinition): JsonObject => ({ budgetPolicy: SESSION_CURRENT_BUDGET, sessionRound: 1, sessionBudget: definition.modelCalls.default });

/** 继承画布关：要在这个工作区里，用同一种来源（真实或演示）把那一关的每道题都通过。 */
export function canvasSessionAvailable(saved: CanvasLastPassedResponse, workspace: { workspaceId: string; origin: 'real' | 'test' }, levelId: CanvasLevelId) {
  const c = saved.completion, cases = getCanvasTaskSet(levelId)!.cases;
  return Boolean(saved.execution && c?.workspaceId === workspace.workspaceId && c.levelId === levelId && c.taskSetVersion === CANVAS_TASKSET_VERSION && c.acceptedCases.length === cases.length && cases.every(({ caseId }) => c.acceptedCases.some(a => a.case.caseId === caseId && a.origin === workspace.origin)));
}
export function canvasSessionDraft(definition: SessionLevelDefinition, saved: CanvasLastPassedResponse, connections: SavedConnection[] | LegacyConnectionMetadata): Draft {
  if (!saved.completion || !saved.execution) throw new Error('前一关还没有完整通过。');
  const source = metadataForMethod(Array.isArray(connections) ? { connectionHistory: connections } : connections, saved.completion.method.methodHash);
  return draftFromCanvas(definition, saved.execution, { graph: saved.completion.method.canonicalSolution, editorState: saved.completion.editorState }, source);
}
/** 画布上的一份方案，编译过以后，改成会话关卡的第一份草稿。没收成模块的，替他收好。 */
function draftFromCanvas(definition: SessionLevelDefinition, execution: Pick<NonNullable<CanvasLastPassedResponse['execution']>, 'solution' | 'sourceMap'>, document: Pick<CanvasDocument, 'graph' | 'editorState'>, source: LegacyConnectionMetadata): Draft {
  const solution = definition.inherits.start(execution.solution);
  if (!solution.bindings.some(b => b.kind === 'model')) throw new Error('通过版缺少模型配置。');
  const selections = Object.fromEntries(solution.bindings.filter(b => b.kind === 'model').map(b => [b.bindingId, selectionFor(b, source)]));
  const preserved = preserveCanvasForSession(document.graph, { ...document.editorState, groups: gatherModules(document.graph, document.editorState.groups ?? []) }, solution, execution.sourceMap, { view: 'form', selectedNodeId: null, collapsedNodeIds: [], positions: {}, fieldValues: { ...startFields(definition), canvasConnections: JSON.parse(JSON.stringify(selections)) }, autoHistoryEnabled: false });
  return DraftSchema.parse({ storageVersion: VERSIONS.storage, draftId: draftId(definition), levelId: definition.level.id, levelVersion: definition.level.version, ...preserved, revision: 0, baseSnapshotId: null, teachingStateRef: null, updatedAt: new Date().toISOString() });
}
/** 继承会话关：从它的通关快照开始。模型选择沿用那一关草稿里的。 */
export function passedSessionDraft(definition: SessionLevelDefinition, passed: CompletionSnapshot, previous?: Draft): Draft {
  if (passed.levelId !== definition.inherits.levelId || !passed.evaluationSnapshot.sessionSubmission) throw new Error('前一关还没有完整通过。');
  return draftFrom(definition, passed.evaluationSnapshot.solution, passed.snapshotId, previous);
}
/** 重走这一关以前，画布摆成什么样，存在这个名字下面。后一关照通过的方案开，卡摆在哪要靠它：重走的这一份上还没有那几张。 */
const CANVAS_BEFORE = 'canvasBeforeRestart';
/** 前一关的画布：现在的和重走以前的，位置记得全的那一份；一样全就用现在的。只数 ids 里的，不写就全数。没动过、没存过的，用第四关带过来的名字和模块，位置重新排。 */
function canvasOf(previous: Draft | undefined, ids?: readonly string[]): CanvasEditorState | null {
  const placed = ({ positions }: CanvasEditorState) => ids ? ids.filter(id => positions[id]).length : Object.keys(positions).length;
  const [canvas] = [SESSION_CANVAS_FIELD, CANVAS_BEFORE].flatMap(field => { const parsed = CanvasEditorStateSchema.safeParse(previous?.editorState.fieldValues[field]); return parsed.success ? [parsed.data] : []; }).sort((a, b) => placed(b) - placed(a));
  if (canvas) return canvas;
  const four = previous && preservedCanvasFromSession(previous.editorState)?.editorState; return four ? { ...four, positions: {} } : null;
}
/** 前一关画布上摆的位置、改过的名字、收好的模块带过来，没收的替他收好。没有了的卡去掉；看到哪里、选中哪张不带。没有前一关的画布，位置打开时再排。 */
function carriedCanvas(previous: Draft | undefined, started: SolutionSpec): JsonObject {
  const graph = foldSession(started), ids = graph.nodes.map(node => node.id), canvas = canvasOf(previous, ids) ?? emptyCanvas().editorState;
  const kept = <T,>(record: Record<string, T>) => Object.fromEntries(Object.entries(record).filter(([id]) => ids.includes(id)));
  return { [SESSION_CANVAS_FIELD]: JSON.parse(JSON.stringify({ ...canvas, viewport: { x: 0, y: 0, zoom: 1 }, selectedNodeIds: [], selectedEdgeIds: [], edgeCurves: {}, positions: kept(canvas.positions), displayNames: kept(canvas.displayNames), groups: gatherModules(graph, canvas.groups ?? []) })) as JsonObject };
}
/** 带进来时有哪几根线，存在这个名字下面。断了的，“帮我做这一步”照它接回去；第五关照第四关那张画布。 */
const CARRIED_WIRES = 'carriedWires';
const CarriedWiresSchema = CanvasGraphSchema.shape.edges;
/** 画布打开时就有的线。以前存的草稿没记，是 undefined。 */
export function wiresBefore(editorState: Draft['editorState']): Pick<CanvasGraph, 'edges'> | undefined {
  const edges = CarriedWiresSchema.safeParse(editorState.fieldValues[CARRIED_WIRES]);
  return edges.success ? { edges: edges.data } : preservedCanvasFromSession(editorState)?.graph;
}
/** 带进来时就接好的几步：引导拿它看后来断没断（guide.ts 的 carriedBroken）。 */
function carriedSteps(started: SolutionSpec): string[] {
  const flow = started.agents[0]!.flow, done = Object.entries({ ...sessionSteps(flow), ...contextSteps(flow), ...systemSteps(flow), ...guardSteps(flow) }).filter(([, ok]) => ok).map(([step]) => step);
  return carriedLoop(flow) ? ['loop', ...done] : done;
}
function draftFrom(definition: SessionLevelDefinition, solution: SolutionSpec, baseSnapshotId: string | null, previous?: Draft): Draft {
  const connections = previous?.editorState.fieldValues.canvasConnections, started = definition.inherits.start(structuredClone(solution));
  const carried = { ...carriedCanvas(previous, started), carriedSteps: carriedSteps(started), [CARRIED_WIRES]: JSON.parse(JSON.stringify(foldSession(started).edges)) as JsonObject[] };
  return DraftSchema.parse({ storageVersion: VERSIONS.storage, draftId: draftId(definition), levelId: definition.level.id, levelVersion: definition.level.version, solution: started,
    editorState: { view: 'form', selectedNodeId: null, collapsedNodeIds: [], positions: {}, fieldValues: { ...startFields(definition), ...(connections === undefined ? {} : { canvasConnections: structuredClone(connections) }), ...carried }, autoHistoryEnabled: false },
    revision: 0, baseSnapshotId, teachingStateRef: null, updatedAt: new Date().toISOString() });
}
/** 继承的会话关现在这一版的通关快照。那一关升了版，以前的通关不算；用的组件现在已经没有了的，也不算。 */
const latestPass = async (store: IndexedWorkspace, levelId: string) => (await store.snapshots()).filter(item => item.levelId === levelId && item.levelVersion === getSessionLevel(levelId)?.level.version && item.evaluationSnapshot.sessionSubmission && recognised(current(item.evaluationSnapshot.solution))).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
/** 这一关现在能不能进：看它继承的那一关通过了没有。演示不受解锁限制，会话关卡都能进。 */
export async function sessionLevelAvailable(definition: SessionLevelDefinition, store: IndexedWorkspace, demo = false): Promise<boolean> {
  const source = canvasLevel(definition.inherits.levelId);
  if (demo) return true;
  if (!source) return await latestPass(store, definition.inherits.levelId) !== undefined;
  const [saved, workspace] = await Promise.all([canvasApi.lastPassed(source), canvasApi.workspace()]);
  return canvasSessionAvailable(saved, workspace, source);
}
/** 这一关的第一份草稿。已经有草稿时，调用方用原来的，不用它。staff 是员工现在的名字：直接点进演示，工牌上写它。 */
export async function sessionLevelDraft(definition: SessionLevelDefinition, stores: { store: IndexedWorkspace; canvasStore: CanvasWorkspaceStore }, demo = false, staff: string = FIRST_NAME): Promise<Draft> {
  const source = canvasLevel(definition.inherits.levelId);
  if (source) {
    const [saved, workspace] = await Promise.all([canvasApi.lastPassed(source), canvasApi.workspace()]);
    const draft = await stores.canvasStore.load(workspace.workspaceId, source);
    if (canvasSessionAvailable(saved, workspace, source)) return canvasSessionDraft(definition, saved, draft ?? []);
    if (!demo) throw new Error('需要先完整通过前一关。');
    // 演示里前一关还没做过：用它的参考方案开始。
    const reference = demoReferenceDraft(workspace.workspaceId, source, staff, true), compiled = await canvasApi.compile({ canvasVersion: '2.0.0', workspaceId: workspace.workspaceId, levelId: source, graph: reference.graph, budgetPolicy: CANVAS_CURRENT_BUDGET, maxModelCalls: reference.maxModelCalls, target: { kind: 'case', taskSetVersion: CANVAS_TASKSET_VERSION, caseId: reference.caseId! } });
    if (!compiled.solution || !compiled.sourceMap) throw new Error('演示的参考方案没有通过检查。');
    return draftFromCanvas(definition, { solution: compiled.solution, sourceMap: compiled.sourceMap }, reference, reference);
  }
  const passed = await latestPass(stores.store, definition.inherits.levelId), before = await stores.store.latestDraft(definition.inherits.levelId, getSessionLevel(definition.inherits.levelId)?.level.version);
  if (passed) return passedSessionDraft(definition, passed, before);
  // 演示里前一关还没做过：用它最后一轮的参考方案开始。
  const previous = demo ? getSessionLevel(definition.inherits.levelId) : undefined; if (!previous) throw new Error('需要先完整通过前一关。');
  const start = await sessionLevelDraft(previous, stores, demo, staff);
  return draftFrom(definition, previous.reference(SolutionSpecSchema.parse(start.solution), lastRound(previous)), null, start);
}
/**
 * 重走这一关的草稿。start 是第一次进来时的样子（sessionLevelDraft），before 是现在存着的：只从它那里拿模型连接，那不是成绩。同一个 LLM Call 接着用现在连的那家。
 */
export function restartedDraft(start: Draft, before: Draft | undefined): Draft {
  if (!before) return start;
  const using = (bindingId: string) => before.solution.bindings.find(binding => binding.kind === 'model' && binding.bindingId === bindingId);
  const bindings = start.solution.bindings.map(binding => binding.kind === 'model' ? using(binding.bindingId) ?? binding : binding);
  const { fieldValues } = start.editorState, connections = { ...fieldValues.canvasConnections as JsonObject | undefined, ...Object.fromEntries(Object.entries(before.editorState.fieldValues.canvasConnections as JsonObject | undefined ?? {}).filter(([id]) => using(id) && bindings.some(binding => binding.bindingId === id))) };
  const canvas = canvasOf(before);
  return { ...start, draftId: before.draftId, solution: { ...start.solution, bindings }, editorState: { ...start.editorState, fieldValues: { ...fieldValues, canvasConnections: connections, ...(canvas && Object.keys(canvas.positions).length ? { [CANVAS_BEFORE]: JSON.parse(JSON.stringify(canvas)) as JsonObject } : {}) } } };
}
/**
 * 旧接法存下的草稿：只给数据的组件排在执行线上。打开时拿下来，前后的执行线接上（关卡版本没变，草稿还是原来那份）。
 * Tool Use 里已经没有的“单次工具请求上限”也拿掉，不然这份草稿过不了检查，学习者又没有地方改。
 * 已经是新接法的草稿原样返回。
 */
export function liftedDraft(draft: Draft): Draft {
  const solution = current(draft.solution);
  return JSON.stringify(solution.agents) === JSON.stringify(draft.solution.agents) ? draft : { ...draft, solution };
}
const current = (solution: Draft['solution']): Draft['solution'] => ({ ...solution, agents: solution.agents.map(agent => ({ ...agent, flow: dropStaleRequestCap(lifted(agent.flow)) })) });
/** 打开存着的草稿：旧接法先拿下来；还有认不得的，就从这一关的开头（start）重来，会话和记录都留着。 */
export function openedDraft(stored: Draft, start: Draft): Draft {
  const draft = liftedDraft(stored);
  return recognised(draft.solution) ? draft : { ...start, draftId: stored.draftId, revision: stored.revision, updatedAt: stored.updatedAt };
}
