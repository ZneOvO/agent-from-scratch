// 会话运行 → 画布上的亮灯。细案附录三“运行时亮灯”。
import { CANVAS_VERSION } from '@agent-learning/contracts';
import type { Diagnostic, DraftSolution, RunEvent, RunStatus } from '@agent-learning/contracts';
import { RuntimeProjector } from '../../workspace/runtime-projection';
import type { RuntimeProjection, RuntimeScope } from '../../workspace/runtime-projection';
import { cardOf, foldSession } from './fold';

export interface SessionRunFacts {
  readonly scope: RuntimeScope; readonly runId: string; readonly status: RunStatus; readonly events: readonly RunEvent[];
  /** 没跑完的原因。停在哪一张，那张就算“执行失败”，和第四关一样，不管记成失败还是中断。 */
  readonly diagnostics?: readonly Diagnostic[];
  readonly source?: 'live' | 'history'; readonly connection?: RuntimeProjection['connection'];
}
/**
 * 循环历史拆开的几块都算在那一张卡上。会话运行没有画布那种路径记录，照“哪一块从哪个出口出去”认走过的执行线；
 * 数据线说不准是哪一次收到的，先不变色。entries 是编译出来的来源表：运行时的编号对应方案里的哪一块。
 */
export function sessionRuntime(solution: DraftSolution, entries: readonly { readonly nodeId: string; readonly userNodeId: string }[], run: SessionRunFacts): RuntimeProjection {
  const card = cardOf(solution), round = solution.agents[0]!.flow.nodes.find(node => node.kind === 'round.context')?.id, at = new Map(entries.map(entry => [entry.nodeId, entry.userNodeId]));
  const role = (id: string) => id.endsWith('/empty') && card(id) === round ? 'round-empty' : 'component';
  const projector = new RuntimeProjector(run.scope, run.runId, { version: CANVAS_VERSION, nodes: entries.map(entry => ({ runtimeNodeId: entry.nodeId, userNodeId: card(entry.userNodeId), role: role(entry.userNodeId) })), ports: [], edges: [], dataEdges: [] }, 'running', run.source ?? 'live');
  projector.setConnection(run.connection ?? 'connected'); projector.ingest(run.events); projector.setStatus(run.status);
  const broken = ['failed', 'interrupted'].includes(run.status) ? (run.diagnostics ?? []).flatMap(item => item.severity === 'error' && item.nodeId ? [card(at.get(item.nodeId) ?? item.nodeId)] : []) : [];
  const steps: Record<string, string> = {}, wires = new Map(foldSession(solution).edges.filter(edge => edge.kind === 'control').map(edge => [`${edge.from.nodeId} ${edge.from.port}`, edge.id]));
  for (const event of run.events) if (event.type === 'node.completed' && event.nodeId && event.activationId) { const wire = wires.get(`${at.get(event.nodeId)} ${event.payload.exit}`); if (wire) steps[wire] ??= event.activationId; }
  const shown = projector.snapshot();
  return { ...shown, nodes: { ...shown.nodes, ...Object.fromEntries(broken.map(id => [id, { ...shown.nodes[id] ?? { activations: [] }, state: 'failed' as const }])) }, controlEdges: Object.keys(steps), edgeSteps: steps };
}
