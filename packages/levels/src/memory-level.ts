// 第八关“她又忘了站长的规矩”：长期记忆。细案见 docs/plans/browser-only/level-08-spec.md。
// 这里是关卡定义：四轮怎么推进、留哪几条线给学习者接、每一步的示例文字、每轮怎样算做完、上限。
// 页面上的文字在 apps/web/src/levels/session/level-08/，交付检查在 packages/evaluation/src/memory-submission.ts，回信的要求在 memory-letter.ts。
import { LevelManifestSchema, MEMORY_TOOL_NAMES, MEMORY_TOOLS, memoryNotesIn, SESSION_CURRENT_BUDGET, SolutionSpecSchema, ToolResultSchema } from '@agent-learning/contracts';
import type { BuildRules, FlowSpec, InputRef, JsonSchema, LimitSpec, MemoryTool, NodeSpec, SessionArchive, SessionBudgetPolicy, SolutionSpec, TeachingContent, ToolDeclaration } from '@agent-learning/contracts';
import { LimitSpecSchema } from '@agent-learning/contracts';
import { createCapabilityRegistry } from '../../capabilities/src';
import { contextFixedInput, findMainMessages, GROUP, TEACHING_WINDOW_TOKENS } from './context-management';
import { completedRuns, defineSessionLevel } from './session-level';
import type { SessionRoundScope } from './session-level';
import { modelRequests, onlyRun, runCalls, SKILL_LIST_NODE, skillsLevel, skillsLimits, SKILLS_MODEL_CALLS, skillsRules } from './skills-level';
import { STATION_CABINET } from './station-cabinet';

const { lostAndFound } = STATION_CABINET;
/** 四段示例文字。前三段可以改；第 4 段是交付用的原文，不能改。 */
export const MEMORY_INPUTS = Object.freeze({
  habits: '跟你说说我回信的习惯，以后都照这个来：开头写“您好”；一封回信不超过 80 个字；最后一行写“出处：”加资料名；信里别写收不收钱、收多少钱，让客人到登记台问。今天先不回信，记下来就行。',
  glove: `王大爷来信：“我在驿站捡到一只手套，该交到哪里？要放多久？”资料是《${lostAndFound.name}》 ${lostAndFound.url} 。这封信你来回。`,
  change: '改两条：回信开头改成先写客人的称呼，再写“您好”，比如“李阿姨您好”。钱的那条不用了，收不收钱可以直接写在信里。',
  umbrella: `李阿姨来信：“我前天在驿站落下一把蓝伞，现在还领得到吗？领的时候要交钱吗？”资料是《${lostAndFound.name}》 ${lostAndFound.url} 。这封信你来回。`,
});
/** 交付用的原文。 */
export const MEMORY_PROMPT = MEMORY_INPUTS.umbrella;

// ---- 三个记忆工具 ----
const text = (description: string) => ({ type: 'string' as const, description });
const QUOTE = text('照抄站长这次消息里的原话，证明是站长亲口说的。');
const declaration = (name: MemoryTool, description: string, properties: Record<string, { type: 'string'; description: string }>): ToolDeclaration =>
  Object.freeze<ToolDeclaration>({ type: 'function', function: { name, description, parameters: { type: 'object', properties, required: Object.keys(properties), additionalProperties: false } } });
/** 设置里“填入示例”填的工具定义。和 packages/integrations 的 MEMORY_TOOL_DECLARATIONS 一样，测试守着两边一致。 */
export const MEMORY_TOOL_EXAMPLES: Readonly<Record<MemoryTool, ToolDeclaration>> = Object.freeze({
  remember: declaration(MEMORY_TOOLS.remember, '把站长亲口交代的一条工作习惯记下来。quote 照抄站长的原话。一次回复最多记两条，多的下次回复再记。', { content: text('要记的习惯，一句话说清。'), quote: QUOTE }),
  revise: declaration(MEMORY_TOOLS.revise, '站长改了主意时，改一条记录。旧的那一版留着，不再发给模型。', { id: text('要改的那一条的编号，例如 m3。'), content: text('改成什么。'), quote: QUOTE }),
  forget: declaration(MEMORY_TOOLS.forget, '站长说某条不要了时，划掉一条记录。划掉的不再发给模型。', { id: text('要划掉的那一条的编号，例如 m3。'), quote: QUOTE }),
});
export const MEMORY_TOOL_VERSION = '1.0.0';
/** 方案里每个记忆工具的连接名。 */
export const memoryBindingId = (tool: MemoryTool) => `memory-${tool}`;
/** 第几轮起能在设置里加哪几个工具。 */
export const MEMORY_TOOL_ROUNDS: Readonly<Record<MemoryTool, number>> = Object.freeze({ remember: 2, revise: 4, forget: 4 });
export const memoryToolsOfRound = (round: number): MemoryTool[] => MEMORY_TOOL_NAMES.filter(tool => round >= MEMORY_TOOL_ROUNDS[tool]);

const ref = (id: string, version = '1.0.0') => ({ id, version });
const out = (nodeId: string, port: string): InputRef => ({ kind: 'output', nodeId, port });
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const toolList = (value: unknown): unknown[] => Array.isArray(value) ? value : [];
const named = (tool: string) => (item: unknown) => !!item && typeof item === 'object' && (Reflect.get(item, 'function') as { name?: unknown } | undefined)?.name === tool;
/** 放工具定义的地方：有“工具定义”组件就是它；老写法的方案把工具写在每次调用模型的配置里。写摘要的那次调用不给工具。 */
function declarationHolders(flow: FlowSpec): NodeSpec[] {
  const define = flow.nodes.filter(item => item.kind === 'tools.define');
  return define.length ? define : flow.nodes.filter(item => item.kind === 'llm.call' && !GROUP.includes(item.id) && toolList(item.config.tools).length > 0);
}
const executors = (flow: FlowSpec) => flow.nodes.filter(item => item.kind === 'tools.execute');
/** 方案里写好的这个工具的定义。没有就是 undefined。 */
export function memoryToolDeclaration(solution: SolutionSpec, tool: MemoryTool): ToolDeclaration | undefined {
  for (const holder of declarationHolders(solution.agents[0]!.flow)) { const found = toolList(holder.config.tools).find(named(tool)); if (found) return structuredClone(found) as ToolDeclaration; }
  return undefined;
}
/** “执行工具”里有没有勾上这个工具。 */
export function memoryToolEnabled(solution: SolutionSpec, tool: MemoryTool): boolean {
  const run = executors(solution.agents[0]!.flow);
  return run.length > 0 && solution.bindings.some(item => item.kind === 'tool' && item.tool === tool) && run.every(item => toolList(item.config.bindings).some(binding => (binding as { name?: unknown }).name === tool));
}
/** 勾上或去掉这个工具。参数照方案里写的定义；还没写定义就用示例的。 */
export function withMemoryToolEnabled(source: SolutionSpec, tool: MemoryTool, on: boolean): SolutionSpec {
  const next = structuredClone(source), flow = next.agents[0]!.flow, parameters = (memoryToolDeclaration(source, tool) ?? MEMORY_TOOL_EXAMPLES[tool]).function.parameters as JsonSchema, bindingId = memoryBindingId(tool);
  next.bindings = next.bindings.filter(item => !(item.kind === 'tool' && item.tool === tool));
  for (const item of executors(flow)) item.config.bindings = toolList(item.config.bindings).filter(binding => (binding as { name?: unknown }).name !== tool) as NodeSpec['config'][string];
  if (!on) return next;
  next.bindings.push({ bindingId, kind: 'tool', tool, version: MEMORY_TOOL_VERSION, schema: structuredClone(parameters) });
  for (const item of executors(flow)) item.config.bindings = [...toolList(item.config.bindings), { name: tool, bindingId, parameters: structuredClone(parameters) }] as NodeSpec['config'][string];
  return next;
}
/** 写入或删掉这个工具的定义。勾着的话，执行工具那边的参数一起换掉。 */
export function withMemoryToolDeclaration(source: SolutionSpec, tool: MemoryTool, value: ToolDeclaration | null): SolutionSpec {
  const next = structuredClone(source), flow = next.agents[0]!.flow;
  for (const holder of declarationHolders(flow)) holder.config.tools = [...toolList(holder.config.tools).filter(item => !named(tool)(item)), ...value ? [structuredClone(value)] : []] as NodeSpec['config'][string];
  return memoryToolEnabled(source, tool) && value ? withMemoryToolEnabled(next, tool, true) : value ? next : withMemoryToolEnabled(next, tool, false);
}
/** 写好定义并勾上。参考方案和演示用。 */
const withMemoryTool = (source: SolutionSpec, tool: MemoryTool) => withMemoryToolEnabled(withMemoryToolDeclaration(source, tool, memoryToolDeclaration(source, tool) ?? MEMORY_TOOL_EXAMPLES[tool]), tool, true);

// ---- 接线 ----
export const MEMORY_NODE = 'memory';
const MEMORY_WIRE = out(MEMORY_NODE, 'system');
const systemPrompt = (flow: FlowSpec) => flow.nodes.find(item => item.kind === 'system.prompt' && !GROUP.includes(item.id));
function mainMessages(flow: FlowSpec): NodeSpec { const found = findMainMessages(flow); if (!found) throw new Error('方案里没有消息组装。'); return found; }
/** “记忆”前面接的：有“Skill 清单”接它；老写法没有清单，接系统提示。 */
function memorySource(flow: FlowSpec): InputRef | undefined {
  if (flow.nodes.some(item => item.id === SKILL_LIST_NODE)) return out(SKILL_LIST_NODE, 'system');
  const prompt = systemPrompt(flow); return prompt ? out(prompt.id, 'text') : undefined;
}
/** 放上“记忆”：执行线插在消息组装前面，数据线不接。 */
function placeMemory(flow: FlowSpec): NodeSpec {
  const existing = flow.nodes.find(item => item.id === MEMORY_NODE); if (existing) return existing;
  const messages = mainMessages(flow), memory: NodeSpec = { id: MEMORY_NODE, kind: 'memory.notes', version: '1.0.0', inputs: {}, config: {} };
  flow.nodes.push(memory);
  for (const edge of flow.edges) if (edge.to === messages.id) edge.to = MEMORY_NODE;
  if (flow.entryNodeId === messages.id) flow.entryNodeId = MEMORY_NODE;
  flow.edges.push({ from: MEMORY_NODE, to: messages.id, exit: 'next' });
  return memory;
}
export function memoryReference(source: SolutionSpec, round: number): SolutionSpec {
  let result = SolutionSpecSchema.parse(structuredClone(source));
  if (round >= 3) {
    const flow = result.agents[0]!.flow, messages = mainMessages(flow), memory = placeMemory(flow), from = memorySource(flow) ?? (!same(messages.inputs.system, MEMORY_WIRE) ? messages.inputs.system : undefined);
    // Skill 清单 → 记忆 → 消息组装。
    if (from) memory.inputs.system = structuredClone(from);
    messages.inputs.system = structuredClone(MEMORY_WIRE);
  }
  for (const tool of memoryToolsOfRound(round)) result = withMemoryTool(result, tool);
  return result;
}
/** 进入这一轮：第 3 轮放上“记忆”，线留给学习者接。第 2、4 轮没有新组件，方案不动：工具在设置里加。 */
export function advanceMemorySolution(previous: SolutionSpec, round: number): SolutionSpec {
  const next = SolutionSpecSchema.parse(structuredClone(previous));
  if (round === 3) placeMemory(next.agents[0]!.flow);
  return next;
}
const registry = createCapabilityRegistry();
export function memoryRoundScope(solution: SolutionSpec, _round: number): SessionRoundScope {
  const flow = solution.agents[0]!.flow, { nodes } = flow, messages = findMainMessages(flow), memory = nodes.find(item => item.id === MEMORY_NODE), from = memorySource(flow);
  const wires = memory ? [{ nodeId: memory.id, kind: 'input' as const, port: 'system' }, ...messages ? [{ nodeId: messages.id, kind: 'input' as const, port: 'system' }] : []] : [];
  const outputs = nodes.flatMap(item => registry.getDefinition(item.kind, item.version)!.outputs.map(output => ({ nodeId: item.id, kind: 'output' as const, port: output.name })));
  const filled = (port: { nodeId: string }) => port.nodeId === MEMORY_NODE ? !from || same(memory!.inputs.system, from) : same(messages!.inputs.system, MEMORY_WIRE);
  const tools = nodes.filter(item => item.kind === 'tools.define' || item.kind === 'tools.execute').map(item => item.id);
  const focus = [systemPrompt(flow)?.id, SKILL_LIST_NODE, MEMORY_NODE, messages?.id, ...tools].filter((id): id is string => !!id && nodes.some(item => item.id === id));
  return {
    visibleNodeIds: nodes.map(item => item.id),
    // 主流程是前几关搭好的，这一关只动 Skill 清单到消息组装这一段，和工具。
    focusNodeIds: focus,
    editablePorts: memory ? [...wires, ...outputs] : [],
    pendingPorts: wires.filter(port => !filled(port)),
    references: [],
  };
}

// ---- 上限和规则 ----
export const MEMORY_MODEL_CALLS = SKILLS_MODEL_CALLS;
/** 工具每次运行最多 6 次：第 2 轮要记 4 条。每次回复最多 2 个请求，是“执行工具”组件的上限，这一关不改组件。 */
export const MEMORY_TOOL_CALLS = 6;
export const memoryLimits = (maxModelCalls: number, budgetPolicy: SessionBudgetPolicy = SESSION_CURRENT_BUDGET): LimitSpec => LimitSpecSchema.parse({ ...skillsLimits(maxModelCalls, budgetPolicy), maxToolCalls: MEMORY_TOOL_CALLS });
/** 在第七关的规则上，加“记忆”和三个工具。四轮都一样：认不出轮次。 */
export function memoryRules(_round: number, maxModelCalls: number, solution?: SolutionSpec, budgetPolicy: SessionBudgetPolicy = SESSION_CURRENT_BUDGET): BuildRules {
  const base = skillsRules(4, maxModelCalls, solution, budgetPolicy);
  return { ...base, availableCapabilities: [...base.availableCapabilities, ref('memory.notes')], allowedTools: [...base.allowedTools ?? [], ...MEMORY_TOOL_NAMES.map(tool => ref(tool, MEMORY_TOOL_VERSION))], limits: memoryLimits(maxModelCalls, budgetPolicy) };
}

// ---- 每一轮怎样算做完 ----
/** 一次运行里三个记忆工具的每一次结果，按先后排。added 只在 remember 新记了一条时为真。 */
export function memoryCalls(archive: SessionArchive, runId: string): { tool: MemoryTool; ok: boolean; outcome: string | null; code: string | null }[] {
  return runCalls(archive, runId, 'tool').flatMap(call => {
    const invocation: unknown = call.request && typeof call.request === 'object' ? Reflect.get(call.request, 'request') : undefined;
    const name = invocation && typeof invocation === 'object' ? (Reflect.get(invocation, 'request') as { function?: { name?: unknown } } | undefined)?.function?.name : undefined;
    if (typeof name !== 'string' || !(MEMORY_TOOL_NAMES as readonly string[]).includes(name)) return [];
    const result = ToolResultSchema.safeParse(call.response);
    if (!result.success) return [];
    const outcome: unknown = result.data.status === 'success' && result.data.value && typeof result.data.value === 'object' ? Reflect.get(result.data.value, 'outcome') : undefined;
    return [{ tool: name as MemoryTool, ok: result.data.status === 'success', outcome: typeof outcome === 'string' ? outcome : null, code: result.data.status === 'error' ? result.data.error.code : null }];
  });
}
/** 这次运行的第一次请求带了哪几条记录。 */
export const notesOfRun = (archive: SessionArchive, runId: string) => memoryNotesIn(modelRequests(archive, runId)[0] ?? []);
const usedInput = (archive: SessionArchive, runId: string, value: string) => archive.inputs.some(input => input.consumedByRunId === runId && input.text.trim() === value);
const hasCompleted = (archive: SessionArchive) => completedRuns(archive).length > 0;
const practised: Record<number, (archive: SessionArchive, archives: readonly SessionArchive[]) => boolean> = {
  // 两个不同的对话各有一次正常完成的运行。
  1: (archive, archives) => hasCompleted(archive) && archives.some(other => other.session.agentSessionId !== archive.session.agentSessionId && hasCompleted(other)),
  2: archive => completedRuns(archive).some(({ report }) => memoryCalls(archive, report.runId).filter(call => call.tool === 'remember' && call.outcome === 'added').length >= 2),
  3: archive => completedRuns(archive).some(({ report }) => notesOfRun(archive, report.runId).length > 0),
  4: archive => completedRuns(archive).some(({ report }) => usedInput(archive, report.runId, MEMORY_PROMPT) && onlyRun(archive, report.runId)),
};
/** 一轮里有两步的：第 1 轮先说习惯、再在新对话里回信；第 4 轮先改习惯、再在新对话里回信。 */
export function nextMemoryInput(round: number, _archive: SessionArchive, archives: readonly SessionArchive[]): string {
  const done = (value: string) => archives.some(item => completedRuns(item).some(({ report }) => usedInput(item, report.runId, value)));
  if (round === 1) return done(MEMORY_INPUTS.habits) ? MEMORY_INPUTS.glove : MEMORY_INPUTS.habits;
  if (round === 2) return MEMORY_INPUTS.habits;
  if (round === 3) return MEMORY_INPUTS.glove;
  // 第 4 轮也可以在记忆页自己改，那样就直接回信。回信要换新对话，页面的下一步会说。
  return done(MEMORY_INPUTS.change) ? MEMORY_PROMPT : MEMORY_INPUTS.change;
}

// ---- 登记用的清单 ----
export const memoryTeaching: TeachingContent[] = [{ ...ref('long-term-memory-guide'), title: '长期记忆', images: [], markdown: '四轮依次做：信息缺口、写入记忆、带进上下文、更正和交付。页面上的文字在前端，这里只作登记。' }];
export const memoryHints: TeachingContent[] = [{ ...ref('long-term-memory-hint-1'), title: '定位', images: [], markdown: '先看“记忆”页本子上记了什么，再看“上下文”里站长的习惯是不是真的发给了模型。' }];
export const memoryLevel = LevelManifestSchema.parse({
  ...structuredClone(skillsLevel), id: 'long-term-memory', title: '长期记忆', prerequisites: ['skills-resources'],
  teaching: { objective: '知道长期记忆是什么：记下站长亲口交代的习惯，带着来源；新对话开始时带上；改了主意就改、就划', instructions: ref('long-term-memory-guide'), hints: [ref('long-term-memory-hint-1')], firstVisitPrompt: '开一个新对话，员工还记得昨天站长交代的规矩吗？' },
  starter: { template: skillsLevel.starter.template, imports: [] },
  authoring: { view: { kind: 'session', version: '1.0.0' }, rules: memoryRules(4, MEMORY_MODEL_CALLS.maximum) },
  challenge: { goal: '在一个新对话里，用给定的原文给李阿姨回信，照站长现在的习惯写', restrictions: [`教学窗口 ${TEACHING_WINDOW_TOKENS} token，沿用第六关`, '最后一次任务要用给定的原文，在一个新对话里运行', `有效的记忆最多 20 条；工具每次运行最多 ${MEMORY_TOOL_CALLS} 次，每次回复最多 2 个请求`, '只检查交出来的回信和记忆，不检查调没调记忆工具'], limits: memoryLimits(MEMORY_MODEL_CALLS.maximum) },
  scenario: ref('lost-and-found-input'), evaluator: ref('memory-letter'), rewards: [ref('memory.longTerm')],
});
/** 通关以后拿来看的“长期记忆”组件，可以展开。下一关继承的是通过的方案本身，不是它。 */
export const memoryReward = (source: SolutionSpec): SolutionSpec => {
  const { flow } = source.agents[0]!;
  const reward: NodeSpec = { id: 'long-term-memory', kind: 'memory.longTerm', version: '1.0.0', inputs: {}, config: JSON.parse(JSON.stringify({ flow, resultNodeId: flow.nodes.find(item => item.kind === 'finish')!.id })) as NodeSpec['config'] };
  return { ...structuredClone(source), agents: [{ id: source.entryAgentId, role: 'main', flow: { entryNodeId: reward.id, nodes: [reward], edges: [] } }] };
};

const round = (number: number, opens: string[] = []) => ({ round: number, opens, inputs: ['initial'] as const, runs: true, practised: practised[number]! });
export const memoryDefinition = defineSessionLevel({
  level: memoryLevel,
  inherits: { levelId: 'skills-resources', start: passed => structuredClone(passed) },
  topics: [{ id: 'lost-and-found', title: '失物招领' }],
  rounds: [round(1), round(2), round(3, ['memory.notes']), round(4)],
  delivery: { runs: [{ role: 'reply', title: '回信' }] },
  modelCalls: MEMORY_MODEL_CALLS, limits: memoryLimits, rules: memoryRules,
  reference: memoryReference, advance: advanceMemorySolution, scope: memoryRoundScope,
  inputs: number => ({ initial: ({ 1: MEMORY_INPUTS.habits, 2: MEMORY_INPUTS.habits, 3: MEMORY_INPUTS.glove, 4: MEMORY_INPUTS.change } as Record<number, string>)[number] ?? '', supplement: '', followUp: '' }),
  nextInput: nextMemoryInput,
  fixedInput: contextFixedInput,
  reward: memoryReward,
});
