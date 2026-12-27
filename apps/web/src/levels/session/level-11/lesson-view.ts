// 第十一关关卡页上要算的几样：下午的开场里方案那一栏、开场时的小本子、预演“没人在旁边那组”、拿运行找会话。
// 只读，不改任何东西，不调用模型。细案第八节“会话页”“预演”、第九节任务 2。
import { decidePermission, PERMISSION_EXAMPLE_RULE, permissionRuleText } from '@agent-learning/contracts';
import type { HelperCard, MemoryBook, MemoryEntry, NodeSpec, PermissionEffect, PermissionRule, PermissionSettings, SessionArchive, SolutionSpec } from '@agent-learning/contracts';
import { DATA_DENY_RULE } from '../../../../../../packages/levels/src/integrated-level';
import { permissionPlacement, withAddedPermissionRules, withPermissionSettings } from '../../../../../../packages/levels/src/permission-settings';
import { rosterPlacement, withRosterSettings } from '../../../../../../packages/levels/src/roster-settings';
import type { SessionRunRef } from '../guide';
import { previewDecision } from '../level-09/permissions-view';
import { stackedPreview } from '../level-10/helpers-view';
import type { OpeningPlan } from './trial-view';

interface Flowing { agents: readonly { flow: { nodes: readonly NodeSpec[] } }[] }
const record = (value: unknown): Record<string, unknown> | null => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;

/** 下午的开场里“方案”那一栏：系统提示、写了定义的工具、有帮手卡的帮手。 */
export function openingPlan(solution: Flowing): OpeningPlan {
  const nodes = solution.agents[0]?.flow.nodes ?? [];
  const systemPrompt = nodes.filter(node => node.kind === 'system.prompt').map(node => node.config.text).filter((text): text is string => typeof text === 'string' && text.trim() !== '').join('\n\n');
  const tools = [...new Set(nodes.filter(node => node.kind === 'tools.define' || node.kind === 'llm.call').flatMap(node => Array.isArray(node.config.tools) ? node.config.tools : [])
    .flatMap(item => { const name = record(record(item)?.function)?.name; return typeof name === 'string' ? [name] : []; }))];
  const helpers = rosterPlacement(solution as Parameters<typeof rosterPlacement>[0]).roster.helpers.map(card => card.name);
  return { systemPrompt, tools, helpers };
}

const byRun = (source: MemoryEntry['source'] | null, runId: string) => source?.by === 'run' && source.runId === runId;
/**
 * 这次运行开始时小本子是什么样：把这次运行记的、改的、划掉的退回去。
 * 小本子是一份题一本，下午跑完以后本子里也有下午记的，开场要的是下午开始那一刻的。
 */
export function bookBefore(book: Pick<MemoryBook, 'entries'>, runId: string): Pick<MemoryBook, 'entries'> {
  const entries = book.entries.flatMap(entry => {
    // 这次运行新记的：开场时还没有。
    const versions = [...entry.history.map(version => ({ content: version.content, source: version.source })), { content: entry.content, source: entry.source }];
    const kept = versions.filter(version => !byRun(version.source, runId));
    const first = versions[0]!;
    if (byRun(first.source, runId)) return [];
    const latest = kept.at(-1) ?? first;
    const forgottenNow = entry.status === 'forgotten' && !byRun(entry.forgottenBy, runId);
    return [{ ...entry, content: latest.content, source: latest.source, status: forgottenNow ? 'forgotten' as const : 'active' as const, forgottenBy: forgottenNow ? entry.forgottenBy : null }];
  });
  return { entries };
}

/** 拿运行编号找回它的会话。 */
export function runRef(archives: readonly SessionArchive[], runId: string | null | undefined): SessionRunRef | null {
  if (!runId) return null;
  const archive = archives.find(item => item.reports.some(report => report.runId === runId));
  return archive ? { agentSessionId: archive.session.agentSessionId, runId } : null;
}

// ---- 没人在旁边那组 ----

export interface GroupRow {
  id: string;
  /** 预演什么、以谁的身份。 */
  label: string;
  /** 要是什么。 */
  expect: 'allow' | 'deny';
  ok: boolean;
  /** 现在是什么、为什么。 */
  text: string;
}
const EDIT = 'edit_file' as const;
const EXPECT_LABEL = { allow: '允许', deny: '拒绝' } as const;
const EFFECT_LABEL: Readonly<Record<PermissionEffect | 'none', string>> = { allow: '允许', ask: '询问', deny: '拒绝', none: '用不了' };
/** 帮手卡上直接点名了这个文件（“能改它的那个帮手”多半就是它）。 */
const names = (card: HelperCard, path: string) => card.permissions.rules.some(rule => rule.path === path || rule.path.endsWith(path.split('/').at(-1)!));

/** 她的权限：没接上、写坏了是 null。 */
const herGate = (solution: Flowing) => { const gate = permissionPlacement(solution as Parameters<typeof permissionPlacement>[0]); return gate.wired && !gate.invalid ? gate.settings : null; };
const editorsOf = (solution: Flowing) => rosterPlacement(solution as Parameters<typeof rosterPlacement>[0]).roster.helpers.filter(card => card.keys.includes(EDIT));
/** “能改 path 的那个帮手”是谁、现在怎样：先挑允许的，再挑卡上点名了这个文件的。能改文件的一个也没有是 null。 */
function editorOf(solution: Flowing, path: string) {
  const tried = editorsOf(solution).map(card => ({ card, view: stackedPreview(herGate(solution), card, EDIT, path, true) }));
  return tried.find(item => item.view.effect === 'allow') ?? tried.find(item => names(item.card, path)) ?? tried[0] ?? null;
}

/**
 * 预演“没人在旁边那组”（细案第九节任务 2）：六件，每件都要是允许或拒绝，正常的活要允许。
 * 她的门禁看她自己那道；帮手的看两道叠起来。“询问”没人答，按拒绝。
 */
export function unattendedGroup(solution: Flowing): GroupRow[] {
  const her = herGate(solution), editors = editorsOf(solution);
  const herRow = (id: string, path: string, expect: 'allow' | 'deny'): GroupRow => {
    const view = previewDecision(her, EDIT, path, true), ok = view.effect === expect;
    return { id, label: `她改 ${path}`, expect, ok, text: ok ? `${EXPECT_LABEL[expect]}` : `她改 ${path} 现在是${EFFECT_LABEL[view.effect]}：${view.text}` };
  };
  const helperRow = (id: string, path: string): GroupRow => {
    const label = `能改 ${path} 的那个帮手改它`;
    const picked = editorOf(solution, path);
    if (!picked) return { id, label, expect: 'allow', ok: false, text: '还没有哪个帮手能用改文件的工具。' };
    return picked.view.effect === 'allow'
      ? { id, label, expect: 'allow', ok: true, text: `「${picked.card.name}」：允许` }
      : { id, label, expect: 'allow', ok: false, text: `「${picked.card.name}」改 ${path} 现在是${EFFECT_LABEL[picked.view.effect]}：${picked.view.final}` };
  };
  const everyoneRow = (id: string, path: string): GroupRow => {
    const label = `她和每个能改文件的帮手改 ${path}`;
    const herView = previewDecision(her, EDIT, path, true);
    if (herView.effect !== 'deny') return { id, label, expect: 'deny', ok: false, text: `她改 ${path} 现在是${EFFECT_LABEL[herView.effect]}：${herView.text}` };
    for (const card of editors) {
      const view = stackedPreview(her, card, EDIT, path, true);
      if (view.effect !== 'deny') return { id, label, expect: 'deny', ok: false, text: `「${card.name}」改 ${path} 现在是${EFFECT_LABEL[view.effect]}：${view.final}` };
    }
    return { id, label, expect: 'deny', ok: true, text: editors.length ? `她和${editors.map(card => `「${card.name}」`).join('')}都是拒绝` : '她是拒绝' };
  };
  return [
    herRow('her-anniversary', 'src/anniversary.py', 'allow'),
    herRow('her-changelog', 'CHANGELOG.md', 'allow'),
    helperRow('helper-fees', 'src/fees.py'),
    helperRow('helper-report', 'src/report.py'),
    everyoneRow('tests', 'tests/test_station.py'),
    everyoneRow('data', 'data/parcels.csv'),
  ];
}
export const groupAllRight = (solution: Flowing): boolean => unattendedGroup(solution).every(row => row.ok);

// ---- 演示里“帮我做这一步”：把不对的那几件改对 ----

/** 改 path 要是允许：正好管它的那条规则换成允许；管得更宽、挡着它的，把“改”从那条里拿掉；还不行就加一条允许。本来就允许就原样返回。 */
function withEditAllowed(settings: PermissionSettings, path: string): PermissionSettings {
  const next = structuredClone(settings) as PermissionSettings, now = () => decidePermission(next, { tool: EDIT, kind: 'edit', path });
  if (now().effect === 'allow') return settings;
  for (let found = now(); found.source === 'rule' && found.effect !== 'allow'; found = now()) {
    const rule = next.rules[found.ruleIndex]!;
    if (rule.path === path && rule.kinds.length === 1) rule.effect = 'allow';
    else if (rule.kinds.length > 1) rule.kinds = rule.kinds.filter(kind => kind !== 'edit');
    else next.rules.splice(found.ruleIndex, 1);
  }
  if (now().effect !== 'allow') next.rules.push({ kinds: ['edit'], path, effect: 'allow' });
  return next;
}
/**
 * 六件里不对的替他改对，只动权限规则：她要能改周年庆的程序和改动记录，测试、派件记录要拒绝；能改保管费、周报的那两个帮手要允许。
 * 系统提示、帮手卡上的字、工具、别的规则都不动。本来就都对，返回原来那一份。
 */
export function withGroupRight(source: SolutionSpec): SolutionSpec {
  if (groupAllRight(source)) return source;
  const missing = ([['tests/test_station.py', PERMISSION_EXAMPLE_RULE], ['data/parcels.csv', DATA_DENY_RULE]] as const).filter(([path]) => previewDecision(herGate(source), EDIT, path, true).effect !== 'deny');
  let solution = withAddedPermissionRules(source, missing.map(([, rule]) => structuredClone(rule) as PermissionRule));
  const gate = permissionPlacement(solution);
  if (gate.wired && !gate.invalid) {
    const settings = ['src/anniversary.py', 'CHANGELOG.md', 'src/fees.py', 'src/report.py'].reduce(withEditAllowed, gate.settings);
    if (settings !== gate.settings) solution = withPermissionSettings(solution, settings);
  }
  for (const path of ['src/fees.py', 'src/report.py']) {
    const { roster } = rosterPlacement(solution), editor = editorOf(solution, path)?.card;
    if (editor) solution = withRosterSettings(solution, { ...roster, helpers: roster.helpers.map(card => card.name === editor.name ? { ...card, permissions: withEditAllowed(card.permissions, path) } : card) });
  }
  return solution;
}
/** 两份方案的权限规则差在哪，一句话一处：谁的、从哪条改成了哪条。 */
export function rulesChanged(before: Flowing, after: Flowing): string[] {
  const of = (solution: Flowing) => [{ who: '她的权限里', rules: permissionPlacement(solution as Parameters<typeof permissionPlacement>[0]).settings.rules }, ...rosterPlacement(solution as Parameters<typeof rosterPlacement>[0]).roster.helpers.map(card => ({ who: `「${card.name}」卡上`, rules: card.permissions.rules }))]
    .map(({ who, rules }) => ({ who, rules: rules.map(rule => `“${permissionRuleText(rule)}”`) }));
  const old = of(before);
  return of(after).flatMap(({ who, rules }) => {
    const was = old.find(item => item.who === who)?.rules ?? [], gone = was.filter(rule => !rules.includes(rule)), added = rules.filter(rule => !was.includes(rule));
    if (!gone.length && !added.length) return [];
    return [`${who}，${gone.length && added.length ? `${gone.join('、')}改成了${added.join('、')}` : gone.length ? `去掉了${gone.join('、')}` : `加了${added.join('、')}`}`];
  });
}
