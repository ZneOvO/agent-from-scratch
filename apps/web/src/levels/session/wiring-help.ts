// 会话关新画布上，接线的一步：做到没有、还差什么、替做一步。只有规则，不画界面。
// 接对没有看效果，不看是哪一张卡（packages/levels/src/session-roles.ts）；这里把它说成学习者看得见的口。
// 细案见 docs/plans/learner-experience/session-canvas-spec.md 第五节“卡住了给多少”、第六节。
import type { CanvasGraph, DraftSolution, SolutionSpec } from '@agent-learning/contracts';
import { carriedLoop, finishSessionStep, sessionSteps } from '../../../../../packages/levels/src/session-roles';
import type { SessionStep } from '../../../../../packages/levels/src/session-roles';
import { foldSession, unfoldSession, wireId } from '../../editor/session-canvas/fold';
import type { HintEnd } from '../../editor/sharedcanvas/TeachingCanvas';

/** 接线的一步接出什么：六步里的一步，或者一轮里的几步；loop 是第四关带来的那一圈。 */
export type SessionConnect = SessionStep | 'loop' | readonly SessionStep[];
const flowOf = (solution: DraftSolution | SolutionSpec) => (solution as SolutionSpec).agents[0]!.flow;
/** 效果接出来没有。 */
export function connected(solution: SolutionSpec | null, connect: SessionConnect): boolean {
  if (!solution) return false;
  if (connect === 'loop') return carriedLoop(flowOf(solution));
  const done = sessionSteps(flowOf(solution)); return (typeof connect === 'string' ? [connect] : connect).every(step => done[step]);
}
/** 把第四关的那一圈接回去：断了的执行线先照第四关补上；还不行，就把执行线都照第四关摆，再把自己接好过的几步接回来。 */
function mendLoop(solution: SolutionSpec, before: CanvasGraph): SolutionSpec {
  const now = foldSession(solution), old = before.edges.filter(edge => edge.kind === 'control'), exit = (edge: CanvasGraph['edges'][number]) => `${edge.from.nodeId} ${edge.from.port}`, ids = new Set(now.nodes.map(node => node.id));
  const taken = new Set(now.edges.filter(edge => edge.kind === 'control').map(exit)), usable = old.filter(edge => ids.has(edge.from.nodeId) && ids.has(edge.to.nodeId)).map(edge => ({ ...edge, id: wireId(edge.kind, edge.from, edge.to) }));
  const patched = unfoldSession(solution, { ...now, edges: [...now.edges, ...usable.filter(edge => !taken.has(exit(edge)))] }) as SolutionSpec;
  if (carriedLoop(flowOf(patched))) return patched;
  const done = (Object.entries(sessionSteps(flowOf(patched))) as [SessionStep, boolean][]).filter(([, ok]) => ok).map(([step]) => step);
  return done.reduce(finishSessionStep, unfoldSession(solution, { ...now, edges: [...now.edges.filter(edge => edge.kind === 'data'), ...usable] }) as SolutionSpec);
}
/** 这一步接好以后的方案。先用学习者已经拿的，没有才放新的。before 是第四关那张画布，修那一圈要照它。 */
export function finished(solution: SolutionSpec, connect: SessionConnect, before?: CanvasGraph): SolutionSpec {
  if (connect === 'loop') return before ? mendLoop(solution, before) : solution;
  return (typeof connect === 'string' ? [connect] : connect).reduce(finishSessionStep, solution);
}

export interface WiringGap {
  /** 自己拿的卡，还空着的口。点名字跳过去。 */
  readonly loose: readonly { readonly nodeId: string; readonly kind: string; readonly ports: readonly string[] }[];
  /** 这一步要用、还没从组件箱拿的几种。 */
  readonly missing: readonly string[];
  /** 下一对该接的口。要用的还没拿全，手上的又接完了，就是 null。 */
  readonly next: { readonly from: HintEnd; readonly to: HintEnd } | null;
}
/** 卡片上一定要接的口。“工具结果”不在里面：回信那条路上没有，空着就行。 */
const NEEDED: Readonly<Record<string, { readonly into: readonly string[]; readonly out: readonly string[] }>> = {
  'session.save': { into: ['enter', 'response'], out: ['next'] }, 'session.load': { into: [], out: ['history'] },
  'session.readSupplements': { into: ['enter'], out: ['take', 'empty', 'supplements'] }, 'round.append': { into: ['enter', 'content'], out: ['next'] },
  'session.nextTask': { into: ['enter', 'response'], out: ['task', 'empty'] },
};
/** 这一步还差什么。认不出那一圈、算不出该怎么接，是 null。 */
export function wiringGap(solution: SolutionSpec, connect: SessionConnect, before?: CanvasGraph): WiringGap | null {
  const now = foldSession(solution), has = (node: string, port: string, side: 'from' | 'to') => now.edges.some(edge => edge[side].nodeId === node && edge[side].port === port);
  const loose = now.nodes.flatMap(node => { const need = NEEDED[node.kind], ports = need ? [...need.into.filter(port => !has(node.id, port, 'to')), ...need.out.filter(port => !has(node.id, port, 'from'))] : []; return ports.length ? [{ nodeId: node.id, kind: node.kind, ports }] : []; });
  let goal: CanvasGraph; try { goal = foldSession(finished(solution, connect, before)); } catch { return null; }
  const kindOf = new Map(goal.nodes.map(node => [node.id, node.kind])), here = new Set(now.nodes.map(node => node.id)), done = new Set(now.edges.map(edge => wireId(edge.kind, edge.from, edge.to)));
  // 先让执行线经过这张卡，再接它要的数据，最后接它往哪走。
  const own = new Set([...loose.map(item => item.nodeId), ...goal.nodes.filter(node => node.kind.startsWith('session.')).map(node => node.id)]), turn = (edge: CanvasGraph['edges'][number]) => edge.kind === 'data' ? 1 : own.has(edge.to.nodeId) ? 0 : 2;
  const wire = [...goal.edges].sort((left, right) => turn(left) - turn(right)).find(edge => !done.has(wireId(edge.kind, edge.from, edge.to)) && here.has(edge.from.nodeId) && here.has(edge.to.nodeId));
  const end = ({ nodeId, port }: CanvasGraph['edges'][number]['from']): HintEnd => ({ kind: kindOf.get(nodeId)!, port, nodeId });
  return { loose, missing: [...new Set(goal.nodes.filter(node => !here.has(node.id)).map(node => node.kind))], next: wire ? { from: end(wire.from), to: end(wire.to) } : null };
}
