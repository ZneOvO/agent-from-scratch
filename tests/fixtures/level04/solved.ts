import type { SolutionSpec } from '@agent-learning/contracts';
import { FORWARDING, buildLoopSkeleton } from '../../../packages/levels/src';

/** An explicit learner solution builder; production helpers never secretly connect these slots. */
export function solvedBuildLoop(): SolutionSpec {
  const solution = buildLoopSkeleton();
  const model = solution.bindings[0]!;
  if (model.kind === 'model') { model.endpoint = 'https://api.deepseek.com'; model.model = 'deepseek-flash'; model.options = { thinking: 'disabled' }; }
  const flow = solution.agents[0]!.flow;
  const branch = flow.nodes.find(node => node.id === 'has-requests')!;
  branch.config.predicate = { kind: 'hasToolRequests', input: 'value' };
  branch.inputs.value = { kind: 'output', nodeId: 'requests', port: 'requests' };
  flow.nodes.find(node => node.id === 'save-history')!.inputs.value = { kind: 'output', nodeId: 'append', port: 'messages' };
  flow.nodes.find(node => node.id === 'continue')!.inputs.messages = { kind: 'state', key: 'loop.messages' };
  flow.edges.push({ from: 'requests', exit: 'next', to: 'has-requests' }, { from: 'has-requests', exit: 'true', to: 'execute' }, { from: 'has-requests', exit: 'false', to: 'finish' }, { from: 'append', exit: 'next', to: 'save-history' }, { from: 'save-history', exit: 'next', to: 'continue' });
  return solution;
}
/** 第四关第 2 轮（续办的信）算对的两张资料卡。 */
export function correctCards(reverse = false) {
  const cards = [ { title: 'untrusted displayed title', sourceUrl: FORWARDING.form.url, notes: '转寄单什么时候交、谁来交。', answers: { formDaysAhead: 2, proxySubmitAllowed: false } as Record<string, unknown> }, { title: '', sourceUrl: FORWARDING.renewal.url, notes: '续办的钱和过期以后怎么办。', answers: { renewalFee: 2, renewAfterExpiryAllowed: false } as Record<string, unknown> } ];
  return { cards: reverse ? cards.reverse() : cards };
}
