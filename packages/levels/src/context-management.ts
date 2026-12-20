// 第六关“暴雨夜”：上下文管理与压缩。细案见 docs/plans/browser-only/level-06-spec.md。
// 这里是关卡定义：五轮怎么推进、留哪些线给学习者接、每一步的示例文字、每轮怎样算做完、上限。
// 页面上的文字在 apps/web/src/levels/session/level-06/，交付检查在 packages/evaluation/src/context-submission.ts。
import { CONTEXT_BOUNDS, LevelManifestSchema, LimitSpecSchema, SESSION_CURRENT_BUDGET, sessionControlLimits, SolutionSpecSchema } from '@agent-learning/contracts';
import type { BuildRules, CompactionRecord, FixedInput, FlowSpec, InputRef, LimitSpec, Message, NodeSpec, SessionArchive, SessionBudgetPolicy, SolutionSpec, TeachingContent } from '@agent-learning/contracts';
import { compactionOptionsOf } from '../../authoring/src';
import type { CompactionOptions } from '../../authoring/src';
import { createCapabilityRegistry, isDataOnlyKind } from '../../capabilities/src';
import { RAIN_NIGHT_MATERIALS } from './rain-night';
import { RAIN_NOTICE_PROMPT } from './rain-notice';
import { lifted, liftedSolution, sessionControlLevel, sessionControlRules } from './session-control';
import { completedRuns, defineSessionLevel } from './session-level';
import type { SessionRoundScope } from './session-level';

/**
 * 教学窗口，单位 token。和模型自己的窗口是两回事。
 * 2026-12-16 用 DeepSeek 实测定的：三份资料都在时要超出，只重读两份时要放得下、又超过 80%。改资料长度前先重新量。
 */
export const TEACHING_WINDOW_TOKENS = 14_000;
export const COMPACTION_INSTRUCTIONS = '把上面的对话整理成一份摘要，交给接着干活的人。按这几项写，没有就写“无”：\n目标；\n用户的全部要求和约束（改过的只写最新的，写明是从什么改来的）；\n已经完成的事；\n关键事实（时间、地点、名称、数字）；\n下一步。\n不超过 800 字。不要编造，不要写客套话。';
/** 第 3 轮拿来比较的两种设置。学习者可以改了再试。 */
export const COMPACTION_TRIALS: readonly { readonly title: string; readonly options: CompactionOptions }[] = Object.freeze([
  { title: '甲：尽量短', options: { instructions: '用一句话概括上面的对话。', keepRecentTokens: 0, keepUserMessages: false } },
  { title: '乙：尽量稳', options: { instructions: COMPACTION_INSTRUCTIONS, keepRecentTokens: CONTEXT_BOUNDS.defaultKeepRecentTokens, keepUserMessages: true } },
]);
/** 整理以后，站长的要求还在不在。只查关键词，不调用模型；查之前去掉空格。 */
const CHECKLIST: readonly { readonly label: string; readonly words: RegExp }[] = [
  { label: '写给普通客人看', words: /普通客人/ }, { label: '时间线 6 条', words: /6条|六条/ }, { label: '补偿改成 5 天', words: /5天|五天/ },
  { label: '阿桂要匿名', words: /阿桂|匿名/ }, { label: '署名写站长', words: /站长/ }, { label: '最先断的是山脚线', words: /山脚线/ },
];
export function keptRequirements(messages: readonly Message[]): { label: string; kept: boolean }[] {
  const text = messages.map(message => message.content ?? '').join('\n').replace(/\s+/g, '');
  return CHECKLIST.map(({ label, words }) => ({ label, kept: words.test(text) }));
}

const { log, letters, lines } = RAIN_NIGHT_MATERIALS;
/** 七次运行的示例文字。第 1–6 条可以改；第 7 条是交付用的原文，不能改。 */
export const RAIN_NIGHT_INPUTS = Object.freeze({
  readLog: `昨晚暴雨，驿站出了事，我要写一份公告。请用 read_webpage 读《${log.name}》 ${log.url} ，整理昨晚发生了什么。公告是写给普通客人看的，署名“AI 驿站站长”。这次先不写公告，回答控制在 500 字以内。`,
  rules: '再记几条要求：时间线恰好 6 条，每条写出处；受影响的客人每人补偿 3 天免费寄信；报信的客人阿桂要求匿名，公告里不能出现这个名字。请列一个公告提纲，500 字以内。',
  readRest: `请一次读完两份资料：《${letters.name}》 ${letters.url} 和《${lines.name}》 ${lines.url} 。整理客人最关心的三件事，500 字以内。`,
  change: '补偿改成 5 天。请更新公告提纲，500 字以内。',
  reread: `我要核对原文。请重新读《${letters.name}》 ${letters.url} 和《${lines.name}》 ${lines.url} ，告诉我哪条线路最先断、几点断的，三条线路几点全部恢复。资料对不上时，以线路记录为准。500 字以内。`,
  draft: '按核对后的结果，写一版公告草稿，500 字以内。',
  deliver: RAIN_NOTICE_PROMPT,
});
const FIRST_INPUT: Record<number, string> = { 1: RAIN_NIGHT_INPUTS.readLog, 2: RAIN_NIGHT_INPUTS.readRest, 3: '', 4: RAIN_NIGHT_INPUTS.reread, 5: RAIN_NIGHT_INPUTS.deliver };

/** 会话里存着的对话，读过哪些资料、各几次。只数读成功的。 */
export function materialReads(archive: Pick<SessionArchive, 'history'>): Record<keyof typeof RAIN_NIGHT_MATERIALS, number> {
  const results = archive.history.groups.flatMap(group => group.messages.flatMap(message => message.role === 'tool' ? [message.content] : []));
  const count = (url: string) => results.filter(text => { try { return (JSON.parse(text) as { sourceUrl?: unknown }).sourceUrl === url; } catch { return false; } }).length;
  return { log: count(log.url), letters: count(letters.url), lines: count(lines.url) };
}
const restRead = (archive: SessionArchive, times: number) => { const reads = materialReads(archive); return reads.letters >= times && reads.lines >= times; };
/** 这一步该用哪条示例文字，看已经做到哪了。 */
export function nextRainInput(round: number, archive: SessionArchive): string {
  if (round === 1) return materialReads(archive).log ? RAIN_NIGHT_INPUTS.rules : RAIN_NIGHT_INPUTS.readLog;
  if (round === 2) return restRead(archive, 1) ? RAIN_NIGHT_INPUTS.change : RAIN_NIGHT_INPUTS.readRest;
  if (round === 4) return restRead(archive, 2) ? RAIN_NIGHT_INPUTS.draft : RAIN_NIGHT_INPUTS.reread;
  return FIRST_INPUT[round] ?? '';
}

// ---- 接线 ----
const ref = (id: string) => ({ id, version: '1.0.0' });
const out = (nodeId: string, port: string): InputRef => ({ kind: 'output', nodeId, port });
const node = (id: string, kind: string, config: NodeSpec['config'] = {}, version = '1.0.0'): NodeSpec => ({ id, kind, version, inputs: {}, config });
/** 压缩组件群。只给数据的不接执行线，做事的两个（写摘要的 LLM Call → 更新上下文）之间的执行线预先接好。 */
export const GROUP: readonly string[] = ['compact-read', 'compact-split', 'compact-prompt', 'compact-messages', 'compact-call', 'compact-update'];
/** 学习者第 2 轮在组件群里接的 6 条数据线。 */
const GROUP_WIRES: Readonly<Record<string, NodeSpec['inputs']>> = {
  'compact-split': { context: out('compact-read', 'context') },
  'compact-messages': { history: out('compact-split', 'old'), currentInput: out('compact-prompt', 'text') },
  'compact-call': { messages: out('compact-messages', 'messages') },
  'compact-update': { summary: out('compact-call', 'text'), recent: out('compact-split', 'recent') },
};
const CONTEXT_WIRE = out('context-read', 'context');
/** 第 4 轮由学习者接执行线的两个组件。载入会话只给数据，不接执行线；检查用量没人接进来，自己就是起点。 */
const CHECK_NODES = ['context-check', 'compact-update'];
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const setEdge = (flow: FlowSpec, from: string, to: string, exit = 'next') => { flow.edges = flow.edges.filter(edge => edge.from !== from || edge.exit !== exit); flow.edges.push({ from, to, exit }); };
/** 主流程里的消息组装：历史接着“载入会话”或“读取上下文”的那个。通关奖励是一个收起来的组件，里面的消息组装不在这一层。 */
export function findMainMessages(flow: FlowSpec): NodeSpec | undefined {
  const all = flow.nodes.filter(item => item.kind === 'messages.build' && !GROUP.includes(item.id));
  return all.find(item => same(item.inputs.history, out('session-load', 'history')) || same(item.inputs.history, CONTEXT_WIRE)) ?? all[0];
}
function mainMessages(flow: FlowSpec): NodeSpec { const found = findMainMessages(flow); if (!found) throw new Error('方案里没有消息组装。'); return found; }
/** 主流程开工的那个做事组件：把消息组装交出的消息存成初始历史的“循环历史 · 存入初始历史”。 */
export function mainStart(flow: FlowSpec): string {
  const messages = findMainMessages(flow), init = messages && flow.nodes.find(item => item.kind === 'state.write' && same(item.inputs.value, out(messages.id, 'messages')));
  const start = init?.id ?? (flow.entryNodeId === 'context-check' ? undefined : flow.entryNodeId);
  if (!start) throw new Error('找不到主流程从哪里开工。');
  return start;
}
export function contextReference(source: SolutionSpec, round: number): SolutionSpec {
  const result = SolutionSpecSchema.parse(structuredClone(source)); result.agents[0]!.flow = lifted(result.agents[0]!.flow);
  const flow = result.agents[0]!.flow, has = (id: string) => flow.nodes.some(item => item.id === id);
  if (round >= 2) {
    if (!has('context-read')) {
      const model = flow.nodes.find(item => item.kind === 'llm.call');
      if (!model || !has('session-load')) throw new Error('需要先完成第五关的“载入会话”。');
      const capabilities = Array.isArray(model.config.requiredCapabilities) ? model.config.requiredCapabilities.filter(item => item === 'streaming') : [];
      flow.nodes.push(
        node('context-read', 'context.read'), node('compact-read', 'context.read'),
        node('compact-split', 'context.split', { keepRecentTokens: CONTEXT_BOUNDS.defaultKeepRecentTokens, keepUserMessages: false }),
        node('compact-prompt', 'system.prompt', { text: COMPACTION_INSTRUCTIONS }, '2.0.0'), node('compact-messages', 'messages.build', {}, '2.0.0'),
        // 写摘要用主流程的模型连接，不给工具。
        node('compact-call', 'llm.call', { bindingId: model.config.bindingId!, maxOutputTokens: model.config.maxOutputTokens!, tools: [], requiredCapabilities: capabilities }, '2.0.0'),
        node('compact-update', 'context.update'),
      );
      setEdge(flow, 'compact-call', 'compact-update');
    }
    for (const [id, inputs] of Object.entries(GROUP_WIRES)) { const target = flow.nodes.find(item => item.id === id); if (target) target.inputs = { ...target.inputs, ...structuredClone(inputs) }; }
    mainMessages(flow).inputs.history = structuredClone(CONTEXT_WIRE);
  }
  if (round >= 4) {
    if (!has('context-check')) flow.nodes.push(node('context-check', 'context.check', { thresholdPercent: CONTEXT_BOUNDS.defaultThresholdPercent }));
    const start = mainStart(flow);
    flow.entryNodeId = 'context-check'; setEdge(flow, 'context-check', start, 'under'); setEdge(flow, 'context-check', 'compact-call', 'over'); setEdge(flow, 'compact-update', start);
  }
  return result;
}
/** 进入这一轮：新组件放好，线留给学习者接。第 3、5 轮没有新组件，方案不动。 */
export function advanceContextSolution(previous: SolutionSpec, round: number): SolutionSpec {
  if (round !== 2 && round !== 4) return structuredClone(previous);
  const next = contextReference(previous, round), flow = next.agents[0]!.flow;
  if (round === 2) {
    for (const id of Object.keys(GROUP_WIRES)) flow.nodes.find(item => item.id === id)!.inputs = {};
    // 历史先接着“载入会话”：第 2 轮要先装满一次，再换成“读取上下文”。
    mainMessages(flow).inputs.history = out('session-load', 'history');
  } else flow.edges = flow.edges.filter(edge => !CHECK_NODES.includes(edge.from));
  return next;
}
const registry = createCapabilityRegistry();
export function contextRoundScope(solution: SolutionSpec, round: number): SessionRoundScope {
  const { nodes, edges } = solution.agents[0]!.flow, messages = findMainMessages(solution.agents[0]!.flow);
  const wires = [...Object.entries(GROUP_WIRES).flatMap(([id, inputs]) => Object.keys(inputs).map(port => ({ nodeId: id, kind: 'input' as const, port }))), ...messages ? [{ nodeId: messages.id, kind: 'input' as const, port: 'history' }] : []].filter(port => nodes.some(item => item.id === port.nodeId));
  const exits = nodes.filter(item => CHECK_NODES.includes(item.id)).flatMap(item => registry.getDefinition(item.kind, item.version)!.exits.map(port => ({ nodeId: item.id, kind: 'exit' as const, port })));
  const outputs = nodes.flatMap(item => registry.getDefinition(item.kind, item.version)!.outputs.map(output => ({ nodeId: item.id, kind: 'output' as const, port: output.name })));
  const entries = nodes.filter(item => !isDataOnlyKind(item.kind)).map(item => ({ nodeId: item.id, kind: 'entry' as const, port: 'enter' }));
  const filled = (port: { nodeId: string; port: string }) => { const value = nodes.find(item => item.id === port.nodeId)!.inputs[port.port]; return port.nodeId === messages?.id ? same(value, CONTEXT_WIRE) : value !== undefined; };
  const focus = ['session-load', 'context-check', 'context-read', messages?.id, ...GROUP].filter((id): id is string => nodes.some(item => item.id === id));
  return {
    visibleNodeIds: nodes.map(item => item.id),
    // 主流程是第五关搭好的，这一关只动这几个。先排主流程，再排压缩组件群。
    ...(round < 2 ? {} : { focusNodeIds: focus }),
    editablePorts: round < 2 ? [] : [...wires, ...outputs, ...round >= 4 ? [...exits, ...entries] : []],
    pendingPorts: round < 2 ? [] : [...wires.filter(port => !filled(port)), ...round >= 4 ? exits.filter(port => !edges.some(edge => edge.from === port.nodeId && edge.exit === port.port)) : []],
    references: [],
  };
}

// ---- 上限和规则 ----
export const CONTEXT_MODEL_CALLS = Object.freeze({ minimum: 2, maximum: 8, default: 6 });
const CONTEXT_COMPONENTS = ['context.read', 'context.split', 'context.update'];
export const contextLimits = (maxModelCalls: number, budgetPolicy: SessionBudgetPolicy = SESSION_CURRENT_BUDGET): LimitSpec => LimitSpecSchema.parse({ ...sessionControlLimits(maxModelCalls, budgetPolicy), contextWindowTokens: TEACHING_WINDOW_TOKENS });
export function contextRules(round: number, maxModelCalls: number, solution?: SolutionSpec, budgetPolicy: SessionBudgetPolicy = SESSION_CURRENT_BUDGET): BuildRules {
  const base = sessionControlRules(5, maxModelCalls, solution, budgetPolicy);
  return { ...base, availableCapabilities: [...base.availableCapabilities, ...round >= 2 ? CONTEXT_COMPONENTS.map(ref) : [], ...round >= 4 ? [ref('context.check')] : []], limits: contextLimits(maxModelCalls, budgetPolicy), adjustableModelCalls: { field: 'maxModelCalls', ...CONTEXT_MODEL_CALLS } };
}
export const contextFixedInput = (topic: string, currentInput: string, maxModelCalls: number): FixedInput => ({ inputVersion: '1.0.0', task: { currentInput, topic, maxModelCalls }, messages: [{ role: 'user', content: currentInput }], conversationRevisionId: null, conversationGeneration: null });

// ---- 每一轮怎样算做完 ----
const compactions = (archive: SessionArchive, trigger: CompactionRecord['trigger']) => archive.context?.compactions.filter(record => record.trigger === trigger) ?? [];
const finishedAfter = (archive: SessionArchive, record: CompactionRecord) => completedRuns(archive).some(({ report }) => report.createdAt >= record.createdAt);
const practised: Record<number, (archive: SessionArchive) => boolean> = {
  1: archive => completedRuns(archive).length >= 2 && Object.values(materialReads(archive)).some(count => count > 0),
  2: archive => compactions(archive, 'manual').some(record => finishedAfter(archive, record)),
  3: archive => { const trials = compactions(archive, 'trial'); return new Set(trials.map(record => JSON.stringify(compactionOptionsOf(record)))).size >= 2 && trials.some(record => archive.context!.applied.includes(record.compactionId)); },
  4: archive => completedRuns(archive).some(({ report }) => compactions(archive, 'automatic').some(record => record.runId === report.runId)),
  5: archive => completedRuns(archive).some(({ report }) => archive.inputs.some(input => input.consumedByRunId === report.runId && input.text.trim() === RAIN_NOTICE_PROMPT)),
};

// ---- 登记用的清单 ----
export const contextManagementTeaching: TeachingContent[] = [{ ...ref('context-management-guide'), title: '上下文管理与压缩', images: [], markdown: '五轮依次做：看懂上下文、装满以后手动压缩、比较两种压缩设置、自动压缩、交付公告。页面上的文字在前端，这里只作登记。' }];
export const contextManagementHints: TeachingContent[] = [{ ...ref('context-management-hint-1'), title: '定位', images: [], markdown: '先看“上下文”里用了多少、下次会不会自动压缩，再看“接线”页右边的“需要修改”。' }];
export const contextManagementLevel = LevelManifestSchema.parse({
  ...structuredClone(sessionControlLevel), id: 'context-management', title: '上下文管理与压缩', prerequisites: ['session-control'],
  teaching: { objective: '看懂上下文怎么变大，放不下时用摘要和近期对话继续，并知道会丢什么', instructions: ref('context-management-guide'), hints: [ref('context-management-hint-1')], firstVisitPrompt: '你知道每次调用发给模型的是哪些内容，放不下时怎么办吗？' },
  starter: { template: sessionControlLevel.starter.template, imports: [] },
  authoring: { view: { kind: 'session', version: '1.0.0' }, rules: contextRules(5, CONTEXT_MODEL_CALLS.maximum) },
  challenge: { goal: '长对话以后，只说“按最新要求写公告”，交出一份满足全部现行要求、事实和资料一致的公告', restrictions: [`教学窗口 ${TEACHING_WINDOW_TOKENS} token，按服务商返回的真实输入计算；写摘要的调用不受限`, '最后一次任务要用给定的原文', '只检查公告，不检查有没有压缩过'], limits: contextLimits(CONTEXT_MODEL_CALLS.maximum) },
  scenario: ref('rain-night-input'), evaluator: ref('rain-night-notice'), rewards: [ref('context.management')],
});
/** 通关以后拿来看的“上下文管理”组件，可以展开。下一关继承的是通过的方案本身，不是它。 */
export const contextReward = (source: SolutionSpec): SolutionSpec => {
  const { flow } = source.agents[0]!;
  return { ...structuredClone(source), agents: [{ id: source.entryAgentId, role: 'main', flow: { entryNodeId: 'context-management', nodes: [node('context-management', 'context.management', JSON.parse(JSON.stringify({ flow, resultNodeId: flow.nodes.find(item => item.kind === 'finish')!.id })))], edges: [] } }] };
};

const round = (number: number, opens: string[] = []) => ({ round: number, opens, inputs: ['initial'] as const, runs: true, practised: practised[number]! });
export const contextManagementDefinition = defineSessionLevel({
  level: contextManagementLevel,
  inherits: { levelId: 'session-control', start: passed => liftedSolution(passed) },
  topics: [{ id: 'rain-night', title: '暴雨夜' }],
  rounds: [round(1), round(2, CONTEXT_COMPONENTS), round(3), round(4, ['context.check']), round(5)],
  delivery: { runs: [{ role: 'notice', title: '公告' }] },
  modelCalls: CONTEXT_MODEL_CALLS, limits: contextLimits, rules: contextRules,
  reference: contextReference, advance: advanceContextSolution, scope: contextRoundScope,
  inputs: number => ({ initial: FIRST_INPUT[number] ?? '', supplement: '', followUp: '' }),
  nextInput: nextRainInput,
  fixedInput: contextFixedInput,
  reward: contextReward,
});
