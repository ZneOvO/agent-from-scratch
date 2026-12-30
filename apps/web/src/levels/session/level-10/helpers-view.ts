// 第十关帮手页要显示的话：能用的工具勾得了哪些、正在写的一张卡、三列的预演。细案第七节“帮手卡”“权限怎么叠”、第八节“帮手页”。
// 改了还没保存的、能不能存，在 helper-edits.ts。
// 两边的权限怎么叠用 contracts 的 stackedPermission，这里只把结果排成页面上的样子。
import { DELEGATE_TOOL, helperForbiddenReason, PERMISSION_EFFECT_LABEL, permissionDecisionText, permissionRequest, PROJECT_TOOL_KIND, stackedPermission, SUBAGENT_LIMITS, unattendedDecisionText, unattendedEffect } from '@agent-learning/contracts';
import type { HelperCard, PermissionEffect, PermissionMode, PermissionSettings, ProjectTool, Roster } from '@agent-learning/contracts';
import { PREVIEW_TOOLS, ruleDraft } from '../level-09/permissions-view';
import type { RuleDraft } from '../level-09/permissions-view';
import { toolLabel } from './helper-runs';

export const STACK_NOTE = '帮手的每个请求先查她的权限，再查这里的，两边都放行才放行。';
export const LOOSER_NOTE = '这一档比她的权限松，实际以她的为准。';
/** 帮手卡跟着 Tool Use 存。画布上没有 Tool Use，这一页就只能看。 */
export const UNPLACED_NOTE = '帮手卡跟着画布上的 Tool Use 存，现在画布上没有它。先到“接线”把 Tool Use 放上去。';
/** 改了还没点“保存”，写在按钮旁边。 */
export const UNSAVED_NOTE = '改了，还没保存。保存了才算数。';

// ---- 能用的工具 ----

export interface KeyOption { key: string; label: string; reason: string | null }
/** “能用的工具”那一栏：只列她自己能用的；派活和记东西灰着，旁边写为什么。 */
export function keyOptions(herTools: readonly string[]): KeyOption[] {
  return [...new Set([...herTools, DELEGATE_TOOL])].map(key => ({ key, label: toolLabel(key), reason: helperForbiddenReason(key) }));
}

// ---- 正在写的一张卡 ----

/** 帮手页右边正在写的一张卡。规则还是学习者写的原样，存的时候才规整。 */
export interface HelperDraft { name: string; when: string; badge: string; keys: string[]; mode: PermissionMode; rules: RuleDraft[]; maxModelCalls: number | null }
export const helperDraft = (card: HelperCard): HelperDraft => ({ name: card.name, when: card.when, badge: card.badge, keys: [...card.keys], mode: card.permissions.mode, rules: card.permissions.rules.map(ruleDraft), maxModelCalls: card.maxModelCalls });
export const NEW_HELPER: Readonly<HelperDraft> = Object.freeze({ name: '', when: '', badge: '', keys: [], mode: 'readOnly', rules: [], maxModelCalls: null });
/** “最多叫它几次”显示成什么。 */
export const callsText = (limit: number | null): string => limit === null ? '不限' : `${limit} 次`;

/** “加进来”：还没有的那几张加进去（名字一样就算有了），满 6 个不加。 */
export function withExamples(roster: Roster, examples: readonly HelperCard[]): Roster {
  const helpers = [...roster.helpers];
  for (const card of examples) if (helpers.length < SUBAGENT_LIMITS.maxHelpers && !helpers.some(item => item.name === card.name)) helpers.push(structuredClone(card));
  return { ...roster, helpers };
}
/**
 * 插步“先换回原来的”（细案第九节“插步”）：名字和示例一样的卡换回示例；示例里有改程序的卡时，另有能改文件、却不是示例的卡，
 * 会和示例抢同一个文件，删掉；再把还没有的示例加进去。
 */
export function withRestoredExamples(roster: Roster, examples: readonly HelperCard[]): Roster {
  const fixers = examples.some(card => card.keys.includes('edit_file'));
  const helpers = roster.helpers.flatMap(card => {
    const example = examples.find(item => item.name === card.name);
    return example ? [structuredClone(example)] : fixers && card.keys.includes('edit_file') ? [] : [card];
  });
  return withExamples({ ...roster, helpers }, examples);
}
/** 「读书的」那张卡是第几张：名字是示例的那张，没有就是第一张能读网页的。没有是 -1。 */
export function readerIndex(roster: Roster, reader: HelperCard): number {
  const named = roster.helpers.findIndex(card => card.name === reader.name);
  return named >= 0 ? named : roster.helpers.findIndex(card => card.keys.includes('read_webpage'));
}

// ---- 预演 ----

export interface StackedPreview {
  her: string; helper: string;
  /** 最后的结果。这样工具没给帮手是 none。 */
  effect: PermissionEffect | 'none'; final: string;
}
/**
 * 预演一件：三列，她的权限、帮手的权限、最后。her 是 null：她的权限策略没接上，她那边只有平台边界。不调用模型，不花钱。
 * unattended（第十一关）：没人在旁边，最后是“询问”的按拒绝。
 */
export function stackedPreview(her: PermissionSettings | null, card: HelperCard, tool: ProjectTool, path: string, unattended = false): StackedPreview {
  const needsPath = PREVIEW_TOOLS.find(item => item.tool === tool)?.needsPath ?? true;
  const request = permissionRequest(tool, needsPath ? { path } : {}) ?? { tool, kind: PROJECT_TOOL_KIND[tool], path: needsPath ? path : null };
  const decision = stackedPermission(her, card.permissions, request);
  const columns = { her: permissionDecisionText(decision.her, request), helper: permissionDecisionText(decision.helper, request) };
  if (!card.keys.includes(tool)) return { ...columns, effect: 'none', final: `用不了 · 帮手卡没给它${toolLabel(tool)}` };
  if (decision.source === 'boundary') return { ...columns, effect: 'deny', final: `${PERMISSION_EFFECT_LABEL.deny} · 平台边界：在项目外面` };
  const final = `${PERMISSION_EFFECT_LABEL[decision.effect]} · ${decision.whose === 'her' ? '以她的权限为准' : '以帮手卡为准'}`;
  return unattended ? { ...columns, effect: unattendedEffect(decision.effect), final: unattendedDecisionText(decision.effect, final) } : { ...columns, effect: decision.effect, final };
}

/** “看帮手怎么干活”那张只读的图：第四关的循环，标出帮手的消息从哪来、交回什么。 */
export const HELPER_LOOP: readonly { title: string; text: string }[] = Object.freeze([
  { title: '帮手的消息', text: '一开始只有三样：工牌（系统提示）、派活单、她点名带上的记忆。看不到她和您的对话。' },
  { title: '叫模型', text: '把消息发给模型。每叫一次，这次运行的总次数少一次；帮手卡上写了最多叫它几次的，那边也少一次。' },
  { title: '要用工具？', text: '只能用卡上给它的工具。每个请求先查她的权限，再查帮手卡上的，两边都放行才执行。结果放回帮手的消息，再叫一次模型。' },
  { title: '交回', text: `工牌里的字数是您给帮手的要求。它不再要工具时，平台交回最后一次回复。超过 ${SUBAGENT_LIMITS.returnCodePoints.toLocaleString('zh-CN')} 字，平台会截掉多出的部分。次数用完、上下文放不下、出错、超时，交回“没办成”和原因。` },
]);
