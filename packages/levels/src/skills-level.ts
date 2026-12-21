// 第七关“客人的要求五花八门”：Skill 与项目资源。细案见 docs/plans/browser-only/level-07-spec.md。
// 这里是关卡定义：三轮怎么推进、留哪几条线给学习者接、每一轮的示例文字、每轮怎样算做完、上限。
// 页面上的文字在 apps/web/src/levels/session/level-07/，交付检查在 packages/evaluation/src/skills-submission.ts。
import { LevelManifestSchema, LimitSpecSchema, ModelRequestSchema, READ_SKILL_TOOL, SESSION_CURRENT_BUDGET, sessionControlLimits, SKILL_LIST_INTRO, SolutionSpecSchema } from '@agent-learning/contracts';
import { z } from 'zod';
import { CallRecordSchema } from '@agent-learning/contracts';
import type { BuildRules, FlowSpec, InputRef, JsonSchema, LimitSpec, Message, NodeSpec, SessionArchive, SessionBudgetPolicy, SolutionSpec, TeachingContent, ToolDeclaration } from '@agent-learning/contracts';
import { createCapabilityRegistry } from '../../capabilities/src';
import { contextFixedInput, contextManagementLevel, contextRules, findMainMessages, GROUP } from './context-management';
import { PARCELS_FAQ_PROMPT } from './parcels-faq';
import { liftedSolution } from './session-control';
import { completedRuns, defineSessionLevel } from './session-level';
import type { SessionRoundScope } from './session-level';
import { STATION_CABINET } from './station-cabinet';

const { parcels } = STATION_CABINET;
/** 三轮的示例文字。第 1、2 条可以改；第 3 条是交付用的原文，不能改。 */
export const SKILLS_INPUTS = Object.freeze({
  list: '糖糖想要一张贴在柜台上的告示，讲代收包裹的事。你现在有哪些 Skill？这件事该用哪一份？只回答这两个问题，先不要动手写。',
  notice: `奶茶店的糖糖常替街坊代领包裹，想要一张贴在柜台上的告示。资料是《${parcels.name}》 ${parcels.url} 。讲清三件事：免费保管几天；过了以后怎么收钱；能不能托人代领。`,
  faq: PARCELS_FAQ_PROMPT,
});
const ROUND_INPUT: Record<number, string> = { 1: SKILLS_INPUTS.list, 2: SKILLS_INPUTS.notice, 3: SKILLS_INPUTS.faq };

// ---- read_skill 工具 ----
/** 第 2 轮“填入示例”填的工具定义。和 packages/integrations 的 READ_SKILL_DECLARATION 一样，测试守着两边一致。 */
export const READ_SKILL_EXAMPLE: ToolDeclaration = Object.freeze<ToolDeclaration>({ type: 'function', function: { name: READ_SKILL_TOOL, description: '按名称读取一份 Skill 的正文。名称见系统提示里的清单。', parameters: { type: 'object', properties: { name: { type: 'string', description: '清单里的 Skill 名称。' } }, required: ['name'], additionalProperties: false } } });
export const READ_SKILL_VERSION = '1.0.0';
/** 方案里 read_skill 的连接名。 */
export const SKILL_BINDING_ID = 'skill';

const ref = (id: string, version = '1.0.0') => ({ id, version });
const out = (nodeId: string, port: string): InputRef => ({ kind: 'output', nodeId, port });
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const isReadSkill = (item: unknown) => !!item && typeof item === 'object' && (Reflect.get(item, 'function') as { name?: unknown } | undefined)?.name === READ_SKILL_TOOL;
const toolList = (value: unknown): unknown[] => Array.isArray(value) ? value : [];
/** 放工具定义的地方：有“工具定义”组件就是它；老写法的方案把工具写在每次调用模型的配置里。写摘要的那次调用不给工具。 */
function declarationHolders(flow: FlowSpec): NodeSpec[] {
  const define = flow.nodes.filter(item => item.kind === 'tools.define');
  return define.length ? define : flow.nodes.filter(item => item.kind === 'llm.call' && !GROUP.includes(item.id) && toolList(item.config.tools).length > 0);
}
const executors = (flow: FlowSpec) => flow.nodes.filter(item => item.kind === 'tools.execute');
/** 方案里写好的 read_skill 定义。没有就是 undefined。 */
export function readSkillDeclaration(solution: SolutionSpec): ToolDeclaration | undefined {
  for (const holder of declarationHolders(solution.agents[0]!.flow)) { const found = toolList(holder.config.tools).find(isReadSkill); if (found) return structuredClone(found) as ToolDeclaration; }
  return undefined;
}
/** 写入或删掉 read_skill 的定义。勾着的话，执行工具那边的参数一起换掉。 */
export function withReadSkillDeclaration(source: SolutionSpec, declaration: ToolDeclaration | null): SolutionSpec {
  const next = structuredClone(source), flow = next.agents[0]!.flow;
  for (const holder of declarationHolders(flow)) holder.config.tools = [...toolList(holder.config.tools).filter(item => !isReadSkill(item)), ...declaration ? [structuredClone(declaration)] : []] as NodeSpec['config'][string];
  return readSkillEnabled(source) && declaration ? withReadSkillEnabled(next, true) : declaration ? next : withReadSkillEnabled(next, false);
}
/** “执行工具”里有没有勾上 read_skill。 */
export function readSkillEnabled(solution: SolutionSpec): boolean {
  const run = executors(solution.agents[0]!.flow);
  return run.length > 0 && solution.bindings.some(item => item.kind === 'tool' && item.tool === READ_SKILL_TOOL) && run.every(item => toolList(item.config.bindings).some(binding => (binding as { name?: unknown }).name === READ_SKILL_TOOL));
}
/** 勾上或去掉 read_skill。参数照方案里写的定义；还没写定义就用示例的。 */
export function withReadSkillEnabled(source: SolutionSpec, on: boolean): SolutionSpec {
  const next = structuredClone(source), flow = next.agents[0]!.flow, parameters = (readSkillDeclaration(source) ?? READ_SKILL_EXAMPLE).function.parameters as JsonSchema;
  next.bindings = next.bindings.filter(item => !(item.kind === 'tool' && item.tool === READ_SKILL_TOOL));
  for (const item of executors(flow)) item.config.bindings = toolList(item.config.bindings).filter(binding => (binding as { name?: unknown }).name !== READ_SKILL_TOOL) as NodeSpec['config'][string];
  if (!on) return next;
  next.bindings.push({ bindingId: SKILL_BINDING_ID, kind: 'tool', tool: READ_SKILL_TOOL, version: READ_SKILL_VERSION, schema: structuredClone(parameters) });
  for (const item of executors(flow)) item.config.bindings = [...toolList(item.config.bindings), { name: READ_SKILL_TOOL, bindingId: SKILL_BINDING_ID, parameters: structuredClone(parameters) }] as NodeSpec['config'][string];
  return next;
}

// ---- 接线 ----
export const SKILL_LIST_NODE = 'skill-list';
const LIST_WIRE = out(SKILL_LIST_NODE, 'system');
/** 主流程的系统提示：第六关通过的方案里，接在消息组装 system 上的那个。老写法的方案没有。 */
const systemPrompt = (flow: FlowSpec) => flow.nodes.find(item => item.kind === 'system.prompt' && !GROUP.includes(item.id));
function mainMessages(flow: FlowSpec): NodeSpec { const found = findMainMessages(flow); if (!found) throw new Error('方案里没有消息组装。'); return found; }
/** 放上“Skill 清单”：只给数据，不上执行线，数据线留给学习者接。 */
function placeList(flow: FlowSpec): NodeSpec {
  const existing = flow.nodes.find(item => item.id === SKILL_LIST_NODE); if (existing) return existing;
  const list: NodeSpec = { id: SKILL_LIST_NODE, kind: 'skills.list', version: '1.0.0', inputs: {}, config: {} };
  flow.nodes.push(list);
  return list;
}
export function skillsReference(source: SolutionSpec, round: number): SolutionSpec {
  let result = SolutionSpecSchema.parse(structuredClone(source));
  const flow = result.agents[0]!.flow, messages = mainMessages(flow), list = placeList(flow), prompt = systemPrompt(flow);
  // 系统提示 → Skill 清单 → 消息组装。
  const system = prompt ? out(prompt.id, 'text') : !same(messages.inputs.system, LIST_WIRE) ? messages.inputs.system : undefined;
  if (system) list.inputs.system = structuredClone(system);
  messages.inputs.system = structuredClone(LIST_WIRE);
  if (round >= 2) result = withReadSkillEnabled(withReadSkillDeclaration(result, readSkillDeclaration(result) ?? READ_SKILL_EXAMPLE), true);
  return result;
}
/** 进入这一轮：第 1 轮放上“Skill 清单”，线留给学习者接。第 2、3 轮没有新组件，方案不动：read_skill 在设置里加。 */
export function advanceSkillsSolution(previous: SolutionSpec, round: number): SolutionSpec {
  const next = SolutionSpecSchema.parse(structuredClone(previous));
  if (round === 1) placeList(next.agents[0]!.flow);
  return next;
}
const registry = createCapabilityRegistry();
export function skillsRoundScope(solution: SolutionSpec, _round: number): SessionRoundScope {
  const flow = solution.agents[0]!.flow, { nodes } = flow, messages = findMainMessages(flow), list = nodes.find(item => item.id === SKILL_LIST_NODE), prompt = systemPrompt(flow);
  const wires = [...list ? [{ nodeId: list.id, kind: 'input' as const, port: 'system' }] : [], ...messages ? [{ nodeId: messages.id, kind: 'input' as const, port: 'system' }] : []];
  const outputs = nodes.flatMap(item => registry.getDefinition(item.kind, item.version)!.outputs.map(output => ({ nodeId: item.id, kind: 'output' as const, port: output.name })));
  const filled = (port: { nodeId: string }) => port.nodeId === SKILL_LIST_NODE ? !prompt || same(list!.inputs.system, out(prompt.id, 'text')) : same(messages!.inputs.system, LIST_WIRE);
  const tools = nodes.filter(item => item.kind === 'tools.define' || item.kind === 'tools.execute').map(item => item.id);
  const focus = [prompt?.id, SKILL_LIST_NODE, messages?.id, ...tools].filter((id): id is string => !!id && nodes.some(item => item.id === id));
  return {
    visibleNodeIds: nodes.map(item => item.id),
    // 主流程是前两关搭好的，这一关只动系统提示到消息组装这一段，和工具。
    focusNodeIds: focus,
    editablePorts: list ? [...wires, ...outputs] : [],
    pendingPorts: list ? wires.filter(port => !filled(port)) : [],
    references: [],
  };
}

// ---- 上限和规则 ----
// 这一关自己写明，不跟着第六关走：第六关为了循环着读资料，窗口和次数都另外定了。
/** 教学窗口。第八关沿用这一个。 */
export const SKILLS_WINDOW_TOKENS = 14_000;
export const SKILLS_MODEL_CALLS = Object.freeze({ minimum: 2, maximum: 8, default: 6 });
export const skillsLimits = (maxModelCalls: number, budgetPolicy: SessionBudgetPolicy = SESSION_CURRENT_BUDGET): LimitSpec => LimitSpecSchema.parse({ ...sessionControlLimits(maxModelCalls, budgetPolicy), contextWindowTokens: SKILLS_WINDOW_TOKENS });
/** 在第六关的组件上，加“Skill 清单”和 read_skill；上限是这一关自己的。三轮都一样：后两轮没有新组件，认不出轮次。 */
export function skillsRules(_round: number, maxModelCalls: number, solution?: SolutionSpec, budgetPolicy: SessionBudgetPolicy = SESSION_CURRENT_BUDGET): BuildRules {
  const base = contextRules(5, maxModelCalls, solution, budgetPolicy);
  return { ...base, availableCapabilities: [...base.availableCapabilities, ref('skills.list')], allowedTools: [...base.allowedTools ?? [], ref(READ_SKILL_TOOL, READ_SKILL_VERSION)], limits: skillsLimits(maxModelCalls, budgetPolicy), adjustableModelCalls: { field: 'maxModelCalls', ...SKILLS_MODEL_CALLS } };
}

// ---- 每一轮怎样算做完 ----
/** 页面上的存档里，一条调用记录的内容。配置快照单独存着，这里不带，所以只认记录、请求和响应三样。 */
const ArchivedCallContentSchema = z.looseObject({ record: CallRecordSchema, request: z.unknown(), response: z.unknown().nullable() });
/** 一次运行里某一类调用的内容，按发生的先后。 */
/** 只读证据。会话存档和交付快照里的作品都能传。who：只要哪些人的调用（第十关分得出她和帮手），不写就是全部。 */
export function runCalls(archive: { evidence: readonly { envelope: { payload: { kind: string; runId: string } }; content: unknown }[] }, runId: string, kind: 'model' | 'tool', who?: (agentId: string) => boolean): { agentId: string; request: unknown; response: unknown }[] {
  return archive.evidence.flatMap(item => {
    if (item.envelope.payload.kind !== 'call' || item.envelope.payload.runId !== runId) return [];
    const call = ArchivedCallContentSchema.safeParse(item.content);
    return call.success && call.data.record.kind === kind && (!who || who(call.data.record.agentId)) ? [{ agentId: call.data.record.agentId, request: call.data.request, response: call.data.response }] : [];
  });
}
/** 一次运行里发给模型的每一次请求。写摘要的调用也算在里面，它不带清单，不影响判断。 */
export function modelRequests(archive: SessionArchive, runId: string): Message[][] {
  return runCalls(archive, runId, 'model').flatMap(({ request }) => {
    const parsed = ModelRequestSchema.safeParse(request && typeof request === 'object' ? Reflect.get(request, 'request') : undefined);
    return parsed.success ? [parsed.data.messages] : [];
  });
}
/** 系统提示里清单的条数。没有清单是 0。 */
export function skillListSize(messages: readonly Message[]): number {
  const system = messages.find(message => message.role === 'system')?.content ?? '', at = system.lastIndexOf(SKILL_LIST_INTRO);
  if (at < 0) return 0;
  // 清单到第一行不是“- ”的地方为止：后面可能还接着“记忆”组件的一段。
  const lines = system.slice(at + SKILL_LIST_INTRO.length).split('\n').slice(1), end = lines.findIndex(line => !line.startsWith('- '));
  return end < 0 ? lines.length : end;
}
/** read_skill 读回来的正文：回传给模型时只有 skill 和 body 两项。是的话返回名称。 */
export function skillBodyIn(message: Message): string | null {
  if (message.role !== 'tool') return null;
  try {
    const value: unknown = JSON.parse(message.content);
    if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).length !== 2) return null;
    const skill: unknown = Reflect.get(value, 'skill');
    return typeof skill === 'string' && skill && typeof Reflect.get(value, 'body') === 'string' ? skill : null;
  } catch { return null; }
}
/** 一次运行里，哪几份 Skill 的正文进了发给模型的请求，按第一次出现的先后排。 */
export function skillsInContext(archive: SessionArchive, runId: string): { name: string; fromRequest: number }[] {
  const found = new Map<string, number>();
  modelRequests(archive, runId).forEach((messages, index) => { for (const message of messages) { const name = skillBodyIn(message); if (name && !found.has(name)) found.set(name, index + 1); } });
  return [...found].map(([name, fromRequest]) => ({ name, fromRequest }));
}
/** 这个会话里只有这一次运行留下了对话：换任务开的新对话。 */
export const onlyRun = (archive: SessionArchive, runId: string) => archive.history.groups.every(group => group.runId === runId);
const usedInput = (archive: SessionArchive, runId: string, text: string) => archive.inputs.some(input => input.consumedByRunId === runId && input.text.trim() === text);
const practised: Record<number, (archive: SessionArchive) => boolean> = {
  1: archive => completedRuns(archive).some(({ report }) => modelRequests(archive, report.runId).some(messages => skillListSize(messages) >= 2)),
  2: archive => completedRuns(archive).some(({ report }) => skillsInContext(archive, report.runId).length > 0),
  3: archive => completedRuns(archive).some(({ report }) => usedInput(archive, report.runId, PARCELS_FAQ_PROMPT) && onlyRun(archive, report.runId)),
};

// ---- 登记用的清单 ----
export const skillsTeaching: TeachingContent[] = [{ ...ref('skills-resources-guide'), title: 'Skill 与项目资源', images: [], markdown: '三轮依次做：只看清单、读取正文、换任务。页面上的文字在前端，这里只作登记。' }];
export const skillsHints: TeachingContent[] = [{ ...ref('skills-resources-hint-1'), title: '定位', images: [], markdown: '先看“Skill”页的可用列表，再看“上下文”里清单和正文是不是真的发给了模型。' }];
export const skillsLevel = LevelManifestSchema.parse({
  ...structuredClone(contextManagementLevel), id: 'skills-resources', title: 'Skill 与项目资源', prerequisites: ['context-management'],
  teaching: { objective: '知道 Skill 是什么：开始时只给模型一份清单，用到哪份再读它的正文', instructions: ref('skills-resources-guide'), hints: [ref('skills-resources-hint-1')], firstVisitPrompt: '要模型照不同的规矩做事，规矩全写进系统提示，还是用到再给？' },
  starter: { template: contextManagementLevel.starter.template, imports: [] },
  authoring: { view: { kind: 'session', version: '1.0.0' }, rules: skillsRules(3, SKILLS_MODEL_CALLS.maximum) },
  challenge: { goal: '同一套配置，开一个新对话，按给定的原文给周老师出三道问答，格式照 Skill 正文', restrictions: [`教学窗口 ${SKILLS_WINDOW_TOKENS} token`, '最后一次任务要用给定的原文，在一个新对话里运行', '可用列表最多 4 份 Skill', '只检查交出来的问答，不检查读了哪一份 Skill'], limits: skillsLimits(SKILLS_MODEL_CALLS.maximum) },
  scenario: ref('parcels-input'), evaluator: ref('parcels-faq'), rewards: [ref('skills.resources')],
});
/** 通关以后拿来看的“Skill”组件，可以展开。下一关继承的是通过的方案本身，不是它。 */
export const skillsReward = (source: SolutionSpec): SolutionSpec => {
  const { flow } = source.agents[0]!;
  const reward: NodeSpec = { id: 'skills-resources', kind: 'skills.resources', version: '1.0.0', inputs: {}, config: JSON.parse(JSON.stringify({ flow, resultNodeId: flow.nodes.find(item => item.kind === 'finish')!.id })) as NodeSpec['config'] };
  return { ...structuredClone(source), agents: [{ id: source.entryAgentId, role: 'main', flow: { entryNodeId: reward.id, nodes: [reward], edges: [] } }] };
};

const round = (number: number, opens: string[] = []) => ({ round: number, opens, inputs: ['initial'] as const, runs: true, practised: practised[number]! });
export const skillsDefinition = defineSessionLevel({
  level: skillsLevel,
  inherits: { levelId: 'context-management', start: passed => liftedSolution(passed) },
  topics: [{ id: 'parcels', title: '代收包裹' }],
  rounds: [round(1, ['skills.list']), round(2), round(3)],
  delivery: { runs: [{ role: 'faq', title: '问答' }] },
  modelCalls: SKILLS_MODEL_CALLS, limits: skillsLimits, rules: skillsRules,
  reference: skillsReference, advance: advanceSkillsSolution, scope: skillsRoundScope,
  inputs: number => ({ initial: ROUND_INPUT[number] ?? '', supplement: '', followUp: '' }),
  fixedInput: contextFixedInput,
  reward: skillsReward,
});
