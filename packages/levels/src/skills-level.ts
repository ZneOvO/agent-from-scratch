// 第七关“客人的要求五花八门”：Skill 与项目资源。细案见 docs/plans/browser-only/level-07-spec.md。
// 这里是关卡定义：三轮怎么推进、留哪几条线给学习者接、每一轮的示例文字、每轮怎样算做完、上限。
// 页面上的文字在 apps/web/src/levels/session/level-07/，交付检查在 packages/evaluation/src/skills-submission.ts。
import { LevelManifestSchema, LimitSpecSchema, ModelRequestSchema, READ_SKILL_TOOL, SESSION_CURRENT_BUDGET, sessionControlLimits, SKILL_LIST_INTRO, SolutionSpecSchema } from '@agent-learning/contracts';
import { z } from 'zod';
import { CallRecordSchema } from '@agent-learning/contracts';
import type { BuildRules, FlowSpec, JsonSchema, LimitSpec, Message, NodeSpec, SessionArchive, SessionBudgetPolicy, SolutionSpec, TeachingContent, ToolDeclaration } from '@agent-learning/contracts';
import { withoutSpares } from '../../authoring/src';
import { contextFixedInput, contextManagementLevel, contextRules, findMainMessages } from './context-management';
import { PARCELS_FAQ_PROMPT } from './parcels-faq';
import { cardScope, liftedSolution } from './session-control';
import type { OpenedPort } from './session-control';
import { completedRuns, defineSessionLevel } from './session-level';
import type { SessionRoundScope } from './session-level';
import { CONTEXT_CARDS, SESSION_CARDS } from './session-roles';
import { STATION_CABINET } from './station-cabinet';
import { applySystemStep, systemSteps } from './system-chain';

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
const isReadSkill = (item: unknown) => !!item && typeof item === 'object' && (Reflect.get(item, 'function') as { name?: unknown } | undefined)?.name === READ_SKILL_TOOL;
const toolList = (value: unknown): unknown[] => Array.isArray(value) ? value : [];
/** 放工具定义的地方：有“工具定义”组件就是它；老写法的方案把工具写在每次调用模型的配置里。写摘要的那次调用不给工具。 */
function declarationHolders(flow: FlowSpec): NodeSpec[] {
  const define = flow.nodes.filter(item => item.kind === 'tools.define');
  return define.length ? define : flow.nodes.filter(item => item.kind === 'llm.call' && toolList(item.config.tools).length > 0);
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
/** 能给第几轮用的参考方案：第 1 轮接好清单，第 2 轮写好并勾上 read_skill。接好的不动，先用学习者已经拿的。 */
export function skillsReference(source: SolutionSpec, round: number): SolutionSpec {
  const result = applySystemStep(SolutionSpecSchema.parse(structuredClone(source)), 'list');
  return round >= 2 ? withReadSkill(result, readSkillDeclaration(result) ?? READ_SKILL_EXAMPLE) : result;
}
/** 写好定义，同时在执行工具里勾上：页面上是一步。null 是一起去掉。 */
export const withReadSkill = (source: SolutionSpec, value: ToolDeclaration | null): SolutionSpec => withReadSkillEnabled(withReadSkillDeclaration(source, value), value !== null);
/** read_skill 写好了，执行工具也认它。 */
export const readSkillReady = (solution: SolutionSpec): boolean => !!readSkillDeclaration(solution) && readSkillEnabled(solution);
/** 进入这一轮，方案不动：“Skill 清单”由学习者自己从组件箱拿，read_skill 双击“工具定义”写。 */
export const advanceSkillsSolution = (previous: SolutionSpec, _round: number): SolutionSpec => structuredClone(previous);
/** 组件箱：只有“Skill 清单”一种，拿一张就够。导入的时候（第 0 个）还没有。 */
export const skillsShelf = (round: number): Readonly<Record<string, number>> => round >= 1 ? { 'skills.list': 1 } : {};
/** 这一关自己拿的卡。前两关的几张都是带来的。 */
export const isSkillsCard = (_flow: Pick<FlowSpec, 'nodes'>, node: NodeSpec): boolean => node.kind === 'skills.list';
/** 带来的组件上，这一关能改的口：消息组装的“系统提示”。 */
export function skillsOpened(solution: Pick<SolutionSpec, 'agents'>, round: number): OpenedPort[] {
  if (round < 1) return [];
  const messages = findMainMessages(solution.agents[0]!.flow);
  return messages ? [{ nodeId: messages.id, port: 'system' }] : [];
}
/** 清单接上了没有。后两轮不接新的，接好清单就到。没接也能跑（导入那次就是）。 */
export const skillsReached = (solution: Pick<SolutionSpec, 'agents'>): number => systemSteps(solution.agents[0]!.flow).list ? 3 : 1;
export const skillsRoundScope = (solution: SolutionSpec, round: number): SessionRoundScope => cardScope(solution, item => item.kind !== 'skills.list', skillsOpened(solution, round));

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
/** 系统提示里的清单，一行一份：名称和用途。没有清单是空的。 */
export function skillListItems(messages: readonly Message[]): { name: string; description: string }[] {
  const system = messages.find(message => message.role === 'system')?.content ?? '', at = system.lastIndexOf(SKILL_LIST_INTRO);
  if (at < 0) return [];
  // 清单到第一行不是“- ”的地方为止：后面可能还接着“长期记忆”组件的一段。
  const lines = system.slice(at + SKILL_LIST_INTRO.length).split('\n').slice(1), end = lines.findIndex(line => !line.startsWith('- '));
  return (end < 0 ? lines : lines.slice(0, end)).map(line => { const [name = '', ...description] = line.slice(2).split('：'); return { name: name.trim(), description: description.join('：') }; });
}
/** 系统提示里清单的条数。没有清单是 0。 */
export const skillListSize = (messages: readonly Message[]): number => skillListItems(messages).length;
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
  inherits: { levelId: 'context-management', start: passed => liftedSolution(withoutSpares(passed, [...SESSION_CARDS, ...CONTEXT_CARDS])) },
  spares: [...SESSION_CARDS, ...CONTEXT_CARDS, 'skills.list'],
  topics: [{ id: 'parcels', title: '代收包裹' }],
  rounds: [round(1, ['skills.list']), round(2), round(3)],
  delivery: { runs: [{ role: 'faq', title: '问答' }] },
  modelCalls: SKILLS_MODEL_CALLS, limits: skillsLimits, rules: skillsRules,
  reached: skillsReached, reference: skillsReference, advance: advanceSkillsSolution, scope: skillsRoundScope,
  inputs: number => ({ initial: ROUND_INPUT[number] ?? '', supplement: '', followUp: '' }),
  fixedInput: contextFixedInput,
  reward: skillsReward,
});
