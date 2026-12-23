import { z } from 'zod';
import { CANVAS_DURATION_MS, MAX_MODEL_OUTPUT_TOKENS, MODEL_TIMEOUT_MS } from './output-budget';
import { ContentRefSchema, DiagnosticSchema, IdSchema, JsonInputGuardSchema, NonSensitiveJsonSchema, NonSensitiveObjectSchema, TimestampSchema, VERSIONS } from './common';
import { BindingSpecSchema, CallRecordSchema, MessageSchema, ModelDeltaSchema, TokenUsageSchema } from './model';
import { ProgramSchema } from './solution';
import { HelperRunSchema } from './subagents';

/** 一次运行最多走几步，哪一关都不超过它。走一步就是一次激活，观察运行的地方也照它留够位置。 */
export const MAX_RUN_STEPS = 1024;
export const LimitSpecSchema = z.strictObject({
  // 每一关在这些天花板以内定自己的数。工具只管整次运行的总数（maxToolCalls），一次回复提几条不另设上限。
  maxSteps: z.number().int().positive().max(MAX_RUN_STEPS), maxModelCalls: z.number().int().nonnegative().max(64), maxToolCalls: z.number().int().nonnegative().max(64),
  // 教学窗口：一次调用的真实输入超过它，这次运行就停下。只有教上下文管理的关卡写；写了才有压缩记录和用量记录。
  contextWindowTokens: z.number().int().positive().optional(),
  maxDurationMs: z.number().int().positive().max(3_600_000),
  // 一次请求的全部消息最多多少字。思考不算（measureContextCodePoints）。
  maxContextCodePoints: z.number().int().positive(),
  maxInputCodePoints: z.number().int().positive(), maxSystemCodePoints: z.number().int().positive(), maxUserCodePoints: z.number().int().positive(),
  // modelTimeoutMs：模型这么久没有动静就算超时，收到新内容会重新计时。toolTimeoutMs：一次工具调用总共最多多久。
  maxOutputTokens: z.number().int().positive(), modelTimeoutMs: z.number().int().positive(), toolTimeoutMs: z.number().int().positive(),
  maxDownloadBytes: z.number().int().positive(), maxDecodedBytes: z.number().int().positive(), maxRedirects: z.number().int().nonnegative().max(5),
  // 第十关的帮手（不写就照 SUBAGENT_LIMITS）：最多同时几个、一趟最多几张派活单、最后几次模型调用留给她、帮手交回最多多少字。
  maxConcurrentHelpers: z.number().int().min(1).max(3).optional(), maxDelegations: z.number().int().min(1).max(8).optional(),
  reservedMainModelCalls: z.number().int().min(0).max(8).optional(), maxHelperReturnCodePoints: z.number().int().min(100).max(4000).optional()
});
export type LimitSpec = z.infer<typeof LimitSpecSchema>;
export const PLATFORM_DEFAULTS = Object.freeze({ maxSteps: 256, maxModelCalls: 16, maxToolCalls: 16, maxDurationMs: 600_000, maxActivePerSession: 1, maxQueuedPerSession: 2, maxActivePerProcess: 2, sessionIdleMs: 1_800_000, sessionAbsoluteMs: 28_800_000, eventBufferBytes: 10 * 1024 * 1024, terminalRetentionMs: 1_800_000, localTraceCount: 50, localTraceBytes: 5 * 1024 * 1024, jsonBodyBytes: 512 * 1024, mutationsPerMinute: 20, autosaveDelayMs: 500, maxExtraAttemptsPerSlot: 2 });
const commonLimits = { maxSteps: 256, maxModelCalls: 1, maxToolCalls: 0, maxDurationMs: CANVAS_DURATION_MS, maxContextCodePoints: 24_000, maxInputCodePoints: 2_000, maxSystemCodePoints: 2_000, maxUserCodePoints: 2_000, maxOutputTokens: MAX_MODEL_OUTPUT_TOKENS, modelTimeoutMs: MODEL_TIMEOUT_MS, toolTimeoutMs: 30_000, maxDownloadBytes: 2 * 1024 * 1024, maxDecodedBytes: 2 * 1024 * 1024, maxRedirects: 5 };
export const INITIAL_LEVEL_LIMITS: Readonly<Record<'connect-model' | 'compose-messages' | 'call-tools', Readonly<LimitSpec>>> = Object.freeze({
  'connect-model': Object.freeze({ ...commonLimits }),
  'compose-messages': Object.freeze({ ...commonLimits }),
  'call-tools': Object.freeze({ ...commonLimits, maxToolCalls: 1 })
});
export const FixedInputSchema = z.strictObject({ inputVersion: z.literal('1.0.0'), task: NonSensitiveObjectSchema, messages: z.array(MessageSchema), conversationRevisionId: IdSchema.nullable(), conversationGeneration: z.number().int().nonnegative().nullable() });
export type FixedInput = z.infer<typeof FixedInputSchema>;
export const ContextMeasurementSchema = z.enum(['content', 'wireMessages']);
export const PreparedRunSchema = z.strictObject({ preparedRunId: IdSchema, program: ProgramSchema, bindings: z.array(BindingSpecSchema), input: FixedInputSchema, limits: LimitSpecSchema, contextMeasurement: ContextMeasurementSchema.optional(), environmentId: IdSchema, evidenceOrigin: z.enum(['real', 'test']),
  /** 只运行这一组组件（Program.groups 里的一组），不带任务。不写就是从方案的起点开始的普通运行。 */
  groupId: IdSchema.optional() });
export type PreparedRun = z.infer<typeof PreparedRunSchema>;
export const RunStatusSchema = z.enum(['queued', 'running', 'completed', 'failed', 'cancelled', 'interrupted']);
export type RunStatus = z.infer<typeof RunStatusSchema>;
export type TerminalRunStatus = Exclude<RunStatus, 'queued' | 'running'>;
export const RunHandleSchema = z.strictObject({ runId: IdSchema, status: RunStatusSchema });
export type RunHandle = z.infer<typeof RunHandleSchema>;
export const BudgetUsageSchema = z.strictObject({ steps: z.number().int().nonnegative(), modelCalls: z.number().int().nonnegative(), toolCalls: z.number().int().nonnegative(), elapsedMs: z.number().nonnegative(), contextCodePoints: z.number().int().nonnegative() });
export type BudgetUsage = z.infer<typeof BudgetUsageSchema>;
export const EventIdentitySchema = z.strictObject({ agentId: IdSchema.optional(), agentSpecId: IdSchema.optional(), parentAgentId: IdSchema.optional(), nodeId: IdSchema.optional(), activationId: IdSchema.optional(), parentEventId: IdSchema.optional() });
const envelope = EventIdentitySchema.extend({ schemaVersion: z.literal(VERSIONS.event), eventId: IdSchema, runId: IdSchema, seq: z.number().int().positive(), timestamp: TimestampSchema });
export const RunEventSchema = z.discriminatedUnion('type', [
  envelope.extend({ type: z.literal('run.status'), payload: z.strictObject({ status: RunStatusSchema }) }),
  envelope.extend({ type: z.literal('node.started'), payload: z.strictObject({ kind: IdSchema, regionIterations: JsonInputGuardSchema.pipe(z.record(IdSchema, z.number().int().nonnegative())) }) }),
  envelope.extend({ type: z.literal('node.completed'), payload: z.strictObject({ exit: IdSchema, outputs: NonSensitiveObjectSchema }) }),
  envelope.extend({ type: z.literal('state.changed'), payload: z.strictObject({ keys: z.array(IdSchema) }) }),
  envelope.extend({ type: z.literal('model.delta'), payload: z.strictObject({ callId: IdSchema, delta: ModelDeltaSchema }) }),
  envelope.extend({ type: z.literal('call.recorded'), payload: CallRecordSchema }),
  envelope.extend({ type: z.literal('budget.updated'), payload: BudgetUsageSchema }),
  envelope.extend({ type: z.literal('diagnostic'), payload: DiagnosticSchema }),
  envelope.extend({ type: z.literal('content.available'), payload: ContentRefSchema }),
  /** 第十关：一个帮手排上队、开始、用了一次电话或工具、交回、没办成、被停下。身份里的 agentId 是帮手的，parentAgentId 是她的。 */
  envelope.extend({ type: z.literal('helper.updated'), payload: HelperRunSchema }),
  envelope.extend({ type: z.literal('run.completed'), payload: z.strictObject({ status: z.enum(['completed', 'failed', 'cancelled', 'interrupted']), reportId: IdSchema }) })
]);
export type RunEvent = z.infer<typeof RunEventSchema>;
export type RunEventInput = RunEvent extends infer E ? E extends RunEvent ? Pick<E, 'type' | 'payload'> & z.infer<typeof EventIdentitySchema> : never : never;
/** Used for display recovery only; unknown execution schemas never use this fallback. */
export const DisplayEventSchema = EventIdentitySchema.extend({ schemaVersion: z.string(), eventId: IdSchema, runId: IdSchema, seq: z.number().int().positive(), timestamp: TimestampSchema, type: z.string(), payload: NonSensitiveJsonSchema });
export type DisplayEvent = z.infer<typeof DisplayEventSchema>;
export const EventGapSchema = z.strictObject({ fromSeq: z.number().int().positive(), toSeq: z.number().int().positive(), reason: z.enum(['retention', 'local_trim', 'unknown_version']), summary: z.string() });
export type EventGap = z.infer<typeof EventGapSchema>;
export const RunReportSchema = z.strictObject({
  runId: IdSchema, reportId: IdSchema, preparedRunId: IdSchema, status: RunStatusSchema,
  createdAt: TimestampSchema, startedAt: TimestampSchema.nullable(), endedAt: TimestampSchema.nullable(),
  outputs: NonSensitiveObjectSchema, agentStates: JsonInputGuardSchema.pipe(z.record(IdSchema, NonSensitiveObjectSchema)), budget: BudgetUsageSchema,
  calls: z.array(CallRecordSchema), diagnostics: z.array(DiagnosticSchema), usage: TokenUsageSchema.nullable(), lastSeq: z.number().int().nonnegative(),
  /** 第十关：这一趟派过的帮手，一张派活单一条。没派过就没有这一项。 */
  helpers: z.array(HelperRunSchema).optional(),
  /** 第十一关：这次运行没人在旁边，询问都按拒绝处理了。有人在旁边的运行没有这一项。 */
  unattended: z.literal(true).optional()
}).superRefine((report, ctx) => {
  const terminal = !['queued', 'running'].includes(report.status);
  if (terminal !== (report.endedAt !== null)) ctx.addIssue({ code: 'custom', path: ['endedAt'], message: 'RUN_TERMINAL: only a terminal report has endedAt' });
});
export type RunReport = z.infer<typeof RunReportSchema>;
export const RunObservationSchema = z.strictObject({ runId: IdSchema, events: z.array(DisplayEventSchema), afterSeq: z.number().int().nonnegative(), nextSeq: z.number().int().nonnegative(), gap: EventGapSchema.nullable(), status: RunStatusSchema });
export type RunObservation = z.infer<typeof RunObservationSchema>;
export const StateChangeSchema = z.discriminatedUnion('operation', [
  z.strictObject({ operation: z.literal('set'), key: IdSchema, value: NonSensitiveJsonSchema }),
  /** 接在已经存着的那一串后面。value 是要接上去的几条，不是整串。没有存过就不能接。 */
  z.strictObject({ operation: z.literal('append'), key: IdSchema, value: z.array(NonSensitiveJsonSchema) }),
  z.strictObject({ operation: z.literal('delete'), key: IdSchema })
]);
export type StateChange = z.infer<typeof StateChangeSchema>;
export const StepResultSchema = z.strictObject({ outputs: NonSensitiveObjectSchema, exit: IdSchema, stateChanges: z.array(StateChangeSchema) });
export type StepResult = z.infer<typeof StepResultSchema>;
export const ActivationOutputSchema = z.strictObject({ agentId: IdSchema, nodeId: IdSchema, activationId: IdSchema, regionIterations: JsonInputGuardSchema.pipe(z.record(IdSchema, z.number().int().nonnegative())), outputs: NonSensitiveObjectSchema });
export type ActivationOutput = z.infer<typeof ActivationOutputSchema>;
