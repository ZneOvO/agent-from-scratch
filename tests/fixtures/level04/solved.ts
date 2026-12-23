import type { SolutionSpec } from '@agent-learning/contracts';
import { canvasExplorationLimits, compileCanvasForExecution } from '../../../packages/authoring/src';
import { fixtureRules } from '../../../packages/authoring/fixtures';
import { createCapabilityRegistry, teachingComponentsForLevel } from '../../../packages/capabilities/src';
import { FORWARDING, buildLoopSkeleton, canvasFixedInput, importBuildLoopExecution, publishedPackages } from '../../../packages/levels/src';
import { fixtureCanvas } from '../canvas';

/**
 * 第四关通关的方案，带进第五关的样子，也就是学习者真正的形状：画布编译出来的，一处叫模型，两张“更新本轮上下文”。
 * 第五关以后的测试都从它往下接。每次给一份新的。
 */
export function solvedBuildLoop(): SolutionSpec {
  const limits = canvasExplorationLimits(publishedPackages.find(item => item.level.id === 'build-loop')!.level.challenge.limits);
  const rules = { ...fixtureRules(), limits, availableCapabilities: teachingComponentsForLevel(4).map(item => ({ id: item.kind, version: item.version })) };
  const compiled = compileCanvasForExecution(fixtureCanvas('build-loop'), rules, createCapabilityRegistry(), { fixedInput: canvasFixedInput('测试'), bindingDescriptions: [{ bindingId: 'model', capabilities: { streaming: 'known', toolCalls: 'known', jsonOutput: 'known' }, diagnostics: [] }] });
  if (!compiled.ok) throw new Error(JSON.stringify(compiled.diagnostics));
  return importBuildLoopExecution(compiled.solution);
}
/** 起步骨架（build-loop.ts 的 buildLoopSkeleton）接好以后。它的输入是现成的消息，不是一句任务；只有测第四关那套规则和评测的地方用它。 */
export function solvedSkeleton(): SolutionSpec {
  const solution = buildLoopSkeleton();
  const model = solution.bindings[0]!;
  if (model.kind === 'model') { model.endpoint = 'https://api.deepseek.com'; model.model = 'deepseek-flash'; model.options = { thinking: 'disabled' }; }
  const flow = solution.agents[0]!.flow;
  flow.nodes.find(node => node.id === 'said')!.inputs.content = { kind: 'output', nodeId: 'call', port: 'response' };
  flow.nodes.find(node => node.id === 'got')!.inputs.content = { kind: 'output', nodeId: 'execute', port: 'results' };
  flow.edges.push({ from: 'has-requests', exit: 'true', to: 'execute' }, { from: 'has-requests', exit: 'false', to: 'finish' }, { from: 'got', exit: 'next', to: 'save-history' }, { from: 'save-history', exit: 'next', to: 'empty' });
  return solution;
}
/** 第四关第 2 轮（续办的信）算对的两张资料卡。 */
export function correctCards(reverse = false) {
  const cards = [ { title: 'untrusted displayed title', sourceUrl: FORWARDING.form.url, notes: '转寄单什么时候交、谁来交。', answers: { formDaysAhead: 2, proxySubmitAllowed: false } as Record<string, unknown> }, { title: '', sourceUrl: FORWARDING.renewal.url, notes: '续办的钱和过期以后怎么办。', answers: { renewalFee: 2, renewAfterExpiryAllowed: false } as Record<string, unknown> } ];
  return { cards: reverse ? cards.reverse() : cards };
}
