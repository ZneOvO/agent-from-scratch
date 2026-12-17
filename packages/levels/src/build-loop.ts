import { z } from 'zod';
import { NonSensitiveObjectSchema, NonSensitiveJsonSchema, LevelManifestSchema, MessageSchema, ModelResponseSchema, NEW_MODEL_OUTPUT_TOKENS, TOOL_LOOP_ADJUSTABLE_MODEL_CALLS, TOOL_LOOP_FIXED_LIMITS, TOOL_LOOP_VERSION, projectToolResult, toolLoopLimits, measureContextCodePoints } from '@agent-learning/contracts';
import type { BuildRules, FixedInput, FlowSpec, InputRef, Message, NodeSpec, RunPurpose, RunReport, SolutionSpec, TeachingContent } from '@agent-learning/contracts';
import { EMPTY_ENDPOINT, EMPTY_MODEL, ref } from './connect-model';
import { normalizeTaskUrl, TOOL_PARAMETERS, webpageDeclaration } from './call-tools';
import { STATION_CABINET } from './station-cabinet';

export type BuildLoopRound = 1 | 2 | 3;
/** 第四关练习和第五关两个会话读的资料：《寄信须知》《线路时刻表》。键是主题名。 */
export const BUILD_LOOP_URLS = Object.freeze({ mailing: STATION_CABINET.mailing.url, timetable: STATION_CABINET.timetable.url });
export const BUILD_LOOP_SYSTEM = '你是网页阅读助手。使用 read_webpage 读取任务页面；工具内容只有实际返回后才可作为来源。';
export const BUILD_LOOP_PROMPTS = Object.freeze({
  1: `请使用 read_webpage 读取《${STATION_CABINET.mailing.name}》：${BUILD_LOOP_URLS.mailing}，只提出一次工具请求。本轮只读取，不总结。`,
  2: '根据刚才实际返回的网页正文，写一段简短的寄信提醒，说清一封平信最重多少克、哪些东西不能装进信封。本轮不要再读取网页。',
  3: `请实际读取《${STATION_CABINET.mailing.name}》${BUILD_LOOP_URLS.mailing} 和《${STATION_CABINET.timetable.name}》${BUILD_LOOP_URLS.timetable}，然后只输出纯 JSON：{"cards":[{"topic":"mailing","title":"实际标题","sourceUrl":"实际来源URL","notes":"非空简短笔记","answers":{"maxLetterGrams":一封平信最重多少克,"liquidAllowed":信封里能不能装液体}},{"topic":"timetable","title":"实际标题","sourceUrl":"实际来源URL","notes":"非空简短笔记","answers":{"harborRunsPerDay":码头线每天发几班,"foothillRunsOnSunday":山脚线周日发不发车}}]}。使用 JSON 数字和布尔值，不要代码围栏或解释。`
});
const nonempty = z.string().refine(value => Boolean(value.trim()), '必须非空');
export const KnowledgeCardsSchema = z.strictObject({ cards: z.array(z.discriminatedUnion('topic', [
  z.strictObject({ topic: z.literal('mailing'), title: z.string(), sourceUrl: z.url(), notes: nonempty, answers: z.strictObject({ maxLetterGrams: z.literal(20), liquidAllowed: z.literal(false) }) }),
  z.strictObject({ topic: z.literal('timetable'), title: z.string(), sourceUrl: z.url(), notes: nonempty, answers: z.strictObject({ harborRunsPerDay: z.literal(3), foothillRunsOnSunday: z.literal(false) }) })
])).length(2).refine(cards => new Set(cards.map(card => card.topic)).size === 2, '两张卡必须分别覆盖两 topic') });
export type KnowledgeCards = z.infer<typeof KnowledgeCardsSchema>;
export function parseKnowledgeCards(text: string) {
  let value: unknown;
  try { value = JSON.parse(text); } catch { return { ok: false as const, problems: [{ field: 'JSON', message: '整段回复必须是有效 JSON；不剥围栏、不修补。' }] }; }
  const parsed = KnowledgeCardsSchema.safeParse(value);
  return parsed.success ? { ok: true as const, cards: parsed.data.cards } : { ok: false as const, problems: parsed.error.issues.map(issue => ({ field: issue.path.join('.') || 'JSON', message: issue.message })) };
}
const output = (nodeId: string, port: string): InputRef => ({ kind: 'output', nodeId, port });
const state = (key: string): InputRef => ({ kind: 'state', key });
const input = (path: string[]): InputRef => ({ kind: 'input', path });
const node = (id: string, kind: string, config: NodeSpec['config'], inputs: NodeSpec['inputs'] = {}, version = '1.0.0'): NodeSpec => ({ id, kind, version, config, inputs });
const edge = (from: string, to: string, exit = 'next') => ({ from, exit, to });
const modelConfig = (tools = true): NodeSpec['config'] => NonSensitiveObjectSchema.parse({ bindingId: 'model', maxOutputTokens: NEW_MODEL_OUTPUT_TOKENS, tools: tools ? [webpageDeclaration()] : [], requiredCapabilities: tools ? ['streaming', 'toolCalls'] : ['streaming'] });
const firstFlow = (): FlowSpec => ({ entryNodeId: 'messages', nodes: [
  node('messages', 'messages.build', { mode: 'provided', autoHistory: true }, { messages: input(['messages']) }),
  node('call', 'llm.call', modelConfig(), { messages: output('messages', 'messages') }),
  node('requests', 'tools.requests', {}, { response: output('call', 'response') }, TOOL_LOOP_VERSION),
  node('execute', 'tools.execute', { bindings: [{ name: 'read_webpage', bindingId: 'webpage', parameters: NonSensitiveJsonSchema.parse(TOOL_PARAMETERS) }], maxRequests: 2 }, { response: output('call', 'response'), requests: output('requests', 'requests') }, TOOL_LOOP_VERSION),
  node('append', 'messages.appendToolResults', {}, {}, TOOL_LOOP_VERSION),
  node('finish', 'finish', {}, { value: output('append', 'messages') })
], edges: [edge('messages', 'call'), edge('call', 'requests'), edge('requests', 'execute'), edge('execute', 'append'), edge('append', 'finish')] });
/** The only graph is this visible SolutionSpec. Platform ingress selects the fixed teaching boundary. */
export function buildLoopSkeleton(round: BuildLoopRound): SolutionSpec {
  const flow = firstFlow();
  if (round === 2) {
    flow.entryNodeId = 'round-entry';
    flow.nodes.push(node('round-entry', 'branch', { predicate: { kind: 'countCompare', input: 'value', operator: 'eq', value: 1 } }, { value: input(['task', 'round']) }),
      node('messages.resume', 'messages.build', { mode: 'provided', autoHistory: true }, { messages: input(['messages']) }),
      node('continue', 'llm.call', modelConfig(false)),
      node('response-check', 'tools.requests', {}, { response: output('continue', 'response') }, TOOL_LOOP_VERSION),
      node('finish-continue', 'finish', {}, { value: output('continue', 'text') }));
    flow.edges.push(edge('round-entry', 'messages', 'true'), edge('round-entry', 'messages.resume', 'false'), edge('messages.resume', 'continue'), edge('continue', 'response-check'), edge('response-check', 'finish-continue'));
  }
  if (round === 3) {
    // Resume ingress and its end marker belong to the prior task. The actual model node is retained.
    flow.nodes.push(node('initialize', 'state.write', { key: 'loop.messages', operation: 'set' }, { value: output('messages', 'messages') }),
      node('response.first', 'state.write', { key: 'loop.response', operation: 'set' }, { value: output('call', 'response') }),
      node('continue', 'llm.call', modelConfig()),
      node('response.next', 'state.write', { key: 'loop.response', operation: 'set' }, { value: output('continue', 'response') }),
      node('has-requests', 'branch', { predicate: { kind: 'countCompare', input: 'value', operator: 'eq', value: 0 } }),
      node('save-history', 'state.write', { key: 'loop.messages', operation: 'set' }));
    flow.nodes.find(item => item.id === 'call')!.inputs.messages = state('loop.messages');
    flow.nodes.find(item => item.id === 'requests')!.inputs.response = state('loop.response');
    flow.nodes.find(item => item.id === 'execute')!.inputs.response = state('loop.response');
    flow.nodes.find(item => item.id === 'append')!.inputs = { messages: state('loop.messages'), response: state('loop.response'), results: output('execute', 'results') };
    flow.nodes.find(item => item.id === 'finish')!.inputs.value = state('loop.response');
    flow.edges = [edge('messages', 'initialize'), edge('initialize', 'call'), edge('call', 'response.first'), edge('response.first', 'requests'), edge('execute', 'append'), edge('continue', 'response.next'), edge('response.next', 'requests')];
  }
  return { schemaVersion: '1.0.0', entryAgentId: 'main', bindings: [{ bindingId: 'model', kind: 'model', endpoint: EMPTY_ENDPOINT, model: EMPTY_MODEL, options: {} }, { bindingId: 'webpage', kind: 'tool', tool: 'read_webpage', version: '1.0.0', schema: structuredClone(TOOL_PARAMETERS) }], agents: [{ id: 'main', role: 'main', flow }] };
}
/** Pure advancement copies learned configuration and ports; no credentials, messages or traces. */
export function advanceBuildLoopSolution(previous: SolutionSpec, round: 2 | 3): SolutionSpec {
  const next = buildLoopSkeleton(round); next.bindings = structuredClone(previous.bindings);
  for (const target of next.agents[0]!.flow.nodes) {
    const source = previous.agents[0]!.flow.nodes.find(item => item.id === target.id);
    if (!source) continue;
    if (target.kind === 'llm.call') {
      target.config = { ...target.config, tools: round === 3 || target.id === 'call' ? structuredClone(previous.agents[0]!.flow.nodes.find(item => item.id === 'call')!.config.tools ?? []) : [], requiredCapabilities: round === 3 || target.id === 'call' ? ['streaming', 'toolCalls'] : ['streaming'] };
    }
    if (target.kind === 'messages.build') target.config.autoHistory = source.config.autoHistory ?? true;
    if (target.id === 'execute') target.config = structuredClone(source.config);
    if (round === 2 && target.id === 'append') target.inputs = structuredClone(source.inputs);
  }
  return next;
}
export const BUILD_LOOP_ROUNDS = Object.freeze([
  { round: 1 as const, purpose: 'teaching' as const, title: '接回真实工具消息', newDataPorts: ['append.messages', 'append.response', 'append.results'], newControlEdges: [], fixedBoundary: '新单页；结束在已回传消息组，不再调用模型。' },
  { round: 2 as const, purpose: 'teaching' as const, title: '接上后续模型', newDataPorts: ['continue.messages'], newControlEdges: [], fixedBoundary: '公开 round-entry 选择 messages.resume；只有 continue 调用；第一轮图与边原样保留。' },
  { round: 3 as const, purpose: 'evaluation' as const, title: '搭出自动循环', newDataPorts: ['has-requests.value', 'save-history.value', 'continue.messages'], newControlEdges: ['requests.next→has-requests', 'has-requests.true→execute', 'has-requests.false→finish', 'append.next→save-history', 'save-history.next→continue'], fixedBoundary: '全新两页任务；复用 call/continue/requests/execute/append/finish。平台把一次性入口迁移成公开 state 初始化/response 写入，已学 execute→append 与回传数据语义保留；学习者选择工具请求谓词与出口、回边。' }
]);
const capabilities = ['messages.build', 'llm.call', 'state.write', 'branch', 'finish'].map(ref).concat(['tools.requests', 'tools.execute', 'messages.appendToolResults', 'tool.loop'].map(id => ({ id, version: TOOL_LOOP_VERSION })));
export function buildLoopRules(round: BuildLoopRound, maxModelCalls = 4): BuildRules {
  const skeleton = buildLoopSkeleton(round);
  const editableSlots: BuildRules['editableSlots'] = [
    ...['endpoint', 'model', 'options'].map(key => ({ slotId: `model-${key}`, path: ['bindings', '0', key], label: '模型配置', control: 'binding' as const })),
    { slotId: 'tool-schema-description', path: ['bindings', '1', 'schema', 'properties', 'url', 'description'], label: 'url 说明', control: 'textarea' },
    ...skeleton.agents[0]!.flow.nodes.filter(item => item.kind === 'llm.call' && (round !== 2 || item.id === 'call')).flatMap(item => [ { slotId: `${item.id}-tool-description`, nodeId: item.id, path: ['config', 'tools', '0', 'function', 'description'], label: '工具用途', control: 'textarea' as const }, { slotId: `${item.id}-url-description`, nodeId: item.id, path: ['config', 'tools', '0', 'function', 'parameters', 'properties', 'url', 'description'], label: 'url 说明', control: 'textarea' as const } ]),
    { slotId: 'executor-description', nodeId: 'execute', path: ['config', 'bindings', '0', 'parameters', 'properties', 'url', 'description'], label: '执行参数说明', control: 'textarea' },
    { slotId: 'auto-history', nodeId: 'messages', path: ['config', 'autoHistory'], label: '普通问答自动历史', control: 'toggle' }
  ];
  if (round < 3) editableSlots.push({ slotId: 'append-data', nodeId: 'append', path: ['inputs'], label: '工具回传数据线', control: 'flow' });
  if (round === 2) editableSlots.push({ slotId: 'continue-data', nodeId: 'continue', path: ['inputs'], label: '后续模型数据线', control: 'flow' });
  if (round === 3) editableSlots.push(...['continue', 'has-requests', 'save-history'].map(id => ({ slotId: `${id}-data`, nodeId: id, path: ['inputs'], label: '循环数据线', control: 'flow' as const })), { slotId: 'loop-control', path: ['agents', '0', 'flow', 'edges'], label: '循环控制线', control: 'flow' }, { slotId: 'loop-predicate', nodeId: 'has-requests', path: ['config', 'predicate'], label: '是否包含工具请求', control: 'json' });
  return { availableCapabilities: capabilities, editableSlots, limits: toolLoopLimits(maxModelCalls), adjustableModelCalls: TOOL_LOOP_ADJUSTABLE_MODEL_CALLS, allowedBindingKinds: ['model', 'tool'], allowedTools: [ref('read_webpage')], maxAgents: 1 };
}
export function buildLoopInput(round: BuildLoopRound, options: { maxModelCalls?: number; history?: Message[]; sourceRunId?: string; revisionId?: string; generation?: number } = {}): FixedInput {
  const maxModelCalls = options.maxModelCalls ?? 4; toolLoopLimits(maxModelCalls);
  if (round === 2 && (!options.sourceRunId || !options.history)) throw new Error('Round 2 requires the retained round 1 run and exact saved message group');
  return { inputVersion: '1.0.0', task: { round, maxModelCalls, ...(round === 2 ? { sourceRunId: options.sourceRunId! } : {}) }, messages: round === 2 ? [...structuredClone(options.history!), { role: 'user', content: BUILD_LOOP_PROMPTS[2] }] : [{ role: 'system', content: BUILD_LOOP_SYSTEM }, { role: 'user', content: BUILD_LOOP_PROMPTS[round] }], conversationRevisionId: options.revisionId ?? null, conversationGeneration: options.generation ?? null };
}
export function buildLoopInputProblem(input: FixedInput, purpose?: RunPurpose): { field: string; message: string } | undefined {
  const { round, maxModelCalls } = input.task;
  if (![1, 2, 3].includes(Number(round)) || typeof round !== 'number' || !Number.isInteger(round)) return { field: 'task.round', message: '只允许第 1–3 轮。' };
  try { toolLoopLimits(Number(maxModelCalls)); } catch { return { field: 'task.maxModelCalls', message: '模型调用上限只能是 2–6 的整数。' }; }
  if (typeof maxModelCalls !== 'number' || Object.keys(input.task).some(key => !(round === 2 ? ['round', 'maxModelCalls', 'sourceRunId'] : ['round', 'maxModelCalls']).includes(key))) return { field: 'task', message: '只允许轮次、模型调用上限和第二轮来源运行。其他 limits 不接受注入。' };
  if (purpose && purpose !== (round === 3 ? 'evaluation' : 'teaching')) return { field: 'purpose', message: '前两轮只能教学；第三轮同次正式评测。' };
  if (round === 2) {
    if (typeof input.task.sourceRunId !== 'string' || !input.task.sourceRunId || input.messages.at(-1)?.role !== 'user' || input.messages.at(-1)?.content !== BUILD_LOOP_PROMPTS[2]) return { field: 'messages', message: '第二轮必须关联保留的第一轮消息组与固定续问。' };
  } else if (JSON.stringify(input.messages) !== JSON.stringify(buildLoopInput(round as BuildLoopRound, { maxModelCalls }).messages)) return { field: 'messages', message: '本轮从课程固定新任务开始，不接受旧历史或伪造助手。' };
  if (measureContextCodePoints(input.messages, 'wireMessages') > TOOL_LOOP_FIXED_LIMITS.maxContextCodePoints) return { field: 'messages', message: '完整 wire messages 超过公开上下文上限，不截断。' };
  return undefined;
}
/** Decode only the actual finish value; no fallback assistant synthesis. */
export function buildLoopResultText(value: unknown): string | undefined {
  if (typeof value === 'string') return value;
  const response = ModelResponseSchema.safeParse(value);
  return response.success && response.data.completion === 'complete' && response.data.finishReason === 'stop' ? response.data.message.content ?? undefined : undefined;
}
export function buildLoopSavedMessages(value: unknown): Message[] | undefined {
  const parsed = z.array(MessageSchema).safeParse(value); return parsed.success ? parsed.data : undefined;
}
export function buildLoopProjectedGroup(inputMessages: Message[], response: Parameters<typeof ModelResponseSchema.parse>[0], results: Parameters<typeof projectToolResult>[0][]): Message[] {
  const actual = ModelResponseSchema.parse(response);
  return [...structuredClone(inputMessages), structuredClone(actual.message), ...(actual.message.tool_calls ?? []).map(request => ({ role: 'tool' as const, tool_call_id: request.id, content: projectToolResult(results.find(result => result.tool_call_id === request.id)!) }))];
}
export function knowledgeCardsForDisplay(cards: KnowledgeCards['cards'], pages: { requestedUrl: string; finalUrl: string; title: string }[]) {
  return cards.map(card => ({ ...card, title: pages.find(page => normalizeTaskUrl(page.requestedUrl) === normalizeTaskUrl(BUILD_LOOP_URLS[card.topic]) && normalizeTaskUrl(page.finalUrl) === normalizeTaskUrl(card.sourceUrl))?.title ?? '' }));
}
export const buildLoopLevel = LevelManifestSchema.parse({ id: 'build-loop', version: '1.0.0', contractVersion: '1.0.0', title: '搭建循环', prerequisites: ['call-tools'],
  teaching: { objective: '显式回传工具消息，并依据模型请求控制循环', instructions: ref('build-loop-guide'), hints: [ref('build-loop-hint-1'), ref('build-loop-hint-2'), ref('build-loop-hint-3')], firstVisitPrompt: '模型如何看到工具结果，何时继续、何时结束？' },
  starter: { template: buildLoopSkeleton(1), imports: [{ fromLevelId: 'call-tools', select: 'modelBindings', capabilityRefs: [] }, { fromLevelId: 'call-tools', select: 'messageStructure', capabilityRefs: [] }, { fromLevelId: 'call-tools', select: 'capabilities', capabilityRefs: [ref('tools.requests'), ref('tools.execute')] }] },
  authoring: { view: { kind: 'build-loop', version: '1.0.0' }, rules: buildLoopRules(3, 6) },
  challenge: { goal: '本次真实读取两份驿站资料并输出两张正确资料卡', restrictions: ['前两轮只有教学，第三轮一次运行即评测，不额外评分模型调用', '两卡按 topic 区分；平信最重 20 克，信封里不能装液体，码头线每天 3 班，山脚线周日不发车；notes 非空', '模型调用默认 4，可调 2–6；每批最多 2 个工具请求，总处理最多 4', `单模型最多 ${TOOL_LOOP_FIXED_LIMITS.modelTimeoutMs / 1000} 秒没有新内容/${TOOL_LOOP_FIXED_LIMITS.maxOutputTokens} tokens，单工具 ${TOOL_LOOP_FIXED_LIMITS.toolTimeoutMs / 1000} 秒，整体 ${TOOL_LOOP_FIXED_LIMITS.maxDurationMs / 1000} 秒；完整 wire messages ${TOOL_LOOP_FIXED_LIMITS.maxContextCodePoints} code points，超限不裁剪`, '正文 HTTP/Readability 完整回传；模型自述、跨 run 证据、旧教学来源不能替代本次读取'], limits: toolLoopLimits(6) },
  scenario: ref('build-loop-input'), evaluator: ref('build-loop-cards'), evaluation: { trials: 1, requiredSuccesses: 1 }, rewards: [{ id: 'messages.appendToolResults', version: TOOL_LOOP_VERSION }, ref('state.write'), ref('branch'), { id: 'tool.loop', version: TOOL_LOOP_VERSION }], allowedPurposes: ['teaching', 'evaluation'] });
export const buildLoopTeaching: TeachingContent = { ...ref('build-loop-guide'), title: '从回传到自动循环', images: [], markdown: `# 三轮搭建真实循环\n第一轮接 append 的 messages、response、results 数据线，保留原助手工具请求 ID，输出实际回传后的历史；自动历史开关不会补线。第二轮保存第一轮消息组后进入公开的 messages.resume 路径，接 continue.messages，观察发送的完整 messages，获得单页笔记；不会再执行第一轮工具。第三轮从全新两页任务开始，平台将一次性边界迁移为可见状态节点，复用已学模型、工具与回传。选择“模型响应是否包含工具请求”，连接有请求→执行→回传→保存→继续，无请求→结束。\n模型上限默认4，仅允许2–6；工具总处理4，每批2。完整 wire messages ${TOOL_LOOP_FIXED_LIMITS.maxContextCodePoints} Unicode code points，输出${TOOL_LOOP_FIXED_LIMITS.maxOutputTokens}tokens，单模型${TOOL_LOOP_FIXED_LIMITS.modelTimeoutMs / 1000}秒、工具${TOOL_LOOP_FIXED_LIMITS.toolTimeoutMs / 1000}秒、整体${TOOL_LOOP_FIXED_LIMITS.maxDurationMs / 1000}秒。依据 n01 的真实两页测量配置，不静默裁剪。\n第三轮完整 JSON 必须含 mailing 与 timetable 两张卡、非空 notes 和四个准确答案。卡片标题取可信网页标题；失败可手动重试新任务，旧轨迹保留。只有第三轮正式 evaluation 产生通关结果，同次判定不再调用模型。` };
export const buildLoopHints: TeachingContent[] = [
  { ...ref('build-loop-hint-1'), title: '提示 1 · 三条回传线', images: [], markdown: 'append 接当前完整 messages、原 model response 和同批 execute.results；不能改写助手请求或凭普通历史开关代替回传。' },
  { ...ref('build-loop-hint-2'), title: '提示 2 · 观察后续输入', images: [], markdown: '第二轮 continue.messages 接 messages.resume.messages。保存的真实 assistant.tool_calls 后必须跟每个同 ID tool 结果，再追加固定新 user 续问。' },
  { ...ref('build-loop-hint-3'), title: '提示 3 · 真实分支与回边', images: [], markdown: 'requests.requests 接 has-requests.value，谓词 hasToolRequests；true→execute，false→finish，append→save-history→continue。save-history.value 接 append.messages；continue.messages 读 loop.messages 状态。真实 JSON 正文、调用预算和结束信号均可在轨迹核对。' }
];

/** Third-level inheritance selects non-sensitive configuration only and starts at a new task boundary. */
export function importCallToolsToBuildLoop(source: SolutionSpec): SolutionSpec {
  const next = buildLoopSkeleton(1);
  const model = source.bindings.find(binding => binding.kind === 'model');
  const tool = source.bindings.find(binding => binding.kind === 'tool' && binding.tool === 'read_webpage');
  if (!model || !tool) throw new Error('The passed call-tools configuration requires model and read_webpage bindings');
  next.bindings = [{ ...structuredClone(model), bindingId: 'model' }, { ...structuredClone(tool), bindingId: 'webpage' }];
  const call = source.agents[0]!.flow.nodes.find(item => item.kind === 'llm.call');
  const execution = source.agents[0]!.flow.nodes.find(item => item.kind === 'tools.execute');
  if (call) next.agents[0]!.flow.nodes.find(item => item.id === 'call')!.config.tools = structuredClone(call.config.tools ?? []);
  if (execution) next.agents[0]!.flow.nodes.find(item => item.id === 'execute')!.config.bindings = structuredClone(execution.config.bindings ?? []);
  const messages = source.agents[0]!.flow.nodes.find(item => item.kind === 'messages.build');
  next.agents[0]!.flow.nodes.find(item => item.id === 'messages')!.config.autoHistory = messages?.config.autoHistory ?? true;
  return next;
}
/** Explicit reward packaging keeps the real executable subgraph; the receiving level owns its limits/input. */
export function buildLoopRewardTemplate(source: SolutionSpec): SolutionSpec {
  if (!source.agents[0]!.flow.nodes.some(item => item.id === 'initialize')) throw new Error('A third-round loop solution is required');
  return { schemaVersion: '1.0.0', entryAgentId: 'main', bindings: structuredClone(source.bindings), agents: [{ id: 'main', role: 'main', flow: { entryNodeId: 'loop', nodes: [node('loop', 'tool.loop', NonSensitiveObjectSchema.parse({ flow: structuredClone(source.agents[0]!.flow), resultNodeId: 'finish' }), {}, TOOL_LOOP_VERSION), node('finish', 'finish', {}, { value: output('loop', 'result') })], edges: [edge('loop', 'finish', 'done')] } }] };
}
/** Display/progression helper only. Server re-authenticates round1 before accepting round2. */
export function buildLoopTeachingResult(round: 1 | 2, report: RunReport) {
  if (report.status !== 'completed' || report.diagnostics.length || report.calls.some(call => call.status !== 'completed')) return { ok: false as const, message: '本次教学未完整结束，不能保存为后续真实来源。' };
  if (round === 2) {
    const text = buildLoopResultText(report.outputs.result);
    return text?.trim() && report.calls.length === 1 && report.calls[0]?.kind === 'model' && report.calls[0].finishReason === 'stop' ? { ok: true as const, text } : { ok: false as const, message: '续问须为一次完整非空回答。' };
  }
  const history = buildLoopSavedMessages(report.outputs.result);
  const assistant = history?.at(-2), tool = history?.at(-1);
  if (!history || history.length !== 4 || assistant?.role !== 'assistant' || assistant.tool_calls?.length !== 1 || tool?.role !== 'tool' || tool.tool_call_id !== assistant.tool_calls[0]?.id || report.calls.length !== 2 || report.calls.filter(call => call.kind === 'tool').length !== 1) return { ok: false as const, message: '缺少一次完整助手请求及对应工具结果组。' };
  let value: unknown;
  try { value = JSON.parse(tool.content); } catch { return { ok: false as const, message: '工具结果不是完整 JSON。' }; }
  const page = z.strictObject({ sourceUrl: z.url(), title: nonempty, textContent: nonempty }).safeParse(value);
  return page.success ? { ok: true as const, history } : { ok: false as const, message: '网页读取没有返回非空标题和完整正文。' };
}
