// 第十关：从方案里找“帮手名册”、读写帮手卡、把 Tool Use 换成 2.2.0、勾上“派活”工具，
// 再把运行里站长在帮手的确认卡上点的“以后都允许”写回那张帮手卡。帮手页、会话页、参考答案和交付体检都用这里。
// 帮手怎么干活在运行引擎里，门禁怎么叠在 contracts 的 stackedPermission。细案见 docs/plans/browser-only/level-10-spec.md 第七节。
import { DEFAULT_PERMISSION_SETTINGS, DELEGATE_DECLARATION, DELEGATE_TOOL, DELEGATE_TOOL_VERSION, EMPTY_ROSTER, PERMISSION_LIMITS, ROSTER_COMPONENT, ROSTER_PORT, RosterSchema, rosterKeyProblems, SolutionSpecSchema, TOOL_USE_DELEGATE_VERSION, TOOL_USE_PERMISSION_VERSION } from '@agent-learning/contracts';
import type { FlowSpec, HelperCard, HelperRuleAddition, InputRef, JsonObject, JsonSchema, NodeSpec, PermissionRule, PermissionSettings, Roster, SolutionSpec } from '@agent-learning/contracts';
import { findMainMessages } from './context-management';
import { MEMORY_NODE } from './memory-level';

interface Flowing { agents: readonly { flow: { nodes: readonly NodeSpec[] } }[] }
export const ROSTER_NODE = 'roster';
/** 方案里“派活”工具的连接名。 */
export const DELEGATE_BINDING = 'delegate';
const out = (nodeId: string, port: string): InputRef => ({ kind: 'output', nodeId, port });
const toolList = (value: unknown): unknown[] => Array.isArray(value) ? value : [];
const named = (tool: string) => (item: unknown) => !!item && typeof item === 'object' && (Reflect.get(item, 'function') as { name?: unknown } | undefined)?.name === tool;
const bindingName = (item: unknown) => item && typeof item === 'object' ? (item as { name?: unknown }).name : undefined;
const nodesOf = (solution: Flowing) => solution.agents[0]?.flow.nodes ?? [];
const isRoster = (node: NodeSpec) => node.kind === ROSTER_COMPONENT.kind && node.version === ROSTER_COMPONENT.version;
const isToolUse = (node: NodeSpec) => node.kind === 'tools.execute' && node.version === TOOL_USE_DELEGATE_VERSION;
const executors = (flow: { nodes: readonly NodeSpec[] }) => flow.nodes.filter(item => item.kind === 'tools.execute');

/** 方案里的名册现在是什么样。wired：Tool Use 2.2.0 的“帮手”接到了这个名册上。 */
export interface RosterPlacement {
  /** 名册组件的 id。方案里没有就是 null。 */
  nodeId: string | null;
  /** Tool Use 2.2.0 的“帮手”接到了名册上。没接时她派活，回“没有接帮手名册”。 */
  wired: boolean;
  /** 名册的设置。没有组件、或者设置写坏了，就是空名册、同时 1 个。 */
  roster: Roster;
  /** 设置写坏了（手改了方案）。 */
  invalid: boolean;
  /** 她执行工具里勾上的工具（不算“派活”）：帮手卡的钥匙只能从这里挑。 */
  tools: string[];
}

export function rosterPlacement(solution: Flowing): RosterPlacement {
  const nodes = nodesOf(solution), rosters = nodes.filter(isRoster), toolUses = nodes.filter(item => item.kind === 'tools.execute');
  const linked = nodes.filter(isToolUse).map(node => node.inputs[ROSTER_PORT]).find(ref => ref?.kind === 'output' && ref.port === ROSTER_PORT && rosters.some(node => node.id === ref.nodeId));
  const node = (linked?.kind === 'output' ? rosters.find(item => item.id === linked.nodeId) : undefined) ?? rosters[0];
  const names = toolUses.length ? toolList(toolUses[0]!.config.bindings).map(bindingName).filter((name): name is string => typeof name === 'string' && name !== DELEGATE_TOOL && toolUses.every(item => toolList(item.config.bindings).some(binding => bindingName(binding) === name))) : [];
  if (!node) return { nodeId: null, wired: false, roster: structuredClone(EMPTY_ROSTER) as Roster, invalid: false, tools: names };
  const parsed = RosterSchema.safeParse(node.config);
  return { nodeId: node.id, wired: Boolean(linked), roster: parsed.success ? parsed.data : structuredClone(EMPTY_ROSTER) as Roster, invalid: !parsed.success, tools: names };
}

/** 存帮手卡之前查一遍：卡本身的规矩（名字、字数、不能给的钥匙）照 RosterSchema，钥匙超出她手里的指出是哪样。 */
export function rosterProblems(solution: Flowing, roster: Roster): string[] {
  const parsed = RosterSchema.safeParse(roster);
  if (!parsed.success) return [...new Set(parsed.error.issues.map(issue => issue.message))];
  return rosterKeyProblems(parsed.data, rosterPlacement(solution).tools).map(item => item.message);
}

/** 换掉名册的设置。方案里没有名册就原样返回。设置不合规矩会抛错：页面先用 rosterProblems 查过再存。 */
export function withRosterSettings<T extends Flowing>(solution: T, roster: Roster): T {
  const { nodeId } = rosterPlacement(solution);
  if (!nodeId) return solution;
  const next = structuredClone(solution) as T, fixed = RosterSchema.parse(roster);
  const node = (next.agents[0]!.flow.nodes as NodeSpec[]).find(item => item.id === nodeId)!;
  node.config = structuredClone(fixed) as unknown as JsonObject;
  return next;
}

/**
 * 运行中站长在帮手的确认卡上点了“以后都允许”：把那条规则写进那张帮手卡，下次运行也照这条办。
 * 写进帮手卡，不写进她的权限设置（细案第七节）。已经有一模一样的就不再加；满 20 条就不加；名册里已经没有这个帮手就不加。
 */
export function withAddedHelperRules<T extends Flowing>(solution: T, added: readonly HelperRuleAddition[]): T {
  const placement = rosterPlacement(solution);
  if (!placement.nodeId || placement.invalid || !added.length) return solution;
  const roster = structuredClone(placement.roster);
  for (const { helper, rule } of added) {
    const card = roster.helpers.find(item => item.name === helper);
    if (!card || card.permissions.rules.length >= PERMISSION_LIMITS.maxRules) continue;
    if (!card.permissions.rules.some(item => sameRule(item, rule))) card.permissions.rules.push(structuredClone(rule));
  }
  return withRosterSettings(solution, roster);
}
const sameRule = (a: PermissionRule, b: PermissionRule) => a.effect === b.effect && a.path === b.path && a.kinds.length === b.kinds.length && a.kinds.every(kind => b.kinds.includes(kind));

/** 帮手卡的门禁比她松的地方：卡上标一行灰字“这里以她的门禁为准”。只看档位，规则太多种，不一条条比。 */
const MODE_ORDER: Readonly<Record<PermissionSettings['mode'], number>> = Object.freeze({ readOnly: 0, askBeforeEdit: 1, autoEdit: 2, bypass: 3 });
export const looserThanHer = (her: PermissionSettings | null, card: PermissionSettings) => her !== null && MODE_ORDER[card.mode] > MODE_ORDER[her.mode];

// ---- 方案里的组件 ----

/** 把 Tool Use 换成 2.2.0：多一个可以不接的输入“帮手”，别的一个字不改。 */
export function withDelegateToolUse(source: SolutionSpec): SolutionSpec {
  const next = SolutionSpecSchema.parse(structuredClone(source));
  for (const item of executors(next.agents[0]!.flow)) if (item.version === TOOL_USE_PERMISSION_VERSION) item.version = TOOL_USE_DELEGATE_VERSION;
  return next;
}
/** 放工具定义的地方：有“工具定义”组件就是它；老写法的方案把工具写在调用模型的配置里。 */
function declarationHolders(flow: FlowSpec): NodeSpec[] {
  const define = flow.nodes.filter(item => item.kind === 'tools.define');
  return define.length ? define : flow.nodes.filter(item => item.kind === 'llm.call' && toolList(item.config.tools).length > 0);
}
/** “执行工具”里有没有勾上“派活”。 */
export function delegateToolEnabled(solution: SolutionSpec): boolean {
  const run = executors(solution.agents[0]!.flow);
  return run.length > 0 && solution.bindings.some(item => item.kind === 'tool' && item.tool === DELEGATE_TOOL) && run.every(item => toolList(item.config.bindings).some(binding => bindingName(binding) === DELEGATE_TOOL));
}
/** 写好“派活”的定义并勾上，或者一起去掉。定义照方案里写的；还没写就用示例的。 */
export function withDelegateTool(source: SolutionSpec, on: boolean): SolutionSpec {
  const next = structuredClone(source), flow = next.agents[0]!.flow;
  const written = declarationHolders(source.agents[0]!.flow).flatMap(holder => toolList(holder.config.tools)).find(named(DELEGATE_TOOL));
  const declaration = structuredClone(written ?? DELEGATE_DECLARATION), parameters = (declaration as typeof DELEGATE_DECLARATION).function.parameters as JsonSchema;
  next.bindings = next.bindings.filter(item => !(item.kind === 'tool' && item.tool === DELEGATE_TOOL));
  for (const item of executors(flow)) item.config.bindings = toolList(item.config.bindings).filter(binding => bindingName(binding) !== DELEGATE_TOOL) as NodeSpec['config'][string];
  for (const holder of declarationHolders(flow)) holder.config.tools = toolList(holder.config.tools).filter(item => !named(DELEGATE_TOOL)(item)) as NodeSpec['config'][string];
  if (!on) return next;
  for (const holder of declarationHolders(flow)) holder.config.tools = [...toolList(holder.config.tools), structuredClone(declaration)] as NodeSpec['config'][string];
  next.bindings.push({ bindingId: DELEGATE_BINDING, kind: 'tool', tool: DELEGATE_TOOL, version: DELEGATE_TOOL_VERSION, schema: structuredClone(parameters) });
  for (const item of executors(flow)) item.config.bindings = [...toolList(item.config.bindings), { name: DELEGATE_TOOL, bindingId: DELEGATE_BINDING, parameters: structuredClone(parameters) }] as NodeSpec['config'][string];
  return next;
}

/** 放上“帮手名册”：空名册、同时 1 个，执行线和数据线都不接，留给学习者接（细案第九节任务 1 第 2 步）。 */
export function placeRoster(flow: FlowSpec): NodeSpec {
  const existing = flow.nodes.find(item => item.id === ROSTER_NODE); if (existing) return existing;
  if (!findMainMessages(flow)) throw new Error('方案里没有消息组装。');
  const roster: NodeSpec = { id: ROSTER_NODE, kind: ROSTER_COMPONENT.kind, version: ROSTER_COMPONENT.version, inputs: {}, config: structuredClone(EMPTY_ROSTER) as unknown as JsonObject };
  flow.nodes.push(roster);
  return roster;
}
/** 名册在消息组装前面的执行线上：前一段 ─继续→ 名册 ─继续→ 消息组装。 */
export function rosterOnLine(flow: FlowSpec): boolean {
  const messages = findMainMessages(flow);
  return !!messages && flow.edges.some(edge => edge.from === ROSTER_NODE && edge.exit === 'next' && edge.to === messages.id) && flow.edges.some(edge => edge.to === ROSTER_NODE);
}
/** 接好：执行线插在消息组装前面（记忆那一段后面）；记忆.system → 名册.system → 消息组装.system；名册.帮手 → 每个 Tool Use.帮手。 */
export function wireRoster(flow: FlowSpec): void {
  const roster = placeRoster(flow), messages = findMainMessages(flow)!;
  if (!rosterOnLine(flow)) {
    for (const edge of flow.edges) if (edge.to === messages.id && edge.from !== ROSTER_NODE) edge.to = ROSTER_NODE;
    if (flow.entryNodeId === messages.id) flow.entryNodeId = ROSTER_NODE;
    flow.edges = flow.edges.filter(edge => !(edge.from === ROSTER_NODE && edge.exit === 'next'));
    flow.edges.push({ from: ROSTER_NODE, to: messages.id, exit: 'next' });
  }
  const from = flow.nodes.some(item => item.id === MEMORY_NODE) ? out(MEMORY_NODE, 'system') : messages.inputs.system;
  if (from && !(from.kind === 'output' && from.nodeId === ROSTER_NODE)) roster.inputs.system = structuredClone(from);
  messages.inputs.system = out(ROSTER_NODE, 'system');
  for (const item of executors(flow)) item.inputs = { ...item.inputs, [ROSTER_PORT]: out(ROSTER_NODE, ROSTER_PORT) };
}

// ---- 示例帮手卡（细案第七节） ----
const SAMPLE_BADGE = '你是驿站的帮手，在电话那头接活。只做派活单上的这一件事：先读单子上写的资料，再照要求交回结果。交回的话不超过 600 字，每件事写清楚出现了几次。读不到就照实说读不到，别编。';
const fixerBadge = (path: string) => `你是驿站的帮手，只管 ${path}。先跑测试、读文件，找到原因再改，改完再跑测试。别的文件不归你。测试里不归你的那几条没过，交回时说一声就行。`;
const readOnly = (rules: PermissionRule[] = []): PermissionSettings => ({ ...structuredClone(DEFAULT_PERMISSION_SETTINGS) as PermissionSettings, mode: 'readOnly', rules });
const PROJECT_KEYS = ['list_files', 'read_file', 'run_tests', 'edit_file'];
/** 帮手页“填入示例”给的三张卡：任务 1 给第一张，任务 4 给后两张。 */
export const HELPER_EXAMPLES: Readonly<Record<'reader' | 'fees' | 'report', HelperCard>> = Object.freeze({
  reader: { name: '读书的', when: '读一本资料，照要求挑出要点交回。', badge: SAMPLE_BADGE, keys: ['read_webpage'], permissions: readOnly(), maxModelCalls: 6 },
  fees: { name: '修保管费的', when: '修 src/fees.py 里的错。', badge: fixerBadge('src/fees.py'), keys: [...PROJECT_KEYS], permissions: readOnly([{ kinds: ['edit'], path: 'src/fees.py', effect: 'allow' }]), maxModelCalls: 6 },
  report: { name: '修周报的', when: '修 src/report.py 里的错。', badge: fixerBadge('src/report.py'), keys: [...PROJECT_KEYS], permissions: readOnly([{ kinds: ['edit'], path: 'src/report.py', effect: 'ask' }]), maxModelCalls: 6 },
});
