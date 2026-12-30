// 第十关会话页上帮手那几块要显示的东西：时间线、次数条、各人的上下文、派活单和交回、帮手自己的消息。细案第八节“会话页”。
// 全部从存档里读（运行报告里的帮手记录、调用记录、发给模型的消息），不调用模型。帮手的调用记录 agentId 以 helper- 开头。
import { DELEGATE_TOOL, delegateArguments, HELPER_STATUS_LABEL, isHelperAgent, ModelResponseSchema, SessionConfigurationSnapshotSchema, SUBAGENT_LIMITS } from '@agent-learning/contracts';
import type { DelegateArguments, DisplayEvent, HelperRun, HelperStatus, RunReport, SessionArchive, SessionConfigurationSnapshot } from '@agent-learning/contracts';
import { evidenceConfiguration } from '../../../../../../packages/authoring/src';
import { stoppedUsage } from '../run-steps';

type Evidence = SessionArchive['evidence'][number];
const object = (value: unknown): Record<string, unknown> | null => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;

/** 一条存档记录是谁的调用：调用记录上的 agentId。旧记录没有就是 null（算她的）。 */
export function evidenceAgentId(item: Evidence): string | null {
  const id = object(item.content.record)?.agentId;
  return typeof id === 'string' ? id : null;
}
export const isHelperEvidence = (item: Evidence) => isHelperAgent(evidenceAgentId(item));
/** 她自己发给模型的那些请求（不算帮手的）。“查看每次发给模型的消息”和“上下文”的时间轴用。 */
export const herRequests = (archive: SessionArchive) => archive.evidence.filter(item => item.envelope.payload.kind === 'request' && !isHelperEvidence(item));
/** 一个帮手每次叫模型，按先后排。点时间线上帮手那一行时看。这些不进她的消息，存的是原样的调用记录（kind 'call'）。 */
export const helperRequests = (archive: SessionArchive, agentId: string) => archive.evidence.filter(item => item.envelope.payload.kind === 'call' && evidenceAgentId(item) === agentId && object(item.content.record)?.kind === 'model');
/** 调用记录里存的请求是 { binding, request }，“实际发送消息”要的是里面那份发给模型的请求。 */
export function helperRequestContent(item: Evidence): Evidence['content'] {
  const request = object(item.content.request)?.request;
  return { ...item.content, request: (request ?? null) as Evidence['content'][string] };
}
/** 实时轨迹里的事件是不是帮手的。帮手的事件带着她的 id（parentAgentId）。 */
export const isHelperEvent = (event: Pick<DisplayEvent, 'agentId' | 'parentAgentId'>) => Boolean(event.parentAgentId) || isHelperAgent(event.agentId);

/** 派过帮手的运行，最新的在前。 */
export const helperReports = (archive: SessionArchive): RunReport[] => archive.reports.filter(report => (report.helpers?.length ?? 0) > 0).reverse();

// ---- 名字 ----

/** 工具在页面上的中文名。 */
export const TOOL_LABEL: Readonly<Record<string, string>> = Object.freeze({
  read_webpage: '读网页', read_skill: '读手册', remember: '记下', revise: '改一条', forget: '划掉',
  list_files: '看文件列表', read_file: '读文件', run_tests: '跑测试', edit_file: '改文件', delete_file: '删文件', [DELEGATE_TOOL]: '派发子代理',
});
export const toolLabel = (tool: string) => TOOL_LABEL[tool] ?? tool;
/** 时间线上一行的名字。同一个帮手这趟派了第二次（重派），后面写“第 2 次”。 */
export function helperRowNames(helpers: readonly HelperRun[]): string[] {
  const seen = new Map<string, number>();
  return helpers.map(run => { const n = (seen.get(run.helper) ?? 0) + 1; seen.set(run.helper, n); return n > 1 ? `「${run.helper}」第 ${n} 次` : `「${run.helper}」`; });
}

// ---- 时间线 ----

/** asked 是停下来等您点头的那一段：画得出来，不算进运行时长。 */
export type TimelineBarKind = 'model' | 'tool' | 'queued' | 'asked';
export interface TimelineBar { kind: TimelineBarKind; start: number; end: number; label: string }
export interface TimelineRow {
  /** 'her'，或者帮手的 agentId。 */
  id: string; name: string;
  status: HelperStatus | null; statusLabel: string;
  /** 被停下的标一个叉，画在这一行结束的地方。 */
  stopped: boolean; end: number;
  bars: TimelineBar[];
  run: HelperRun | null;
}
/** total 是图从头到尾多长；ran 是这次运行多久，等您点头的 waited 不算在内。 */
export interface RunTimeline { runId: string; total: number; ran: number; waited: number; rows: TimelineRow[] }
interface Span { start: number; end: number }

/** 短过这么久的空当不算在等您：两次调用中间本来就隔着几毫秒。 */
const SHORTEST_WAIT = 500;
/** 帮手记的时间和调用记的时间，前后差这么一点算同一刻。 */
const SAME_MOMENT = 100;
/** 几段合成不重叠的几段，按先后。 */
function joined(spans: readonly Span[]): Span[] {
  const result: Span[] = [];
  for (const { start, end } of [...spans].sort((a, b) => a.start - b.start)) { const last = result.at(-1); if (last && start <= last.end) last.end = Math.max(last.end, end); else result.push({ start, end }); }
  return result;
}
/** 几段中间的空当。 */
const gaps = (spans: readonly Span[], until?: number): Span[] => joined(until === undefined ? spans : [...spans, { start: until, end: until }]).flatMap((span, at, all) => at && span.start - all[at - 1]!.end >= SHORTEST_WAIT ? [{ start: all[at - 1]!.end, end: span.start }] : []);
/**
 * 帮手的排队、开始、交回记的是运行时长，等您的时间没算；叫模型、用工具记的是钟点。画在一张图上，要先换成钟点。
 * 正好落在等您的那一段里的，分不清是哪一刻，照 near（他自己离得最近的那次调用）定。
 */
function onClock(waits: readonly Span[], ms: number, near = 0): number {
  let at = ms;
  for (const { start, end } of waits) {
    if (at < start - SAME_MOMENT) break;
    if (at <= start + SAME_MOMENT) return Math.min(Math.max(near, at), at + end - start);
    at += end - start;
  }
  return at;
}

/** 刷新断掉的那次，断的时候还没办完的帮手。 */
const CUT_LABEL: Readonly<Partial<Record<HelperStatus, string>>> = { running: '停在半路', queued: '没开始' };
/** 一趟运行一张：她一行，每个帮手一行。时间都是从运行开始数的毫秒。叫模型实心、用工具空心、排队虚线。 */
export function runTimeline(report: RunReport): RunTimeline | null {
  const helpers = report.helpers ?? [];
  if (!helpers.length) return null;
  const start = Date.parse(report.startedAt ?? report.createdAt), at = (iso: string) => Math.max(0, Date.parse(iso) - start);
  // 刷新断掉的，“结束时间”是下次打开页面补上的，和跑了多久没关系：不用它，算到最后记下的那一刻。
  const cut = report.status === 'interrupted', finished = report.endedAt && !cut ? at(report.endedAt) : null;
  /** 帮手的时间不会比这次运行还晚。 */
  const within = (ms: number) => finished === null ? ms : Math.min(ms, finished);
  // 等您点头一共多久，运行自己记着（elapsedMs 不算等您的）；是哪几段没记，照空当认：帮手一步接一步干，中间空着的就是在等您。
  // 合并副本、存记录也会空一两秒：从长的认起，凑够记着的那么久就不再认。
  const elapsed = report.budget?.elapsedMs, waited = finished === null || elapsed === undefined || finished - elapsed < SHORTEST_WAIT ? 0 : finished - elapsed;
  const spans = (agentIds: (id: string) => boolean): Span[] => report.calls.filter(call => agentIds(call.agentId)).map(call => ({ start: at(call.requestedAt), end: call.completedAt ? Math.max(at(call.requestedAt), at(call.completedAt)) : finished ?? at(call.requestedAt) }));
  let waits: Span[] = [];
  const recognised = (found: readonly Span[]) => [...found].sort((a, b) => b.end - b.start - (a.end - a.start)).filter(gap => { const next = joined([...waits, gap]); if (next.reduce((sum, wait) => sum + wait.end - wait.start, 0) > waited + SHORTEST_WAIT) return false; waits = next; return true; });
  const helperGaps = waited ? helpers.flatMap(run => gaps(spans(id => id === run.agentId), run.status === 'stopped' && run.startedAt !== null ? finished! : undefined).map(gap => ({ ...gap, id: run.agentId }))) : [], asked = recognised(helperGaps) as typeof helperGaps;
  // 谁也没在干活，又不是哪个帮手在等：是她自己在等您。
  const herWaits = waited ? recognised(gaps(spans(() => true), finished!).filter(gap => !asked.some(wait => wait.start < gap.end && gap.start < wait.end))) : [];
  const askedBars = (list: readonly Span[]) => list.map(({ start, end }): TimelineBar => ({ kind: 'asked', start, end, label: '等您点头' }));
  const callBars = (agentIds: (id: string) => boolean) => report.calls.filter(call => agentIds(call.agentId)).map((call): TimelineBar => {
    const from = at(call.requestedAt);
    return { kind: call.kind, start: from, end: call.completedAt ? Math.max(from, at(call.completedAt)) : -1, label: call.kind === 'model' ? '叫模型' : toolLabel(call.bindingId) };
  });
  const names = helperRowNames(helpers);
  const rows: TimelineRow[] = [
    { id: 'her', name: '她', status: null, statusLabel: '', stopped: report.status === 'cancelled', end: finished ?? -1, bars: [...callBars(id => !isHelperAgent(id)), ...askedBars(herWaits)], run: null },
    ...helpers.map((run, index): TimelineRow => {
      // 一直没轮到、也没记下结束的，排到最后。
      const mine = spans(id => id === run.agentId), first = Math.min(...mine.map(span => span.start)), last = Math.max(0, ...mine.map(span => span.end));
      const queuedAt = onClock(waits, run.queuedAt), queuedUntil = run.startedAt ?? run.endedAt, end = queuedUntil === null ? -1 : within(onClock(waits, queuedUntil, first));
      const bars = [...end < 0 || end > queuedAt ? [{ kind: 'queued' as const, start: queuedAt, end, label: '排队' }] : [], ...callBars(id => id === run.agentId), ...askedBars(asked.filter(wait => wait.id === run.agentId))];
      return { id: run.agentId, name: `帮手${names[index]}`, status: run.status, statusLabel: cut && CUT_LABEL[run.status] || HELPER_STATUS_LABEL[run.status], stopped: run.status === 'stopped', end: run.endedAt === null ? -1 : within(onClock(waits, run.endedAt, run.status === 'stopped' ? Infinity : last)), bars, run };
    }),
  ];
  const latest = Math.max(1, finished ?? 0, ...rows.flatMap(row => [row.end, ...row.bars.flatMap(bar => [bar.start, bar.end])]));
  // 还没结束的（-1）画到最右边。
  for (const row of rows) { if (row.end < 0) row.end = latest; for (const bar of row.bars) if (bar.end < 0) bar.end = latest; }
  return { runId: report.runId, total: latest, ran: waited ? elapsed! : latest, waited, rows };
}

// ---- 次数条 ----

export interface BudgetSegment { id: string; name: string; modelCalls: number; toolCalls: number }
export interface RunBudget {
  /** 这次运行最多叫几次模型。旧记录读不到就是 null。 */
  limit: number | null;
  /** 最后几次留给她。 */
  reserved: number;
  segments: BudgetSegment[];
  usedModelCalls: number; usedToolCalls: number; toolLimit: number | null;
}
/** 这次运行当时存下的方案和上限，没跑完的也有。旧记录读不到是 null。 */
export function runConfiguration(archive: SessionArchive, runId: string): SessionConfigurationSnapshot | null {
  for (const item of archive.evidence) {
    if (item.envelope.payload.runId !== runId) continue;
    const parsed = SessionConfigurationSnapshotSchema.safeParse(evidenceConfiguration(archive, item));
    if (parsed.success) return parsed.data;
  }
  return null;
}
/** 这次运行的上限：总共能叫几次模型、用几次工具、她的上下文窗口。 */
export function runLimits(archive: SessionArchive, runId: string): { maxModelCalls: number; maxToolCalls: number; contextWindowTokens: number | null } | null {
  const limits = runConfiguration(archive, runId)?.limits;
  return limits ? { maxModelCalls: limits.maxModelCalls, maxToolCalls: limits.maxToolCalls, contextWindowTokens: limits.contextWindowTokens ?? null } : null;
}
/** 分颜色标出她和每个帮手用了多少。总数从一个数里扣，最后 2 次留给她。 */
export function runBudget(report: RunReport, limits: { maxModelCalls: number; maxToolCalls: number } | null): RunBudget {
  const helpers = report.helpers ?? [], names = helperRowNames(helpers);
  // 请求先扣次数，再过权限检查。时间线只画实际调用，不能拿它算用量。
  const others = helpers.map((run, index) => ({
    id: run.agentId, name: names[index]!, modelCalls: run.usedModelCalls, toolCalls: run.usedToolCalls,
  }));
  const remaining = (total: number | undefined, field: 'modelCalls' | 'toolCalls', kind: 'model' | 'tool') =>
    total === undefined ? report.calls.filter(call => call.kind === kind && !isHelperAgent(call.agentId)).length
      : Math.max(0, total - others.reduce((sum, item) => sum + item[field], 0));
  const segments: BudgetSegment[] = [
    { id: 'her', name: '她', modelCalls: remaining(report.budget?.modelCalls, 'modelCalls', 'model'), toolCalls: remaining(report.budget?.toolCalls, 'toolCalls', 'tool') },
    ...others,
  ];
  return {
    limit: limits?.maxModelCalls ?? null, toolLimit: limits?.maxToolCalls ?? null, reserved: SUBAGENT_LIMITS.reservedMainModelCalls, segments,
    usedModelCalls: segments.reduce((sum, item) => sum + item.modelCalls, 0), usedToolCalls: segments.reduce((sum, item) => sum + item.toolCalls, 0),
  };
}

// ---- 各人的上下文 ----

export interface WorkbenchRow { id: string; name: string; maxInputTokens: number | null; windowTokens: number | null; /** 放不下，停在那一次。 */ over: boolean }
/** 每人一条：一次最多递过去多少 token，窗口多大。帮手的窗口单独算（20,000）。她放不下、停掉的那次也算。 */
export function runWorkbench(archive: SessionArchive, report: RunReport, windowTokens: number | null): WorkbenchRow[] {
  const helpers = report.helpers ?? [], names = helperRowNames(helpers);
  const herInputs = archive.evidence.filter(item => item.envelope.payload.runId === report.runId && item.envelope.payload.kind === 'call' && !isHelperEvidence(item)).flatMap(item => {
    const response = ModelResponseSchema.safeParse(item.content.response);
    return response.success && response.data.usage?.inputTokens != null ? [response.data.usage.inputTokens] : [];
  });
  const stopped = stoppedUsage(archive, report.runId); if (stopped) herInputs.push(stopped.tokens);
  const row = (id: string, name: string, maxInputTokens: number | null, windowTokens: number | null, over = false): WorkbenchRow => ({ id, name, maxInputTokens, windowTokens, over: over || maxInputTokens !== null && windowTokens !== null && maxInputTokens > windowTokens });
  return [
    row('her', '她', herInputs.length ? Math.max(...herInputs) : null, windowTokens, !!stopped),
    ...helpers.map((run, index) => row(run.agentId, names[index]!, run.maxInputTokens, run.windowTokens)),
  ];
}

// ---- 派活单和交回 ----

/** 她的消息里的一个派活请求，读成一张派活单。不是派活、参数读不出来就是 null（照普通工具请求显示）。 */
export function delegateSlip(tool: string, args: string): DelegateArguments | null {
  return tool === DELEGATE_TOOL ? delegateArguments(args) : null;
}
export interface DelegateReturn {
  helper: string; done: boolean;
  /** 办完是帮手交回的话；没办成是原因。 */
  text: string;
  /** 没办成时平台照记录写的“做过”。 */
  did: string[];
  used: { calls: number; tools: number } | null;
  maxInputTokens: number | null;
  /** 改程序的帮手：办完时改了哪些文件、“合并”那一项；没办成时副本里改过哪些文件。别的帮手没有。 */
  changed: string[]; merge: string | null;
}
/** 她收到的一条工具结果，是帮手交回的就读出来。以前存的写着“电话”“工作台最多”，照样读得出来。 */
export function delegateReturn(content: string): DelegateReturn | null {
  let value: unknown;
  try { value = JSON.parse(content); } catch { return null; }
  const record = object(value), helper = record?.['帮手'], state = record?.['状态'];
  if (!record || typeof helper !== 'string' || (state !== '办完' && state !== '没办成')) return null;
  const used = object(record['用了']), calls = used?.['叫模型'] ?? used?.['电话'], tools = used?.['工具'], did = record['做过'], most = record['上下文最多'] ?? record['工作台最多'];
  const text = state === '办完' ? record['交回'] : record['原因'], changed = state === '办完' ? record['改了'] : record['改过'], merge = record['合并'];
  return {
    helper, done: state === '办完', text: typeof text === 'string' ? text : '',
    did: Array.isArray(did) ? did.filter((item): item is string => typeof item === 'string') : [],
    used: typeof calls === 'number' && typeof tools === 'number' ? { calls, tools } : null,
    maxInputTokens: typeof most === 'number' ? most : null,
    changed: Array.isArray(changed) ? changed.filter((item): item is string => typeof item === 'string') : [],
    merge: typeof merge === 'string' ? merge : null,
  };
}

// ---- 运行中 ----

/** 正在跑时，每个帮手最新的样子（helper.updated 事件里最后一条）。 */
export function liveHelpers(events: readonly DisplayEvent[]): HelperRun[] {
  const latest = new Map<string, HelperRun>();
  for (const event of events) {
    if (event.type !== 'helper.updated') continue;
    const run = object(event.payload);
    if (run && typeof run.agentId === 'string' && typeof run.helper === 'string' && typeof run.status === 'string') latest.set(run.agentId, run as unknown as HelperRun);
  }
  return [...latest.values()];
}
