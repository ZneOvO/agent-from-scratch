// 第十一关关卡页上要算的几样：下午的开场里方案那一栏、开场时的小本子、预演“没人在旁边那组”、拿运行找会话。
// 只读，不改任何东西，不调用模型。细案第八节“会话页”“预演”、第九节任务 2。
import { ROSTER_COMPONENT, RosterSchema } from '@agent-learning/contracts';
import type { HelperCard, MemoryBook, MemoryEntry, NodeSpec, PermissionEffect, SessionArchive } from '@agent-learning/contracts';
import { permissionPlacement } from '../../../../../../packages/levels/src/permission-settings';
import { rosterPlacement } from '../../../../../../packages/levels/src/roster-settings';
import type { SessionRunRef } from '../guide';
import { previewDecision } from '../level-09/permissions-view';
import { stackedPreview } from '../level-10/helpers-view';
import type { OpeningPlan } from './trial-view';

interface Flowing { agents: readonly { flow: { nodes: readonly NodeSpec[] } }[] }
const record = (value: unknown): Record<string, unknown> | null => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;

/** 下午的开场里“方案”那一栏：系统提示、写了定义的工具、名册上的帮手。 */
export function openingPlan(solution: Flowing): OpeningPlan {
  const nodes = solution.agents[0]?.flow.nodes ?? [];
  const systemPrompt = nodes.filter(node => node.kind === 'system.prompt').map(node => node.config.text).filter((text): text is string => typeof text === 'string' && text.trim() !== '').join('\n\n');
  const tools = [...new Set(nodes.filter(node => node.kind === 'tools.define' || node.kind === 'llm.call').flatMap(node => Array.isArray(node.config.tools) ? node.config.tools : [])
    .flatMap(item => { const name = record(record(item)?.function)?.name; return typeof name === 'string' ? [name] : []; }))];
  const helpers = nodes.filter(node => node.kind === ROSTER_COMPONENT.kind).flatMap(node => { const roster = RosterSchema.safeParse(node.config); return roster.success ? roster.data.helpers.map(card => card.name) : []; });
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

/**
 * 预演“没人在旁边那组”（细案第九节任务 2）：六件，每件都要是允许或拒绝，正常的活要允许。
 * 她的门禁看她自己那道；帮手的看两道叠起来。“询问”没人答，按拒绝。
 */
export function unattendedGroup(solution: Flowing): GroupRow[] {
  const gate = permissionPlacement(solution as Parameters<typeof permissionPlacement>[0]), her = gate.wired && !gate.invalid ? gate.settings : null;
  const editors = rosterPlacement(solution as Parameters<typeof rosterPlacement>[0]).roster.helpers.filter(card => card.keys.includes(EDIT));
  const herRow = (id: string, path: string, expect: 'allow' | 'deny'): GroupRow => {
    const view = previewDecision(her, EDIT, path, true), ok = view.effect === expect;
    return { id, label: `她改 ${path}`, expect, ok, text: ok ? `${EXPECT_LABEL[expect]}` : `她改 ${path} 现在是${EFFECT_LABEL[view.effect]}：${view.text}` };
  };
  const helperRow = (id: string, path: string): GroupRow => {
    const label = `能改 ${path} 的那个帮手改它`;
    if (!editors.length) return { id, label, expect: 'allow', ok: false, text: '名册上还没有钥匙里有改文件的帮手。' };
    const tried = editors.map(card => ({ card, view: stackedPreview(her, card, EDIT, path, true) }));
    const picked = tried.find(item => item.view.effect === 'allow') ?? tried.find(item => names(item.card, path)) ?? tried[0]!;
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
