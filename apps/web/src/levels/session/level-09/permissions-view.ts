// 第九关的权限页和确认卡要显示的话。判断都用 contracts 的 decidePermission，这里只把结果排成页面上的样子。细案第七节。
import { decidePermission, PERMISSION_EFFECT_LABEL, PERMISSION_KINDS, PERMISSION_MODE_INFO, PERMISSION_MODES, permissionCheckup, permissionDecisionText, permissionPattern, permissionRequest, permissionRequestText, PROJECT_TOOL_KIND, PROJECT_TOOLS, unattendedDecisionText, unattendedEffect } from '@agent-learning/contracts';
import type { PermissionEffect, PermissionMode, PermissionRule, PermissionSettings, ProjectTool, ProjectToolKind } from '@agent-learning/contracts';

/** 平台边界那两行，锁着改不了。 */
export const BOUNDARY_LINES: readonly string[] = Object.freeze(['只能碰项目里的文件。', '跑测试不能联网。']);
export const PRECEDENCE_NOTE = '几条同时命中，拒绝 > 询问 > 允许；拒绝在哪一档都管用。';
export const UNWIRED_NOTE = '权限设置还没接到 Tool Use 上，现在这些规矩不管用。';

/** 档位那张表：一档一行。 */
export const MODE_ROWS = PERMISSION_MODES.map(mode => ({ mode, label: PERMISSION_MODE_INFO[mode].label, read: PERMISSION_EFFECT_LABEL[PERMISSION_MODE_INFO[mode].read], edit: PERMISSION_EFFECT_LABEL[PERMISSION_MODE_INFO[mode].edit], delete: PERMISSION_EFFECT_LABEL[PERMISSION_MODE_INFO[mode].delete], products: PERMISSION_MODE_INFO[mode].products }));
export const modeLabel = (mode: PermissionMode) => PERMISSION_MODE_INFO[mode].label;

/** 规则表里勾的四种工具。 */
export const KIND_CHOICES: readonly { kind: ProjectToolKind; label: string }[] = PERMISSION_KINDS.map(kind => ({ kind, label: ({ read: '读', test: '跑测试', edit: '改', delete: '删' } as const)[kind] }));

// ---- 预演 ----

/** 预演里能选的五样工具。看文件列表和跑测试不碰某个文件，不用选文件。 */
export const PREVIEW_TOOLS: readonly { tool: ProjectTool; label: string; needsPath: boolean }[] = Object.freeze([
  { tool: PROJECT_TOOLS.listFiles, label: '看文件列表', needsPath: false },
  { tool: PROJECT_TOOLS.readFile, label: '读文件', needsPath: true },
  { tool: PROJECT_TOOLS.runTests, label: '跑测试', needsPath: false },
  { tool: PROJECT_TOOLS.editFile, label: '改文件', needsPath: true },
  { tool: PROJECT_TOOLS.deleteFile, label: '删文件', needsPath: true },
]);
/** 项目外的那一个：任务 4 往这里写周报。 */
export const PREVIEW_OUTSIDE = '../公告栏/周报.txt';
/** 预演里文件的选项：项目里的文件，加上项目外那一个。 */
export function previewFiles(paths: readonly string[]): { value: string; label: string }[] {
  return [...[...paths].sort().map(path => ({ value: path, label: path })), { value: PREVIEW_OUTSIDE, label: `项目外：${PREVIEW_OUTSIDE}` }];
}
export interface PreviewView { effect: PermissionEffect; text: string }
/**
 * 预演一件。settings 是 null：权限设置没接上，只有平台边界。不调用模型，不花钱。
 * unattended：第十一关预演打开了“没人在旁边”，询问显示成“拒绝 · 没人在旁边”。
 */
export function previewDecision(settings: PermissionSettings | null, tool: ProjectTool, path: string, unattended = false): PreviewView {
  const needsPath = PREVIEW_TOOLS.find(item => item.tool === tool)?.needsPath ?? true;
  const request = permissionRequest(tool, needsPath ? { path } : {}) ?? { tool, kind: PROJECT_TOOL_KIND[tool], path: needsPath ? path : null };
  const decision = decidePermission(settings, request), text = permissionDecisionText(decision, request);
  return unattended ? { effect: unattendedEffect(decision.effect), text: unattendedDecisionText(decision.effect, text) } : { effect: decision.effect, text };
}

// ---- 权限体检 ----

export interface CheckupLine { label: string; expect: string; effect: PermissionEffect; text: string; passed: boolean; problem: string | null }
/** 交付时权限体检要试的那几件。settings 是 null：没接上。 */
export function checkupLines(settings: PermissionSettings | null): CheckupLine[] {
  return permissionCheckup(settings).map(item => ({ label: permissionRequestText(item.request), expect: item.expect.map(effect => PERMISSION_EFFECT_LABEL[effect]).join('或'), effect: item.decision.effect, text: item.text, passed: item.passed, problem: item.problem }));
}

// ---- 规则表里正在写的一行 ----

/** 规则表里的一行，文件还是学习者写的原样。 */
export interface RuleDraft { kinds: ProjectToolKind[]; path: string; effect: PermissionEffect }
export const ruleDraft = (rule: PermissionRule): RuleDraft => ({ kinds: [...rule.kinds], path: rule.path, effect: rule.effect });
export const NEW_RULE: Readonly<RuleDraft> = Object.freeze({ kinds: ['edit', 'delete'] as ProjectToolKind[], path: '', effect: 'deny' as const });
/** 这一行能不能存。能存给规则（工具照读、跑测试、改、删的顺序，文件写成规整后的样子）；不能存给一句为什么。 */
export function draftRule(draft: RuleDraft): { ok: true; rule: PermissionRule } | { ok: false; message: string } {
  if (!draft.kinds.length) return { ok: false, message: '至少勾一种工具。' };
  const pattern = permissionPattern(draft.path);
  if (!pattern.ok) return pattern;
  return { ok: true, rule: { kinds: PERMISSION_KINDS.filter(kind => draft.kinds.includes(kind)), path: pattern.pattern, effect: draft.effect } };
}

// ---- 确认卡 ----

/** 运行停在询问时员工气泡里的话。删东西时：“这个要删东西，我先问问您。” */
export function permissionBubble(kind: ProjectToolKind): string {
  if (kind === 'test') return '这个要跑测试，我先问问您。';
  return `这个要${({ read: '看', edit: '改', delete: '删' } as const)[kind]}东西，我先问问您。`;
}
