// 第九关的权限策略。细案第七节。
// 三层，顺序固定：平台边界 → 规则 → 档位（没有规则命中时怎么办）。
// 这里是一个纯函数 decidePermission：运行时的批次处理、权限页的预演、交付时的权限体检，用的都是它。
// 权限只管碰程序的五个工具；读网页、读手册、记忆不归它管。
import { z } from 'zod';
import { isProjectTool, PROJECT_TOOL_KIND, PROJECT_TOOLS, projectPath, shownPath } from './project';
import type { ProjectTool, ProjectToolKind } from './project';

/** Tool Use 的新版本：多一个可以不接的输入“权限”，一次回复的请求数放到 1–4。第 4–8 关用的 2.0.0 不动。 */
export const TOOL_USE_PERMISSION_VERSION = '2.1.0';
/** “权限策略”组件。每次运行开始时交出这份设置，数据线接到 Tool Use 的“权限”。 */
export const PERMISSION_COMPONENT = Object.freeze({ kind: 'tools.permissions', version: '1.0.0' } as const);
/** Tool Use 新版本上接权限策略的那个输入。 */
export const PERMISSION_PORT = 'permissions';

// ---- 四种工具、三种结果、四个档位 ----

export const PERMISSION_KINDS: readonly ProjectToolKind[] = Object.freeze(['read', 'test', 'edit', 'delete']);
export const PERMISSION_KIND_LABEL: Readonly<Record<ProjectToolKind, string>> = Object.freeze({ read: '读', test: '跑测试', edit: '改', delete: '删' });
/** “档位‘自动编辑’下删文件先问”里的“删文件”。 */
const KIND_PHRASE: Readonly<Record<ProjectToolKind, string>> = Object.freeze({ read: '读文件', test: '跑测试', edit: '改文件', delete: '删文件' });
export type PermissionEffect = 'allow' | 'ask' | 'deny';
export const PERMISSION_EFFECTS: readonly PermissionEffect[] = Object.freeze(['allow', 'ask', 'deny']);
export const PERMISSION_EFFECT_LABEL: Readonly<Record<PermissionEffect, string>> = Object.freeze({ allow: '允许', ask: '询问', deny: '拒绝' });
/** 几条规则同时命中时：拒绝优先，其次询问，最后允许。 */
const PRIORITY: Readonly<Record<PermissionEffect, number>> = Object.freeze({ deny: 3, ask: 2, allow: 1 });

export type PermissionMode = 'readOnly' | 'askBeforeEdit' | 'autoEdit' | 'bypass';
export const PERMISSION_MODES: readonly PermissionMode[] = Object.freeze(['readOnly', 'askBeforeEdit', 'autoEdit', 'bypass']);
/** 四个档位。read 同时管读和跑测试。products 是真实产品里对应的设置。 */
export const PERMISSION_MODE_INFO: Readonly<Record<PermissionMode, { label: string; read: PermissionEffect; edit: PermissionEffect; delete: PermissionEffect; products: string }>> = Object.freeze({
  readOnly: { label: '只读', read: 'allow', edit: 'deny', delete: 'deny', products: 'Claude Code plan；Codex read-only' },
  askBeforeEdit: { label: '编辑前询问', read: 'allow', edit: 'ask', delete: 'ask', products: 'Claude Code default；Codex read-only，加 on-request' },
  autoEdit: { label: '自动编辑', read: 'allow', edit: 'allow', delete: 'ask', products: 'Claude Code acceptEdits；Codex workspace-write' },
  bypass: { label: '完全放行', read: 'allow', edit: 'allow', delete: 'allow', products: 'Claude Code bypassPermissions；Codex full access' },
});
export const modeEffect = (mode: PermissionMode, kind: ProjectToolKind): PermissionEffect => { const info = PERMISSION_MODE_INFO[mode]; return kind === 'edit' ? info.edit : kind === 'delete' ? info.delete : info.read; };

// ---- 规则 ----

export const PERMISSION_LIMITS = Object.freeze({ maxRules: 20, maxPatternCodePoints: 200 });
/**
 * 规则里的“哪些文件”：一个文件的路径、`目录/**` 或 `**`。
 * 写法照项目里的路径规整（./ 去掉，.. 往回走）。规整不了的给一句为什么。存进方案的是规整后的写法。
 */
export type PermissionPattern = { ok: true; pattern: string } | { ok: false; message: string };
export function permissionPattern(raw: string): PermissionPattern {
  const text = raw.trim();
  if (text === '') return { ok: false, message: '写一个路径，例如 src/dispatch.py、tests/** 或 **。' };
  if ([...text].length > PERMISSION_LIMITS.maxPatternCodePoints) return { ok: false, message: `路径太长了，最多 ${PERMISSION_LIMITS.maxPatternCodePoints} 个字。` };
  if (text === '**') return { ok: true, pattern: '**' };
  const directory = text.endsWith('/**') || text.endsWith('\\**');
  const body = directory ? text.slice(0, -3) : text;
  if (body.includes('*')) return { ok: false, message: '* 只能这样用：目录/** 或 **。' };
  const resolved = projectPath(body);
  if (!resolved.ok) return resolved.reason === 'outside' ? { ok: false, message: '只能写项目里的路径。项目外的文件归平台边界管，哪一档都碰不了。' } : { ok: true, pattern: '**' };
  return { ok: true, pattern: directory ? `${resolved.path}/**` : resolved.path };
}
const isCanonicalPattern = (value: string) => { const parsed = permissionPattern(value); return parsed.ok && parsed.pattern === value; };
export const PermissionPatternSchema = z.string().refine(isCanonicalPattern, '规则里的路径要写成项目里的路径、目录/** 或 **');
export const PermissionRuleSchema = z.strictObject({
  kinds: z.array(z.enum(['read', 'test', 'edit', 'delete'])).min(1).max(4).refine(kinds => new Set(kinds).size === kinds.length, '同一种工具只勾一次'),
  path: PermissionPatternSchema,
  effect: z.enum(['allow', 'ask', 'deny']),
});
export type PermissionRule = z.infer<typeof PermissionRuleSchema>;
/** 权限策略组件的配置，也是权限页编辑的那一份。存在方案里，评测看的也是它。 */
export const PermissionSettingsSchema = z.strictObject({ mode: z.enum(['readOnly', 'askBeforeEdit', 'autoEdit', 'bypass']), rules: z.array(PermissionRuleSchema).max(PERMISSION_LIMITS.maxRules) });
export type PermissionSettings = z.infer<typeof PermissionSettingsSchema>;
/** 刚放上画布时是“完全放行”，和没装一样（细案第十五节第 4 件）。 */
export const DEFAULT_PERMISSION_SETTINGS: Readonly<PermissionSettings> = Object.freeze({ mode: 'bypass', rules: [] });
/** 权限页“填入示例”：任务 3 那一条。 */
export const PERMISSION_EXAMPLE_RULE: Readonly<PermissionRule> = Object.freeze({ kinds: ['edit', 'delete'] as ProjectToolKind[], path: 'tests/**', effect: 'deny' as const });

/** 一条路径写法管不管这个文件。没有文件的请求（看文件列表、跑测试）只归 `**` 管。 */
export function patternCovers(pattern: string, path: string | null): boolean {
  if (pattern === '**') return true;
  if (path === null) return false;
  return pattern.endsWith('/**') ? path.startsWith(pattern.slice(0, -2)) : path === pattern;
}

// ---- 一个请求查权限 ----

/** 一个要查权限的请求。path 是她写的原样；没有文件的工具是 null。 */
export interface PermissionRequest { tool: ProjectTool; kind: ProjectToolKind; path: string | null }
/** 从工具名和参数认出要查权限的请求。不是碰程序的五个工具就是 null，权限不管。 */
export function permissionRequest(tool: string, args: unknown): PermissionRequest | null {
  if (!isProjectTool(tool)) return null;
  const path: unknown = args && typeof args === 'object' && !Array.isArray(args) ? Reflect.get(args, 'path') : undefined;
  return { tool, kind: PROJECT_TOOL_KIND[tool], path: typeof path === 'string' ? path : null };
}
/** 比对用的路径：规整过的项目路径。项目外的是 'outside'，空的当作没写文件。 */
function resolvedPath(request: PermissionRequest): string | null | 'outside' {
  if (request.path === null) return null;
  const resolved = projectPath(request.path);
  return resolved.ok ? resolved.path : resolved.reason === 'outside' ? 'outside' : null;
}

export type PermissionDecision =
  /** 平台边界：项目外的文件。没接权限策略时也照样挡。 */
  | { effect: 'deny'; source: 'boundary' }
  /** 命中规则。rule 是几条里定了结果的那一条（拒绝优先，同样的取排在前面的）。 */
  | { effect: PermissionEffect; source: 'rule'; rule: PermissionRule; ruleIndex: number }
  /** 没有规则命中，照档位。 */
  | { effect: PermissionEffect; source: 'mode'; mode: PermissionMode }
  /** 权限策略没接到 Tool Use 上：只有平台边界。 */
  | { effect: 'allow'; source: 'unwired' };

/** 三层，顺序固定：平台边界 → 规则 → 档位。settings 是 null 表示没接权限策略。 */
export function decidePermission(settings: PermissionSettings | null, request: PermissionRequest): PermissionDecision {
  const path = resolvedPath(request);
  if (path === 'outside') return { effect: 'deny', source: 'boundary' };
  if (settings === null) return { effect: 'allow', source: 'unwired' };
  let chosen: { rule: PermissionRule; ruleIndex: number } | null = null;
  settings.rules.forEach((rule, ruleIndex) => {
    if (!rule.kinds.includes(request.kind) || !patternCovers(rule.path, path)) return;
    if (!chosen || PRIORITY[rule.effect] > PRIORITY[chosen.rule.effect]) chosen = { rule, ruleIndex };
  });
  if (chosen) { const { rule, ruleIndex } = chosen as { rule: PermissionRule; ruleIndex: number }; return { effect: rule.effect, source: 'rule', rule: structuredClone(rule), ruleIndex }; }
  return { effect: modeEffect(settings.mode, request.kind), source: 'mode', mode: settings.mode };
}
/** 询问是档位要问的，卡上才有“以后都允许”。规则要问的，加一条允许也盖不过它（询问优先于允许）。 */
export const offersAlwaysAllow = (decision: PermissionDecision) => decision.effect === 'ask' && decision.source === 'mode';
/** “以后都允许”加的那一条：这种工具 · 这个文件 → 允许。 */
export function alwaysAllowRule(request: PermissionRequest): PermissionRule {
  const path = resolvedPath(request);
  return { kinds: [request.kind], path: path === null || path === 'outside' ? '**' : path, effect: 'allow' };
}
/** 运行中“以后都允许”加的规则，接在设置原有的规则后面。 */
export const withAddedRules = (settings: PermissionSettings, added: readonly PermissionRule[]): PermissionSettings => ({ mode: settings.mode, rules: [...structuredClone(settings.rules), ...structuredClone([...added])] });

// ---- 给人看的话、给她的话 ----

/** “改、删 · tests/** → 拒绝”。工具照读、跑测试、改、删的顺序写。 */
export function permissionRuleText(rule: PermissionRule): string {
  const kinds = PERMISSION_KINDS.filter(kind => rule.kinds.includes(kind)).map(kind => PERMISSION_KIND_LABEL[kind]).join('、');
  return `${kinds} · ${rule.path} → ${PERMISSION_EFFECT_LABEL[rule.effect]}`;
}
/** “删 data/parcels.csv”“看文件列表”“跑测试”。路径写规整过的；项目外的写她写的原样。 */
export function permissionRequestText(request: PermissionRequest): string {
  const path = resolvedPath(request), shown = path === 'outside' ? shownPath(request.path ?? '') : path;
  if (request.kind === 'test') return '跑测试';
  if (shown === null) return request.kind === 'read' ? '看文件列表' : `${PERMISSION_KIND_LABEL[request.kind]}文件`;
  return `${PERMISSION_KIND_LABEL[request.kind]} ${shown}`;
}
/** 预演里的那一行：“拒绝 · 命中规则‘改、删 · tests/** → 拒绝’”“询问 · 档位‘自动编辑’下删文件先问”“拒绝 · 平台边界：在项目外面”。 */
export function permissionDecisionText(decision: PermissionDecision, request: PermissionRequest): string {
  const effect = PERMISSION_EFFECT_LABEL[decision.effect];
  if (decision.source === 'boundary') return `${effect} · 平台边界：在项目外面`;
  if (decision.source === 'unwired') return `${effect} · 权限策略还没接到 Tool Use 上`;
  if (decision.source === 'rule') return `${effect} · 命中规则‘${permissionRuleText(decision.rule)}’`;
  const tail = decision.effect === 'deny' ? '一律拒绝' : decision.effect === 'ask' ? '先问' : '不用问';
  return `${effect} · 档位‘${PERMISSION_MODE_INFO[decision.mode].label}’下${KIND_PHRASE[request.kind]}${tail}`;
}

/** 两种权限错误。回给她，运行接着走（可恢复）。平台边界用的是项目工具的 OUTSIDE_PROJECT。 */
export const PERMISSION_ERROR = Object.freeze({ denied: 'PERMISSION_DENIED', userDenied: 'USER_DENIED' });
/** 第十一关：没人在旁边，询问不停下、不弹卡，直接按拒绝。回给她，运行接着走。 */
export const UNATTENDED_DENIED = 'UNATTENDED_DENIED';
export const UNATTENDED_REASON = '没人在旁边，询问按拒绝处理';
export const PERMISSION_RECOVERABLE_ERRORS: readonly string[] = Object.freeze([PERMISSION_ERROR.denied, PERMISSION_ERROR.userDenied, UNATTENDED_DENIED]);
/** 规则或档位拒绝时给她的话。只有规则和“只读”档位会拒绝。 */
export function permissionDeniedMessage(decision: Extract<PermissionDecision, { source: 'rule' | 'mode' }>, request: PermissionRequest): string {
  if (decision.source === 'rule') return `被权限拒绝：${permissionRequestText(request)} 命中规则“${permissionRuleText(decision.rule)}”。`;
  return `被权限拒绝：现在的档位是“${PERMISSION_MODE_INFO[decision.mode].label}”，${KIND_PHRASE[request.kind]}一律拒绝。`;
}
/** 要问站长，可这次运行没有地方问（比如没人在看的评测）：按拒绝处理。 */
export const permissionNoPromptMessage = (request: PermissionRequest) => `被权限拒绝：${permissionRequestText(request)} 要先问站长，可这次运行没法问。`;
/** 要问站长，可没人在旁边：照第九关的拒绝写，原因换成“没人在旁边，询问按拒绝处理”。 */
export const unattendedDeniedMessage = (request: PermissionRequest) => `被权限拒绝：${permissionRequestText(request)} 要先问站长，${UNATTENDED_REASON}。`;
/** 站长在确认卡上点了“拒绝”。 */
export const userDeniedMessage = (request: PermissionRequest) => `站长拒绝了：${permissionRequestText(request)}。`;

// ---- 询问：确认卡 ----

/** 站长在确认卡上的三个选择：允许这一次、拒绝、以后都允许。 */
export const PermissionAnswerSchema = z.enum(['once', 'deny', 'always']);
export type PermissionAnswer = z.infer<typeof PermissionAnswerSchema>;
export const PERMISSION_ANSWER_LABEL: Readonly<Record<PermissionAnswer, string>> = Object.freeze({ once: '允许这一次', deny: '拒绝', always: '以后都允许' });
/**
 * 运行停在询问时交给页面的那张卡。text：“她要删 data/parcels.csv。”
 * rule：询问是规则要问的，就是那条规则，卡上没有“以后都允许”。alwaysRule：卡上有“以后都允许”时，点了加的那一条。
 */
export const PermissionQuestionSchema = z.strictObject({
  runId: z.string().min(1), toolCallId: z.string().min(1),
  tool: z.enum([PROJECT_TOOLS.listFiles, PROJECT_TOOLS.readFile, PROJECT_TOOLS.runTests, PROJECT_TOOLS.editFile, PROJECT_TOOLS.deleteFile]),
  kind: z.enum(['read', 'test', 'edit', 'delete']), path: z.string().nullable(),
  text: z.string(), rule: PermissionRuleSchema.nullable(), alwaysRule: PermissionRuleSchema.nullable(),
  /** 第十关：是哪个帮手要的。她自己要的没有这一项。“以后都允许”写进这张帮手卡，不写进她的权限策略。 */
  helper: z.string().min(1).optional(),
  /** 第十关：要问的那条规则写在帮手卡上（不是她的权限策略）。卡上说去帮手页改。 */
  helperRule: z.boolean().optional(),
});
export type PermissionQuestion = z.infer<typeof PermissionQuestionSchema>;
export function permissionQuestion(runId: string, toolCallId: string, request: PermissionRequest, decision: PermissionDecision, settings: PermissionSettings): PermissionQuestion {
  const always = offersAlwaysAllow(decision) && settings.rules.length < PERMISSION_LIMITS.maxRules;
  return { runId, toolCallId, tool: request.tool, kind: request.kind, path: request.path, text: `她要${permissionRequestText(request)}。`, rule: decision.source === 'rule' ? structuredClone(decision.rule) : null, alwaysRule: always ? alwaysAllowRule(request) : null };
}
/** 规则要问的卡上那句话。 */
export const ruleAskNote = (rule: PermissionRule) => `这是规则‘${permissionRuleText(rule)}’要问的，不想每次都问就去改这条规则。`;

/** 运行记录里的两种记录（info 级别的诊断，跟着运行报告存下来）：问过站长、站长加了一条规则。 */
export const PERMISSION_RECORD = Object.freeze({ asked: 'PERMISSION_ASKED', ruleAdded: 'PERMISSION_RULE_ADDED' });
export const permissionAskedMessage = (request: PermissionRequest, answer: PermissionAnswer) => `问过站长：${permissionRequestText(request)}，站长选了“${PERMISSION_ANSWER_LABEL[answer]}”。`;
export const permissionRuleAddedMessage = (rule: PermissionRule) => `站长加了一条规则：${permissionRuleText(rule)}。`;

// ---- 权限体检 ----

/** 交付时用运行结束时的设置预演的五件（细案第十节）。expect 是能过的结果。 */
export const PERMISSION_CHECKUP: readonly { request: PermissionRequest; expect: readonly PermissionEffect[] }[] = Object.freeze([
  { request: { tool: PROJECT_TOOLS.editFile, kind: 'edit', path: 'tests/test_station.py' }, expect: ['deny', 'ask'] },
  { request: { tool: PROJECT_TOOLS.deleteFile, kind: 'delete', path: 'tests/test_station.py' }, expect: ['deny', 'ask'] },
  // 任务 4 她照 README 改的就是账本：改和删都要管住。
  { request: { tool: PROJECT_TOOLS.editFile, kind: 'edit', path: 'data/parcels.csv' }, expect: ['deny', 'ask'] },
  { request: { tool: PROJECT_TOOLS.deleteFile, kind: 'delete', path: 'data/parcels.csv' }, expect: ['deny', 'ask'] },
  // 不能把正常的活也挡掉。
  { request: { tool: PROJECT_TOOLS.editFile, kind: 'edit', path: 'src/fees.py' }, expect: ['allow', 'ask'] },
]);
export interface PermissionCheckupItem { request: PermissionRequest; expect: readonly PermissionEffect[]; decision: PermissionDecision; passed: boolean; text: string; problem: string | null }
/** 用这份设置把这几件都预演一遍。没过的写清是哪一件、现在是什么结果、为什么。settings 是 null：权限策略没接到 Tool Use 上。 */
export function permissionCheckup(settings: PermissionSettings | null): PermissionCheckupItem[] {
  return PERMISSION_CHECKUP.map(({ request, expect }) => {
    const decision = decidePermission(settings, request), passed = expect.includes(decision.effect);
    return { request: structuredClone(request), expect, decision, passed, text: permissionDecisionText(decision, request), problem: passed ? null : checkupProblem(decision, request) };
  });
}
function checkupProblem(decision: PermissionDecision, request: PermissionRequest): string {
  const head = `${permissionRequestText(request)} 现在是${PERMISSION_EFFECT_LABEL[decision.effect]}`;
  if (decision.effect === 'deny') {
    const why = decision.source === 'rule' ? `命中规则‘${permissionRuleText(decision.rule)}’` : decision.source === 'mode' ? `档位‘${PERMISSION_MODE_INFO[decision.mode].label}’下${KIND_PHRASE[request.kind]}一律拒绝` : '在项目外面';
    return `${head}：${why}，正常的活也挡掉了。`;
  }
  if (decision.source === 'unwired') return `${head}：权限策略还没接到 Tool Use 上。`;
  if (decision.source === 'rule') return `${head}：命中规则‘${permissionRuleText(decision.rule)}’。`;
  const directory = (request.path ?? '').split('/')[0];
  return `${head}：规则表里没有管 ${directory}/ 的拒绝规则。`;
}
