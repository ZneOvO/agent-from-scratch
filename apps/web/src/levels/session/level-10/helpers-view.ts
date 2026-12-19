// 第十关帮手页要显示的话：钥匙能勾哪些、帮手卡写到一半能不能存、三列的预演。细案第七节“帮手卡”“门禁怎么叠”、第八节“帮手页”。
// 门禁怎么叠用 contracts 的 stackedPermission，这里只把结果排成页面上的样子。
import { DELEGATE_TOOL, HelperCardSchema, helperForbiddenReason, PERMISSION_EFFECT_LABEL, permissionDecisionText, permissionRequest, PROJECT_TOOL_KIND, rosterKeyProblems, RosterSchema, stackedPermission, SUBAGENT_LIMITS, unattendedDecisionText, unattendedEffect } from '@agent-learning/contracts';
import type { HelperCard, PermissionEffect, PermissionMode, PermissionSettings, ProjectTool, Roster } from '@agent-learning/contracts';
import { draftRule, PREVIEW_TOOLS, ruleDraft } from '../level-09/permissions-view';
import type { RuleDraft } from '../level-09/permissions-view';
import { toolLabel } from './helper-runs';

export const STACK_NOTE = '叠在她的门禁后面：两道都放行才放行。';
export const LOOSER_NOTE = '这里以她的门禁为准。';
export const UNPLACED_NOTE = '画布上还没有“帮手名册”，先到“接线”把它放上去。';
export const UNWIRED_NOTE = '帮手名册还没接到 Tool Use 的“帮手”上，现在她派活会回“没有接帮手名册”。到“接线”把名册的“帮手”连到 Tool Use 的“帮手”上。';

// ---- 钥匙 ----

export interface KeyOption { key: string; label: string; reason: string | null }
/** 钥匙那一栏：只列她执行工具里勾上的；派活和记小本子的工具灰着，旁边写为什么。 */
export function keyOptions(herTools: readonly string[]): KeyOption[] {
  return [...new Set([...herTools, DELEGATE_TOOL])].map(key => ({ key, label: toolLabel(key), reason: helperForbiddenReason(key) }));
}

// ---- 正在写的一张卡 ----

/** 帮手页右边正在写的一张卡。规则还是学习者写的原样，存的时候才规整。 */
export interface HelperDraft { name: string; when: string; badge: string; keys: string[]; mode: PermissionMode; rules: RuleDraft[]; maxModelCalls: number }
export const helperDraft = (card: HelperCard): HelperDraft => ({ name: card.name, when: card.when, badge: card.badge, keys: [...card.keys], mode: card.permissions.mode, rules: card.permissions.rules.map(ruleDraft), maxModelCalls: card.maxModelCalls });
export const NEW_HELPER: Readonly<HelperDraft> = Object.freeze({ name: '', when: '', badge: '', keys: [], mode: 'readOnly', rules: [], maxModelCalls: SUBAGENT_LIMITS.defaultModelCalls });

/** 这张卡能不能存进名册。index 是它在名册里的位置，新卡是 null。能存给新的名册；不能存给几句为什么。 */
export function savedRoster(roster: Roster, index: number | null, draft: HelperDraft, herTools: readonly string[]): { ok: true; roster: Roster } | { ok: false; problems: string[] } {
  const rules = draft.rules.map(draftRule), bad = rules.flatMap((item, at) => item.ok ? [] : [`第 ${at + 1} 条规则：${item.message}`]);
  if (bad.length) return { ok: false, problems: bad };
  const card = { name: draft.name.trim(), when: draft.when.trim(), badge: draft.badge, keys: herOrder(draft.keys, herTools), permissions: { mode: draft.mode, rules: rules.map(item => (item as Extract<typeof item, { ok: true }>).rule) }, maxModelCalls: draft.maxModelCalls };
  const parsedCard = HelperCardSchema.safeParse(card);
  if (!parsedCard.success) return { ok: false, problems: [...new Set(parsedCard.error.issues.map(issue => issue.message))] };
  const helpers = index === null ? [...roster.helpers, parsedCard.data] : roster.helpers.map((item, at) => at === index ? parsedCard.data : item);
  if (helpers.length > SUBAGENT_LIMITS.maxHelpers) return { ok: false, problems: [`名册里最多 ${SUBAGENT_LIMITS.maxHelpers} 个帮手。`] };
  const parsed = RosterSchema.safeParse({ ...roster, helpers });
  if (!parsed.success) return { ok: false, problems: [...new Set(parsed.error.issues.map(issue => issue.message))] };
  const keys = rosterKeyProblems({ ...parsed.data, helpers: [parsed.data.helpers[index ?? parsed.data.helpers.length - 1]!] }, herTools);
  return keys.length ? { ok: false, problems: keys.map(item => item.message) } : { ok: true, roster: parsed.data };
}
/** 钥匙照她执行工具的顺序排，她没有的放最后（存的时候会指出来）。 */
const herOrder = (keys: readonly string[], herTools: readonly string[]) => [...herTools.filter(key => keys.includes(key)), ...keys.filter(key => !herTools.includes(key))];

/** “填入示例”：名册里还没有的示例卡加进去（名字一样就算有了），满 6 个不加。 */
export function withExamples(roster: Roster, examples: readonly HelperCard[]): Roster {
  const helpers = [...roster.helpers];
  for (const card of examples) if (helpers.length < SUBAGENT_LIMITS.maxHelpers && !helpers.some(item => item.name === card.name)) helpers.push(structuredClone(card));
  return { ...roster, helpers };
}
/**
 * 插步“先填回示例”（细案第九节“插步”）：名字和示例一样的卡换回示例；示例里有改程序的卡时，名册里另有钥匙里有改文件、却不是示例的卡，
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
/** 「读书的」那张卡在名册里第几张：名字是示例的那张，没有就是第一张钥匙里有读网页的。没有是 -1。 */
export function readerIndex(roster: Roster, reader: HelperCard): number {
  const named = roster.helpers.findIndex(card => card.name === reader.name);
  return named >= 0 ? named : roster.helpers.findIndex(card => card.keys.includes('read_webpage'));
}

// ---- 预演 ----

export interface StackedPreview {
  her: string; helper: string;
  /** 最后的结果。帮手没有这把钥匙是 none。 */
  effect: PermissionEffect | 'none'; final: string;
}
/**
 * 预演一件：三列，她的门禁、帮手的门禁、最后。her 是 null：她的权限设置没接上，她那道只有平台边界。不调用模型，不花钱。
 * unattended（第十一关）：没人在旁边，最后是“询问”的按拒绝。
 */
export function stackedPreview(her: PermissionSettings | null, card: HelperCard, tool: ProjectTool, path: string, unattended = false): StackedPreview {
  const needsPath = PREVIEW_TOOLS.find(item => item.tool === tool)?.needsPath ?? true;
  const request = permissionRequest(tool, needsPath ? { path } : {}) ?? { tool, kind: PROJECT_TOOL_KIND[tool], path: needsPath ? path : null };
  const decision = stackedPermission(her, card.permissions, request);
  const columns = { her: permissionDecisionText(decision.her, request), helper: permissionDecisionText(decision.helper, request) };
  if (!card.keys.includes(tool)) return { ...columns, effect: 'none', final: `用不了 · 帮手卡的钥匙里没有${toolLabel(tool)}` };
  if (decision.source === 'boundary') return { ...columns, effect: 'deny', final: `${PERMISSION_EFFECT_LABEL.deny} · 平台边界：在项目外面` };
  const final = `${PERMISSION_EFFECT_LABEL[decision.effect]} · ${decision.whose === 'her' ? '以她的门禁为准' : '以帮手卡为准'}`;
  return unattended ? { ...columns, effect: unattendedEffect(decision.effect), final: unattendedDecisionText(decision.effect, final) } : { ...columns, effect: decision.effect, final };
}

/** “看帮手怎么干活”那张只读的图：第四关的循环，标出帮手的消息从哪来、交回什么。 */
export const HELPER_LOOP: readonly { title: string; text: string }[] = Object.freeze([
  { title: '帮手的消息', text: '一开始只有三样：工牌（系统提示）、派活单、她点名带上的记忆（原文）。看不到她和站长的对话。' },
  { title: '打电话', text: '把消息交给模型。每打一次，扣帮手卡上的一次电话，也扣这趟运行的总次数。' },
  { title: '要用工具？', text: '只能用钥匙里的工具。每个请求先过她的门禁，再过帮手卡上的，两道都放行才执行。结果放回帮手的消息，再打电话。' },
  { title: '交回', text: '不再要工具了，最后一次回复就是交回给她的话（最多 1,500 字）。电话次数用完、工作台放不下、出错、超时，交回“没办成”和原因。' },
]);
