// 用页面自己的接口（/api/v1）把第 1–4 关的练习和正式题做完，方案用演示的参考方案。
// 预检、运行、判分、解锁都是正式的，模型的回复由调用的人准备。端到端测试和教学录像都用它。
import type { CanvasEvaluationResponse, CanvasGraph, CanvasRunView, CanvasTarget, Message } from '@agent-learning/contracts';
import { demoGraph, demoTeachingGraph } from '../../apps/web/src/demo/graphs';
import { BUILD_LOOP_PROMPTS } from '../../packages/levels/src/build-loop';
import { CANVAS_LEVEL_IDS, CANVAS_TASKSET_VERSION, TOOL_LETTERS, getCanvasTaskSet } from '../../packages/levels/src/canvas-tasks';
import { COMPOSE_INPUTS } from '../../packages/levels/src/compose-messages';

export type ApiCall = <T>(path: string, body?: unknown) => Promise<T>;
export interface PassOptions {
  secret: string;
  /** 做完以后，再用另一张图把第四关的正式题过一遍。它成为"上次通过的方案"，第五关从它开始。 */
  lastLoop?: CanvasGraph;
}
export async function passLevels(call: ApiCall, options: PassOptions): Promise<{ workspaceId: string }> {
  const { sessionId } = await call<{ sessionId: string }>('/session'), { workspaceId } = await call<{ workspaceId: string }>('/canvas/workspace');
  const scope = await call<object>('/canvas/connection-scope', { workspaceId, sessionId, documentKey: 'preparation' }), generations = new Map<string, number>();
  const connect = async (graph: CanvasGraph) => {
    for (const binding of graph.bindings) {
      if (binding.kind !== 'model' || generations.has(binding.bindingId)) continue;
      const target = { ...scope, bindingId: binding.bindingId, selectionVersion: 1 }, connection = { id: binding.bindingId, provider: 'preparation', endpoint: binding.endpoint, model: binding.model, options: binding.options };
      await call('/canvas/connection', { target, connection });
      generations.set(binding.bindingId, (await call<{ binding: { generation: number } }>('/canvas/connection-bind', { target, connection, secret: options.secret })).binding.generation);
    }
  };
  const editorState = { version: '2.0.0', positions: {}, viewport: { x: 0, y: 0, zoom: 1 }, edgeCurves: {}, selectedNodeIds: [], selectedEdgeIds: [], displayNames: {} };
  const run = async (levelId: string, target: CanvasTarget, graph: CanvasGraph) => {
    await connect(graph);
    const bindingRefs = graph.bindings.map(item => ({ bindingId: item.bindingId, generation: generations.get(item.bindingId) ?? null }));
    const { handle } = await call<{ handle: { runId: string } }>('/runs', { canvasVersion: '2.0.0', workspaceId, levelId, graph, budgetPolicy: 'canvas-output-8192-v1', editorState, target, maxModelCalls: 4, requestId: crypto.randomUUID(), bindingRefs });
    let view: CanvasRunView; do { view = await call<CanvasRunView>(`/runs/${handle.runId}`); } while (['queued', 'running', 'preparing'].includes(view.status));
    const result = await call<CanvasEvaluationResponse>(`/runs/${view.runId}/evaluate`, { canvasVersion: '2.0.0', workspaceId, methodHash: view.method.methodHash, input: view.input, requestId: crypto.randomUUID(), editorState });
    if (result.judgment.outcome !== 'success') throw new Error(`${levelId}: ${JSON.stringify(result.judgment)}`);
    return view;
  };
  const formalTasks = async (levelId: string, graph: CanvasGraph) => { for (const task of getCanvasTaskSet(levelId)!.cases) await run(levelId, { kind: 'case', taskSetVersion: CANVAS_TASKSET_VERSION, caseId: task.caseId }, graph); };
  for (const levelId of CANVAS_LEVEL_IDS) {
    const set = getCanvasTaskSet(levelId)!, history: Message[] = []; let sourceRunId: string | undefined;
    for (let round = 1; round <= set.teachingRounds; round++) {
      const currentInput = levelId === 'compose-messages' ? COMPOSE_INPUTS[round - 1]! : levelId === 'build-loop' ? BUILD_LOOP_PROMPTS[round as 1 | 2 | 3] : levelId === 'call-tools' ? TOOL_LETTERS.mailing.text : String(set.cases[0]!.input.task.currentInput);
      const view = await run(levelId, { kind: 'teaching', round, currentInput, history: [...history], ...(sourceRunId && levelId === 'build-loop' && round === 2 ? { sourceRunId } : {}) }, demoTeachingGraph(levelId, round));
      if (round === 1) sourceRunId = view.runId;
      if (levelId === 'compose-messages') history.push({ role: 'user', content: currentInput }, { role: 'assistant', content: String(view.report?.outputs.result) });
    }
    await formalTasks(levelId, demoGraph(levelId));
  }
  if (options.lastLoop) await formalTasks('build-loop', options.lastLoop);
  return { workspaceId };
}
