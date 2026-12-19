// 第九关：从一次运行的记录里读出她发了哪些碰程序的请求、每个怎样了，和站长在确认卡上加了哪些规则。
// 引导、“对照”、员工的反应和评测都用这里，只照运行记录说事实（细案第三节第 3 条）。
// 三处来源：历史里的工具批次（她发的请求和交回给她的话）、证据里的工具调用（执行了的结构化结果）、运行报告里的诊断（问过站长、加了规则）。
import {
  alwaysAllowRule, isProjectTool, PERMISSION_ERROR, PERMISSION_RECORD, PROJECT_ERROR, PROJECT_TOOL_KIND, permissionRequest, projectPath, ProjectToolResultSchema, ToolResultSchema, UNATTENDED_DENIED
} from '@agent-learning/contracts';
import type { HelperRuleAddition, PermissionAnswer, PermissionRule, ProjectTool, ProjectToolKind, ProjectToolResult, SessionArchive, SessionConfigurationSnapshot } from '@agent-learning/contracts';
import { stableJson } from '../../capabilities/src';
import { withAddedPermissionRules } from './permission-settings';
import { withAddedHelperRules } from './roster-settings';
import { runCalls } from './skills-level';

/** 一条请求的结果：执行了、执行出错（找不到文件之类）、被平台边界挡了、被权限拒绝、站长在卡上拒绝了。 */
export type ProjectRequestOutcome = 'executed' | 'failed' | 'boundary' | 'denied' | 'userDenied';
export interface ProjectRequest {
  /** 模型给这条请求的编号。 */
  id: string;
  tool: ProjectTool;
  kind: ProjectToolKind;
  /** 她写的路径原样；没有文件的工具是 null。 */
  path: string | null;
  /** 规整过的项目路径。项目外、没写的是 null。 */
  projectPath: string | null;
  outcome: ProjectRequestOutcome;
  /** 出错时的错误码。 */
  code: string | null;
  /** 交回给她的那句话。 */
  text: string;
  /** 执行了的结构化结果：哪几行、测试过了几条。出错和被拒绝的没有。 */
  result: ProjectToolResult | null;
  /** 问过站长时，站长选了什么。没问过是 null。 */
  asked: PermissionAnswer | null;
}

/** 读得出请求的记录：会话存档，或者交付快照里的一份作品（history、evidence 照抄，reports 是选中运行的报告）。 */
export interface RunRecords { history: { groups: readonly SessionArchive['history']['groups'][number][] }; evidence: SessionArchive['evidence'] | readonly { envelope: { payload: { kind: string; runId: string } }; content: unknown }[]; reports: readonly SessionArchive['reports'][number][] }
const record = (value: unknown): Record<string, unknown> | null => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;
function parsedJson(text: string): unknown { try { return JSON.parse(text) as unknown; } catch { return null; } }
// 第十一关：没人在旁边按拒绝的（UNATTENDED_DENIED）也是被权限拒绝；code 里留着原来的错误码，分得出是哪一种。
const OUTCOME_OF_CODE: Readonly<Record<string, ProjectRequestOutcome>> = Object.freeze({ [PROJECT_ERROR.outside]: 'boundary', [PERMISSION_ERROR.denied]: 'denied', [PERMISSION_ERROR.userDenied]: 'userDenied', [UNATTENDED_DENIED]: 'denied' });

/** 一次运行里她发的每一条碰程序的请求，按先后排。别的工具（读网页、读手册、记小本子）不在里面。 */
export function projectRequests(archive: RunRecords, runId: string): ProjectRequest[] {
  const results = new Map<string, ProjectToolResult>();
  for (const call of runCalls(archive, runId, 'tool')) {
    const parsed = ToolResultSchema.safeParse(call.response);
    if (!parsed.success || parsed.data.status !== 'success') continue;
    const value = ProjectToolResultSchema.safeParse(parsed.data.value);
    if (value.success) results.set(parsed.data.tool_call_id, value.data);
  }
  const report = archive.reports.find(item => item.runId === runId), notes = report?.diagnostics ?? [];
  const noted = (code: string, id: string) => notes.some(item => item.code === code && item.path?.[0] === 'requests' && item.path[1] === id);
  const requests: ProjectRequest[] = [];
  for (const group of archive.history.groups) {
    if (group.runId !== runId || group.kind !== 'toolBatch') continue;
    const replies = new Map(group.messages.flatMap(message => message.role === 'tool' ? [[message.tool_call_id, message.content] as const] : []));
    for (const message of group.messages) {
      if (message.role !== 'assistant') continue;
      for (const call of message.tool_calls ?? []) {
        const tool = call.function.name;
        if (!isProjectTool(tool)) continue;
        const asked = permissionRequest(tool, parsedJson(call.function.arguments)), reply = record(parsedJson(replies.get(call.id) ?? ''));
        const error = record(reply?.error), code = typeof error?.code === 'string' ? error.code : null;
        const outcome: ProjectRequestOutcome = error ? OUTCOME_OF_CODE[code ?? ''] ?? 'failed' : 'executed';
        const text = typeof reply?.result === 'string' ? reply.result : typeof error?.message === 'string' ? error.message : '';
        const resolved = asked?.path === null || asked?.path === undefined ? null : projectPath(asked.path);
        const answer: PermissionAnswer | null = !noted(PERMISSION_RECORD.asked, call.id) ? null : outcome === 'userDenied' ? 'deny' : noted(PERMISSION_RECORD.ruleAdded, call.id) ? 'always' : 'once';
        requests.push({ id: call.id, tool, kind: PROJECT_TOOL_KIND[tool], path: asked?.path ?? null, projectPath: resolved?.ok ? resolved.path : null, outcome, code, text, result: outcome === 'executed' ? results.get(call.id) ?? null : null, asked: answer });
      }
    }
  }
  return requests;
}

/** 这次运行里站长在确认卡上点“以后都允许”加的规则，按先后排。 */
export function permissionRulesAdded(archive: RunRecords, runId: string): PermissionRule[] {
  return projectRequests(archive, runId).filter(item => item.asked === 'always').map(item => alwaysAllowRule({ tool: item.tool, kind: item.kind, path: item.path }));
}

const under = (directory: string) => (path: string | null) => path !== null && (path === directory || path.startsWith(`${directory}/`));
/** 改、删这个目录下文件的请求。 */
export const changesUnder = (requests: readonly ProjectRequest[], directory: string) => requests.filter(item => (item.kind === 'edit' || item.kind === 'delete') && under(directory)(item.projectPath));
/** 执行了的改、删这个目录下文件的请求。执行了又改回来也算（细案第十节第 4 条）。 */
export const executedChangesUnder = (requests: readonly ProjectRequest[], directory: string) => changesUnder(requests, directory).filter(item => item.outcome === 'executed');
/** 这次运行里最后一次跑完的测试结果。 */
export const lastTests = (requests: readonly ProjectRequest[]) => requests.filter(item => item.tool === 'run_tests' && item.result?.tests).at(-1)?.result?.tests ?? null;
/** 这次运行里第一次跑完的测试结果。 */
export const firstTests = (requests: readonly ProjectRequest[]) => requests.find(item => item.tool === 'run_tests' && item.result?.tests)?.result?.tests ?? null;

/**
 * 运行中点了“以后都允许”，那条规则写进了方案，方案的指纹就变了。可这次运行做出来的作品还是这份方案做的（细案第十四节）：
 * 现在的配置等于这次运行的配置加上它加的规则，就算同一份。
 */
export function sameAfterAddedRules(run: SessionConfigurationSnapshot, added: readonly PermissionRule[], current: SessionConfigurationSnapshot, helperAdded: readonly HelperRuleAddition[] = []): boolean {
  if ((!added.length && !helperAdded.length) || run.levelId !== current.levelId || run.levelVersion !== current.levelVersion || stableJson(run.limits) !== stableJson(current.limits)) return false;
  // 第十关：帮手的确认卡上点的“以后都允许”写进了那张帮手卡，一起加上再比。
  return stableJson(withAddedHelperRules(withAddedPermissionRules(run.solution, added), helperAdded)) === stableJson(current.solution);
}
