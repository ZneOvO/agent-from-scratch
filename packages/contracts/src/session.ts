import { z } from 'zod';
import { MAX_MODEL_OUTPUT_TOKENS, MODEL_TIMEOUT_MS, SESSION_CURRENT_BUDGET, SESSION_DURATION_MS, SESSION_LEGACY_BUDGET, SessionBudgetPolicySchema, type SessionBudgetPolicy } from './output-budget';
import { DiagnosticSchema, IdSchema, NonSensitiveObjectSchema, TimestampSchema, VersionSchema } from './common';
import { BindingSpecSchema, CallRecordSchema, MessageSchema, ModelRequestSchema, ModelResponseSchema } from './model';
import { LimitSpecSchema, RunReportSchema } from './runtime';
import { CompileResultSchema, ProgramSchema, SolutionSpecSchema } from './solution';
import { DraftSolutionSchema } from './workspace';
import type { Message, ModelResponse, ToolResult } from './model';
import { EvaluationReportSchema } from './evaluation';
import { SessionContextArchiveSchema } from './session-context';
import type { CompactionPurpose, ControlledContextHandle, SessionContextPort } from './session-context';
import type { SkillSnapshot } from './skill';
import type { MemoryNote } from './memory';
import { MemoryBookSchema } from './memory';
import { ProjectRunRecordSchema } from './project';

export const SESSION_CONTROL_VERSION = '1.0.0';
export const SESSION_CONTROL_BOUNDS = Object.freeze({ minModelCalls: 2, defaultModelCalls: 6, maxModelCalls: 8, maxPendingSupplements: 3, maxPendingTasks: 3, maxInputCodePoints: 2000, maxAutomaticTasks: 3 });
/** 一次请求的全部消息最多多少字，思考不算。防失控用的；装不装得下由型号自己的上下文窗口决定，超了服务商会报错。 */
export const SESSION_CONTROL_CAPACITY = Object.freeze({ maxContextCodePoints: 1_000_000 });
/** 一次运行里的两个次数，每一关可以自己定。不写就是第五关的：叫模型 2–8 次，工具 4 次。 */
export interface SessionCallBounds { minModelCalls: number; maxModelCalls: number; maxToolCalls: number }
export function sessionControlLimits(maxModelCalls = 6, budgetPolicy: SessionBudgetPolicy = SESSION_CURRENT_BUDGET, own: Partial<SessionCallBounds> = {}) {
  const minimum = own.minModelCalls ?? SESSION_CONTROL_BOUNDS.minModelCalls, maximum = own.maxModelCalls ?? SESSION_CONTROL_BOUNDS.maxModelCalls;
  if (!Number.isInteger(maxModelCalls) || maxModelCalls < minimum || maxModelCalls > maximum) throw new RangeError(`Model calls must be an integer from ${minimum} through ${maximum}`);
  return LimitSpecSchema.parse({ maxSteps: 512, maxModelCalls, maxToolCalls: own.maxToolCalls ?? 4, maxDurationMs: SESSION_DURATION_MS, maxContextCodePoints: SESSION_CONTROL_CAPACITY.maxContextCodePoints, maxInputCodePoints: 2000, maxSystemCodePoints: 2000, maxUserCodePoints: 2000, maxOutputTokens: SessionBudgetPolicySchema.parse(budgetPolicy) === SESSION_CURRENT_BUDGET ? MAX_MODEL_OUTPUT_TOKENS : 4096, modelTimeoutMs: MODEL_TIMEOUT_MS, toolTimeoutMs: 30_000, maxDownloadBytes: 2 * 1024 * 1024, maxDecodedBytes: 2 * 1024 * 1024, maxRedirects: 5 });
}
/** Full matching is required when restoring an authenticated historical configuration. 叫模型和工具的次数每一关自己定，不在这里比。 */
export function sessionPolicyForLimits(limits: z.infer<typeof LimitSpecSchema>): SessionBudgetPolicy {
  const checked = LimitSpecSchema.parse(limits);
  for (const policy of [SESSION_LEGACY_BUDGET, SESSION_CURRENT_BUDGET]) {
    const expected = sessionControlLimits(SESSION_CONTROL_BOUNDS.defaultModelCalls, policy);
    if ((Object.keys(expected) as (keyof typeof expected)[]).every(key => key === 'maxModelCalls' || key === 'maxToolCalls' || expected[key] === checked[key])) return policy;
  }
  throw new Error('Unsupported historical session budget');
}
/** 学习者能在哪个范围里调"每次运行最多调用模型"。每一关自己定。 */
export const SessionAdjustableModelCallsSchema = z.strictObject({ field: z.literal('maxModelCalls'), minimum: z.number().int().min(1), maximum: z.number().int().max(64), default: z.number().int() }).refine(value => value.minimum <= value.default && value.default <= value.maximum, { message: 'ADJUSTABLE_MODEL_CALLS: default must be inside the range' });
export const ConfigurationFingerprintSchema = z.string().regex(/^[a-f0-9]{64}$/);
export const DigestSchema = z.string().regex(/^[a-f0-9]{64}$/);
/** 会话的主题。每一关在自己的定义里列出有哪些。 */
export const SessionTopicSchema = IdSchema;
/** levelVersion：这个会话是在这一关的哪一版里开的。以前存下的会话没有它，也就不会被现在的版本列出来。 */
export const AgentSessionSchema = z.strictObject({ schemaVersion: z.literal(SESSION_CONTROL_VERSION), workspaceId: IdSchema, agentSessionId: IdSchema, levelId: IdSchema, levelVersion: VersionSchema.optional(), name: z.string().min(1).max(100), topic: SessionTopicSchema, revision: z.number().int().nonnegative(), createdAt: TimestampSchema, updatedAt: TimestampSchema });
export type AgentSession = z.infer<typeof AgentSessionSchema>;
export const SessionExecutionIdentitySchema = z.strictObject({ workspaceId: IdSchema, agentSessionId: IdSchema, runChainId: IdSchema, runId: IdSchema, runLeaseFence: z.number().int().positive(), configurationFingerprint: ConfigurationFingerprintSchema });
export type SessionExecutionIdentity = z.infer<typeof SessionExecutionIdentitySchema>;
/** 一次运行现在的样子。字段叫 connection 是沿用已经存进浏览器的写法，里面就是这次运行的身份。 */
export interface SessionRunState { connection: SessionExecutionIdentity; status: 'starting' | 'running' | 'stopping' | 'completed' | 'failed' | 'cancelled' | 'interrupted'; queuePaused: boolean;
  /** 不带任务的运行才有：压缩，或者试压缩。 */
  purpose?: CompactionPurpose }
export const SessionInputTextSchema = z.string().min(1).refine(text => [...text].length <= 2000, 'SESSION_INPUT_LIMIT: at most 2000 Unicode code points');
export const SessionInputSchema = z.strictObject({ inputId: IdSchema, commandId: IdSchema, workspaceId: IdSchema, agentSessionId: IdSchema, kind: z.enum(['initial', 'supplement', 'followUp']), source: z.enum(['manual', 'teachingPreset']), text: SessionInputTextSchema, revision: z.number().int().nonnegative(), sequence: z.number().int().nonnegative(), state: z.enum(['pendingSubmit', 'pending', 'consumed', 'withdrawn', 'paused']), acceptedAt: TimestampSchema.nullable(), runId: IdSchema.nullable(), consumedByRunId: IdSchema.nullable(), effectiveCallId: IdSchema.nullable() }).superRefine((input, ctx) => {
  if ((input.kind === 'supplement' && input.runId === null) || (input.state === 'consumed' ? input.consumedByRunId === null : input.consumedByRunId !== null) || (input.effectiveCallId !== null && input.state !== 'consumed') || (input.state === 'pendingSubmit' && input.acceptedAt !== null)) ctx.addIssue({ code: 'custom', message: 'SESSION_INPUT_STATE: pending, consumed and actual request states must remain distinct' });
});
export type SessionInput = z.infer<typeof SessionInputSchema>;
export const InputConsumptionSchema = SessionExecutionIdentitySchema.extend({ consumptionId: IdSchema, boundaryId: IdSchema, inputs: z.array(SessionInputSchema), savedRevision: z.number().int().nonnegative(), digest: DigestSchema, persisted: z.literal(true) });
export type InputConsumption = z.infer<typeof InputConsumptionSchema>;
export const SessionMessageGroupSchema = SessionExecutionIdentitySchema.extend({ messageGroupId: IdSchema, callId: IdSchema, kind: z.enum(['answer', 'toolBatch']), messages: z.array(MessageSchema).min(1), inputIds: z.array(IdSchema), sourceCallIds: z.array(IdSchema), parentGroupIds: z.array(IdSchema), contentDigest: DigestSchema }).superRefine((group, ctx) => {
  const assistants = group.messages.filter(message => message.role === 'assistant');
  const users = group.messages.filter(message => message.role === 'user');
  const tools = group.messages.filter(message => message.role === 'tool');
  const assistant = assistants[0];
  const calls = assistant?.tool_calls ?? [];
  if (assistants.length !== 1 || group.messages.some(message => message.role === 'system') || users.length !== group.inputIds.length || group.messages[users.length]?.role !== 'assistant' || group.messages.slice(0, users.length).some(message => message.role !== 'user')) ctx.addIssue({ code: 'custom', message: 'SESSION_GROUP_SHAPE: users then exactly one complete assistant group' });
  if (new Set(group.inputIds).size !== group.inputIds.length || new Set(calls.map(call => call.id)).size !== calls.length) ctx.addIssue({ code: 'custom', message: 'SESSION_GROUP_DUPLICATE: unique input and tool identities required' });
  if (group.kind === 'answer' ? calls.length !== 0 || tools.length !== 0 : calls.length === 0 || tools.length !== calls.length || tools.some((tool, index) => tool.tool_call_id !== calls[index]?.id)) ctx.addIssue({ code: 'custom', message: 'SESSION_TOOL_GROUP: complete ordered tool batch required' });
});
export type SessionMessageGroup = z.infer<typeof SessionMessageGroupSchema>;
export const SessionHistorySchema = z.strictObject({ workspaceId: IdSchema, agentSessionId: IdSchema, revision: z.number().int().nonnegative(), groups: z.array(SessionMessageGroupSchema), messages: z.array(MessageSchema), unverifiableGroupIds: z.array(IdSchema) }).superRefine((history, ctx) => {
  if (history.groups.some(group => group.workspaceId !== history.workspaceId || group.agentSessionId !== history.agentSessionId) || new Set(history.groups.map(group => group.messageGroupId)).size !== history.groups.length || JSON.stringify(history.messages) !== JSON.stringify(history.groups.flatMap(group => group.messages))) ctx.addIssue({ code: 'custom', message: 'SESSION_HISTORY_SCOPE: history must contain complete unique groups from this session' });
});
export type SessionHistory = z.infer<typeof SessionHistorySchema>;
export const SaveCheckpointSchema = SessionExecutionIdentitySchema.extend({ checkpointId: IdSchema, expectedRevision: z.number().int().nonnegative(), nextRevision: z.number().int().positive(), group: SessionMessageGroupSchema, consumptions: z.array(InputConsumptionSchema), digest: DigestSchema }).superRefine((checkpoint, ctx) => {
  if (checkpoint.nextRevision !== checkpoint.expectedRevision + 1 || Object.keys(SessionExecutionIdentitySchema.shape).some(key => Reflect.get(checkpoint, key) !== Reflect.get(checkpoint.group, key))) ctx.addIssue({ code: 'custom', message: 'SESSION_CHECKPOINT_SCOPE: matching identity and sequential revision required' });
});
export type SaveCheckpoint = z.infer<typeof SaveCheckpointSchema>;
/** connectionGeneration 只剩占位，固定写 1，已经没有用。 */
export const SaveAcknowledgementSchema = SessionExecutionIdentitySchema.extend({ connectionGeneration: z.number().int().positive(), checkpointId: IdSchema, digest: DigestSchema, revision: z.number().int().positive(), persisted: z.literal(true) });
export type SaveAcknowledgement = z.infer<typeof SaveAcknowledgementSchema>;
export const NextTaskIntentSchema = SessionExecutionIdentitySchema.extend({ intentId: IdSchema, input: SessionInputSchema, savedRevision: z.number().int().nonnegative(), completedCallId: IdSchema, automaticTasksStarted: z.number().int().min(0).max(2) });
export type NextTaskIntent = z.infer<typeof NextTaskIntentSchema>;
export const SessionConfigurationSnapshotSchema = z.strictObject({ schemaVersion: z.literal(SESSION_CONTROL_VERSION), levelId: IdSchema, levelVersion: VersionSchema, solution: SolutionSpecSchema, program: ProgramSchema, limits: LimitSpecSchema });
export type SessionConfigurationSnapshot = z.infer<typeof SessionConfigurationSnapshotSchema>;
export const AuthenticatedEvidencePayloadSchema = SessionExecutionIdentitySchema.extend({ schemaVersion: z.literal(SESSION_CONTROL_VERSION), envelopeId: IdSchema, kind: z.enum(['call', 'group', 'request', 'report']), origin: z.enum(['real', 'test']), messageGroupId: IdSchema.nullable(), callId: IdSchema.nullable(), contentDigest: DigestSchema, requestGroupIds: z.array(IdSchema), parentEnvelopeIds: z.array(IdSchema), program: ProgramSchema, bindings: z.array(BindingSpecSchema), limits: LimitSpecSchema, issuedAt: TimestampSchema });
// 0.5.0 和更早的版本写过这三个签名字段。现在不签名，新记录不写；留着是为了读得出旧存档。
const formerSignature = { algorithm: z.enum(['HMAC-SHA256', 'none']).optional(), keyId: IdSchema.optional(), authenticationTag: DigestSchema.optional() };
export const AuthenticatedEvidenceEnvelopeSchema = z.strictObject({ payload: AuthenticatedEvidencePayloadSchema, ...formerSignature });
export type AuthenticatedEvidenceEnvelope = z.infer<typeof AuthenticatedEvidenceEnvelopeSchema>;
export const AuthenticatedArchiveContentSchema = z.strictObject({ envelope: AuthenticatedEvidenceEnvelopeSchema, content: NonSensitiveObjectSchema });
/** Browser atomically saves the group, consumption and every complete evidence item in this bundle. */
export const SessionCheckpointBundleSchema = z.strictObject({ checkpoint: SaveCheckpointSchema, evidence: z.array(AuthenticatedArchiveContentSchema), archiveDigest: DigestSchema });
export type SessionCheckpointBundle = z.infer<typeof SessionCheckpointBundleSchema>;
/** Archive form of an evidence item. Every item is signed over its full configuration (payload program,
 * bindings and limits; content `configuration`), but a whole session repeats the same few configurations in
 * every item. A compact item leaves those four fields out and names its configuration by the signed
 * `configurationFingerprint`; `SessionArchive.configurations` holds each one once. They are put back before any
 * digest or tag check, so signatures and digests are the ones originally issued. Items whose fields do not match
 * one archived configuration stay in full form. */
export const ArchivedEvidencePayloadSchema = AuthenticatedEvidencePayloadSchema.partial({ program: true, bindings: true, limits: true });
export const ArchivedEvidenceEnvelopeSchema = z.strictObject({ payload: ArchivedEvidencePayloadSchema, ...formerSignature });
export type ArchivedEvidenceEnvelope = z.infer<typeof ArchivedEvidenceEnvelopeSchema>;
export const ArchivedEvidenceSchema = z.strictObject({ envelope: ArchivedEvidenceEnvelopeSchema, content: NonSensitiveObjectSchema });
export type ArchivedEvidence = z.infer<typeof ArchivedEvidenceSchema>;
export const SessionArchiveConfigurationSchema = z.strictObject({ configurationFingerprint: ConfigurationFingerprintSchema, configuration: SessionConfigurationSnapshotSchema });
export type SessionArchiveConfiguration = z.infer<typeof SessionArchiveConfigurationSchema>;
export const SessionArchiveSchema = z.strictObject({ schemaVersion: z.literal(SESSION_CONTROL_VERSION), session: AgentSessionSchema, history: SessionHistorySchema, inputs: z.array(SessionInputSchema), consumptions: z.array(InputConsumptionSchema), evidence: z.array(ArchivedEvidenceSchema), reports: z.array(RunReportSchema), configurations: z.array(SessionArchiveConfigurationSchema).optional(),
  /** 压缩记录和上一次的用量。没有开启上下文管理的关卡、以前的存档都没有这一项。 */
  context: SessionContextArchiveSchema.optional() }).superRefine((archive, ctx) => {
  const scope = archive.session;
  const same = (value: { workspaceId: string; agentSessionId: string }) => value.workspaceId === scope.workspaceId && value.agentSessionId === scope.agentSessionId;
  if (!same(archive.history) || archive.inputs.some(input => !same(input)) || archive.consumptions.some(consumption => !same(consumption)) || archive.evidence.some(item => !same(item.envelope.payload)) || (archive.context?.compactions ?? []).some(record => !same(record)) || new Set(archive.inputs.map(input => input.inputId)).size !== archive.inputs.length) ctx.addIssue({ code: 'custom', message: 'SESSION_ARCHIVE_SCOPE: all material must belong to this unique session' });
  const configurations = new Set((archive.configurations ?? []).map(entry => entry.configurationFingerprint));
  if (configurations.size !== (archive.configurations ?? []).length) ctx.addIssue({ code: 'custom', message: 'SESSION_ARCHIVE_CONFIGURATION: each configuration is archived once' });
  for (const item of archive.evidence) {
    const p = item.envelope.payload, omitted = [p.program, p.bindings, p.limits].filter(value => value === undefined).length;
    if (omitted === 0) continue;
    if (omitted !== 3 || 'configuration' in item.content || !configurations.has(p.configurationFingerprint)) ctx.addIssue({ code: 'custom', message: 'SESSION_ARCHIVE_CONFIGURATION: a compact item names one archived configuration and leaves out all of its copies' });
  }
});
export type SessionArchive = z.infer<typeof SessionArchiveSchema>;
export const SessionErrorCodeSchema = z.enum(['SESSION_PORT_REQUIRED', 'SESSION_SCOPE', 'SESSION_RUN_ENDED', 'SESSION_OTHER_TAB', 'SESSION_COMMAND_CONFLICT', 'SESSION_REVISION_CONFLICT', 'SESSION_INPUT_CONSUMED', 'SESSION_INPUT_LIMIT', 'SESSION_QUEUE_FULL', 'SESSION_SAVE_FAILED', 'SESSION_SAVE_ACK', 'SESSION_GROUP_INVALID', 'SESSION_GROUP_CONFLICT', 'SESSION_NOT_SAVED', 'SESSION_PENDING_SUPPLEMENTS', 'SESSION_EVIDENCE_INVALID', 'SESSION_WORKSPACE_ACTIVE', 'SESSION_WINDOW_UNVERIFIED', 'SESSION_MODEL_WINDOW', 'SESSION_COMPACTION_UNWIRED', 'SESSION_COMPACTION_NONE']);
export type SessionErrorCode = z.infer<typeof SessionErrorCodeSchema>;

/** Run-scoped authority injected by the platform. Implementations serialize state changes per session.
 * A resolved mutation promise means the change is already in browser storage. A rejected one
 * permanently seals this Run; retrying storage does not resume its dispatch.
 */
export interface SessionPort {
  readonly identity: Omit<SessionExecutionIdentity, 'runId'>;
  prepareRun(runId: string, signal: AbortSignal): Promise<InputConsumption>;
  beforeDispatch(identity: SessionExecutionIdentity, signal: AbortSignal): Promise<void>;
  load(identity: SessionExecutionIdentity, signal: AbortSignal): Promise<SessionHistory>;
  takeSupplements(identity: SessionExecutionIdentity, boundaryId: string, signal: AbortSignal): Promise<InputConsumption>;
  save(checkpoint: SaveCheckpoint, signal: AbortSignal): Promise<SaveAcknowledgement>;
  nextTask(identity: SessionExecutionIdentity, completedCallId: string, savedRevision: number, signal: AbortSignal): Promise<NextTaskIntent | null>;
  /** Called at the actual transport record 'sent', never merely when consumption happened. */
  recordRequest(identity: SessionExecutionIdentity, call: z.infer<typeof CallRecordSchema>, request: z.infer<typeof ModelRequestSchema>, inputIds: readonly string[], groupIds: readonly string[]): void;
  end(identity: SessionExecutionIdentity, status: z.infer<typeof RunReportSchema>['status']): void;
  /** 只有开了教学窗口的关卡才有。 */
  readonly context?: SessionContextPort;
  /** 只有用 Skill 的关卡才有：这次运行开始时存下的可用列表。 */
  readonly skills?: SessionSkillsPort;
  /** 只有用记忆的关卡才有：现在有效的记录。每次问都重新读，不存快照。 */
  readonly memory?: SessionMemoryPort;
}
export interface SessionSkillsPort { list(identity: SessionExecutionIdentity, signal: AbortSignal): Promise<SkillSnapshot> }
export interface SessionMemoryPort { notes(identity: SessionExecutionIdentity, signal: AbortSignal): Promise<MemoryNote[]> }
/** 组件拿到的记忆。每次读都是现在的样子：同一次运行里刚改过、划过的，下一次就是新的。 */
export interface ControlledMemoryHandle { notes(): Promise<MemoryNote[]> }
/** 组件拿到的可用列表。同一次运行里每次读到的都是同一份。 */
export interface ControlledSkillsHandle { list(): Promise<SkillSnapshot> }
export interface ControlledSessionHandle {
  load(): Promise<SessionHistory>;
  save(response: ModelResponse, results?: ToolResult[]): Promise<SaveAcknowledgement>;
  takeSupplements(messages: Message[], response: ModelResponse): Promise<{ messages: Message[]; inputs: SessionInput[]; consumption: InputConsumption }>;
  /** 她刚说完的那一段以后，客人补了什么。不收东西，只交出补充；同一段读几次都是同一份。 */
  readSupplements(): Promise<{ supplements: Message[]; inputs: SessionInput[]; consumption: InputConsumption }>;
  nextTask(response: ModelResponse): Promise<NextTaskIntent | null>;
  readonly context?: ControlledContextHandle;
  readonly skills?: ControlledSkillsHandle;
  readonly memory?: ControlledMemoryHandle;
}
/** 作品里的一次运行：role 是它在这份作品里的身份，例如练习、成品。 */
export const SubmissionRunSchema = z.strictObject({ role: IdSchema, runId: IdSchema, callId: IdSchema, output: z.string(), report: RunReportSchema, request: ModelRequestSchema.optional(), response: ModelResponseSchema });
export type SubmissionRun = z.infer<typeof SubmissionRunSchema>;
/** 一份作品：一个会话里选出来的几次运行，按做的先后排，最后一次是成品。 */
export const SubmissionWorkSchema = z.strictObject({ topic: SessionTopicSchema, agentSessionId: IdSchema, configurationFingerprint: ConfigurationFingerprintSchema, runs: z.array(SubmissionRunSchema).min(1), history: SessionHistorySchema, evidence: z.array(z.strictObject({ envelope: AuthenticatedEvidenceEnvelopeSchema, content: NonSensitiveObjectSchema })) });
export type SubmissionWork = z.infer<typeof SubmissionWorkSchema>;
/** 0.5.0 只有第五关，两份作品各占一个字段。读到那种写法就换成列表；别的原样返回。只换形状，不校验。 */
export function upgradeSubmissionWorks(value: unknown): unknown {
  if (!value || typeof value !== 'object' || !('arithmetic' in value) || !('conditionals' in value)) return value;
  const { arithmetic, conditionals, ...rest } = value as Record<string, unknown>;
  const work = (item: unknown) => {
    if (!item || typeof item !== 'object' || !('finalRunId' in item)) return item;
    const { finalRunId, exerciseRunId, finalCallId, exerciseCallId, finalOutput, exerciseOutput, finalReport, exerciseReport, finalRequest, finalResponse, exerciseResponse, ...same } = item as Record<string, unknown>;
    return { ...same, runs: [{ role: 'exercise', runId: exerciseRunId, callId: exerciseCallId, output: exerciseOutput, report: exerciseReport, response: exerciseResponse }, { role: 'self-test', runId: finalRunId, callId: finalCallId, output: finalOutput, report: finalReport, request: finalRequest, response: finalResponse }] };
  };
  return { ...rest, works: [work(arithmetic), work(conditionals)] };
}
export const SubmissionSnapshotSchema = z.preprocess(upgradeSubmissionWorks, z.strictObject({ schemaVersion: z.literal(SESSION_CONTROL_VERSION), submissionId: IdSchema, commandId: IdSchema.optional(), workspaceId: IdSchema, levelId: IdSchema, configurationFingerprint: ConfigurationFingerprintSchema, solution: SolutionSpecSchema, program: ProgramSchema, bindings: z.array(BindingSpecSchema), limits: LimitSpecSchema, createdAt: TimestampSchema, works: z.array(SubmissionWorkSchema).min(1),
  /** 用记忆的关卡才有：交付那一刻的记忆本子。判定要看有效的记录和它们的来源。 */
  memory: MemoryBookSchema.optional(),
  /** 有项目的关卡（第九关）才有：成品那次运行开始和结束时的项目，和用底稿里的原测试跑的结果。 */
  project: ProjectRunRecordSchema.optional() }).superRefine((snapshot, ctx) => {
  const unique = (values: string[]) => new Set(values).size === values.length;
  if (!unique(snapshot.works.map(work => work.topic)) || !unique(snapshot.works.map(work => work.agentSessionId)) || snapshot.works.some(work => work.configurationFingerprint !== snapshot.configurationFingerprint || !unique(work.runs.map(run => run.role)))) ctx.addIssue({ code: 'custom', message: 'SUBMISSION_WORK_SCOPE: distinct topic sessions with one actual configuration' });
}));
export type SubmissionSnapshot = z.infer<typeof SubmissionSnapshotSchema>;
/** 一份作品的成品是哪次运行。 */
export const finalRun = (work: Pick<SubmissionWork, 'runs'>): SubmissionRun => work.runs.at(-1)!;
export const SubmissionWorkResultSchema = z.strictObject({ topic: SessionTopicSchema, agentSessionId: IdSchema, runId: IdSchema, status: z.enum(['passed', 'not_passed', 'incomplete']), diagnostics: z.array(DiagnosticSchema), freeTextSemanticsVerified: z.literal(false) });
export type SubmissionWorkResult = z.infer<typeof SubmissionWorkResultSchema>;
export const SubmissionReportSchema = z.preprocess(upgradeSubmissionWorks, z.strictObject({ schemaVersion: z.literal(SESSION_CONTROL_VERSION), submissionId: IdSchema, reportId: IdSchema, configurationFingerprint: ConfigurationFingerprintSchema, status: z.enum(['passed', 'not_passed', 'incomplete']), works: z.array(SubmissionWorkResultSchema).min(1), createdAt: TimestampSchema }));
export type SubmissionReport = z.infer<typeof SubmissionReportSchema>;
/** Copies the actual accepted kernel/configuration only; no credential references or L05 histories. */
export const SessionCapabilityInheritanceSchema = z.strictObject({ schemaVersion: z.literal(SESSION_CONTROL_VERSION), fromLevelId: IdSchema, toLevelId: IdSchema, acceptedSnapshotId: IdSchema, solution: SolutionSpecSchema, program: ProgramSchema, configurationFingerprint: ConfigurationFingerprintSchema, createEmptySessions: z.literal(true) });
export type SessionCapabilityInheritance = z.infer<typeof SessionCapabilityInheritanceSchema>;

/** Trusted, read-only session compilation. No Run, lease, input consumption, provider probe or
 * evidence is created. Current input/topic validate the profile but never enter its fingerprint.
 * CredentialSession generations are checked again on start; a preflight grants no authority. */
export const SessionBindingRefsSchema = z.array(z.strictObject({ bindingId: IdSchema, generation: z.number().int().nonnegative().nullable() }));
export type SessionBindingRefs = z.infer<typeof SessionBindingRefsSchema>;
export const SessionCompilationRequestSchema = z.strictObject({ levelId: IdSchema, levelVersion: VersionSchema, solution: DraftSolutionSchema, budgetPolicy: SessionBudgetPolicySchema.optional(), bindingRefs: SessionBindingRefsSchema, maxModelCalls: z.number().int().min(1).max(64), topic: SessionTopicSchema, currentInput: SessionInputTextSchema });
export const SessionCompilationResponseSchema = z.strictObject({ schemaVersion: z.literal(SESSION_CONTROL_VERSION), result: CompileResultSchema, configurationFingerprint: ConfigurationFingerprintSchema.nullable(), configuration: SessionConfigurationSnapshotSchema.nullable() }).superRefine((response, ctx) => {
  if (!response.result.ok) {
    if (response.configurationFingerprint !== null || response.configuration !== null) ctx.addIssue({ code: 'custom', message: 'Failed compilation cannot expose a usable configuration or fingerprint' });
  } else if (!response.configurationFingerprint || !response.configuration || JSON.stringify(response.configuration.solution) !== JSON.stringify(response.result.solution) || JSON.stringify(response.configuration.program) !== JSON.stringify(response.result.program)) ctx.addIssue({ code: 'custom', message: 'Successful compilation requires its actual matching configuration and fingerprint' });
});
export type SessionCompilationRequest = z.infer<typeof SessionCompilationRequestSchema>;
export type SessionCompilationResponse = z.infer<typeof SessionCompilationResponseSchema>;
export const SessionSubmissionResponseSchema = z.strictObject({ schemaVersion: z.literal(SESSION_CONTROL_VERSION), snapshot: SubmissionSnapshotSchema, report: SubmissionReportSchema, evaluationReport: z.lazy(() => EvaluationReportSchema).nullable() }).superRefine((value, ctx) => {
  const { snapshot, report, evaluationReport } = value;
  if (report.submissionId !== snapshot.submissionId || report.configurationFingerprint !== snapshot.configurationFingerprint || report.works.length !== snapshot.works.length || report.works.some((result, index) => { const work = snapshot.works[index]!; return result.topic !== work.topic || result.agentSessionId !== work.agentSessionId || result.runId !== finalRun(work).runId; })) ctx.addIssue({ code: 'custom', message: 'SESSION_SUBMISSION_REPORT: report must refer to every fixed work' });
  if (report.status === 'passed' && report.works.some(result => result.status !== 'passed')) ctx.addIssue({ code: 'custom', message: 'SESSION_SUBMISSION_REPORT: every work must pass' });
  if (evaluationReport && (JSON.stringify(evaluationReport.snapshot.sessionSubmission) !== JSON.stringify(snapshot) || evaluationReport.evaluationId !== snapshot.submissionId || (report.status === 'passed') !== (evaluationReport.status === 'completed' && evaluationReport.conclusion === 'passed'))) ctx.addIssue({ code: 'custom', message: 'SESSION_SUBMISSION_COMPLETION: formal combination must retain these exact materials and conclusion' });
  if (report.status !== 'incomplete' && evaluationReport === null) ctx.addIssue({ code: 'custom', message: 'SESSION_SUBMISSION_COMPLETION: complete checks require the formal 1/1 report' });
});
export const SessionModelWindowSchema = z.strictObject({ bindingId: IdSchema, endpoint: z.url(), model: z.string().min(1), status: z.enum(['verified', 'unsupported', 'unknown']), maxContextTokens: z.number().int().positive().nullable(), officialSource: z.url().nullable(), checkedAt: TimestampSchema.nullable() });
export type SessionModelWindow = z.infer<typeof SessionModelWindowSchema>;
/** Tokens remain separate from wire code points. A trusted tokenizer or actual per-call usage is
 * needed to prove known-window fit; absence returns a visible unverified status, never fake tokens.
 */
export function validateSessionModelWindow(window: SessionModelWindow, inputTokens: number | null, reservedOutputTokens: number): z.infer<typeof DiagnosticSchema>[] {
  const checked = SessionModelWindowSchema.parse(window);
  const error = (code: SessionErrorCode, message: string, severity: 'error' | 'warning'): z.infer<typeof DiagnosticSchema> => ({ code, message, source: 'unsupported_capability', severity, retryable: false, path: ['bindings', checked.bindingId] });
  if (checked.status === 'unsupported') return [error('SESSION_MODEL_WINDOW', 'The selected model is known not to support this session workload.', 'error')];
  if (checked.status !== 'verified' || checked.maxContextTokens === null || inputTokens === null) return [error('SESSION_WINDOW_UNVERIFIED', 'Model context-window fit is not yet verified for this actual request.', 'warning')];
  return inputTokens + reservedOutputTokens > checked.maxContextTokens ? [error('SESSION_MODEL_WINDOW', 'Input tokens plus reserved output exceed the verified model window.', 'error')] : [];
}

/** 选来交付的作品：每个主题一个会话，和这份作品要的每种运行各选哪一次（role → runId）。 */
export interface SessionDeliverySelection { configurationFingerprint: string; works: { topic: string; agentSessionId: string; runs: Record<string, string> }[] }
export type SessionSubmissionResponse = z.infer<typeof SessionSubmissionResponseSchema>;
