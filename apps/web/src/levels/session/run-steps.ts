// “最近一次运行，每次递给她多少”：一次运行里每次叫模型用了多少、它前面那批工具读的是什么、半路在哪里压缩过。
// 只读存下的记录，给“上下文”面板和引导里照记录写的那几句用。数字和面板别处一样去掉了思考。
import { applyCompaction, isHelperAgent, ModelRequestSchema, ModelResponseSchema } from '@agent-learning/contracts';
import type { Message, ModelRequest, SessionArchive } from '@agent-learning/contracts';
import { contextUsage, withoutReasoning } from '../../context/context-usage';
import type { ContextPartId } from '../../context/context-usage';

/** 一次普通调用。number 从 1 数，写摘要的那次不算。 */
export interface RunCallStep {
  readonly kind: 'call'; readonly callId: string; readonly number: number;
  /** 这次递给她的一共多少 token。服务商没报就是按字数估的，estimated 为 true。 */
  readonly tokens: number; readonly estimated: boolean;
  /** 超出了教学窗口：这次运行就停在这里。 */
  readonly over: boolean;
  /** 这次调用前面那批工具结果读的网页地址，按先后。 */
  readonly readUrls: readonly string[];
  /** 各部分按估的 token 分到的数。 */
  readonly parts: Readonly<Partial<Record<ContextPartId, number>>>;
}
/** 半路自动压缩的那一次。before、after 是课程按字数估的。readUrls：压缩之前刚读进来、还没来得及递给她的那批网页。 */
export interface RunCompactionStep { readonly kind: 'compaction'; readonly callId: string; readonly before: number; readonly after: number; readonly readUrls: readonly string[] }
export type RunStep = RunCallStep | RunCompactionStep;

const WINDOW_EXCEEDED = 'CONTEXT_WINDOW_EXCEEDED';
type Evidence = SessionArchive['evidence'][number];
const agentOf = (item: Evidence) => { const record: unknown = item.content.record, id = record && typeof record === 'object' && !Array.isArray(record) ? Reflect.get(record, 'agentId') : null; return typeof id === 'string' ? id : null; };
const requestsOf = (archive: SessionArchive) => archive.evidence.filter(item => item.envelope.payload.kind === 'request' && item.envelope.payload.callId !== null && !isHelperAgent(agentOf(item)));
/** 工具结果里写的网页地址（read_webpage 的 sourceUrl）。不是网页就没有。 */
export function readUrlOf(content: string): string | null {
  try { const value: unknown = JSON.parse(content), url = value && typeof value === 'object' && !Array.isArray(value) ? Reflect.get(value, 'sourceUrl') : null; return typeof url === 'string' ? url : null; } catch { return null; }
}
/** 最近一次有台阶可看的运行：叫过模型、回答存下了的，或者一上来就超出窗口停下的。正在跑的那次优先。 */
export function lastSteppedRun(archive: SessionArchive): string | null {
  const requested = requestsOf(archive).at(-1)?.envelope.payload.runId ?? null, order = (runId: string) => archive.reports.findIndex(report => report.runId === runId);
  if (requested && order(requested) < 0) return requested;
  const stopped = archive.reports.findLast(report => report.diagnostics.some(item => item.code === WINDOW_EXCEEDED))?.runId ?? null;
  return stopped && (!requested || order(stopped) > order(requested)) ? stopped : requested;
}
/** 这次运行是不是超出窗口停下的。 */
export const stoppedByWindow = (report: SessionArchive['reports'][number]) => report.diagnostics.find(item => item.code === WINDOW_EXCEEDED) ?? null;
/**
 * 超出窗口停下的那一次用了多少。它的回答没存，请求也就没进存档：数在会话的“上一次用量”里，后来又叫过模型就只剩停下时那句话里的数。
 * 没有这一次、读不出来是 null。
 */
export function stoppedUsage(archive: SessionArchive, runId: string): { readonly callId: string; readonly tokens: number; readonly estimated: boolean } | null {
  const report = archive.reports.find(item => item.runId === runId), stopped = report && stoppedByWindow(report);
  if (!stopped) return null;
  const usage = archive.context?.usage, mine = usage && usage.runId === runId && !requestsOf(archive).some(item => item.envelope.payload.callId === usage.callId) ? usage : null, said = /([\d,]+) token，超过了教学窗口/.exec(stopped.message)?.[1];
  const tokens = mine ? mine.inputTokens ?? mine.estimatedInputTokens : said ? Number(said.replaceAll(',', '')) : null;
  return tokens !== null && Number.isFinite(tokens) ? { callId: mine?.callId ?? `${runId}:over`, tokens, estimated: mine ? mine.inputTokens === null : stopped.message.includes('按字数估') } : null;
}
/**
 * 超出窗口停下的那一次递过去的东西：照这次运行里前一次递的，加上后来存下的那几段拼回来。前一次没有（一上来就放不下）、
 * 或者中间自动压缩过，就照存下的对话和摘要拼。各部分有什么是准的，先后不一定和真的一样。系统提示都找不到是 null。
 */
export function stoppedRequest(archive: SessionArchive, runId: string): Pick<ModelRequest, 'messages' | 'tools'> | null {
  const order = (id: string) => archive.reports.findIndex(report => report.runId === id), at = order(runId), report = archive.reports[at];
  if (!report) return null;
  const stored = requestsOf(archive), own = stored.findLast(item => item.envelope.payload.runId === runId), near = own ?? stored.findLast(item => order(item.envelope.payload.runId) < at) ?? stored[0], parsed = ModelRequestSchema.safeParse(near?.content.request);
  if (!parsed.success) return null;
  const { messages, tools } = parsed.data, { groups } = archive.history, records = archive.context?.compactions ?? [];
  const midway = records.filter(record => record.runId === runId && record.trigger === 'automatic').sort((a, b) => a.createdAt.localeCompare(b.createdAt)).at(-1), carried = !!own && (!midway || messages.some(message => message.content?.includes(midway.summary)));
  if (carried) {
    const from = groups.findIndex(group => group.runId === runId && group.callId === own.envelope.payload.callId), after = from < 0 ? [] : groups.slice(from).filter(group => group.runId === runId);
    return { tools, messages: [...messages, ...after.flatMap((group, index) => index ? group.messages : group.messages.slice(Math.max(0, group.messages.findIndex(message => message.role === 'assistant'))))] };
  }
  const applied = archive.context?.applied.map(id => records.find(record => record.compactionId === id)).findLast(record => record && record.createdAt <= report.createdAt);
  const view = applyCompaction(groups.filter(group => { const index = order(group.runId); return index >= 0 && index <= at; }), midway ?? applied ?? null).messages;
  const task: Message[] = archive.inputs.filter(input => input.consumedByRunId === runId && !view.some(message => message.role === 'user' && message.content === input.text)).map(input => ({ role: 'user', content: input.text }));
  return { tools, messages: [...messages.filter(message => message.role === 'system'), ...view, ...task] };
}
const urlsIn = (messages: readonly { role: string; content?: string | null }[]) => messages.slice(messages.findLastIndex(message => message.role !== 'tool') + 1).flatMap(message => { const url = readUrlOf(message.content ?? ''); return url ? [url] : []; });
/**
 * 这次运行的台阶，按先后。记录读不出来的那一次跳过。
 * 存下来的只有回答被保存的调用。超出窗口的那一次回答没存，它的用量在会话的“上一次用量”里（后来又叫过模型就只剩停下时那句话里的数），
 * 读的是这次运行最后存下的那批工具结果。半路自动压缩的那次不在这些记录里，按“哪一次调用开始带着这份摘要”排进去。
 */
export function runSteps(archive: SessionArchive, runId: string, windowTokens: number): RunStep[] {
  const steps: RunStep[] = [], summaries: (readonly string[])[] = [];
  for (const item of requestsOf(archive).filter(item => item.envelope.payload.runId === runId)) {
    const callId = item.envelope.payload.callId!, request = ModelRequestSchema.safeParse(item.content.request);
    if (!request.success) continue;
    const response = ModelResponseSchema.safeParse(archive.evidence.find(other => other.envelope.payload.kind === 'call' && other.envelope.payload.callId === callId)?.content.response);
    const plain = withoutReasoning({ request: request.data, usage: response.success ? response.data.usage : null, firstRequest: request.data }), usage = contextUsage(plain.request, plain.usage);
    steps.push({ kind: 'call', callId, number: steps.length + 1, tokens: usage.inputTokens, estimated: usage.estimated, over: usage.inputTokens > windowTokens, readUrls: urlsIn(request.data.messages), parts: Object.fromEntries(usage.parts.map(part => [part.id, part.tokens])) });
    summaries.push(request.data.messages.map(message => message.content ?? ''));
  }
  // 超出窗口停下的那一次。
  const stopped = stoppedUsage(archive, runId);
  if (stopped) steps.push({ kind: 'call', ...stopped, number: steps.length + 1, over: true, readUrls: urlsIn(archive.history.groups.findLast(group => group.runId === runId)?.messages ?? []), parts: {} });
  // 半路自动压缩：排在第一个带着这份摘要的调用前面；后面没再存下调用，就排在超出的那一次前面或者最后。
  const records = (archive.context?.compactions ?? []).filter(record => record.runId === runId && record.trigger === 'automatic').sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  for (const record of records) {
    const found = summaries.findIndex(contents => contents.some(content => content.includes(record.summary))), callId = found >= 0 ? steps.filter(step => step.kind === 'call')[found]!.callId : null;
    const at = callId ? steps.findIndex(step => step.callId === callId) : stopped && steps.at(-1)?.kind === 'call' && (steps.at(-1) as RunCallStep).over ? steps.length - 1 : steps.length;
    // 压缩之前那次调用请求的工具结果：没留在近期内容里的，后一次调用的末尾看不到了，记在这一行；留着的就算在后一次调用上。
    const previous = steps.slice(0, at).findLast(step => step.kind === 'call'), next = steps[at];
    const readUrls = previous && !(next?.kind === 'call' && !next.over && next.readUrls.length) ? urlsIn(archive.history.groups.find(group => group.runId === runId && group.callId === previous.callId)?.messages ?? []) : [];
    if (next?.kind === 'call' && next.over && readUrls.length) steps[at] = { ...next, readUrls: [] };
    steps.splice(at, 0, { kind: 'compaction', callId: record.callId, before: record.estimatedTokens.before, after: record.estimatedTokens.after, readUrls });
  }
  let number = 0;
  return steps.map(step => step.kind === 'call' ? { ...step, number: ++number } : step);
}
