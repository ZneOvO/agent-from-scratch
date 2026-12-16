// 演示工作区的准备工作：进演示之前，把第 1–4 关的参考方案照正常流程跑一遍。
// 这样每一关（包括第五关）在演示里都是打开的，画布上摆着连好线的参考方案，点运行就能看回放。
// 这里只用页面自己也在用的接口（/api/v1）和存储，不绕过预检、运行和判分。
import { CANVAS_CURRENT_BUDGET } from '@agent-learning/contracts';
import type { CanvasEvaluationResponse, CanvasGraph, CanvasRunView, CanvasStartRequest, CanvasTarget, ConnectionTarget, CredentialBindingStatus, Message } from '@agent-learning/contracts';
import { BUILD_LOOP_PROMPTS } from '../../../../packages/levels/src/build-loop';
import { CANVAS_LEVEL_IDS, CANVAS_TASKSET_VERSION, getCanvasTaskSet } from '../../../../packages/levels/src/canvas-tasks';
import type { CanvasLevelId } from '../../../../packages/levels/src/canvas-tasks';
import { COMPOSE_INPUTS } from '../../../../packages/levels/src/compose-messages';
import { SESSION_LEVELS } from '../../../../packages/levels/src/session-levels';
import { officialConnection } from '../credentials/connection-controller';
import type { SavedConnection } from '../workspace/page-bridge';
import { emptyCanvas } from '../editor/sharedcanvas';
import { arrangeCanvas } from '../editor/sharedcanvas/layout';
import { getLevelTutorial } from '../tutorials/catalog';
import type { TutorialProgressStore } from '../tutorials/progress-store';
import { newCanvasLearningDraft } from '../workspace/canvas-store';
import { planBudgetMigration } from '../workspace/output-budget-migration';
import type { CanvasLearningDraft, CanvasWorkspaceStore } from '../workspace/canvas-store';
import type { CanvasCatalog } from '../workspace/canvas-api';
import { demoGraph, demoTeachingGraph } from './graphs';

export interface DemoSeedOptions {
  /** 发往 /api/v1 的请求交给谁。页面里是本地后端。 */
  transport: (input: string, init?: RequestInit) => Promise<Response>;
  drafts?: Pick<CanvasWorkspaceStore, 'load' | 'save'>;
  tutorials?: Pick<TutorialProgressStore, 'load' | 'save'>;
  /** 把演示连接存进连接保存模块，页面打开后会自动接上。 */
  saveConnection?: (connection: SavedConnection, secret: string) => Promise<unknown>;
  onProgress?: (done: number, total: number) => void;
}
export interface DemoSeedResult { workspaceId: string; sessionId: string; runs: number; binding: CredentialBindingStatus }

const live = (status: string) => status === 'queued' || status === 'running' || status === 'preparing';
const editor = () => emptyCanvas().editorState;
/** 演示连接用的占位密钥：每次现场随机生成，不是任何服务的 key，回放宿主也不会把它发出去。 */
const placeholderSecret = () => `demo-${crypto.randomUUID()}`;
/** 第 1–4 关一共要跑多少次：每关的练习轮数加正式题数。 */
export const DEMO_SEED_RUNS = CANVAS_LEVEL_IDS.reduce((total, levelId) => { const set = getCanvasTaskSet(levelId)!; return total + set.teachingRounds + set.cases.length; }, 0);

function teachingPrompt(levelId: CanvasLevelId, round: number): string {
  if (levelId === 'compose-messages') return COMPOSE_INPUTS[round - 1]!;
  if (levelId === 'build-loop') return BUILD_LOOP_PROMPTS[round as 1 | 2 | 3];
  return String(getCanvasTaskSet(levelId)!.cases[0]!.input.task.currentInput);
}
/** 画布上摆好位置的参考方案。 */
export function demoDocument(graph: CanvasGraph) {
  const state = editor();
  return { graph, editorState: { ...state, positions: arrangeCanvas(graph, {}) } };
}
/** 演示里每一关打开时的草稿：参考方案已经连好，停在第一道正式题上。 */
export function demoDraft(workspaceId: string, levelId: CanvasLevelId): CanvasLearningDraft {
  const set = getCanvasTaskSet(levelId)!, first = set.cases[0]!;
  const draft = newCanvasLearningDraft(officialConnection(), String(first.input.task.currentInput), demoDocument(demoGraph(levelId)));
  const ready: CanvasLearningDraft = { ...draft, round: set.teachingRounds, caseId: first.caseId, tool: { ...draft.tool, confirmed: true } };
  // 标明输出上限已经检查过。不标的话，页面第一次打开草稿会再检查一遍。
  return planBudgetMigration(ready, `${workspaceId}/${levelId}`, levelId) ?? ready;
}

export async function seedDemo(options: DemoSeedOptions): Promise<DemoSeedResult> {
  async function call<T>(path: string, body?: unknown): Promise<T> {
    const response = await options.transport(`/api/v1${path}`, body === undefined ? { method: 'GET' } : { method: 'POST', body: JSON.stringify(body) });
    const value = await response.json() as unknown;
    if (response.status !== 200) throw new Error(`演示准备没有完成（${path}，${response.status}）。`);
    return value as T;
  }
  const { sessionId } = await call<{ sessionId: string }>('/sessions', { protocolVersion: (await call<{ protocolVersion: string }>('/health')).protocolVersion });
  const { workspaceId, origin } = await call<{ workspaceId: string; origin: string }>('/canvas/workspace');
  // 演示只能跑在回放宿主上。万一接到了正式宿主，立刻停下，不往学习者的记录里写东西。
  if (origin !== 'test') throw new Error('演示工作区的来源不是 test，已停止准备。');

  // 1. 连接：选官方连接，用占位密钥授权。之后页面打开第一关时，会沿用这次授权。
  const connection = officialConnection(), secret = placeholderSecret();
  const scope = await call<Omit<ConnectionTarget, 'bindingId' | 'selectionVersion'>>('/canvas/connection-scope', { workspaceId, sessionId, documentKey: 'demo-preparation' });
  const target: ConnectionTarget = { ...scope, bindingId: 'model', selectionVersion: 1 };
  await call('/canvas/connection', { target, connection });
  const { binding } = await call<{ binding: CredentialBindingStatus }>('/canvas/connection-bind', { target, connection, secret });
  await options.saveConnection?.(connection, secret);

  // 2. 第 1–4 关：还没走完的练习和正式题，用参考方案跑完并评测。已经走完的不重跑。
  let runs = 0, done = 0;
  const step = () => options.onProgress?.(++done, DEMO_SEED_RUNS);
  async function run(levelId: CanvasLevelId, runTarget: CanvasTarget, graph: CanvasGraph): Promise<CanvasRunView> {
    const request: CanvasStartRequest = { canvasVersion: '2.0.0', workspaceId, levelId, graph, budgetPolicy: CANVAS_CURRENT_BUDGET, editorState: editor(), target: runTarget, maxModelCalls: 4, requestId: crypto.randomUUID(), bindingRefs: graph.bindings.map(item => ({ bindingId: item.bindingId, generation: item.kind === 'model' ? binding.generation : null })) };
    const started = await call<{ handle: { runId: string } }>('/runs', request);
    let view = await call<CanvasRunView>(`/runs/${started.handle.runId}`);
    while (live(view.status)) { await new Promise(resolve => setTimeout(resolve, 5)); view = await call<CanvasRunView>(`/runs/${started.handle.runId}`); }
    const result = await call<CanvasEvaluationResponse>(`/runs/${view.runId}/evaluate`, { canvasVersion: '2.0.0', workspaceId, methodHash: view.method.methodHash, input: view.input, requestId: crypto.randomUUID(), editorState: editor() });
    if (result.judgment.outcome !== 'success') throw new Error(`演示准备没有完成：第 ${CANVAS_LEVEL_IDS.indexOf(levelId) + 1} 关的参考方案没有通过评测。`);
    runs++;
    return view;
  }
  for (const levelId of CANVAS_LEVEL_IDS) {
    const set = getCanvasTaskSet(levelId)!;
    const catalog = await call<CanvasCatalog>(`/canvas/levels/${levelId}/tasks`);
    if (!catalog.teaching.readyForCases) {
      let sourceRunId: string | undefined; const history: Message[] = [];
      for (let round = 1; round <= set.teachingRounds; round++) {
        const prompt = teachingPrompt(levelId, round);
        const view = await run(levelId, { kind: 'teaching', round, currentInput: prompt, history: levelId === 'compose-messages' ? structuredClone(history) : [], ...(sourceRunId && levelId === 'build-loop' && round === 2 ? { sourceRunId } : {}) }, demoTeachingGraph(levelId, round));
        if (round === 1) sourceRunId = view.runId;
        if (levelId === 'compose-messages') history.push({ role: 'user', content: prompt }, { role: 'assistant', content: String(view.report?.outputs.result) });
        step();
      }
    } else for (let round = 1; round <= set.teachingRounds; round++) step();
    const passed = await call<{ completion: unknown }>(`/canvas/levels/${levelId}/last-passed`);
    for (const task of set.cases) { if (!passed.completion) await run(levelId, { kind: 'case', taskSetVersion: CANVAS_TASKSET_VERSION, caseId: task.caseId }, demoGraph(levelId)); step(); }
  }

  // 3. 草稿和教学页：第一次进演示时摆好；之后保留观看的人自己的改动。
  for (const levelId of CANVAS_LEVEL_IDS) {
    if (options.drafts && !await options.drafts.load(workspaceId, levelId)) await options.drafts.save(workspaceId, levelId, demoDraft(workspaceId, levelId));
  }
  if (options.tutorials) for (const levelId of [...CANVAS_LEVEL_IDS, ...SESSION_LEVELS.map(item => item.level.id)]) {
    const tutorial = getLevelTutorial(levelId);
    if (!tutorial) continue;
    const tutorialScope = { workspaceId, origin: 'test' as const, levelId, introRevision: tutorial.introRevision };
    const current = await options.tutorials.load(tutorialScope, tutorial);
    if (current.progress.completedAt) continue;
    await options.tutorials.save(tutorialScope, tutorial, { visitedPageIds: tutorial.intro.map(page => page.id), currentPageId: tutorial.intro.at(-1)!.id, completedAt: new Date().toISOString(), topicPageIds: current.progress.topicPageIds });
  }
  return { workspaceId, sessionId, runs, binding };
}
