// 会话页的对话：存档里一组一组的消息，变成页面上一条一条的东西（session-page-spec.md 第二节）。
// 纯函数，只读存下的记录。每种东西长什么样在 SessionChat.tsx。
import { isHelperAgent, reasoningText } from '@agent-learning/contracts';
import type { Message, RunReport, SessionArchive, SessionInput } from '@agent-learning/contracts';
import { PAGE_GONE, runFailure } from '../../../api/run-failure';
import { groupTools, plainRows, toolLine } from './tool-lines';
import type { ToolGroup, ToolLine } from './tool-lines';

/** 一段话分成两半：话，和写给她的格式要求。两半接起来就是原来的整段。 */
export type FormatOf = (text: string) => readonly [words: string, format: string];
/** 从这几句里最先出现的一句起，后面都是格式要求。一句都没有就全是话。 */
export const cutAt = (...marks: readonly string[]): FormatOf => text => {
  const at = Math.min(...marks.map(mark => { const found = text.indexOf(mark); return found < 0 ? text.length : found; }));
  return [text.slice(0, at), text.slice(at)];
};
/** 她交的作品怎么认、怎么叫。没有固定格式的关没有。 */
export interface WorkReading { /** “卷子”“公告”“问答”。 */ readonly name: string; parses(raw: string): boolean }
export interface ChatRules {
  readonly formatOf?: FormatOf;
  readonly work?: WorkReading;
  /** 第七关：手册教的告示，和作品不是一种。 */
  readonly notice?: (raw: string) => NoticeCard | null;
  /** 末尾写不写“有几段没存进会话”。只有第五关写：第六关起写摘要的那次、帮手的那些，本来就不进会话。 */
  readonly countsUnsaved?: boolean;
  /** 这一关每次运行最多用几次工具。用完了停下的，照它写。 */
  readonly toolCalls?: number;
}
export interface NoticeCard { readonly title: string; readonly items: readonly { readonly point: string; readonly explain: string; readonly example: string; readonly source: string }[] }

interface Base { readonly id: string; readonly runId: string; /** 已经写进摘要里了：字变淡。 */ readonly faded: boolean }
/** 她交的东西怎么画：一段话、一张卡，或者格式不对时一行一行的字。 */
export type SaidBody =
  | { readonly as: 'words'; readonly text: string }
  | { readonly as: 'work'; readonly raw: string }
  | { readonly as: 'notice'; readonly raw: string; readonly notice: NoticeCard }
  | { readonly as: 'broken'; readonly raw: string; readonly rows: readonly string[] };
export type ChatItem =
  | Base & { readonly kind: 'user'; readonly label: '补充' | '排队的那件' | null; readonly text: string; readonly format: string; readonly inputId: string | null; readonly raw: readonly Message[]; /** 那次没跑成，这句没存进会话：整段（带格式），能填回输入框再发。 */ readonly refill?: string }
  | Base & { readonly kind: 'said'; readonly callId: string; readonly body: SaidBody; readonly reasoning: string; readonly raw: readonly Message[] }
  | Base & { readonly kind: 'tools'; readonly groups: readonly ToolGroup[]; readonly reasoning: readonly string[]; readonly raw: readonly Message[] }
  | Base & { readonly kind: 'delegate'; readonly line: ToolLine; readonly reasoning: readonly string[]; readonly raw: readonly Message[] }
  | Base & { readonly kind: 'compaction'; readonly automatic: boolean; readonly before: number; readonly after: number; readonly summary: string }
  /** 没跑完，或者您点了停止。wiring 是停在哪张卡（只有接线接错了才有）。 */
  | Base & { readonly kind: 'stopped'; readonly cancelled: boolean; readonly code: string; readonly reason: string; readonly next: string; readonly wiring: string | null }
  | Base & { readonly kind: 'end'; readonly calls: number; readonly unsaved: number };

const INPUT_LABEL = { initial: null, supplement: '补充', followUp: '排队的那件' } as const;
const reasoningOf = (message: Message): string => message.role === 'assistant' ? reasoningText(message).trim() : '';
const isFence = /^\s*(?:```[a-z]*\s*)?\{/;

/** 她说的一段，照样子分：一段话、作品的卡、告示，或者格式不对。对话里永远不出现大括号。 */
export function saidBody(text: string, rules: ChatRules = {}): SaidBody {
  const raw = text.trim();
  if (rules.work?.parses(raw)) return { as: 'work', raw };
  const notice = rules.notice?.(raw);
  if (notice) return { as: 'notice', raw, notice };
  if (isFence.test(raw) || rules.work && /\{\s*"/.test(raw)) return { as: 'broken', raw, rows: plainRows(raw) };
  return { as: 'words', text: raw };
}

/** 这次运行里叫了她几次：写摘要的也是叫她，帮手的不算。 */
const herCalls = (report: RunReport) => report.calls.filter(call => call.kind === 'model' && !isHelperAgent(call.agentId));
/** 说完了、却没存进会话的那几次。 */
export function unsavedCalls(archive: SessionArchive, report: RunReport): string[] {
  const kept = new Set(archive.history.groups.filter(group => group.runId === report.runId).map(group => group.callId));
  return herCalls(report).filter(call => call.status === 'completed' && !kept.has(call.callId)).map(call => call.callId);
}
/**
 * 现在算数的压缩：撤销了的、只是试着比的不算；点了“用这份”选定的算。
 * 从同一段里先挑了一份、又换成另一份的，只算后来那份：它们压缩前一样大。
 */
export function appliedCompactions(archive: SessionArchive) {
  const context = archive.context, applied = (context?.applied ?? []).flatMap(id => context!.compactions.filter(item => item.compactionId === id));
  return applied.filter((item, index) => item.trigger !== 'trial' || !applied.slice(index + 1).some(later => later.trigger === 'trial' && later.estimatedTokens.before === item.estimatedTokens.before));
}

type Group = SessionArchive['history']['groups'][number];
/** 运行按先后排：有对话的照对话的先后，一段都没存下的照开始的时间插进去。正在跑的排最后。 */
function runOrder(archive: SessionArchive): string[] {
  const order = [...new Set(archive.history.groups.map(group => group.runId))], at = new Map(archive.reports.map(report => [report.runId, report.createdAt]));
  for (const report of [...archive.reports].sort((a, b) => a.createdAt.localeCompare(b.createdAt))) {
    if (order.includes(report.runId)) continue;
    const later = order.findIndex((runId, index) => (at.get(runId) ?? (index === order.length - 1 ? '\uffff' : '')) > report.createdAt);
    order.splice(later < 0 ? order.length : later, 0, report.runId);
  }
  return order;
}

/** 一条消息拆成话和格式。 */
const split = (text: string, rules: ChatRules): readonly [string, string] => { const [words, format] = rules.formatOf?.(text) ?? [text, '']; return [words.trim(), format.trim()]; };

/** 还没跑完：另一个标签页里正在跑的那次，这一页读到的就是这样。它还没有“没跑完”，也没有末尾。 */
const UNFINISHED: readonly string[] = ['queued', 'running'];
/** 整段对话。 */
export function chatItems(archive: SessionArchive, rules: ChatRules = {}): ChatItem[] {
  const items: ChatItem[] = [], groups = archive.history.groups, inputs = new Map(archive.inputs.map(input => [input.inputId, input]));
  const place = new Map(groups.map((group, index) => [group.messageGroupId, index]));
  const compactions = appliedCompactions(archive).map(record => ({ record, at: Math.max(-1, ...record.summarizedGroupIds.map(id => place.get(id) ?? -1)) }));
  const fadedTo = Math.max(-1, ...compactions.map(item => item.at));
  for (const runId of runOrder(archive)) {
    for (const [index, group] of groups.entries()) {
      if (group.runId !== runId) continue;
      addGroup(items, group, inputs, index <= fadedTo, rules);
      for (const { record } of compactions.filter(item => item.at === index)) items.push({ kind: 'compaction', id: record.compactionId, runId: record.runId, faded: false, automatic: record.trigger === 'automatic', before: record.estimatedTokens.before, after: record.estimatedTokens.after, summary: record.summary });
    }
    const report = archive.reports.find(item => item.runId === runId);
    if (!report || UNFINISHED.includes(report.status)) continue;
    // 第一次叫她就失败的，一段都没存下：您说的话照样画出来。跑完了没存下的不画，那本来就是没存。
    if (report.status !== 'completed') items.push(...runningItems(archive, runId, rules).map(item => item.kind === 'user' && item.label !== '补充' ? { ...item, refill: item.raw.map(message => message.content).join('') } : item));
    items.push(...runEnd(archive, report, rules));
  }
  return items;
}

function addGroup(items: ChatItem[], group: Group, inputs: ReadonlyMap<string, SessionInput>, faded: boolean, rules: ChatRules): void {
  const base = { runId: group.runId, faded }, results = new Map(group.messages.flatMap(message => message.role === 'tool' ? [[message.tool_call_id, message] as const] : []));
  let asked = 0;
  for (const [index, message] of group.messages.entries()) {
    const id = `${group.messageGroupId}/${index}`;
    if (message.role === 'user') {
      const input = inputs.get(group.inputIds[asked++] ?? ''), [text, format] = split(message.content, rules);
      items.push({ ...base, kind: 'user', id, label: input ? INPUT_LABEL[input.kind] : null, text, format, inputId: input?.inputId ?? null, raw: [message] });
    } else if (message.role === 'assistant') {
      const thought = reasoningOf(message), said = message.content?.trim() ?? '', calls = message.tool_calls ?? [];
      if (said) items.push({ ...base, kind: 'said', id, callId: group.callId, body: saidBody(said, rules), reasoning: thought, raw: [message] });
      if (!calls.length) continue;
      const lines = calls.map(call => toolLine(call, results.get(call.id)?.content ?? null)), thoughts = !said && thought ? [thought] : [];
      const raw = [message, ...calls.flatMap(call => { const result = results.get(call.id); return result ? [result] : []; })];
      const plain = lines.filter(line => line.kind !== 'delegate'), last = items.at(-1);
      if (plain.length) {
        // 几批工具中间她没说话，就接着排在一起：连着读的几份资料才收得成一行。
        if (last?.kind === 'tools' && last.runId === group.runId && last.faded === faded) items[items.length - 1] = { ...last, groups: groupTools([...last.groups.flatMap(item => item.items), ...plain]), reasoning: [...last.reasoning, ...thoughts], raw: [...last.raw, ...raw] };
        else items.push({ ...base, kind: 'tools', id: `${id}/tools`, groups: groupTools(plain), reasoning: thoughts, raw });
      }
      for (const [at, line] of lines.filter(line => line.kind === 'delegate').entries()) items.push({ ...base, kind: 'delegate', id: `${id}/${line.id}`, line, reasoning: plain.length || at ? [] : thoughts, raw });
    }
  }
}

/** 一次运行的末尾：没跑完先说为什么，再是那行小字。 */
function runEnd(archive: SessionArchive, report: RunReport, rules: ChatRules): ChatItem[] {
  const base = { runId: report.runId, faded: false }, items: ChatItem[] = [];
  if (report.status !== 'completed') {
    if (report.status === 'cancelled') {
      const kept = archive.history.groups.some(group => group.runId === report.runId);
      const saved = kept ? '已经存进会话的内容还在。' : '这次没有新回复存进会话。';
      const reason = '您点了停止。' + saved + (report.helpers?.length ? '点时间线上的帮手名字，可以看派活单和交回情况。' : '');
      items.push({ ...base, kind: 'stopped', id: `${report.runId}/stopped`, cancelled: true, code: 'RUN_CANCELLED', reason, next: '', wiring: null });
    } else items.push({ ...base, kind: 'stopped', id: `${report.runId}/stopped`, cancelled: false, ...runFailure(report.diagnostics.length ? report.diagnostics : PAGE_GONE, { toolCalls: rules.toolCalls }) });
  }
  items.push({ ...base, kind: 'end', id: `${report.runId}/end`, calls: herCalls(report).length, unsaved: rules.countsUnsaved ? unsavedCalls(archive, report).length : 0 });
  return items;
}

/** 正在往外写、还没存的那一段。 */
export interface CallText { readonly identity: string; readonly text: string; readonly reasoning: string }
const callIdOf = (item: CallText) => item.identity.slice(item.identity.lastIndexOf('/') + 1);
/**
 * 她正在写的那一段：这次运行里还没存进会话的最后一个。writing 有字，说明写的是作品，先不往外出，只说“正在写卷子”。
 */
export function liveWords(archive: SessionArchive, runId: string, calls: readonly CallText[], rules: ChatRules = {}): { readonly callId: string; readonly text: string; readonly reasoning: string; readonly writing: string | null } | null {
  const kept = new Set(archive.history.groups.filter(group => group.runId === runId).map(group => group.callId)), last = calls.filter(call => call.identity.startsWith(`${runId}/`)).at(-1);
  if (!last || kept.has(callIdOf(last)) || !last.text.trim() && !last.reasoning.trim()) return null;
  const json = isFence.test(last.text) || !!rules.work && /\{\s*"/.test(last.text);
  // 第七关同一张桌上会写告示和问答。等这一段真的出现类型再说在写哪一种。
  const kind = json && rules.notice ? /"kind"\s*:\s*"(notice|faq)"/.exec(last.text)?.[1] : undefined;
  const name = rules.notice ? kind === 'notice' ? '告示' : kind === 'faq' ? '问答' : '回答' : rules.work?.name ?? '回答';
  return { callId: callIdOf(last), text: json ? '' : last.text.trim(), reasoning: last.reasoning, writing: json ? name : null };
}
/**
 * 这次运行已经接走、还没存进会话的话：照样画出来，不然您的话会不见，要等第一次保存才回来。
 * 看到了、没递给她的补充还排在输入框上面，不算。
 */
export function runningItems(archive: SessionArchive, runId: string, rules: ChatRules = {}): ChatItem[] {
  const saved = new Set(archive.history.groups.flatMap(group => group.inputIds));
  return archive.inputs.filter(input => input.consumedByRunId === runId && !saved.has(input.inputId) && (input.kind !== 'supplement' || !!input.effectiveCallId)).sort((a, b) => a.sequence - b.sequence).map((input): ChatItem => {
    const [text, format] = split(input.text, rules);
    return { runId, faded: false, kind: 'user', id: `unsaved/${input.inputId}`, label: INPUT_LABEL[input.kind], text, format, inputId: input.inputId, raw: [{ role: 'user', content: input.text }] };
  });
}
/** 跑完了、但没存进会话的几段：您的话和她说的，画在虚线框里。只有刚跑完那次有，字在这次运行的过程里，刷新就没了。 */
export function unsavedItems(archive: SessionArchive, runId: string, calls: readonly CallText[], rules: ChatRules = {}): ChatItem[] {
  const report = archive.reports.find(item => item.runId === runId);
  if (!report || report.status !== 'completed') return [];
  const missing = new Set(unsavedCalls(archive, report)), said = calls.filter(call => call.identity.startsWith(`${runId}/`) && missing.has(callIdOf(call)) && call.text.trim());
  if (!said.length) return [];
  const base = { runId, faded: false }, mine = runningItems(archive, runId, rules);
  return [...mine, ...said.map((call): ChatItem => ({ ...base, kind: 'said', id: `unsaved/${call.identity}`, callId: callIdOf(call), body: saidBody(call.text, rules), reasoning: call.reasoning.trim(), raw: [{ role: 'assistant', content: call.text }] }))];
}
/** 名单第二行：这个会话第一句话的开头。一句都没有就是空的。 */
export function firstWords(archive: SessionArchive, rules: ChatRules = {}): string {
  const first = [...archive.inputs].filter(input => input.state !== 'withdrawn').sort((a, b) => a.sequence - b.sequence)[0];
  return first ? split(first.text, rules)[0].replace(/\s+/g, ' ').slice(0, 40) : '';
}
