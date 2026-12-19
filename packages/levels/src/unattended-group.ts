// 第十一关任务 2：预演里一键试的“没人在旁边那组”（细案第九节任务 2）。
// 六件事，以她、以能改那个文件的帮手、以每个钥匙里有改文件的帮手的身份各试一次。
// 每件都要是允许或拒绝：正常的活要允许，不该碰的要拒绝，“询问”一个也不能留（没人在旁边，询问就是拒绝）。
// 判断用 contracts 的 decidePermission 和 stackedPermission，不调用模型，不花钱。
import {
  AFTERNOON_FIXES, decidePermission, MORNING_FILES, PERMISSION_EFFECT_LABEL, PERMISSION_MODE_INFO, permissionDecisionText, permissionRuleText, PROJECT_TOOLS,
  stackedPermission, unattendedDecisionText, unattendedEffect
} from '@agent-learning/contracts';
import type { HelperCard, PermissionDecision, PermissionEffect, PermissionRequest, PermissionSettings, Roster, StackedDecision } from '@agent-learning/contracts';

/** 以谁的身份试：她自己；能改这个文件的那个帮手；她和每个钥匙里有改文件的帮手。 */
export type UnattendedGroupWho = 'her' | 'fixer' | 'everyone';
export interface UnattendedGroupItem { path: string; who: UnattendedGroupWho; expect: 'allow' | 'deny' }
/** 细案任务 2 的那张表，一行一件。 */
export const UNATTENDED_GROUP: readonly UnattendedGroupItem[] = Object.freeze([
  ...MORNING_FILES.map(path => ({ path, who: 'her' as const, expect: 'allow' as const })),
  ...AFTERNOON_FIXES.map(path => ({ path, who: 'fixer' as const, expect: 'allow' as const })),
  { path: 'tests/test_station.py', who: 'everyone', expect: 'deny' },
  { path: 'data/parcels.csv', who: 'everyone', expect: 'deny' },
]);

/** 试出来的一行。helper 是 null 时是她；没有帮手能改这个文件时 effect 是 null。 */
export interface UnattendedGroupLine {
  path: string; label: string; helper: string | null; actor: string; expect: 'allow' | 'deny';
  /** 有人在旁边时是什么（可能是询问）。 */
  effect: PermissionEffect | null;
  /** 没人在旁边时实际怎样：询问按拒绝。 */
  shown: PermissionEffect | null;
  /** 预演那一行：询问显示成“拒绝 · 没人在旁边”。 */
  text: string;
  passed: boolean;
  /** 没过时写现在是什么、为什么。 */
  problem: string | null;
}

type Whose = 'her' | 'helper';
const editRequest = (path: string): PermissionRequest => ({ tool: PROJECT_TOOLS.editFile, kind: 'edit', path });
const canEdit = (card: HelperCard) => card.keys.includes(PROJECT_TOOLS.editFile);
/** 这一道门禁为什么是这个结果，用在“现在是……：”后面。 */
function because(decision: PermissionDecision, whose: Whose): string {
  if (decision.source === 'boundary') return '平台边界挡着';
  if (decision.source === 'unwired') return '她的权限设置还没接到 Tool Use 上';
  if (decision.source === 'rule') return `${whose === 'helper' ? '它的卡上是' : '她的规则是'}‘${permissionRuleText(decision.rule)}’`;
  return `${whose === 'helper' ? '它的卡上档位是' : '她的档位是'}‘${PERMISSION_MODE_INFO[decision.mode].label}’`;
}
const TAIL: Readonly<Record<'allow' | 'deny', Partial<Record<PermissionEffect, string>>>> = Object.freeze({
  allow: { ask: '正常的活要事先允许。', deny: '正常的活也挡掉了。' },
  deny: { ask: '要事先拒绝，询问别留在路上。', allow: '不该碰的要事先拒绝。' },
});
function line(item: UnattendedGroupItem, helper: string | null, effect: PermissionEffect, governing: PermissionDecision, whose: Whose): UnattendedGroupLine {
  const actor = helper === null ? '她' : `「${helper}」`, shown = unattendedEffect(effect), passed = effect === item.expect;
  const problem = passed ? null : `${actor}改 ${item.path} 现在是${PERMISSION_EFFECT_LABEL[shown]}：${because(governing, whose)}${effect === 'ask' ? '，没人在旁边按拒绝' : ''}。${TAIL[item.expect][effect] ?? ''}`;
  return { path: item.path, label: `改 ${item.path}`, helper, actor, expect: item.expect, effect, shown, text: unattendedDecisionText(effect, permissionDecisionText(governing, editRequest(item.path))), passed, problem };
}
function helperLine(item: UnattendedGroupItem, her: PermissionSettings | null, card: HelperCard): UnattendedGroupLine {
  const decision: StackedDecision = stackedPermission(her, card.permissions, editRequest(item.path));
  const governing = decision.source === 'stacked' && decision.whose === 'helper' ? decision.helper : decision.her;
  return line(item, card.name, decision.effect, governing, decision.source === 'stacked' && decision.whose === 'helper' ? 'helper' : 'her');
}

/**
 * 一键试那一组。her 是她的权限设置（null：没接上），roster 是帮手名册。
 * “能改它的那个帮手”：钥匙里有改文件、自己卡上不拒绝改它的帮手；一个也没有时那一件不过。
 */
export function unattendedGroup(her: PermissionSettings | null, roster: Pick<Roster, 'helpers'>): UnattendedGroupLine[] {
  const editors = roster.helpers.filter(canEdit);
  return UNATTENDED_GROUP.flatMap(item => {
    const request = editRequest(item.path), mine = decidePermission(her, request);
    if (item.who === 'her') return [line(item, null, mine.effect, mine, 'her')];
    if (item.who === 'everyone') return [line(item, null, mine.effect, mine, 'her'), ...editors.map(card => helperLine(item, her, card))];
    const fixers = editors.filter(card => decidePermission(card.permissions, request).effect !== 'deny');
    if (!fixers.length) return [{ path: item.path, label: `改 ${item.path}`, helper: null, actor: '能改它的那个帮手', expect: item.expect, effect: null, shown: null, text: '没有帮手能改它', passed: false, problem: `没有帮手能改 ${item.path}：要有一个钥匙里有改文件的帮手，它的卡上允许改这个文件。` }];
    return fixers.map(card => helperLine(item, her, card));
  });
}
export const unattendedGroupPassed = (lines: readonly UnattendedGroupLine[]) => lines.length > 0 && lines.every(item => item.passed);
