// 第六关接的三步，按“接出了什么效果”认，不看编号。细案见 docs/plans/learner-experience/later-levels-spec.md 附录一、level-06-canvas-spec.md 附录二。
// 主流程那一圈还是 session-roles.ts 认；这里只认“写摘要的那一串”和“检查用量”放在哪。
import type { FlowSpec, NodeSpec, SolutionSpec } from '@agent-learning/contracts';
import { comesFrom, FORKS, freeId, inputOf, kindOf, link, out, target } from './flow-parts';
import { findSessionLoop, isOwnCard, newSessionCard } from './session-roles';
import type { SessionLoop } from './session-roles';

/** 把旧内容写成摘要；每次叫她之前先看一眼用量；超过了先压缩，再接着转。 */
export type ContextStep = 'summary' | 'check' | 'compact';
export const CONTEXT_STEPS: readonly ContextStep[] = ['summary', 'check', 'compact'];
/** 写摘要的那一串：划分历史 → LLM Call → 换上摘要。 */
export interface SummaryChain { split: string; call: string; update: string }

/** 认出写摘要的那一串。五根线都接对才算；单独放着、还没接进循环也认得出。 */
export function findSummaryChain(flow: FlowSpec): SummaryChain | null {
  for (const { id: update } of flow.nodes.filter(node => node.kind === 'context.update')) for (const { id: split } of flow.nodes.filter(node => node.kind === 'context.split')) {
    const call = target(flow, split, 'next');
    if (call && kindOf(flow, call) === 'llm.call' && target(flow, call, 'next') === update && comesFrom(inputOf(flow, call, 'messages'), split, 'old') && comesFrom(inputOf(flow, update, 'summary'), call, 'text') && comesFrom(inputOf(flow, update, 'recent'), split, 'recent')) return { split, call, update };
  }
  return null;
}
/** 从循环历史走到叫她的每一条路，各自第一次看用量的那张卡和从哪个出口出去；没看过的是 null。没走到的路不算。 */
function waysToCall(flow: FlowSpec, loop: SessionLoop): ({ check: string; exit: string } | null)[] {
  const walk = (id: string | undefined, seen: readonly string[], first: { check: string; exit: string } | null): ({ check: string; exit: string } | null)[] => {
    if (id === loop.call) return [first];
    if (!id || id === loop.again || id === loop.finish || seen.includes(id)) return [];
    const kind = kindOf(flow, id);
    return (FORKS[kind ?? ''] ?? ['next']).flatMap(exit => walk(target(flow, id, exit), [...seen, id], first ?? (kind === 'context.check' ? { check: id, exit } : null)));
  };
  return walk(loop.reader, [], null);
}
/** 每一步接出效果没有。 */
export function contextSteps(flow: FlowSpec): Record<ContextStep, boolean> {
  const chain = findSummaryChain(flow), loop = findSessionLoop(flow), ways = loop ? waysToCall(flow, loop) : [];
  const checks = new Set(ways.map(way => way?.check));
  return {
    summary: chain !== null,
    // 起点误设成“检查用量”也不算：从那里开始，循环历史还没有东西。
    check: kindOf(flow, flow.entryNodeId) !== 'context.check' && ways.length > 0 && ways.every(Boolean) && ways.some(way => way?.exit === 'under'),
    compact: Boolean(loop && chain && checks.size && [...checks].every(check => check && target(flow, check, 'over') === chain.split) && target(flow, chain.update, 'next') === loop.again),
  };
}

/** 替做一步，接错了的也接好。已经做到的不动。参考方案和“帮我做这一步”都用它。手上已经有的同一种卡先用，没有才新放一张。 */
export function applyContextStep(solution: SolutionSpec, step: ContextStep): SolutionSpec {
  const next = structuredClone(solution), flow = next.agents[0]!.flow, loop = findSessionLoop(flow), done = contextSteps(flow);
  if (!loop) throw new Error('方案里认不出第四关搭的循环。');
  if (done[step]) return next;
  const missing = step === 'compact' ? (['summary', 'check'] as const).find(before => !done[before]) : undefined;
  if (missing) return applyContextStep(applyContextStep(next, missing), step);
  const take = (kind: string, id: string, fits: (node: NodeSpec) => boolean = () => true): NodeSpec => {
    const found = flow.nodes.find(node => node.kind === kind && fits(node)); if (found) return found;
    const card = newSessionCard(flow, kind, freeId(flow, id)); flow.nodes.push(card); return card;
  };
  if (step === 'summary') {
    const split = take('context.split', 'compact-split'), call = take('llm.call', 'compact-call', node => isOwnCard(flow, node)), update = take('context.update', 'compact-update'), own = [split.id, call.id, update.id];
    // 这三张之间的线重接。从“超过”进来的、换好以后回“再次执行”的留着，那是后一步的。
    flow.edges = flow.edges.filter(edge => (!own.includes(edge.from) || edge.from === update.id && edge.to === loop.again) && (edge.to !== split.id || kindOf(flow, edge.from) === 'context.check') && edge.to !== call.id && edge.to !== update.id);
    link(flow, split.id, 'next', call.id); link(flow, call.id, 'next', update.id);
    call.inputs = { messages: out(split.id, 'old') }; update.inputs = { summary: out(call.id, 'text'), recent: out(split.id, 'recent') };
  }
  if (step === 'check') {
    // 先拿下来：原来走到它的，直接去它后面；再放到叫她之前。已经接到“划分历史”的那根留着。
    const check = take('context.check', 'context-check').id, ways = [target(flow, check, 'under'), target(flow, check, 'over')];
    const split = ways.find(to => to && kindOf(flow, to) === 'context.split'), onward = ways.find(to => to && to !== check && to !== split);
    flow.edges = flow.edges.flatMap(edge => edge.from === check ? [] : edge.to !== check ? [edge] : onward ? [{ ...edge, to: onward }] : []);
    const into = flow.edges.filter(edge => edge.to === loop.call && !['context.update', 'context.check'].includes(kindOf(flow, edge.from) ?? ''));
    if (into.length) for (const edge of into) edge.to = check; else link(flow, loop.reader, 'next', check);
    if (flow.entryNodeId === check) flow.entryNodeId = loop.start;
    link(flow, check, 'under', loop.call); if (split) link(flow, check, 'over', split);
  }
  if (step === 'compact') { const chain = findSummaryChain(flow)!; for (const way of waysToCall(flow, loop)) if (way) link(flow, way.check, 'over', chain.split); link(flow, chain.update, 'next', loop.again); }
  return next;
}
