// 上下文管理与压缩（第六关起用）：压缩记录、上一次的真实用量、“现在的上下文”怎么拼出来，以及运行引擎和浏览器存储之间的接口。
// 会话原文一条不删。压缩只多存一份记录：哪几段换成了摘要。撤销就是不再用这份记录。
import { z } from 'zod';
import { IdSchema, TimestampSchema } from './common';
import { ModelRequestSchema, TokenUsageSchema } from './model';
import { reasoningText } from './model';
import type { Message, ModelBinding, TokenUsage } from './model';
import { RunReportSchema } from './runtime';
import type { SessionExecutionIdentity, SessionMessageGroup } from './session';

export const CONTEXT_BOUNDS = Object.freeze({ defaultKeepRecentTokens: 1_600, maxKeepRecentTokens: 3000, defaultThresholdPercent: 80, minThresholdPercent: 50, maxThresholdPercent: 95, maxSummaryCodePoints: 1900 });
/** 摘要作为一条用户消息发送，开头固定是这一句。 */
export const SUMMARY_PREFIX = '以下是之前对话的摘要：';
export const summaryMessage = (summary: string): Message => ({ role: 'user', content: `${SUMMARY_PREFIX}\n${summary}` });
/** 上下文这一块专用的错误码。message 都是写给学习者看的中文。 */
export const CONTEXT_ERROR = Object.freeze({
  /** 一次调用的真实输入超过教学窗口。 */ window: 'CONTEXT_WINDOW_EXCEEDED',
  /** 这一关没有开启上下文管理。 */ unavailable: 'CONTEXT_UNAVAILABLE',
  /** 循环历史里找不到“现在的上下文”那一段，不知道换哪里。 */ source: 'CONTEXT_SOURCE',
  /** 没有可以整理的旧内容。 */ nothingOld: 'CONTEXT_NOTHING_OLD',
  /** “近期内容”不是这次运行的“划分历史”给出的。 */ split: 'CONTEXT_SPLIT',
  /** 摘要不是模型读了旧内容以后写的。 */ summarySource: 'CONTEXT_SUMMARY_SOURCE',
  summaryEmpty: 'CONTEXT_SUMMARY_EMPTY',
  summaryTooLong: 'CONTEXT_SUMMARY_TOO_LONG',
});

/**
 * 按字数估 token：中日韩文字和全角标点每个 0.75，其余每个 0.3。
 * DeepSeek 文档给的是 0.6 和 0.3；2026-12-16 用第六关的资料实测，中文约 0.75。
 * 用来划分近期内容，和给界面显示“约”。教学窗口和自动压缩看服务商返回的真实数；服务商不报用量时，才按这个估算数判。
 */
export function estimateTextTokens(text: string): number {
  let hundredths = 0;
  for (const character of text) hundredths += wide(character) ? 75 : 30;
  return Math.ceil(hundredths / 100);
}
function wide(character: string): boolean {
  const code = character.codePointAt(0)!;
  // 中文标点、全角字符，加上中日韩文字。
  return (code >= 0x3000 && code <= 0x303f) || (code >= 0xff00 && code <= 0xffef) || /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u.test(character);
}
/** 不含思考：划分近期内容时，思考开没开，留下的对话都一样多。 */
export function estimateMessageTokens(messages: readonly Message[]): number {
  return messages.reduce((sum, message) => sum + estimateTextTokens((message.content ?? '') + (message.role === 'assistant' ? (message.tool_calls ?? []).map(call => call.function.name + call.function.arguments).join('') : '')), 0);
}

/**
 * 教学窗口看的用量：去掉思考。思考写多长，各家、各档强度差得很多，算进去，这一关的数字就对不上了。
 * 服务商只给输入的总数，其中传回去的思考按字数估；输出里的思考用它返回的数。
 * OpenAI 传回去的思考是加密的，没法按字数估，用当时报的 token 数。它多数型号只看这一轮里的思考，更早的不算。
 */
export function usageWithoutReasoning(binding: Pick<ModelBinding, 'options'>, messages: readonly Message[], usage: TokenUsage | null): Pick<TokenUsage, 'inputTokens' | 'outputTokens'> {
  const turn = messages.findLastIndex(message => message.role === 'user');
  const tokensOf = (message: Message, at: number) => message.role !== 'assistant' ? 0 : message.output_items ? (at > turn ? message.reasoning_tokens ?? 0 : 0) : estimateTextTokens(reasoningText(message));
  const returned = binding.options.thinking === 'disabled' ? 0 : messages.reduce((sum, message, at) => sum + tokensOf(message, at), 0);
  const less = (total: number | null | undefined, part: number) => total == null ? null : Math.max(0, total - part);
  return { inputTokens: less(usage?.inputTokens, returned), outputTokens: less(usage?.outputTokens, usage?.reasoningTokens ?? 0) };
}

const tokens = z.number().int().nonnegative();
/** 一次普通调用（写摘要的不算）用了多少。compactionId：调用那时候用的是哪一份压缩，没压缩过就是 null。 */
export const ContextUsageSchema = z.strictObject({ runId: IdSchema, callId: IdSchema, compactionId: IdSchema.nullable(), inputTokens: tokens.nullable(), outputTokens: tokens.nullable(), estimatedInputTokens: tokens, /** 这次回答按字数估的 token。以前存的记录没有这一项。 */ estimatedOutputTokens: tokens.optional(), at: TimestampSchema });
export type ContextUsage = z.infer<typeof ContextUsageSchema>;
type Measured = Pick<ContextUsage, 'inputTokens' | 'outputTokens'> & Partial<Pick<ContextUsage, 'estimatedInputTokens' | 'estimatedOutputTokens'>>;
/** “输入 + 输出”。服务商报了输入就用真实数；没报，用课程按字数估的数。两样都没有才是 null，这时不判断。 */
export const usedTokens = (usage: Measured | null): number | null => {
  if (!usage) return null;
  if (usage.inputTokens != null) return usage.inputTokens + (usage.outputTokens ?? 0);
  return usage.estimatedInputTokens === undefined ? null : usage.estimatedInputTokens + (usage.outputTokens ?? usage.estimatedOutputTokens ?? 0);
};
/** 这次的用量是不是按字数估的：服务商没报输入。界面上要标“约”。 */
export const usageEstimated = (usage: Pick<ContextUsage, 'inputTokens'> | null): boolean => usage !== null && usage.inputTokens == null;
export const thresholdTokens = (windowTokens: number, percent: number): number => Math.round(windowTokens * percent / 100);
/** “检查用量”看到的数。是它的输出端口，改结构等于改组件定义。 */
export const ContextCheckSchema = z.strictObject({ usedTokens: tokens.nullable(), thresholdTokens: tokens, windowTokens: tokens });
export type ContextCheck = z.infer<typeof ContextCheckSchema>;
export const overThreshold = (check: ContextCheck): boolean => check.usedTokens !== null && check.usedTokens > check.thresholdTokens;

export const CompactionSettingsSchema = z.strictObject({ keepRecentTokens: z.number().int().min(0).max(CONTEXT_BOUNDS.maxKeepRecentTokens), keepUserMessages: z.boolean() });
export type CompactionSettings = z.infer<typeof CompactionSettingsSchema>;
const compactionBody = z.strictObject({
  compactionId: IdSchema, workspaceId: IdSchema, agentSessionId: IdSchema, runId: IdSchema, callId: IdSchema, settings: CompactionSettingsSchema,
  summary: z.string().min(1).refine(text => [...text].length <= CONTEXT_BOUNDS.maxSummaryCodePoints, CONTEXT_ERROR.summaryTooLong),
  /** 勾了“留下用户说过的原话”时留下的，按先后排。 */
  userMessages: z.array(z.string()),
  /** 换成摘要的是哪几段对话。再次压缩时，包括以前已经换掉的。其余的段照原样发。 */
  summarizedGroupIds: z.array(IdSchema).min(1),
  /** 整理前后约多少 token，都是估的。 */
  estimatedTokens: z.strictObject({ before: tokens, after: tokens }),
  /** 写摘要的那次调用：发了什么，真实用量多少。 */
  request: ModelRequestSchema, usage: TokenUsageSchema.nullable(),
});
export type CompactionDraft = z.infer<typeof compactionBody>;
/** manual：点“压缩”；automatic：叫模型之前检查用量超过阈值，自动压缩；trial：试压缩，选定以后才生效。 */
export const CompactionTriggerSchema = z.enum(['manual', 'automatic', 'trial']);
export type CompactionTrigger = z.infer<typeof CompactionTriggerSchema>;
export const CompactionRecordSchema = compactionBody.extend({ trigger: CompactionTriggerSchema, createdAt: TimestampSchema });
export type CompactionRecord = z.infer<typeof CompactionRecordSchema>;
/** 不带任务的运行是为了什么：压缩，或者试压缩。 */
export const CompactionPurposeSchema = z.enum(['compaction', 'trial']);
export type CompactionPurpose = z.infer<typeof CompactionPurposeSchema>;
/**
 * 一个会话的上下文存档。
 * applied：生效过、还没撤销的压缩，最后一个是现在用的；撤销就是去掉最后一个。compactions 里的记录撤销以后也留着。
 * runs：压缩和试压缩各是一次单独的运行，它们的报告放在这里，不和会话里的运行混在一起。
 */
export const SessionContextArchiveSchema = z.strictObject({ version: z.number().int().nonnegative(), applied: z.array(IdSchema), compactions: z.array(CompactionRecordSchema), usage: ContextUsageSchema.nullable(), runs: z.array(z.strictObject({ purpose: CompactionPurposeSchema, report: RunReportSchema })) }).superRefine((context, ctx) => {
  const ids = new Set(context.compactions.map(record => record.compactionId));
  if (ids.size !== context.compactions.length || context.applied.some(id => !ids.has(id))) ctx.addIssue({ code: 'custom', message: 'SESSION_CONTEXT_RECORD: applied compactions must be stored once' });
});
export type SessionContextArchive = z.infer<typeof SessionContextArchiveSchema>;

type Group = Pick<SessionMessageGroup, 'messageGroupId' | 'messages'>;
/**
 * 划分历史：从最新一段往前留，放得下才留。一段就是存进会话的一组，工具请求和它的全部结果在同一组里。
 * 返回留下的第一段是第几段；0 就是全都算近期内容，没有旧内容可以整理。
 */
export function recentStart(groups: readonly Pick<Group, 'messages'>[], keepRecentTokens: number): number {
  let start = groups.length, size = 0;
  while (start > 0) { size += estimateMessageTokens(groups[start - 1]!.messages); if (size > keepRecentTokens) break; start--; }
  return start;
}
/** 把一份压缩套在会话原文上：用户原话、摘要、没换掉的对话。没有压缩就是全部对话。 */
export function applyCompaction<T extends Group>(groups: readonly T[], compaction: Pick<CompactionDraft, 'summary' | 'userMessages' | 'summarizedGroupIds'> | null): { groups: T[]; messages: Message[] } {
  const replaced = new Set(compaction?.summarizedGroupIds), kept = groups.filter(group => !replaced.has(group.messageGroupId));
  return { groups: kept, messages: [...compaction ? [...compaction.userMessages.map(content => ({ role: 'user' as const, content })), summaryMessage(compaction.summary)] : [], ...kept.flatMap(group => group.messages)] };
}
/** “现在的上下文”。 */
export interface SessionContextView {
  readonly workspaceId: string; readonly agentSessionId: string; readonly revision: number;
  readonly compaction: CompactionRecord | null;
  /** 照原样发的对话，一段一段的。untrustedGroupIds：来源对不上的段，能发，但不能当资料来源。 */
  readonly groups: readonly Group[]; readonly untrustedGroupIds: readonly string[];
  readonly messages: Message[];
  /** 上一次的用量，只在它量的就是现在这份上下文时才有。刚压缩完、刚换一份压缩时是 null。 */
  readonly usage: ContextUsage | null;
}
export function sessionContextView(archive: { session: { workspaceId: string; agentSessionId: string }; history: { revision: number; groups: readonly Group[]; unverifiableGroupIds: readonly string[] }; context?: SessionContextArchive | undefined }): SessionContextView {
  const { context } = archive, active = context?.applied.at(-1) ?? null, compaction = context?.compactions.find(record => record.compactionId === active) ?? null;
  const { groups, messages } = applyCompaction(archive.history.groups, compaction);
  return { workspaceId: archive.session.workspaceId, agentSessionId: archive.session.agentSessionId, revision: archive.history.revision, compaction, groups, untrustedGroupIds: archive.history.unverifiableGroupIds, messages, usage: context?.usage && context.usage.compactionId === active ? context.usage : null };
}

/** 一次普通调用量到的数。别的几项（哪次运行、哪份压缩、什么时候）由存的那一边补上。 */
export type MeasuredUsage = Pick<ContextUsage, 'callId' | 'inputTokens' | 'outputTokens' | 'estimatedInputTokens' | 'estimatedOutputTokens'>;
/** 运行引擎通过它读写上下文。写入的规则和 SessionPort 一样：返回了就是已经存好；失败就封住这次运行。 */
export interface SessionContextPort {
  read(identity: SessionExecutionIdentity, signal: AbortSignal): Promise<SessionContextView>;
  /** 一次普通调用返回以后马上记，在检查教学窗口之前。 */
  recordUsage(identity: SessionExecutionIdentity, usage: MeasuredUsage, signal: AbortSignal): Promise<void>;
  /** 压缩做好了。单独的压缩运行等整次运行正常结束才生效；自动压缩马上生效，后面的组件读到的就是新的上下文。 */
  update(identity: SessionExecutionIdentity, compaction: CompactionDraft, signal: AbortSignal): Promise<void>;
}
/** 给 context.* 组件用的句柄。 */
export interface ControlledContextHandle {
  /** 现在的上下文：没压缩过就是全部对话，压缩过就是摘要和后面的对话。 */
  read(): Promise<Message[]>;
  /** 自己读现在的上下文，再分成两堆。old 的最后一条是压缩要求，交给一次 LLM Call 就能写摘要。 */
  split(settings: CompactionSettings, instructions: string): Promise<{ old: Message[]; recent: Message[] }>;
  /** stack：循环历史手里那叠。给了就把里面和现在的上下文一样的那一段换掉，交回换好的整叠；单独压缩时没有循环历史，不给，交回新的上下文。 */
  update(summary: string, recent: Message[], stack?: readonly Message[]): Promise<Message[]>;
  /** usage：上一次的用量和阈值。compactable：现在有没有旧内容可以整理；没有的话，超过阈值也照常往下走。 */
  check(thresholdPercent: number): Promise<{ usage: ContextCheck; compactable: boolean }>;
}
