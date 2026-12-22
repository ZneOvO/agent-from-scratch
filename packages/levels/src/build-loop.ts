import { z } from 'zod';
import { NonSensitiveObjectSchema, NonSensitiveJsonSchema, LevelManifestSchema, ModelResponseSchema, NEW_MODEL_OUTPUT_TOKENS, TOOL_LOOP_ADJUSTABLE_MODEL_CALLS, TOOL_LOOP_FIXED_LIMITS, TOOL_LOOP_VERSION, toolLoopLimits, measureContextCodePoints } from '@agent-learning/contracts';
import type { BuildRules, FixedInput, InputRef, NodeSpec, RunPurpose, SolutionSpec, TeachingContent } from '@agent-learning/contracts';
import { EMPTY_ENDPOINT, EMPTY_MODEL, ref } from './connect-model';
import { normalizeTaskUrl, TOOL_PARAMETERS, webpageDeclaration } from './call-tools';
import { STATION_CABINET } from './station-cabinet';
import { RENEWAL_LETTER } from './forwarding-chain';
import { LOOP_LETTERS } from './canvas-tasks';

/** 第 1 轮练习是寄厚信的信（任务 1），第 2 轮是续办的信（任务 2）。 */
export type BuildLoopRound = 1 | 2;
/** 第四关练习和第五关两个会话读的资料：《寄信须知》《线路时刻表》。键是主题名。 */
export const BUILD_LOOP_URLS = Object.freeze({ mailing: STATION_CABINET.mailing.url, timetable: STATION_CABINET.timetable.url });
export const BUILD_LOOP_SYSTEM = '你是网页阅读助手。使用 read_webpage 读取任务页面；工具内容只有实际返回后才可作为来源。';
export const BUILD_LOOP_PROMPTS = Object.freeze({ 1: LOOP_LETTERS.mailing.text, 2: LOOP_LETTERS.renewal.text });
const nonempty = z.string().refine(value => Boolean(value.trim()), '必须非空');
const sameUrl = (a: string, b: string) => normalizeTaskUrl(a) === normalizeTaskUrl(b);
/** 第 2 轮的资料卡：一份资料一张，按 sourceUrl 认是哪一份；这份资料的两项答案要在这张卡里，多写的项不看。 */
export const KnowledgeCardsSchema = z.object({ cards: z.array(z.object({ title: z.string(), sourceUrl: z.url(), notes: nonempty, answers: z.record(z.string(), z.unknown()) })).length(RENEWAL_LETTER.chain.length) }).superRefine((value, context) => {
  for (const material of RENEWAL_LETTER.chain) {
    const cards = value.cards.map((card, index) => ({ card, index })).filter(item => sameUrl(item.card.sourceUrl, material.url));
    if (cards.length !== 1) { context.addIssue({ code: 'custom', path: ['cards'], message: `《${material.name}》要正好一张卡，sourceUrl 填它的网址` }); continue; }
    for (const fact of material.facts) if (cards[0]!.card.answers[fact.field] !== fact.answer) context.addIssue({ code: 'custom', path: ['cards', cards[0]!.index, 'answers', fact.field], message: `应该是 ${JSON.stringify(fact.answer)}` });
  }
});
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
const modelConfig = (): NodeSpec['config'] => NonSensitiveObjectSchema.parse({ bindingId: 'model', maxOutputTokens: NEW_MODEL_OUTPUT_TOKENS, tools: [webpageDeclaration()], requiredCapabilities: ['streaming', 'toolCalls'] });
/**
 * 旧版本组件搭的循环，两轮同一副骨架：起点已经接好，回传和绕回去的线留给学习者。
 * 第五关以后的几个包和测试还从它往下搭，组件版本照旧。
 */
export function buildLoopSkeleton(): SolutionSpec {
  return { schemaVersion: '1.0.0', entryAgentId: 'main', bindings: [{ bindingId: 'model', kind: 'model', endpoint: EMPTY_ENDPOINT, model: EMPTY_MODEL, options: {} }, { bindingId: 'webpage', kind: 'tool', tool: 'read_webpage', version: '1.0.0', schema: structuredClone(TOOL_PARAMETERS) }], agents: [{ id: 'main', role: 'main', flow: { entryNodeId: 'messages', nodes: [
    node('messages', 'messages.build', { mode: 'provided', autoHistory: true }, { messages: input(['messages']) }),
    node('call', 'llm.call', modelConfig(), { messages: state('loop.messages') }),
    node('requests', 'tools.requests', {}, { response: state('loop.response') }, TOOL_LOOP_VERSION),
    node('execute', 'tools.execute', { bindings: [{ name: 'read_webpage', bindingId: 'webpage', parameters: NonSensitiveJsonSchema.parse(TOOL_PARAMETERS) }] }, { response: state('loop.response'), requests: output('requests', 'requests') }, TOOL_LOOP_VERSION),
    node('append', 'messages.appendToolResults', {}, { messages: state('loop.messages'), response: state('loop.response'), results: output('execute', 'results') }, TOOL_LOOP_VERSION),
    node('finish', 'finish', {}, { value: state('loop.response') }),
    node('initialize', 'state.write', { key: 'loop.messages', operation: 'set' }, { value: output('messages', 'messages') }),
    node('response.first', 'state.write', { key: 'loop.response', operation: 'set' }, { value: output('call', 'response') }),
    node('continue', 'llm.call', modelConfig()),
    node('response.next', 'state.write', { key: 'loop.response', operation: 'set' }, { value: output('continue', 'response') }),
    node('has-requests', 'branch', { predicate: { kind: 'countCompare', input: 'value', operator: 'eq', value: 0 } }),
    node('save-history', 'state.write', { key: 'loop.messages', operation: 'set' })
  ], edges: [edge('messages', 'initialize'), edge('initialize', 'call'), edge('call', 'response.first'), edge('response.first', 'requests'), edge('execute', 'append'), edge('continue', 'response.next'), edge('response.next', 'requests')] } }] };
}
const capabilities = ['messages.build', 'llm.call', 'state.write', 'branch', 'finish'].map(ref).concat(['tools.requests', 'tools.execute', 'messages.appendToolResults', 'tool.loop'].map(id => ({ id, version: TOOL_LOOP_VERSION })));
export function buildLoopRules(maxModelCalls = 4): BuildRules {
  const skeleton = buildLoopSkeleton();
  const editableSlots: BuildRules['editableSlots'] = [
    ...['endpoint', 'model', 'options'].map(key => ({ slotId: `model-${key}`, path: ['bindings', '0', key], label: '模型配置', control: 'binding' as const })),
    { slotId: 'tool-schema-description', path: ['bindings', '1', 'schema', 'properties', 'url', 'description'], label: 'url 说明', control: 'textarea' },
    ...skeleton.agents[0]!.flow.nodes.filter(item => item.kind === 'llm.call').flatMap(item => [ { slotId: `${item.id}-tool-description`, nodeId: item.id, path: ['config', 'tools', '0', 'function', 'description'], label: '工具用途', control: 'textarea' as const }, { slotId: `${item.id}-url-description`, nodeId: item.id, path: ['config', 'tools', '0', 'function', 'parameters', 'properties', 'url', 'description'], label: 'url 说明', control: 'textarea' as const } ]),
    { slotId: 'executor-description', nodeId: 'execute', path: ['config', 'bindings', '0', 'parameters', 'properties', 'url', 'description'], label: '执行参数说明', control: 'textarea' },
    { slotId: 'auto-history', nodeId: 'messages', path: ['config', 'autoHistory'], label: '普通问答自动历史', control: 'toggle' },
    ...['continue', 'has-requests', 'save-history'].map(id => ({ slotId: `${id}-data`, nodeId: id, path: ['inputs'], label: '循环数据线', control: 'flow' as const })),
    { slotId: 'loop-control', path: ['agents', '0', 'flow', 'edges'], label: '循环控制线', control: 'flow' },
    { slotId: 'loop-predicate', nodeId: 'has-requests', path: ['config', 'predicate'], label: '是否包含工具请求', control: 'json' }
  ];
  return { availableCapabilities: capabilities, editableSlots, limits: toolLoopLimits(maxModelCalls), adjustableModelCalls: TOOL_LOOP_ADJUSTABLE_MODEL_CALLS, allowedBindingKinds: ['model', 'tool'], allowedTools: [ref('read_webpage')], maxAgents: 1 };
}
export function buildLoopInput(round: BuildLoopRound, options: { maxModelCalls?: number; revisionId?: string; generation?: number } = {}): FixedInput {
  const maxModelCalls = options.maxModelCalls ?? 4; toolLoopLimits(maxModelCalls);
  return { inputVersion: '1.0.0', task: { round, maxModelCalls }, messages: [{ role: 'system', content: BUILD_LOOP_SYSTEM }, { role: 'user', content: BUILD_LOOP_PROMPTS[round] }], conversationRevisionId: options.revisionId ?? null, conversationGeneration: options.generation ?? null };
}
export function buildLoopInputProblem(input: FixedInput, purpose?: RunPurpose): { field: string; message: string } | undefined {
  const { round, maxModelCalls } = input.task;
  if (round !== 1 && round !== 2) return { field: 'task.round', message: '只允许第 1–2 轮。' };
  try { toolLoopLimits(Number(maxModelCalls)); } catch { return { field: 'task.maxModelCalls', message: '模型调用上限只能是 2–6 的整数。' }; }
  if (typeof maxModelCalls !== 'number' || Object.keys(input.task).some(key => !['round', 'maxModelCalls'].includes(key))) return { field: 'task', message: '只允许轮次和模型调用上限。其他 limits 不接受注入。' };
  if (purpose && purpose !== (round === 2 ? 'evaluation' : 'teaching')) return { field: 'purpose', message: '第一轮只能教学；第二轮同次正式评测。' };
  if (JSON.stringify(input.messages) !== JSON.stringify(buildLoopInput(round, { maxModelCalls }).messages)) return { field: 'messages', message: '本轮从课程固定新任务开始，不接受旧历史或伪造助手。' };
  if (measureContextCodePoints(input.messages, 'wireMessages') > TOOL_LOOP_FIXED_LIMITS.maxContextCodePoints) return { field: 'messages', message: '完整 wire messages 超过公开上下文上限，不截断。' };
  return undefined;
}
/** Decode only the actual finish value; no fallback assistant synthesis. */
export function buildLoopResultText(value: unknown): string | undefined {
  if (typeof value === 'string') return value;
  const response = ModelResponseSchema.safeParse(value);
  return response.success && response.data.completion === 'complete' && response.data.finishReason === 'stop' ? response.data.message.content ?? undefined : undefined;
}
export function knowledgeCardsForDisplay(cards: KnowledgeCards['cards'], pages: { requestedUrl: string; finalUrl: string; title: string }[]) {
  return cards.map(card => ({ ...card, title: pages.find(page => sameUrl(page.requestedUrl, card.sourceUrl) || sameUrl(page.finalUrl, card.sourceUrl))?.title ?? '' }));
}
export const buildLoopLevel = LevelManifestSchema.parse({ id: 'build-loop', version: '1.0.0', contractVersion: '1.0.0', title: '搭建循环', prerequisites: ['call-tools'],
  teaching: { objective: '显式回传工具消息，并依据模型请求控制循环', instructions: ref('build-loop-guide'), hints: [ref('build-loop-hint-1'), ref('build-loop-hint-2'), ref('build-loop-hint-3')], firstVisitPrompt: '模型如何看到工具结果，何时继续、何时结束？' },
  starter: { template: buildLoopSkeleton(), imports: [{ fromLevelId: 'call-tools', select: 'modelBindings', capabilityRefs: [] }, { fromLevelId: 'call-tools', select: 'messageStructure', capabilityRefs: [] }, { fromLevelId: 'call-tools', select: 'capabilities', capabilityRefs: [ref('tools.requests'), ref('tools.execute')] }] },
  authoring: { view: { kind: 'build-loop', version: '1.0.0' }, rules: buildLoopRules(6) },
  challenge: { goal: '信里只给一份资料的网址，顺着资料里写的网址读到第二份，输出两张正确资料卡', restrictions: ['第一轮只有教学，第二轮一次运行即评测，不额外评分模型调用', '两卡按 sourceUrl 区分；转寄单要在搬家前 2 天交，不能托人代交，续办一次 2 元，过了期不能续办；notes 非空', '模型调用默认 4，可调 2–6；一次运行工具总处理最多 4', `单模型最多 ${TOOL_LOOP_FIXED_LIMITS.modelTimeoutMs / 1000} 秒没有新内容/${TOOL_LOOP_FIXED_LIMITS.maxOutputTokens} tokens，单工具 ${TOOL_LOOP_FIXED_LIMITS.toolTimeoutMs / 1000} 秒，整体 ${TOOL_LOOP_FIXED_LIMITS.maxDurationMs / 1000} 秒；完整 wire messages ${TOOL_LOOP_FIXED_LIMITS.maxContextCodePoints} code points，超限不裁剪`, '正文 HTTP/Readability 完整回传；模型自述、跨 run 证据、旧教学来源不能替代本次读取'], limits: toolLoopLimits(6) },
  scenario: ref('build-loop-input'), evaluator: ref('build-loop-cards'), evaluation: { trials: 1, requiredSuccesses: 1 }, rewards: [{ id: 'messages.appendToolResults', version: TOOL_LOOP_VERSION }, ref('state.write'), ref('branch'), { id: 'tool.loop', version: TOOL_LOOP_VERSION }], allowedPurposes: ['teaching', 'evaluation'] });
export const buildLoopTeaching: TeachingContent = { ...ref('build-loop-guide'), title: '从回传到自动循环', images: [], markdown: `# 两轮搭建真实循环\n两轮用同一副骨架：起点已经接好，工具结果由 append 接在原来的消息后面，保留原助手工具请求 ID。选择“模型响应是否包含工具请求”，连接有请求→执行→回传→保存→继续，无请求→结束。第一轮是寄厚信的信：她取一次《寄信须知》，绕回去再写回信。第二轮是续办的信：信里只给一份资料的网址，第二份的网址写在第一份里。\n模型上限默认4，仅允许2–6；一次运行工具总处理4。完整 wire messages ${TOOL_LOOP_FIXED_LIMITS.maxContextCodePoints} Unicode code points，输出${TOOL_LOOP_FIXED_LIMITS.maxOutputTokens}tokens，单模型${TOOL_LOOP_FIXED_LIMITS.modelTimeoutMs / 1000}秒、工具${TOOL_LOOP_FIXED_LIMITS.toolTimeoutMs / 1000}秒、整体${TOOL_LOOP_FIXED_LIMITS.maxDurationMs / 1000}秒。依据 n01 的真实两页测量配置，不静默裁剪。\n第二轮完整 JSON 必须一份资料一张卡，有非空 notes 和四个准确答案。卡片标题取可信网页标题；失败可手动重试新任务，旧轨迹保留。只有第二轮正式 evaluation 产生通关结果，同次判定不再调用模型。` };
export const buildLoopHints: TeachingContent[] = [
  { ...ref('build-loop-hint-1'), title: '提示 1 · 存下回传', images: [], markdown: 'save-history.value 接 append.messages：里面有原来的消息、她的请求和同批工具结果。不能改写助手请求，也不能凭普通历史开关代替回传。' },
  { ...ref('build-loop-hint-2'), title: '提示 2 · 观察后续输入', images: [], markdown: 'continue.messages 读 loop.messages 状态。真实 assistant.tool_calls 后面必须跟着每个同 ID 的 tool 结果，她才看得到资料。' },
  { ...ref('build-loop-hint-3'), title: '提示 3 · 真实分支与回边', images: [], markdown: 'requests.requests 接 has-requests.value，谓词 hasToolRequests；true→execute，false→finish，append→save-history→continue。真实 JSON 正文、调用预算和结束信号均可在轨迹核对。' }
];

/** Third-level inheritance selects non-sensitive configuration only and starts at a new task boundary. */
export function importCallToolsToBuildLoop(source: SolutionSpec): SolutionSpec {
  const next = buildLoopSkeleton();
  const model = source.bindings.find(binding => binding.kind === 'model');
  const tool = source.bindings.find(binding => binding.kind === 'tool' && binding.tool === 'read_webpage');
  if (!model || !tool) throw new Error('The passed call-tools configuration requires model and read_webpage bindings');
  next.bindings = [{ ...structuredClone(model), bindingId: 'model' }, { ...structuredClone(tool), bindingId: 'webpage' }];
  const call = source.agents[0]!.flow.nodes.find(item => item.kind === 'llm.call');
  const execution = source.agents[0]!.flow.nodes.find(item => item.kind === 'tools.execute');
  if (call) for (const item of next.agents[0]!.flow.nodes) if (item.kind === 'llm.call') item.config.tools = structuredClone(call.config.tools ?? []);
  if (execution) next.agents[0]!.flow.nodes.find(item => item.id === 'execute')!.config.bindings = structuredClone(execution.config.bindings ?? []);
  const messages = source.agents[0]!.flow.nodes.find(item => item.kind === 'messages.build');
  next.agents[0]!.flow.nodes.find(item => item.id === 'messages')!.config.autoHistory = messages?.config.autoHistory ?? true;
  return next;
}
/** Explicit reward packaging keeps the real executable subgraph; the receiving level owns its limits/input. */
export function buildLoopRewardTemplate(source: SolutionSpec): SolutionSpec {
  if (!source.agents[0]!.flow.nodes.some(item => item.id === 'initialize')) throw new Error('A build-loop solution is required');
  return { schemaVersion: '1.0.0', entryAgentId: 'main', bindings: structuredClone(source.bindings), agents: [{ id: 'main', role: 'main', flow: { entryNodeId: 'loop', nodes: [node('loop', 'tool.loop', NonSensitiveObjectSchema.parse({ flow: structuredClone(source.agents[0]!.flow), resultNodeId: 'finish' }), {}, TOOL_LOOP_VERSION), node('finish', 'finish', {}, { value: output('loop', 'result') })], edges: [edge('loop', 'finish', 'done')] } }] };
}
