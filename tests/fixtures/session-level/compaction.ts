// 一个只给测试用的会话关卡：从第五关通过的方案开始，教上下文压缩。轮次和第六关细案一样是五轮，第 3、5 轮没有新组件。
// 教学窗口只有 1,000 token，假线路自己报用量，所以超没超由测试说了算。真正的第六关不用这一份。
import type { InputRef, LevelManifest, LimitSpec, NodeSpec, SolutionSpec } from '@agent-learning/contracts';
import { CONTEXT_BOUNDS, SESSION_CURRENT_BUDGET, sessionControlLimits } from '@agent-learning/contracts';
import { createCapabilityRegistry } from '../../../packages/capabilities/src';
import { completedRuns, defineSessionLevel } from '../../../packages/levels/src/session-level';
import type { SessionRoundScope } from '../../../packages/levels/src/session-level';
import { sessionControlLevel, sessionControlRules } from '../../../packages/levels/src/session-control';
import { mainStart } from '../../../packages/levels/src/context-management';
import { createSessionLevelPackage } from '../../../packages/levels/server/session-level';
import type { DeliveryRule } from '../../../packages/evaluation/src/delivery-check';

export const COMPACTION_WINDOW = 1000;
/** 这一关的窗口只有 1,000，“保留近期内容”用 600：课程的默认值 1,600 比整个窗口还大，那样就没有旧内容可压了。 */
const KEEP_RECENT_TOKENS = 600;
export const COMPACTION_INSTRUCTIONS = '把上面的对话整理成一份摘要，不超过 1,200 字。';
const ref = (id: string) => ({ id, version: '1.0.0' });
const out = (nodeId: string, port: string): InputRef => ({ kind: 'output', nodeId, port });
const node = (id: string, kind: string, inputs: NodeSpec['inputs'] = {}, config: NodeSpec['config'] = {}, version = '1.0.0'): NodeSpec => ({ id, kind, version, inputs, config });
/** 学习者第 2 轮要接的 6 条数据线，都在压缩组件群里。 */
export const GROUP_WIRES: Record<string, NodeSpec['inputs']> = {
  'compact-split': { context: out('compact-read', 'context') },
  'compact-messages': { history: out('compact-split', 'old'), currentInput: out('compact-prompt', 'text') },
  'compact-call': { messages: out('compact-messages', 'messages') },
  'compact-update': { summary: out('compact-call', 'text'), recent: out('compact-split', 'recent') },
};
const GROUP = ['compact-read', 'compact-split', 'compact-prompt', 'compact-messages', 'compact-call', 'compact-update'];
/** 这一轮接好以后的方案。source 是第五关通过的方案，或者这一关更早一轮的方案。 */
export function compactionReference(source: SolutionSpec, round: number): SolutionSpec {
  const next = structuredClone(source), flow = next.agents[0]!.flow;
  const edge = (from: string, to: string, exit = 'next') => { flow.edges = flow.edges.filter(item => item.from !== from || item.exit !== exit); flow.edges.push({ from, exit, to }); };
  const compose = flow.nodes.find(item => item.kind === 'messages.build' && !GROUP.includes(item.id))!;
  if (round >= 2) {
    if (!flow.nodes.some(item => item.id === 'context-read')) {
      flow.nodes.push(node('context-read', 'context.read'), node('compact-read', 'context.read'), node('compact-split', 'context.split', {}, { keepRecentTokens: KEEP_RECENT_TOKENS, keepUserMessages: false }), node('compact-prompt', 'system.prompt', {}, { text: COMPACTION_INSTRUCTIONS }, '2.0.0'), node('compact-messages', 'messages.build', {}, {}, '2.0.0'),
        node('compact-call', 'llm.call', {}, { bindingId: 'model', maxOutputTokens: 4096, tools: [], requiredCapabilities: [] }, '2.0.0'), node('compact-update', 'context.update'));
      // 只给数据的组件不接执行线：组件群里只有写摘要到更新上下文这一根。
      edge('compact-call', 'compact-update');
    }
    for (const [id, inputs] of Object.entries(GROUP_WIRES)) flow.nodes.find(item => item.id === id)!.inputs = structuredClone(inputs);
    compose.inputs.history = out('context-read', 'context');
  }
  if (round >= 4) {
    if (!flow.nodes.some(item => item.id === 'context-check')) flow.nodes.push(node('context-check', 'context.check', {}, { thresholdPercent: CONTEXT_BOUNDS.defaultThresholdPercent }));
    const start = mainStart(flow);
    flow.entryNodeId = 'context-check'; edge('context-check', start, 'under'); edge('context-check', 'compact-call', 'over'); edge('compact-update', start);
  }
  return next;
}
/** 进入这一轮：组件放好，线留着。第 2 轮执行线已经接好，只留数据线；主流程的历史还接着“载入会话”。第 4 轮起点已经是“检查用量”，它的两个出口和更新上下文后面留着。 */
export function compactionAdvance(source: SolutionSpec, round: number): SolutionSpec {
  const next = compactionReference(source, round), flow = next.agents[0]!.flow;
  if (round === 2) { for (const id of Object.keys(GROUP_WIRES)) flow.nodes.find(item => item.id === id)!.inputs = {}; flow.nodes.find(item => item.kind === 'messages.build' && !GROUP.includes(item.id))!.inputs.history = out('session-load', 'history'); }
  if (round === 4) flow.edges = flow.edges.filter(item => !['context-check', 'compact-update'].includes(item.from));
  return next;
}
const registry = createCapabilityRegistry();
function scope(solution: SolutionSpec, round: number): SessionRoundScope {
  const { nodes } = solution.agents[0]!.flow;
  const ports = nodes.flatMap(item => { const definition = registry.getDefinition(item.kind, item.version)!; return [{ nodeId: item.id, kind: 'entry' as const, port: 'enter' }, ...definition.exits.map(port => ({ nodeId: item.id, kind: 'exit' as const, port })), ...definition.inputs.map(port => ({ nodeId: item.id, kind: 'input' as const, port: port.name })), ...definition.outputs.map(port => ({ nodeId: item.id, kind: 'output' as const, port: port.name }))]; });
  return { visibleNodeIds: nodes.map(item => item.id), editablePorts: round === 1 ? [] : ports, pendingPorts: ports.filter(port => port.kind === 'input' && port.nodeId in GROUP_WIRES && !nodes.find(item => item.id === port.nodeId)!.inputs[port.port]), references: [] };
}
const modelCalls = { minimum: 2, maximum: 8, default: 6 };
const limits = (maxModelCalls: number): LimitSpec => ({ ...sessionControlLimits(maxModelCalls, SESSION_CURRENT_BUDGET), contextWindowTokens: COMPACTION_WINDOW });
const opened = (round: number) => [...round >= 2 ? ['context.read', 'context.split', 'context.update'] : [], ...round >= 4 ? ['context.check'] : []].map(ref);
const rules = (round: number, maxModelCalls: number, solution?: SolutionSpec) => { const base = sessionControlRules(5, maxModelCalls, solution, SESSION_CURRENT_BUDGET); return { ...base, availableCapabilities: [...base.availableCapabilities, ...opened(round)], limits: limits(maxModelCalls), adjustableModelCalls: { field: 'maxModelCalls' as const, ...modelCalls } }; };
const level: LevelManifest = {
  ...structuredClone(sessionControlLevel), id: 'test-compaction', title: '测试关：压缩', prerequisites: ['session-control'],
  teaching: { objective: '测试', instructions: ref('test-compaction-guide'), hints: [], firstVisitPrompt: '测试' }, starter: { template: sessionControlLevel.starter.template, imports: [] },
  authoring: { view: { kind: 'session', version: '1.0.0' }, rules: rules(5, modelCalls.maximum) }, challenge: { goal: '交一份公告', restrictions: [], limits: limits(modelCalls.maximum) },
  scenario: ref('test-compaction-input'), evaluator: ref('test-compaction-check'), rewards: [],
};
const initial = { inputs: ['initial'] as const, runs: true };
export const compactionDefinition = defineSessionLevel({
  level, modelCalls, limits, rules, scope,
  inherits: { levelId: 'session-control', start: passed => structuredClone(passed) },
  topics: [{ id: 'notice', title: '公告' }],
  rounds: [
    { ...initial, round: 1, opens: [], practised: archive => completedRuns(archive).length >= 2 },
    { ...initial, round: 2, opens: ['context.read', 'context.split', 'context.update'], practised: archive => (archive.context?.compactions ?? []).some(record => record.trigger === 'manual' && completedRuns(archive).some(({ report }) => report.createdAt >= record.createdAt)) },
    { ...initial, round: 3, opens: [], practised: ({ context }) => { const trials = context?.compactions.filter(record => record.trigger === 'trial') ?? []; return new Set(trials.map(record => JSON.stringify(record.settings))).size >= 2 && trials.some(record => context!.applied.includes(record.compactionId)); } },
    { ...initial, round: 4, opens: ['context.check'], practised: archive => completedRuns(archive).some(({ report }) => archive.context?.compactions.some(record => record.trigger === 'automatic' && record.runId === report.runId)) },
    { ...initial, round: 5, opens: [], practised: archive => { const automatic = archive.context?.compactions.find(record => record.trigger === 'automatic'); return !!automatic && completedRuns(archive).some(({ report }) => report.runId !== automatic.runId && report.createdAt >= automatic.createdAt); } },
  ],
  delivery: { runs: [{ role: 'notice', title: '公告' }] },
  reference: compactionReference, advance: compactionAdvance,
  inputs: () => ({ initial: '写一份公告', supplement: '', followUp: '' }),
  fixedInput: (topic, currentInput, maxModelCalls) => ({ inputVersion: '1.0.0', task: { currentInput, topic, maxModelCalls }, messages: [{ role: 'user', content: currentInput }], conversationRevisionId: null, conversationGeneration: null }),
  reward: solution => structuredClone(solution),
});
export const compactionPackage = createSessionLevelPackage(compactionDefinition, {
  teaching: [{ ...ref('test-compaction-guide'), title: '测试', images: [], markdown: '测试' }], hints: [],
  identity: { caseId: 'test-compaction-check', seed: 'test', scenario: { kind: 'test' }, evaluator: { kind: 'test' } },
});
/** 公告里要有“公告”两个字。 */
export const compactionRule: DeliveryRule = {
  definition: compactionDefinition,
  texts: { missingRuns: '请选好公告。', missingRequest: '找不到写公告时的消息。', mixedConfiguration: '公告要用现在的方案写。', passed: '公告通过了。', notPassed: '公告没通过。' },
  check({ final, reject }) { if (!final.output.includes('公告')) reject('TEST_NOTICE', '这不是一份公告。'); },
};
