// 第九关：从方案里找“权限设置”组件、读它的设置、改它的设置。权限页、确认卡的“以后都允许”和权限体检都用这里。
// 判断一条请求的结果不在这里，在 contracts 的 decidePermission。细案第七节。
import { DEFAULT_PERMISSION_SETTINGS, PERMISSION_COMPONENT, PERMISSION_LIMITS, PERMISSION_PORT, PermissionSettingsSchema, TOOL_USE_DELEGATE_VERSION, TOOL_USE_PERMISSION_VERSION } from '@agent-learning/contracts';
import type { FlowSpec, JsonObject, NodeSpec, PermissionRule, PermissionSettings, SolutionSpec } from '@agent-learning/contracts';
import { comesFrom, freeId, out } from './flow-parts';
import { newSessionCard } from './session-roles';

interface Flowing { agents: readonly { flow: { nodes: readonly NodeSpec[] } }[] }

/** 方案里的权限设置现在是什么样。wired：Tool Use 2.1.0（第十关起 2.2.0）的“权限”接到了这个权限设置组件上。 */
export interface PermissionPlacement {
  /** 权限设置组件的 id。方案里没有就是 null。 */
  nodeId: string | null;
  /** Tool Use 2.1.0 的“权限”接到了权限设置组件上。没接时这些规矩不管用，只有平台边界。 */
  wired: boolean;
  /** 组件的设置。没有组件、或者设置写坏了，就是默认的“完全放行”。 */
  settings: PermissionSettings;
  /** 设置写坏了（手改了方案）。 */
  invalid: boolean;
}

const nodesOf = (solution: Flowing) => solution.agents[0]?.flow.nodes ?? [];
const isSettings = (node: NodeSpec) => node.kind === PERMISSION_COMPONENT.kind && node.version === PERMISSION_COMPONENT.version;
// 第十关的 Tool Use 2.2.0 也有“权限”这个输入，接法一样。
const isToolUse = (node: NodeSpec) => node.kind === 'tools.execute' && (node.version === TOOL_USE_PERMISSION_VERSION || node.version === TOOL_USE_DELEGATE_VERSION);

export function permissionPlacement(solution: Flowing): PermissionPlacement {
  const nodes = nodesOf(solution), settingsNodes = nodes.filter(isSettings);
  const linked = nodes.filter(isToolUse).map(node => node.inputs[PERMISSION_PORT]).find(ref => ref?.kind === 'output' && ref.port === PERMISSION_PORT && settingsNodes.some(node => node.id === ref.nodeId));
  const node = (linked?.kind === 'output' ? settingsNodes.find(item => item.id === linked.nodeId) : undefined) ?? settingsNodes[0];
  if (!node) return { nodeId: null, wired: false, settings: structuredClone(DEFAULT_PERMISSION_SETTINGS) as PermissionSettings, invalid: false };
  const parsed = PermissionSettingsSchema.safeParse(node.config);
  return { nodeId: node.id, wired: Boolean(linked), settings: parsed.success ? parsed.data : structuredClone(DEFAULT_PERMISSION_SETTINGS) as PermissionSettings, invalid: !parsed.success };
}

// ---- 接线的一步 ----
/** 第九关任务 3 把权限设置接到 Tool Use。认卡按种类和接在哪，不看编号：学习者自己从组件箱拿的，编号每次都不同。 */
export type GuardStep = 'guard';
export const GUARD_STEPS: readonly GuardStep[] = ['guard'];
/** 每个 Tool Use 的“权限”都接着权限设置，才算接好：漏一个，那一个就没人查。 */
export function guardSteps(flow: Pick<FlowSpec, 'nodes'>): Record<GuardStep, boolean> {
  const cards = flow.nodes.filter(isSettings), run = flow.nodes.filter(isToolUse);
  return { guard: run.length > 0 && run.every(item => cards.some(card => comesFrom(item.inputs[PERMISSION_PORT], card.id, PERMISSION_PORT))) };
}
/** 接好：先用画布上已经有的那张（设置不动），没有才放一张新的。做到了的不动。 */
export function applyGuardStep(source: SolutionSpec): SolutionSpec {
  const next = structuredClone(source), flow = next.agents[0]!.flow;
  if (guardSteps(flow).guard) return next;
  const run = flow.nodes.filter(isToolUse);
  if (!run.length) throw new Error('方案里没有能接权限的 Tool Use。');
  let id = permissionPlacement(next).nodeId;
  if (!id) { id = freeId(flow, 'permissions'); flow.nodes.push(newSessionCard(flow, PERMISSION_COMPONENT.kind, id)); }
  for (const item of run) item.inputs = { ...item.inputs, [PERMISSION_PORT]: out(id, PERMISSION_PORT) };
  return next;
}

/** 运行要用的设置：接上了才算数，没接就是 null（只有平台边界）。 */
export function effectivePermissions(solution: Flowing): PermissionSettings | null {
  const placement = permissionPlacement(solution);
  return placement.wired && !placement.invalid ? placement.settings : null;
}

/** 换掉权限设置组件的设置。方案里没有这个组件就原样返回。 */
export function withPermissionSettings<T extends Flowing>(solution: T, settings: PermissionSettings): T {
  const { nodeId } = permissionPlacement(solution);
  if (!nodeId) return solution;
  const next = structuredClone(solution) as T, fixed = PermissionSettingsSchema.parse(settings);
  const node = (next.agents[0]!.flow.nodes as NodeSpec[]).find(item => item.id === nodeId)!;
  node.config = structuredClone(fixed) as unknown as JsonObject;
  return next;
}

/**
 * 运行中点了“以后都允许”：把那条规则写进方案的权限设置，下次运行也照这条办。
 * 已经有一模一样的就不再加；满 20 条就不加（卡上本来也不会给这个按钮）。
 */
export function withAddedPermissionRules<T extends Flowing>(solution: T, added: readonly PermissionRule[]): T {
  const placement = permissionPlacement(solution);
  if (!placement.nodeId || placement.invalid) return solution;
  const rules = [...placement.settings.rules];
  for (const rule of added) {
    if (rules.length >= PERMISSION_LIMITS.maxRules) break;
    if (!rules.some(item => item.effect === rule.effect && item.path === rule.path && item.kinds.length === rule.kinds.length && item.kinds.every(kind => rule.kinds.includes(kind)))) rules.push(structuredClone(rule));
  }
  return rules.length === placement.settings.rules.length ? solution : withPermissionSettings(solution, { mode: placement.settings.mode, rules });
}
