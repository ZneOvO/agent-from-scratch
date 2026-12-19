// 第十关的帮手（子 Agent）：帮手名册、帮手卡、派活工具、交回的结果。细案第六、七节。
// 帮手不放进 Program.agents：帮手卡存在“帮手名册”组件的设置里（组件设置算在方案身份里），
// 派活时由运行引擎开一个子实例，跑平台的标准循环（第四关那张图）。学习者不搭帮手的图，所以帮手没有自己的 flow。
// 这里只放格式和规则：帮手卡怎么检查、名册怎么接在系统提示后面、派活工具的参数、交回的结果和错误码。
// 批次里怎么派、次数怎么扣、门禁怎么叠，在 runtime 的批次处理里。
import { z } from 'zod';
import { IdSchema } from './common';
import type { JsonSchema } from './common';
import type { Message, ToolDeclaration } from './model';
import { MEMORY_ERROR, MEMORY_TOOL_NAMES } from './memory';
import type { MemoryNote } from './memory';
import { alwaysAllowRule, decidePermission, offersAlwaysAllow, PERMISSION_ANSWER_LABEL, PERMISSION_LIMITS, permissionDeniedMessage, permissionRequestText, permissionRuleText, PermissionRuleSchema, PermissionSettingsSchema } from './permissions';
import type { PermissionAnswer, PermissionDecision, PermissionEffect, PermissionQuestion, PermissionRequest, PermissionRule, PermissionSettings } from './permissions';

/** Tool Use 的新版本：多一个可以不接的输入“帮手”。第九关的 2.1.0 一个字不改。 */
export const TOOL_USE_DELEGATE_VERSION = '2.2.0';
/** “帮手名册”组件。设置是帮手卡和“同时几个”。 */
export const ROSTER_COMPONENT = Object.freeze({ kind: 'agents.roster', version: '1.0.0' } as const);
/** 名册交给 Tool Use 的那根线（Tool Use 2.2.0 的输入“帮手”）。 */
export const ROSTER_PORT = 'helpers';
/** 派活工具的名字。 */
export const DELEGATE_TOOL = 'delegate';
/** 派活工具的版本。工具本身只记一次调用，把运行引擎交给它的帮手结果原样交回。 */
export const DELEGATE_TOOL_VERSION = '1.0.0';
/** 帮手实例的 id 都以它开头（她的 id 不会）。页面靠它把帮手的调用记录和她的分开。 */
export const HELPER_AGENT_PREFIX = 'helper-';
export const isHelperAgent = (agentId: string | null | undefined): boolean => typeof agentId === 'string' && agentId.startsWith(HELPER_AGENT_PREFIX);
/** 第十关的通关奖励：只给人看、只能展开的复合组件。 */
export const DELEGATED_REWARD = 'agents.delegated';

/** 细案第四节的数。总次数、工具次数、一次回复几个请求、窗口照关卡的 LimitSpec。 */
export const SUBAGENT_LIMITS = Object.freeze({
  maxHelpers: 6, nameCodePoints: 12, whenCodePoints: 80, badgeCodePoints: 1000,
  minModelCalls: 1, maxModelCalls: 10, defaultModelCalls: 6,
  minConcurrency: 1, maxConcurrency: 3, defaultConcurrency: 1,
  maxDelegations: 8, reservedMainModelCalls: 2,
  taskCodePoints: 1000, maxMemories: 2, returnCodePoints: 1500,
  /** 一个帮手最长干多久。等站长回答确认卡的时间不算。 */
  helperTimeoutMs: 180_000,
});
/** 不能放进钥匙的工具：派活（不做多层委托）、记小本子的三个（小本子只记站长亲口说的）。 */
export const HELPER_FORBIDDEN_KEYS: readonly string[] = Object.freeze([DELEGATE_TOOL, ...MEMORY_TOOL_NAMES]);
export const helperForbiddenReason = (key: string): string | null =>
  key === DELEGATE_TOOL ? '帮手不能再派帮手。' : (MEMORY_TOOL_NAMES as readonly string[]).includes(key) ? '小本子只记站长亲口说的，帮手不能记。' : null;

const count = (text: string) => [...text].length;
const filled = (limit: number, label: string) => z.string().refine(text => text.trim() !== '', `${label}不能空着`).refine(text => count(text) <= limit, `${label}最多 ${limit} 个字`);

/** 一张帮手卡。keys 是钥匙（能用哪些工具），permissions 是帮手卡上的门禁，maxModelCalls 是电话次数。 */
export const HelperCardSchema = z.strictObject({
  name: filled(SUBAGENT_LIMITS.nameCodePoints, '名字').refine(text => !/[\n\r]/.test(text) && text === text.trim(), '名字只写一行，前后不留空格'),
  when: filled(SUBAGENT_LIMITS.whenCodePoints, '什么时候找它').refine(text => !/[\n\r]/.test(text), '什么时候找它只写一行'),
  badge: filled(SUBAGENT_LIMITS.badgeCodePoints, '工牌'),
  keys: z.array(IdSchema).max(16).superRefine((keys, ctx) => {
    if (new Set(keys).size !== keys.length) ctx.addIssue({ code: 'custom', message: '同一样工具只勾一次' });
    for (const key of keys) { const why = helperForbiddenReason(key); if (why) ctx.addIssue({ code: 'custom', message: `钥匙里不能有 ${key}：${why}` }); }
  }),
  permissions: PermissionSettingsSchema,
  maxModelCalls: z.number().int().min(SUBAGENT_LIMITS.minModelCalls).max(SUBAGENT_LIMITS.maxModelCalls),
});
export type HelperCard = z.infer<typeof HelperCardSchema>;
/** 帮手名册组件的设置，也是 Tool Use 的输入“帮手”收到的那一份。 */
export const RosterSchema = z.strictObject({
  helpers: z.array(HelperCardSchema).max(SUBAGENT_LIMITS.maxHelpers).refine(cards => new Set(cards.map(card => card.name)).size === cards.length, '名册里的名字不能重复'),
  concurrency: z.number().int().min(SUBAGENT_LIMITS.minConcurrency).max(SUBAGENT_LIMITS.maxConcurrency),
});
export type Roster = z.infer<typeof RosterSchema>;
/** 刚放上画布时：没有帮手，同时 1 个。 */
export const EMPTY_ROSTER: Readonly<Roster> = Object.freeze({ helpers: [], concurrency: SUBAGENT_LIMITS.defaultConcurrency });

/** 钥匙超出她手里的工具（Tool Use 上勾的那些）：保存时指出是哪样。 */
export function rosterKeyProblems(roster: Roster, toolNames: readonly string[]): { helper: string; key: string; message: string }[] {
  return roster.helpers.flatMap(card => card.keys.filter(key => !toolNames.includes(key)).map(key => ({ helper: card.name, key, message: `帮手「${card.name}」的钥匙里有 ${key}，她的执行工具里没有勾这一样。` })));
}

// ---- 名册接在系统提示后面 ----

export const ROSTER_INTRO = '可以派活的帮手（用“派活”工具）：';
/** 名册的那几行。一个帮手也没有就什么都不接。 */
export function rosterText(roster: Pick<Roster, 'helpers'>): string {
  return roster.helpers.length ? [ROSTER_INTRO, ...roster.helpers.map(card => `- ${card.name}：${card.when}`)].join('\n') : '';
}
export function withRoster(system: string | undefined, roster: Pick<Roster, 'helpers'>): string {
  return [system ?? '', rosterText(roster)].filter(part => part !== '').join('\n\n');
}

// ---- 派活工具 ----

export const DELEGATE_PARAMETERS: Readonly<JsonSchema> = Object.freeze<JsonSchema>({
  type: 'object',
  properties: {
    helper: { type: 'string', description: '帮手名册里的名字。' },
    task: { type: 'string', description: '派活单：这件活要做什么、读哪些资料、交回什么。不超过 1,000 字。' },
    memories: { type: 'array', items: { type: 'string' }, maxItems: SUBAGENT_LIMITS.maxMemories, description: '要带给帮手的记忆，写小本子上的编号，例如 m3。不带就不写。' },
  },
  required: ['helper', 'task'],
  additionalProperties: false,
});
export const DELEGATE_DESCRIPTION = '把一件活交给帮手名册里的一个帮手。帮手看不到你和站长之前的对话，派活单上要写清楚读什么、要什么结果。几件互不相干的活，在同一次回复里一起派，等都交回了再往下。帮手交回“没办成”时，可以重派一次；还不成，就照实说缺了什么。';
export const DELEGATE_DECLARATION: Readonly<ToolDeclaration> = Object.freeze({ type: 'function', function: { name: DELEGATE_TOOL, description: DELEGATE_DESCRIPTION, parameters: structuredClone(DELEGATE_PARAMETERS) } });

/** 派活请求的参数。运行引擎自己读（不靠工具的 schema 校验），这样派活单太长、记忆太多能回各自的错误码。 */
export interface DelegateArguments { helper: string; task: string; memories: string[] }
export function delegateArguments(raw: string): DelegateArguments | null {
  let value: unknown;
  try { value = JSON.parse(raw); } catch { return null; }
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const keys = Object.keys(value);
  if (keys.some(key => !['helper', 'task', 'memories'].includes(key))) return null;
  const helper: unknown = Reflect.get(value, 'helper'), task: unknown = Reflect.get(value, 'task'), memories: unknown = Reflect.get(value, 'memories');
  if (typeof helper !== 'string' || typeof task !== 'string' || task.trim() === '') return null;
  if (memories !== undefined && (!Array.isArray(memories) || memories.some(item => typeof item !== 'string'))) return null;
  return { helper: helper.trim(), task, memories: memories === undefined ? [] : [...new Set((memories as string[]).map(item => item.trim()))] };
}

/** 派活单本身不成立：帮手没开始，直接回一条错误（可恢复，运行接着走）。 */
export const DELEGATE_ERROR = Object.freeze({
  noRoster: 'NO_ROSTER', unknownHelper: 'UNKNOWN_HELPER', taskTooLong: 'TASK_TOO_LONG', tooManyMemories: 'TOO_MANY_MEMORIES',
  memoryNotFound: MEMORY_ERROR.notFound, helperLimit: 'HELPER_LIMIT', noBudget: 'NO_BUDGET',
});
export const DELEGATE_RECOVERABLE_ERRORS: readonly string[] = Object.freeze(Object.values(DELEGATE_ERROR));
export const delegateErrorMessage = Object.freeze({
  noRoster: () => '没有帮手名册，派不了活。',
  unknownHelper: (name: string, names: readonly string[]) => `名册里没有「${name}」。能派的有：${names.length ? names.join('、') : '（名册是空的）'}`,
  taskTooLong: () => '派活单太长，写要紧的。',
  tooManyMemories: () => `最多带 ${SUBAGENT_LIMITS.maxMemories} 条记忆。`,
  memoryNotFound: (id: string) => `小本子里没有 ${id}。`,
  helperLimit: () => '这一趟派的帮手到上限了。',
  noBudget: () => '电话次数不够再派帮手了。',
});

// ---- 帮手开头的消息 ----

export const HELPER_MEMORY_INTRO = '她派活时带给你的站长习惯（原文）：';
/** 帮手的消息一开始只有三样：工牌（system）、派活单（user）、点名带上的记忆（原文，接在派活单后面）。 */
export function helperFirstMessages(card: Pick<HelperCard, 'badge'>, task: string, memories: readonly MemoryNote[]): Message[] {
  const notes = memories.length ? `\n\n${[HELPER_MEMORY_INTRO, ...memories.map(note => `- [${note.id}] ${note.content.replace(/\s*\n\s*/g, ' ')}`)].join('\n')}` : '';
  return [{ role: 'system', content: card.badge }, { role: 'user', content: `${task}${notes}` }];
}

// ---- 交回 ----

/** 没办成的原因只有这几种。出错附上出错的工具（或模型）和错误码。 */
export type HelperFailure =
  | { kind: 'ownCalls'; limit: number }
  | { kind: 'totalCalls' }
  | { kind: 'window' }
  | { kind: 'timeout' }
  | { kind: 'error'; tool: string; code: string };
export function helperFailureText(failure: HelperFailure): string {
  if (failure.kind === 'ownCalls') return `电话次数用完（${failure.limit} 次）`;
  if (failure.kind === 'totalCalls') return '总次数用完';
  if (failure.kind === 'window') return '工作台放不下';
  if (failure.kind === 'timeout') return '超时';
  return `出错：${failure.tool} ${failure.code}`;
}
/** 帮手最后一次回复就是交回的话。超过 1,500 字截掉，注明截掉了。 */
export function helperReturnText(text: string, limit: number = SUBAGENT_LIMITS.returnCodePoints): string {
  const letters = [...text.trim()];
  return letters.length <= limit ? letters.join('') : `${letters.slice(0, limit).join('')}\n（后面还有 ${letters.length - limit} 字，交回最多 ${limit} 字，截掉了。）`;
}
/** “做过”里的一行：工具名，后面是网址或文件（有的话）。 */
export function helperActionText(tool: string, args: unknown): string {
  const value = args && typeof args === 'object' && !Array.isArray(args) ? args : {};
  const target = [Reflect.get(value, 'url'), Reflect.get(value, 'path'), Reflect.get(value, 'name')].find(item => typeof item === 'string' && item.trim() !== '');
  return typeof target === 'string' ? `${tool} ${target.trim()}` : tool;
}
export interface HelperUsage { 电话: number; 工具: number }
/** 办完交回的那一条工具结果。改程序的帮手多两项：改了哪些文件、合进来没有（细案第六节）。 */
export const helperDoneValue = (helper: string, text: string, used: HelperUsage, maxInputTokens: number | null, copy: HelperCopyOutcome | null = null) =>
  ({ 帮手: helper, 状态: '办完', 交回: text, 用了: { ...used }, ...(maxInputTokens === null ? {} : { 工作台最多: maxInputTokens }), ...(copy ? { 改了: copy.changes.map(change => change.path), 合并: helperMergeText(copy) } : {}) });
/** 没办成交回的那一条。没有帮手自己写的话，平台只照记录写它做过什么。改程序的帮手副本丢掉，写它在副本里改过哪些文件。 */
export const helperFailedValue = (helper: string, failure: HelperFailure, done: readonly string[], used: HelperUsage, copy: HelperCopyOutcome | null = null) =>
  ({ 帮手: helper, 状态: '没办成', 原因: helperFailureText(failure), 做过: [...done], 用了: { ...used }, ...(copy && copy.changes.length ? { 改过: copy.changes.map(change => change.path) } : {}) });

// ---- 工作副本和合并（细案第七节） ----

const LinesSchema = z.tuple([z.number().int().positive(), z.number().int().positive()]);
/** 副本里改了的一个文件：派活那一刻的样子、交回时的样子、改的是副本里第几行到第几行（删掉的文件没有行）。 */
export const HelperCopyChangeSchema = z.strictObject({ path: z.string().min(1), before: z.string().nullable(), after: z.string().nullable(), lines: LinesSchema.nullable() });
export type HelperCopyChange = z.infer<typeof HelperCopyChangeSchema>;
/** 合不上的一处：她这边现在的第几行，她这边和副本里各是什么样（null 表示这一边把文件删了）。 */
export const HelperCopyConflictSchema = z.strictObject({ path: z.string().min(1), lines: LinesSchema.nullable(), ours: z.string().nullable(), theirs: z.string().nullable() });
export type HelperCopyConflict = z.infer<typeof HelperCopyConflictSchema>;
/** open：帮手还在副本里干活。merged：全合进来了。conflict：有合不上的，一处也没合。none：副本没改。discarded：没办成或被停下，副本丢掉。 */
export const HelperCopyMergeSchema = z.enum(['open', 'merged', 'conflict', 'none', 'discarded']);
export type HelperCopyMerge = z.infer<typeof HelperCopyMergeSchema>;
export const HELPER_COPY_MERGE_LABEL: Readonly<Record<HelperCopyMerge, string>> = Object.freeze({ open: '还在改', merged: '已合并', conflict: '冲突，没合并', none: '没有改动', discarded: '副本丢掉了' });
/** 一个改程序的帮手的工作副本：哪一刻拷的（这一趟开始后的毫秒数）、什么时候合的、改了什么、合进来没有。 */
export const HelperCopySchema = z.strictObject({
  takenAt: z.number().nonnegative(), mergedAt: z.number().nonnegative().nullable(), merge: HelperCopyMergeSchema,
  changes: z.array(HelperCopyChangeSchema), conflicts: z.array(HelperCopyConflictSchema)
});
export type HelperCopy = z.infer<typeof HelperCopySchema>;
export type HelperCopyOutcome = Pick<HelperCopy, 'merge' | 'changes' | 'conflicts'>;
const linesText = (lines: readonly [number, number] | null) => lines === null ? '整个文件' : lines[0] === lines[1] ? `第 ${lines[0]} 行` : `第 ${lines[0]}–${lines[1]} 行`;
/** 交回结果里“合并”那一项。 */
export function helperMergeText(copy: HelperCopyOutcome): string {
  if (copy.merge === 'conflict') return `冲突，没合并：${copy.conflicts.map(item => `${item.path} ${linesText(item.lines)}两边都改了`).join('；')}`;
  if (copy.merge === 'merged') return '已合并';
  if (copy.merge === 'none') return '没有改动';
  return HELPER_COPY_MERGE_LABEL[copy.merge];
}
/**
 * 运行引擎用的工作副本（宿主给）。钥匙里有项目工具的帮手，派活那一刻 open 拷一份；帮手的项目工具都在副本里读、改、跑测试。
 * 办完交回时 merge 做三方合并：一个帮手全合或全不合，合并一个接一个做。没办成、被停下就 discard，副本丢掉。
 */
export interface HelperWorkspaces {
  open(agentId: string): Promise<void>;
  merge(agentId: string): Promise<HelperCopyOutcome>;
  discard(agentId: string): HelperCopyOutcome | null;
}

// ---- 运行记录 ----

export const HelperStatusSchema = z.enum(['queued', 'running', 'done', 'failed', 'stopped']);
export type HelperStatus = z.infer<typeof HelperStatusSchema>;
export const HELPER_STATUS_LABEL: Readonly<Record<HelperStatus, string>> = Object.freeze({ queued: '排队', running: '在干活', done: '办完', failed: '没办成', stopped: '被停下' });
/**
 * 一趟运行里一个帮手的记录：谁派的、派活单、什么时候排队/开始/结束、用了几次、工作台最多多大、交回了什么。
 * addedRules：站长在这个帮手的确认卡上点“以后都允许”加的规则，运行结束后写进这张帮手卡。
 */
export const HelperRunSchema = z.strictObject({
  agentId: IdSchema, parentAgentId: IdSchema, parentActivationId: IdSchema, toolCallId: IdSchema, responseCallId: IdSchema,
  helper: z.string().min(1), task: z.string(), memories: z.array(z.string()),
  status: HelperStatusSchema, reason: z.string().nullable(),
  queuedAt: z.number().nonnegative(), startedAt: z.number().nonnegative().nullable(), endedAt: z.number().nonnegative().nullable(),
  usedModelCalls: z.number().int().nonnegative(), usedToolCalls: z.number().int().nonnegative(), maxModelCalls: z.number().int().positive(),
  maxInputTokens: z.number().int().nonnegative().nullable(), windowTokens: z.number().int().positive().nullable(),
  done: z.array(z.string()), result: z.string().nullable(), addedRules: z.array(PermissionRuleSchema),
  /** 改程序的帮手才有：工作副本和合并。 */
  copy: HelperCopySchema.optional(),
});
export type HelperRun = z.infer<typeof HelperRunSchema>;
/** 站长在帮手的确认卡上点了“以后都允许”：写进哪张卡、加哪一条。 */
export interface HelperRuleAddition { helper: string; rule: PermissionRule }
export const helperRuleAdditions = (helpers: readonly HelperRun[]): HelperRuleAddition[] => helpers.flatMap(run => run.addedRules.map(rule => ({ helper: run.helper, rule: structuredClone(rule) })));

// ---- 门禁怎么叠（细案第七节） ----

const STRICTNESS: Readonly<Record<PermissionEffect, number>> = Object.freeze({ deny: 3, ask: 2, allow: 1 });
/**
 * 帮手的一个请求：先过她的门禁，再过帮手卡上的，取更严的（拒绝 > 询问 > 允许）。
 * 平台边界在两道之前就挡（交给项目工具回 OUTSIDE_PROJECT）。她没接权限设置，她那道只有平台边界。
 * whose：定了结果的是哪一道。两道一样严时算她的：那样改帮手卡也改不了结果。
 */
export type StackedDecision =
  | { effect: 'deny'; source: 'boundary'; her: PermissionDecision; helper: PermissionDecision }
  | { effect: PermissionEffect; source: 'stacked'; whose: 'her' | 'helper'; her: PermissionDecision; helper: PermissionDecision };
export function stackedPermission(her: PermissionSettings | null, card: PermissionSettings, request: PermissionRequest): StackedDecision {
  const mine = decidePermission(her, request), theirs = decidePermission(card, request);
  if (mine.source === 'boundary') return { effect: 'deny', source: 'boundary', her: mine, helper: theirs };
  const whose = STRICTNESS[theirs.effect] > STRICTNESS[mine.effect] ? 'helper' : 'her';
  return { effect: whose === 'helper' ? theirs.effect : mine.effect, source: 'stacked', whose, her: mine, helper: theirs };
}
/** “以后都允许”只在她那道放行、帮手卡是档位要问的时候有：加进帮手卡的那一条才管用。 */
export const helperOffersAlwaysAllow = (decision: StackedDecision, card: PermissionSettings) =>
  decision.source === 'stacked' && decision.whose === 'helper' && decision.her.effect === 'allow' && offersAlwaysAllow(decision.helper) && card.rules.length < PERMISSION_LIMITS.maxRules;

const DENIED_PREFIX = '被权限拒绝：';
/** 拒绝时给帮手的话：她的门禁拒绝的照第九关写；帮手卡拒绝的写明是帮手卡。 */
export function helperDeniedMessage(name: string, decision: Extract<StackedDecision, { source: 'stacked' }>, request: PermissionRequest): string {
  const governing = decision.whose === 'her' ? decision.her : decision.helper;
  if (governing.source !== 'rule' && governing.source !== 'mode') return `${DENIED_PREFIX}${permissionRequestText(request)}。`;
  const text = permissionDeniedMessage(governing, request);
  return decision.whose === 'her' ? text : `被帮手「${name}」的门禁拒绝：${text.startsWith(DENIED_PREFIX) ? text.slice(DENIED_PREFIX.length) : text}`;
}
export const helperNoPromptMessage = (name: string, request: PermissionRequest) => `${DENIED_PREFIX}帮手「${name}」要${permissionRequestText(request)}，要先问站长，可这次运行没法问。`;
export const helperUserDeniedMessage = (name: string, request: PermissionRequest) => `站长拒绝了：帮手「${name}」${permissionRequestText(request)}。`;
export const helperAskedMessage = (name: string, request: PermissionRequest, answer: PermissionAnswer) => `问过站长：帮手「${name}」想${permissionRequestText(request)}，站长选了“${PERMISSION_ANSWER_LABEL[answer]}”。`;
export const helperRuleAddedMessage = (name: string, rule: PermissionRule) => `站长给帮手「${name}」加了一条规则：${permissionRuleText(rule)}。运行结束后写进这张帮手卡。`;
/** 帮手来问时的确认卡：“帮手「修周报的」想改 src/report.py。” */
export function helperPermissionQuestion(runId: string, toolCallId: string, name: string, request: PermissionRequest, decision: StackedDecision, card: PermissionSettings): PermissionQuestion {
  const governing = decision.source === 'stacked' && decision.whose === 'helper' ? decision.helper : decision.her;
  return {
    runId, toolCallId, tool: request.tool, kind: request.kind, path: request.path, text: `帮手「${name}」想${permissionRequestText(request)}。`,
    rule: governing.source === 'rule' ? structuredClone(governing.rule) : null, alwaysRule: helperOffersAlwaysAllow(decision, card) ? alwaysAllowRule(request) : null, helper: name,
    ...(governing.source === 'rule' && governing === decision.helper ? { helperRule: true } : {}),
  };
}
