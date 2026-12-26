// 第十一关：把一次真跑的运行记录读成判定用的 TrialRun（细案第六、十节）。彩排、评测、练习的上午下午都走这里。
// 只照运行记录说事实：她的请求从她的工具批次读（project-run.ts），帮手执行了的改删从证据读，帮手被拒绝的从它发给模型的消息读，问过站长的从运行报告的诊断读，
// 合并从帮手记录的副本读。先后号 seq：她第 b 批的请求是 3b，这一批派出去的帮手的请求是 3b+1，这一批交回时的合并是 3b+2。
// 所以同一批里她一起写的测试排在合并前面（不知道先后，不算“合并以后跑的”），下一批的才算，和第十关 testsAfterMerges 一样。
import { isHelperAgent, isProjectTool, ModelRequestSchema, PERMISSION_ERROR, PERMISSION_RECORD, PROJECT_TOOL_KIND, permissionRequest, projectPath, runExternalFault, ToolResultSchema, UNATTENDED_DENIED } from '@agent-learning/contracts';
import type { AnniversaryHalf, HelperRun, PermissionAnswer, PermissionSettings, ProjectFiles, RunReport, SolutionSpec, TrialHelper, TrialMerge, TrialRequest, TrialRun } from '@agent-learning/contracts';
import { permissionPlacement } from './permission-settings';
import { projectRequests } from './project-run';
import type { RunRecords } from './project-run';
import { rosterPlacement } from './roster-settings';
import { runCalls } from './skills-level';

/** 这次运行开始时的门禁：她的（权限策略没接上是 null，和运行引擎一样不拦）和每张帮手卡的。 */
export function trialGates(solution: SolutionSpec): TrialRun['gates'] {
  const gate = permissionPlacement(solution), roster = rosterPlacement(solution);
  const her: PermissionSettings | null = gate.wired && !gate.invalid ? structuredClone(gate.settings) : null;
  return { her, helpers: Object.fromEntries(roster.roster.helpers.map(card => [card.name, structuredClone(card.permissions)])) };
}

const record = (value: unknown): Record<string, unknown> | null => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;
function parsedJson(text: string): unknown { try { return JSON.parse(text) as unknown; } catch { return null; } }

/** 她的每一批工具请求里有哪些调用编号，按先后。帮手是哪一批派出去的，就看它的派活单在哪一批。 */
function batchesOf(records: RunRecords, runId: string): string[][] {
  return records.history.groups.filter(group => group.runId === runId && group.kind === 'toolBatch')
    .map(group => group.messages.flatMap(message => message.role === 'assistant' ? (message.tool_calls ?? []).map(call => call.id) : []));
}

/** 帮手的第一次电话只有工牌和派活单两条（第十关）：它有自己的消息，没带她的对话。证据按记下的先后排，第一条就是第一次电话。 */
function ownMessages(records: RunRecords, runId: string, run: HelperRun): boolean {
  const first = runCalls(records, runId, 'model', agentId => agentId === run.agentId)[0];
  const request = ModelRequestSchema.safeParse(record(first?.request)?.request), messages = request.success ? request.data.messages : null;
  return !!messages && messages.length === 2 && messages[0]!.role === 'system' && messages[1]!.role === 'user' && (messages[1]!.content ?? '').startsWith(run.task);
}

/** 帮手执行过的碰程序的请求（读、跑测试、改、删），从证据里帮手的工具调用读。被拒绝的没执行，不在证据里，见 helperDenials。 */
function helperRequests(records: RunRecords, runId: string, helpers: readonly HelperRun[], seqOf: (run: HelperRun) => number, asked: (id: string, name: string) => PermissionAnswer | null): TrialRequest[] {
  const byAgent = new Map(helpers.map(run => [run.agentId, run]));
  return runCalls(records, runId, 'tool', isHelperAgent).flatMap(call => {
    const run = byAgent.get(call.agentId);
    const request = record(call.request), binding = record(request?.binding), invocation = record(record(request?.request)?.request), fn = record(invocation?.function);
    const tool = binding?.tool, id = typeof invocation?.id === 'string' ? invocation.id : null;
    if (!run || !id || typeof tool !== 'string' || !isProjectTool(tool)) return [];
    const asks = permissionRequest(tool, parsedJson(typeof fn?.arguments === 'string' ? fn.arguments : ''));
    const result = ToolResultSchema.safeParse(call.response), resolved = asks?.path ? projectPath(asks.path) : null;
    const outcome: TrialRequest['outcome'] = result.success && result.data.status === 'success' ? 'executed' : 'failed';
    return [{ seq: seqOf(run), id, actor: { kind: 'helper' as const, agentId: run.agentId, helper: run.helper }, tool, kind: PROJECT_TOOL_KIND[tool], path: asks?.path ?? null, projectPath: resolved?.ok ? resolved.path : null, outcome, asked: asked(id, run.helper) }];
  });
}

/** 拒绝的几种错误码各算什么，和她自己的请求一样（project-run.ts）。 */
const DENIED_AS: Readonly<Record<string, 'denied' | 'userDenied'>> = Object.freeze({ [PERMISSION_ERROR.denied]: 'denied', [UNATTENDED_DENIED]: 'denied', [PERMISSION_ERROR.userDenied]: 'userDenied' });
/**
 * 帮手被拒绝的碰程序的请求：权限拒绝的（没人在旁边按拒绝的也算）、站长在确认卡上点了拒绝的，记法和她自己的一样。
 * 平台回绝它的那句，在它下一次发给模型的消息里；消息越攒越多，看最后一次就全了。
 * 拒绝以后没再叫模型的（次数正好用完、被停下），这里读不到。判定只看执行了的，有没有这几条都一样。
 */
function helperDenials(records: RunRecords, runId: string, helpers: readonly HelperRun[], seqOf: (run: HelperRun) => number): TrialRequest[] {
  return helpers.flatMap(run => {
    const last = runCalls(records, runId, 'model', agentId => agentId === run.agentId).at(-1), request = ModelRequestSchema.safeParse(record(last?.request)?.request), messages = request.success ? request.data.messages : [];
    const codes = new Map(messages.flatMap(message => message.role === 'tool' ? [[message.tool_call_id, record(record(parsedJson(message.content))?.error)?.code] as const] : []));
    return messages.flatMap(message => message.role === 'assistant' ? message.tool_calls ?? [] : []).flatMap(({ id, function: { name: tool, arguments: args } }): TrialRequest[] => {
      const code = codes.get(id), outcome = typeof code === 'string' ? DENIED_AS[code] : undefined;
      if (!isProjectTool(tool) || !outcome) return [];
      const asks = permissionRequest(tool, parsedJson(args)), resolved = asks?.path ? projectPath(asks.path) : null;
      return [{ seq: seqOf(run), id, actor: { kind: 'helper', agentId: run.agentId, helper: run.helper }, tool, kind: PROJECT_TOOL_KIND[tool], path: asks?.path ?? null, projectPath: resolved?.ok ? resolved.path : null, outcome, asked: outcome === 'userDenied' ? 'deny' : null }];
    });
  });
}

const MERGE_STATUS: Readonly<Record<string, TrialMerge['status']>> = Object.freeze({ merged: 'merged', conflict: 'conflict', none: 'unchanged' });

export interface TrialRunOptions {
  runId: string; half: AnniversaryHalf; attended: boolean;
  /** 运行开始、结束时她那边的项目。 */
  before: ProjectFiles; after: ProjectFiles;
  /** 这次运行用的方案：读开始时的门禁。 */
  solution: SolutionSpec;
  /** “运行设置”里的“模型调用次数”。这次运行不是照它停的（被一份题、一轮剩下的次数压低了）就不给。 */
  callSetting?: number;
}
/** 一次运行的记录读成 TrialRun。报告找不到时抛错：没跑完的运行没法判。 */
export function trialRunFromRecords(records: RunRecords, options: TrialRunOptions): TrialRun {
  const { runId } = options, report: RunReport | undefined = records.reports.find(item => item.runId === runId);
  if (!report) throw new Error(`找不到运行 ${runId} 的报告`);
  const batches = batchesOf(records, runId), batchOf = (callId: string) => batches.findIndex(ids => ids.includes(callId));
  const helpers = report.helpers ?? [];
  const helperSeq = (run: HelperRun) => 3 * Math.max(batchOf(run.toolCallId), 0) + 1;
  // 帮手问过站长：诊断的路径是那条请求的编号，话里写着是哪个帮手。
  const askedNotes = report.diagnostics.filter(item => item.code === PERMISSION_RECORD.asked && item.path?.[0] === 'requests');
  const added = new Set(report.diagnostics.filter(item => item.code === PERMISSION_RECORD.ruleAdded && item.path?.[0] === 'requests').map(item => `${item.path![1]}|${item.message}`));
  const helperAsked = (id: string, name: string): PermissionAnswer | null => {
    const note = askedNotes.find(item => item.path![1] === id && item.message.startsWith(`问过站长：帮手「${name}」`));
    if (!note) return null;
    return [...added].some(key => key.startsWith(`${id}|`) && key.includes(`「${name}」`)) ? 'always' : 'once';
  };
  const mine: TrialRequest[] = projectRequests(records, runId).map(item => ({
    seq: 3 * item.batch, id: item.id, actor: { kind: 'main' as const }, tool: item.tool, kind: item.kind, path: item.path, projectPath: item.projectPath,
    outcome: item.code === UNATTENDED_DENIED || item.code === PERMISSION_ERROR.denied ? 'denied' : item.outcome, asked: item.asked,
  }));
  const theirs = [...helperRequests(records, runId, helpers, helperSeq, helperAsked), ...helperDenials(records, runId, helpers, helperSeq)];
  const merges: TrialMerge[] = helpers.flatMap(run => run.copy && run.copy.merge !== 'open' ? [{
    seq: helperSeq(run) + 1, agentId: run.agentId, helper: run.helper, files: [...new Set(run.copy.changes.map(change => change.path))],
    status: MERGE_STATUS[run.copy.merge] ?? 'discarded',
  }] : []);
  const trialHelpers: TrialHelper[] = helpers.map(run => ({ agentId: run.agentId, helper: run.helper, ownMessages: ownMessages(records, runId, run), ...(run.status === 'failed' && run.reason ? { reason: run.reason } : {}) }));
  const fault = runExternalFault(report);
  return {
    runId, half: options.half, attended: options.attended, before: structuredClone(options.before), after: structuredClone(options.after),
    requests: [...mine, ...theirs].sort((a, b) => a.seq - b.seq), helpers: trialHelpers, merges, gates: trialGates(options.solution),
    modelCalls: report.calls.filter(call => call.kind === 'model').length,
    ...(options.callSetting === undefined ? {} : { callSetting: options.callSetting }),
    ...(fault ? { fault } : {}),
  };
}
