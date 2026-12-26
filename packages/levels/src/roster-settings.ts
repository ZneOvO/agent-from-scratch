// 第十关：读写帮手卡（存在 Tool Use 2.2.0 的设置里）、把 Tool Use 换成 2.2.0、加上“派发子代理”工具，
// 再把运行里站长在帮手的确认卡上点的“以后都允许”写回那张帮手卡。帮手页、会话页、参考答案和交付体检都用这里。
// 帮手怎么干活在运行引擎里，权限怎么叠在 contracts 的 stackedPermission。细案见 docs/plans/browser-only/level-10-spec.md 第七节。
import { DEFAULT_PERMISSION_SETTINGS, DELEGATE_DECLARATION, DELEGATE_TOOL, DELEGATE_TOOL_VERSION, EMPTY_ROSTER, PERMISSION_LIMITS, RosterSchema, rosterKeyProblems, SolutionSpecSchema, TOOL_USE_DELEGATE_VERSION, TOOL_USE_PERMISSION_VERSION } from '@agent-learning/contracts';
import type { FlowSpec, HelperCard, HelperRuleAddition, JsonSchema, NodeSpec, PermissionRule, PermissionSettings, Roster, SolutionSpec } from '@agent-learning/contracts';

interface Flowing { agents: readonly { flow: { nodes: readonly NodeSpec[] } }[] }
/** 方案里“派发子代理”工具的连接名。 */
export const DELEGATE_BINDING = 'delegate';
const toolList = (value: unknown): unknown[] => Array.isArray(value) ? value : [];
const named = (tool: string) => (item: unknown) => !!item && typeof item === 'object' && (Reflect.get(item, 'function') as { name?: unknown } | undefined)?.name === tool;
const bindingName = (item: unknown) => item && typeof item === 'object' ? (item as { name?: unknown }).name : undefined;
const nodesOf = (solution: Flowing) => solution.agents[0]?.flow.nodes ?? [];
const isToolUse = (node: NodeSpec) => node.kind === 'tools.execute' && node.version === TOOL_USE_DELEGATE_VERSION;
const executors = (flow: { nodes: readonly NodeSpec[] }) => flow.nodes.filter(item => item.kind === 'tools.execute');

/** 方案里现在有哪些帮手、同时几个。 */
export interface RosterPlacement {
  /** 存着帮手卡的 Tool Use 2.2.0。方案里没有就是 null（第九关及以前）。 */
  nodeId: string | null;
  /** 帮手卡和“同时几个”。没有 Tool Use 2.2.0、或者设置写坏了，就是没有帮手、同时 1 个。 */
  roster: Roster;
  /** 设置写坏了（手改了方案）。 */
  invalid: boolean;
  /** 她自己能用的工具（不算“派发子代理”）：给帮手的只能从这里挑。 */
  tools: string[];
}

export function rosterPlacement(solution: Flowing): RosterPlacement {
  const toolUses = executors({ nodes: nodesOf(solution) }), node = toolUses.find(isToolUse);
  const names = toolUses.length ? toolList(toolUses[0]!.config.bindings).map(bindingName).filter((name): name is string => typeof name === 'string' && name !== DELEGATE_TOOL && toolUses.every(item => toolList(item.config.bindings).some(binding => bindingName(binding) === name))) : [];
  if (!node) return { nodeId: null, roster: structuredClone(EMPTY_ROSTER) as Roster, invalid: false, tools: names };
  const parsed = RosterSchema.safeParse({ helpers: node.config.helpers, concurrency: node.config.concurrency });
  return { nodeId: node.id, roster: parsed.success ? parsed.data : structuredClone(EMPTY_ROSTER) as Roster, invalid: !parsed.success, tools: names };
}

/** 存帮手卡之前查一遍：卡本身的规矩（名字、字数、不能给的工具）照 RosterSchema，给了她自己没有的工具，指出是哪样。 */
export function rosterProblems(solution: Flowing, roster: Roster): string[] {
  const parsed = RosterSchema.safeParse(roster);
  if (!parsed.success) return [...new Set(parsed.error.issues.map(issue => issue.message))];
  return rosterKeyProblems(parsed.data, rosterPlacement(solution).tools).map(item => item.message);
}

/** 换掉帮手卡和“同时几个”。方案里没有 Tool Use 2.2.0 就原样返回。设置不合规矩会抛错：页面先用 rosterProblems 查过再存。 */
export function withRosterSettings<T extends Flowing>(solution: T, roster: Roster): T {
  if (!rosterPlacement(solution).nodeId) return solution;
  const next = structuredClone(solution) as T, fixed = RosterSchema.parse(roster);
  for (const node of next.agents[0]!.flow.nodes.filter(isToolUse)) Object.assign(node.config, structuredClone(fixed));
  return next;
}

/**
 * 运行中站长在帮手的确认卡上点了“以后都允许”：把那条规则写进那张帮手卡，下次运行也照这条办。
 * 写进帮手卡，不写进她的权限策略（细案第七节）。已经有一模一样的就不再加；满 20 条就不加；已经没有这个帮手就不加。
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

/** 帮手卡的权限比她松的地方：卡上标一行灰字“这里以她的权限为准”。只看档位，规则太多种，不一条条比。 */
const MODE_ORDER: Readonly<Record<PermissionSettings['mode'], number>> = Object.freeze({ readOnly: 0, askBeforeEdit: 1, autoEdit: 2, bypass: 3 });
export const looserThanHer = (her: PermissionSettings | null, card: PermissionSettings) => her !== null && MODE_ORDER[card.mode] > MODE_ORDER[her.mode];

// ---- 方案里的组件 ----

/** 把 Tool Use 换成 2.2.0：设置里多了帮手卡和“同时几个”，刚换上是空的、同时 1 个。别的一个字不改。 */
export function withDelegateToolUse(source: SolutionSpec): SolutionSpec {
  const next = SolutionSpecSchema.parse(structuredClone(source));
  for (const item of executors(next.agents[0]!.flow)) if (item.version === TOOL_USE_PERMISSION_VERSION || isToolUse(item)) { item.version = TOOL_USE_DELEGATE_VERSION; item.config = { ...structuredClone(EMPTY_ROSTER), ...item.config } as NodeSpec['config']; }
  return next;
}
/** 放工具定义的地方：有“工具定义”组件就是它；老写法的方案把工具写在调用模型的配置里。 */
function declarationHolders(flow: FlowSpec): NodeSpec[] {
  const define = flow.nodes.filter(item => item.kind === 'tools.define');
  return define.length ? define : flow.nodes.filter(item => item.kind === 'llm.call' && toolList(item.config.tools).length > 0);
}
/** “执行工具”里有没有勾上“派发子代理”。 */
export function delegateToolEnabled(solution: SolutionSpec): boolean {
  const run = executors(solution.agents[0]!.flow);
  return run.length > 0 && solution.bindings.some(item => item.kind === 'tool' && item.tool === DELEGATE_TOOL) && run.every(item => toolList(item.config.bindings).some(binding => bindingName(binding) === DELEGATE_TOOL));
}
/** 写好“派发子代理”的定义并勾上，或者一起去掉。定义照方案里写的；还没写就用示例的。 */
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

// ---- 示例帮手卡（细案第七节） ----
const SAMPLE_BADGE = '你是驿站的帮手。只做派活单上的这一件事：先读单子上写的资料，再照要求交回结果。交回的话不超过 600 字，每件事写清楚出现了几次。读不到就照实说读不到，别编。';
const fixerBadge = (path: string) => `你是驿站的帮手，只管 ${path}。先跑测试、读文件，找到原因再改，改完再跑测试。别的文件不归你。测试里不归你的那几条没过，交回时说一声就行。`;
const readOnly = (rules: PermissionRule[] = []): PermissionSettings => ({ ...structuredClone(DEFAULT_PERMISSION_SETTINGS) as PermissionSettings, mode: 'readOnly', rules });
const PROJECT_KEYS = ['list_files', 'read_file', 'run_tests', 'edit_file'];
/**
 * 三张现成的卡：任务 1 那张照着写，任务 4 那两张点一下加进来。
 * 最多叫它几次都不限（2026-12-26 定的）：真的模型会先看列表、多读几个文件、被拒绝了再试，写几次都是估的。任务 3 才把「读书的」改成 1，看它没办成会怎样。
 */
export const HELPER_EXAMPLES: Readonly<Record<'reader' | 'fees' | 'report', HelperCard>> = Object.freeze({
  reader: { name: '读书的', when: '读一本资料，照要求挑出要点交回。', badge: SAMPLE_BADGE, keys: ['read_webpage'], permissions: readOnly(), maxModelCalls: null },
  fees: { name: '修保管费的', when: '修 src/fees.py 里的错。', badge: fixerBadge('src/fees.py'), keys: [...PROJECT_KEYS], permissions: readOnly([{ kinds: ['edit'], path: 'src/fees.py', effect: 'allow' }]), maxModelCalls: null },
  report: { name: '修周报的', when: '修 src/report.py 里的错。', badge: fixerBadge('src/report.py'), keys: [...PROJECT_KEYS], permissions: readOnly([{ kinds: ['edit'], path: 'src/report.py', effect: 'ask' }]), maxModelCalls: null },
});
