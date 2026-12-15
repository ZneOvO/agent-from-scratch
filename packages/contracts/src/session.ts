import { z } from 'zod';
import { NEW_MODEL_OUTPUT_TOKENS, SESSION_CURRENT_BUDGET, SESSION_LEGACY_BUDGET, SessionBudgetPolicySchema, type SessionBudgetPolicy } from './output-budget';
import { DiagnosticSchema, IdSchema, NonSensitiveObjectSchema, TimestampSchema, VersionSchema } from './common';
import { BindingSpecSchema, CallRecordSchema, MessageSchema, ModelRequestSchema, ModelResponseSchema } from './model';
import { LimitSpecSchema, RunReportSchema } from './runtime';
import { CompileResultSchema, ProgramSchema, SolutionSpecSchema } from './solution';
import { DraftSolutionSchema } from './workspace';
import type { Message, ModelResponse, ToolResult } from './model';
import { EvaluationReportSchema } from './evaluation';

export const SESSION_CONTROL_VERSION = '1.0.0';
/** Optional legacy /runs and /evaluations header; new clients send their stable workspace.
 * The server binds cookie principals to workspaces and cannot use header changes/omission to
 * evade existing active locks. This is coordination identity, never read/archive authorization.
 * A headerless old client is conservatively blocked if this cookie has an Agent workspace Run;
 * starting a Session Run also checks this cookie's legacy runs/evaluations.
 */
export const WORKSPACE_ID_HEADER = 'x-agent-workspace-id';
export const WorkspaceIdentityHeaderSchema = IdSchema;
export const SESSION_CONTROL_BOUNDS = Object.freeze({ minModelCalls: 2, defaultModelCalls: 6, maxModelCalls: 8, maxPendingSupplements: 3, maxPendingTasks: 3, maxInputCodePoints: 2000, maxAutomaticTasks: 3 });
/** 2026-10-02 complete-page/synthetic-answer sample peak232079 +25%, rounded to1024.
 * This is a measured candidate; g01 must calibrate actual model messages/tokens/window. */
export const SESSION_CONTROL_CAPACITY = Object.freeze({ maxContextCodePoints: 290_816, maxApiBodyBytes: 16 * 1024 * 1024, maxArchiveChunkBytes: 1024 * 1024, maxArchiveBytes: 64 * 1024 * 1024 });
export function sessionControlLimits(maxModelCalls = 6, budgetPolicy: SessionBudgetPolicy = SESSION_CURRENT_BUDGET) {
  if (!Number.isInteger(maxModelCalls) || maxModelCalls < 2 || maxModelCalls > 8) throw new RangeError('Model calls must be an integer from 2 through 8');
  return LimitSpecSchema.parse({ maxSteps: 256, maxModelCalls, maxToolCalls: 4, maxDurationMs: 600_000, maxContextCodePoints: SESSION_CONTROL_CAPACITY.maxContextCodePoints, maxInputCodePoints: 2000, maxSystemCodePoints: 2000, maxUserCodePoints: 2000, maxOutputTokens: SessionBudgetPolicySchema.parse(budgetPolicy) === SESSION_CURRENT_BUDGET ? NEW_MODEL_OUTPUT_TOKENS : 4096, modelTimeoutMs: 120_000, toolTimeoutMs: 30_000, maxDownloadBytes: 2 * 1024 * 1024, maxDecodedBytes: 2 * 1024 * 1024, maxRedirects: 5 });
}
/** Full matching is required when restoring an authenticated historical configuration. */
export function sessionPolicyForLimits(limits: z.infer<typeof LimitSpecSchema>): SessionBudgetPolicy {
  const checked = LimitSpecSchema.parse(limits);
  for (const policy of [SESSION_LEGACY_BUDGET, SESSION_CURRENT_BUDGET]) {
    const expected = sessionControlLimits(checked.maxModelCalls, policy);
    if ((Object.keys(expected) as (keyof typeof expected)[]).every(key => expected[key] === checked[key])) return policy;
  }
  throw new Error('Unsupported historical session budget');
}
export const SessionAdjustableModelCallsSchema = z.strictObject({ field: z.literal('maxModelCalls'), minimum: z.literal(2), maximum: z.literal(8), default: z.literal(6) });
export const ConfigurationFingerprintSchema = z.string().regex(/^[a-f0-9]{64}$/);
export const DigestSchema = z.string().regex(/^[a-f0-9]{64}$/);
export const SessionTopicSchema = z.enum(['arithmetic', 'conditionals']);
export const AgentSessionSchema = z.strictObject({ schemaVersion: z.literal(SESSION_CONTROL_VERSION), workspaceId: IdSchema, agentSessionId: IdSchema, levelId: IdSchema, name: z.string().min(1).max(100), topic: SessionTopicSchema, revision: z.number().int().nonnegative(), createdAt: TimestampSchema, updatedAt: TimestampSchema });
export type AgentSession = z.infer<typeof AgentSessionSchema>;
export const SessionExecutionIdentitySchema = z.strictObject({ workspaceId: IdSchema, agentSessionId: IdSchema, runChainId: IdSchema, runId: IdSchema, runLeaseFence: z.number().int().positive(), configurationFingerprint: ConfigurationFingerprintSchema });
export type SessionExecutionIdentity = z.infer<typeof SessionExecutionIdentitySchema>;
export const SessionConnectionSchema = SessionExecutionIdentitySchema.extend({ connectionGeneration: z.number().int().positive() });
export type SessionConnection = z.infer<typeof SessionConnectionSchema>;
export const WorkspaceRunLeaseSchema = SessionConnectionSchema.extend({ ownerId: IdSchema, phase: z.enum(['starting', 'running', 'stopping', 'confirming', 'continuing']), expiresAt: TimestampSchema });
export type WorkspaceRunLease = z.infer<typeof WorkspaceRunLeaseSchema>;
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
export const SaveAcknowledgementSchema = SessionConnectionSchema.extend({ checkpointId: IdSchema, digest: DigestSchema, revision: z.number().int().positive(), persisted: z.literal(true) });
export type SaveAcknowledgement = z.infer<typeof SaveAcknowledgementSchema>;
export const NextTaskIntentSchema = SessionExecutionIdentitySchema.extend({ intentId: IdSchema, input: SessionInputSchema, savedRevision: z.number().int().nonnegative(), completedCallId: IdSchema, automaticTasksStarted: z.number().int().min(0).max(2) });
export type NextTaskIntent = z.infer<typeof NextTaskIntentSchema>;
export const SessionConfigurationSnapshotSchema = z.strictObject({ schemaVersion: z.literal(SESSION_CONTROL_VERSION), levelId: IdSchema, levelVersion: VersionSchema, solution: SolutionSpecSchema, program: ProgramSchema, limits: LimitSpecSchema });
export type SessionConfigurationSnapshot = z.infer<typeof SessionConfigurationSnapshotSchema>;
export const AuthenticatedEvidencePayloadSchema = SessionExecutionIdentitySchema.extend({ schemaVersion: z.literal(SESSION_CONTROL_VERSION), envelopeId: IdSchema, kind: z.enum(['call', 'group', 'request', 'report']), origin: z.enum(['real', 'test']), messageGroupId: IdSchema.nullable(), callId: IdSchema.nullable(), contentDigest: DigestSchema, requestGroupIds: z.array(IdSchema), parentEnvelopeIds: z.array(IdSchema), program: ProgramSchema, bindings: z.array(BindingSpecSchema), limits: LimitSpecSchema, issuedAt: TimestampSchema });
// 本地后端写 'none'：不签名，authenticationTag 只是信封内容的摘要。'HMAC-SHA256' 是 0.4.0 桌面版写的，现在只读不写。
export const EvidenceAlgorithmSchema = z.enum(['HMAC-SHA256', 'none']);
export const AuthenticatedEvidenceEnvelopeSchema = z.strictObject({ payload: AuthenticatedEvidencePayloadSchema, algorithm: EvidenceAlgorithmSchema, keyId: IdSchema, authenticationTag: DigestSchema });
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
export const ArchivedEvidenceEnvelopeSchema = z.strictObject({ payload: ArchivedEvidencePayloadSchema, algorithm: EvidenceAlgorithmSchema, keyId: IdSchema, authenticationTag: DigestSchema });
export type ArchivedEvidenceEnvelope = z.infer<typeof ArchivedEvidenceEnvelopeSchema>;
export const ArchivedEvidenceSchema = z.strictObject({ envelope: ArchivedEvidenceEnvelopeSchema, content: NonSensitiveObjectSchema });
export type ArchivedEvidence = z.infer<typeof ArchivedEvidenceSchema>;
export const SessionArchiveConfigurationSchema = z.strictObject({ configurationFingerprint: ConfigurationFingerprintSchema, configuration: SessionConfigurationSnapshotSchema });
export type SessionArchiveConfiguration = z.infer<typeof SessionArchiveConfigurationSchema>;
export const SessionArchiveSchema = z.strictObject({ schemaVersion: z.literal(SESSION_CONTROL_VERSION), session: AgentSessionSchema, history: SessionHistorySchema, inputs: z.array(SessionInputSchema), consumptions: z.array(InputConsumptionSchema), evidence: z.array(ArchivedEvidenceSchema), reports: z.array(RunReportSchema), configurations: z.array(SessionArchiveConfigurationSchema).optional() }).superRefine((archive, ctx) => {
  const scope = archive.session;
  const same = (value: { workspaceId: string; agentSessionId: string }) => value.workspaceId === scope.workspaceId && value.agentSessionId === scope.agentSessionId;
  if (!same(archive.history) || archive.inputs.some(input => !same(input)) || archive.consumptions.some(consumption => !same(consumption)) || archive.evidence.some(item => !same(item.envelope.payload)) || new Set(archive.inputs.map(input => input.inputId)).size !== archive.inputs.length) ctx.addIssue({ code: 'custom', message: 'SESSION_ARCHIVE_SCOPE: all material must belong to this unique session' });
  const configurations = new Set((archive.configurations ?? []).map(entry => entry.configurationFingerprint));
  if (configurations.size !== (archive.configurations ?? []).length) ctx.addIssue({ code: 'custom', message: 'SESSION_ARCHIVE_CONFIGURATION: each configuration is archived once' });
  for (const item of archive.evidence) {
    const p = item.envelope.payload, omitted = [p.program, p.bindings, p.limits].filter(value => value === undefined).length;
    if (omitted === 0) continue;
    if (omitted !== 3 || 'configuration' in item.content || !configurations.has(p.configurationFingerprint)) ctx.addIssue({ code: 'custom', message: 'SESSION_ARCHIVE_CONFIGURATION: a compact item names one archived configuration and leaves out all of its copies' });
  }
});
export type SessionArchive = z.infer<typeof SessionArchiveSchema>;
export const SessionErrorCodeSchema = z.enum(['SESSION_PORT_REQUIRED', 'SESSION_SCOPE', 'SESSION_RUN_ENDED', 'SESSION_LEASE_STALE', 'SESSION_CONNECTION_STALE', 'SESSION_CONNECTION_TIMEOUT', 'SESSION_COMMAND_CONFLICT', 'SESSION_REVISION_CONFLICT', 'SESSION_INPUT_CONSUMED', 'SESSION_INPUT_LIMIT', 'SESSION_QUEUE_FULL', 'SESSION_SAVE_FAILED', 'SESSION_SAVE_TIMEOUT', 'SESSION_SAVE_ACK', 'SESSION_GROUP_INVALID', 'SESSION_GROUP_CONFLICT', 'SESSION_NOT_SAVED', 'SESSION_PENDING_SUPPLEMENTS', 'SESSION_EVIDENCE_INVALID', 'SESSION_WORKSPACE_ACTIVE', 'SESSION_CHAIN_LIMIT', 'SESSION_WINDOW_UNVERIFIED', 'SESSION_MODEL_WINDOW']);
export type SessionErrorCode = z.infer<typeof SessionErrorCodeSchema>;
export const SessionApiErrorSchema = z.strictObject({ schemaVersion: z.literal(SESSION_CONTROL_VERSION), error: z.strictObject({ code: SessionErrorCodeSchema, commandId: IdSchema.nullable(), diagnostics: z.array(DiagnosticSchema), currentInput: SessionInputSchema.nullable() }) });

/** Run-scoped authority injected by the platform. Implementations serialize state changes per session.
 * All resolving mutation promises mean durable browser acknowledgement was verified. A rejected
 * persistence promise permanently seals this Run; retrying storage does not resume its dispatch.
 * connection() can change during a wait, but identity/fence cannot. No client-controlled scope args.
 */
export interface SessionPort {
  readonly identity: Omit<SessionExecutionIdentity, 'runId'>;
  connection(runId: string): SessionConnection;
  prepareRun(runId: string, signal: AbortSignal): Promise<InputConsumption>;
  beforeDispatch(identity: SessionExecutionIdentity, signal: AbortSignal): Promise<void>;
  load(identity: SessionExecutionIdentity, signal: AbortSignal): Promise<SessionHistory>;
  takeSupplements(identity: SessionExecutionIdentity, boundaryId: string, signal: AbortSignal): Promise<InputConsumption>;
  save(checkpoint: SaveCheckpoint, signal: AbortSignal): Promise<SaveAcknowledgement>;
  nextTask(identity: SessionExecutionIdentity, completedCallId: string, savedRevision: number, signal: AbortSignal): Promise<NextTaskIntent | null>;
  /** Called at the actual transport record 'sent', never merely when consumption happened. */
  recordRequest(identity: SessionExecutionIdentity, call: z.infer<typeof CallRecordSchema>, request: z.infer<typeof ModelRequestSchema>, inputIds: readonly string[], groupIds: readonly string[]): void;
  end(identity: SessionExecutionIdentity, status: z.infer<typeof RunReportSchema>['status']): void;
}
export interface ControlledSessionHandle {
  load(): Promise<SessionHistory>;
  save(response: ModelResponse, results?: ToolResult[]): Promise<SaveAcknowledgement>;
  takeSupplements(messages: Message[], response: ModelResponse): Promise<{ messages: Message[]; inputs: SessionInput[]; consumption: InputConsumption }>;
  nextTask(response: ModelResponse): Promise<NextTaskIntent | null>;
}
export interface SessionStore {
  list(workspaceId: string, levelId: string): Promise<AgentSession[]>;
  create(session: AgentSession): Promise<AgentSession>;
  rename(workspaceId: string, agentSessionId: string, name: string, expectedRevision: number): Promise<AgentSession>;
  delete(workspaceId: string, agentSessionId: string, expectedRevision: number): Promise<void>;
  read(workspaceId: string, agentSessionId: string): Promise<SessionArchive>;
  /** Atomic history, evidence, consumption and revision transaction; trace trimming is separate. */
  persistCheckpoint(checkpoint: SaveCheckpoint, archive: SessionArchive): Promise<void>;
  persistInput(input: SessionInput): Promise<void>;
  persistConsumption(consumption: InputConsumption): Promise<void>;
}

const commandBase = z.strictObject({ schemaVersion: z.literal(SESSION_CONTROL_VERSION), workspaceId: IdSchema, agentSessionId: IdSchema, commandId: IdSchema });
export const CreateAgentSessionRequestSchema = commandBase.extend({ levelId: IdSchema, name: z.string().min(1).max(100), topic: SessionTopicSchema });
export const RenameAgentSessionRequestSchema = commandBase.extend({ name: z.string().min(1).max(100), expectedRevision: z.number().int().nonnegative() });
export const DeleteAgentSessionRequestSchema = commandBase.extend({ expectedRevision: z.number().int().nonnegative(), confirmed: z.literal(true) });
export const SubmitSessionInputRequestSchema = commandBase.extend({ inputId: IdSchema, kind: z.enum(['initial', 'supplement', 'followUp']), source: z.enum(['manual', 'teachingPreset']), text: SessionInputTextSchema, connection: SessionConnectionSchema.nullable(), locallyPersisted: z.literal(true) });
export const ConfirmSessionInputRequestSchema = commandBase.extend({ inputId: IdSchema, revision: z.number().int().nonnegative(), sequence: z.number().int().nonnegative(), persisted: z.literal(true) });
export const EditSessionInputRequestSchema = commandBase.extend({ inputId: IdSchema, expectedRevision: z.number().int().nonnegative(), text: SessionInputTextSchema, connection: SessionConnectionSchema.nullable() });
export const WithdrawSessionInputRequestSchema = commandBase.extend({ inputId: IdSchema, expectedRevision: z.number().int().nonnegative(), connection: SessionConnectionSchema.nullable() });
export const SessionCommandQuerySchema = commandBase;
export const SessionCommandResultSchema = z.strictObject({ commandId: IdSchema, state: z.enum(['unknown', 'awaitingPersistence', 'accepted', 'rejected']), input: SessionInputSchema.nullable(), diagnostics: z.array(DiagnosticSchema) });
export const StartSessionRunRequestSchema = commandBase.extend({ levelId: IdSchema, levelVersion: VersionSchema, purpose: z.literal('session'), budgetPolicy: SessionBudgetPolicySchema.optional(), bindingRefs: z.array(z.strictObject({ bindingId: IdSchema, generation: z.number().int().nonnegative().nullable() })), inputId: IdSchema, ownerId: IdSchema, runChainId: IdSchema, runLeaseFence: z.number().int().positive(), connectionGeneration: z.number().int().positive(), configurationFingerprint: ConfigurationFingerprintSchema, solution: SolutionSpecSchema, maxModelCalls: z.number().int().min(2).max(8), expectedRevision: z.number().int().nonnegative() });
export const SessionRunStateSchema = z.strictObject({ connection: SessionConnectionSchema, lease: WorkspaceRunLeaseSchema, status: z.enum(['starting', 'running', 'stopping', 'completed', 'failed', 'cancelled', 'interrupted']), checkpoint: SaveCheckpointSchema.nullable(), consumption: InputConsumptionSchema.nullable(), queuePaused: z.boolean() });
export const ReconnectSessionRunRequestSchema = commandBase.extend({ runId: IdSchema, runLeaseFence: z.number().int().positive(), previousConnectionGeneration: z.number().int().positive(), ownerId: IdSchema });
export const SessionHeartbeatRequestSchema = commandBase.extend({ connection: SessionConnectionSchema });
export const ConfirmSessionSaveRequestSchema = z.strictObject({ commandId: IdSchema, acknowledgement: SaveAcknowledgementSchema, archiveDigest: DigestSchema });
export const ConfirmConsumptionRequestSchema = z.strictObject({ commandId: IdSchema, connection: SessionConnectionSchema, consumptionId: IdSchema, digest: DigestSchema, persisted: z.literal(true) });
export const RejectSessionPersistenceRequestSchema = z.strictObject({ commandId: IdSchema, connection: SessionConnectionSchema, checkpointId: IdSchema.nullable(), consumptionId: IdSchema.nullable(), reason: z.enum(['quota', 'transaction', 'corrupt', 'unavailable']) });
export const RestoreSessionArchiveRequestSchema = commandBase.extend({ archive: SessionArchiveSchema });
export const RestoreSessionArchiveResultSchema = z.strictObject({ archive: SessionArchiveSchema, verifiedEnvelopeIds: z.array(IdSchema), unverifiableEnvelopeIds: z.array(IdSchema), diagnostics: z.array(DiagnosticSchema) });
export const SessionProtocolEventSchema = z.strictObject({ schemaVersion: z.literal(SESSION_CONTROL_VERSION), eventId: IdSchema, sequence: z.number().int().positive(), identity: SessionConnectionSchema, activationId: IdSchema.nullable(), type: z.enum(['input.accepted', 'input.consumption', 'input.effective', 'session.checkpoint', 'session.saved', 'session.connection', 'session.queuePaused', 'session.nextTask']), inputId: IdSchema.nullable(), checkpointId: IdSchema.nullable(), callId: IdSchema.nullable(), payload: NonSensitiveObjectSchema });
export type SessionProtocolEvent = z.infer<typeof SessionProtocolEventSchema>;

export const SubmissionWorkSchema = z.strictObject({ topic: SessionTopicSchema, agentSessionId: IdSchema, finalRunId: IdSchema, exerciseRunId: IdSchema, finalCallId: IdSchema, exerciseCallId: IdSchema, finalOutput: z.string(), exerciseOutput: z.string(), configurationFingerprint: ConfigurationFingerprintSchema, finalReport: RunReportSchema, exerciseReport: RunReportSchema, finalRequest: ModelRequestSchema, finalResponse: ModelResponseSchema, exerciseResponse: ModelResponseSchema, history: SessionHistorySchema, evidence: z.array(z.strictObject({ envelope: AuthenticatedEvidenceEnvelopeSchema, content: NonSensitiveObjectSchema })) });
export const SubmissionSnapshotSchema = z.strictObject({ schemaVersion: z.literal(SESSION_CONTROL_VERSION), submissionId: IdSchema, commandId: IdSchema, workspaceId: IdSchema, levelId: IdSchema, configurationFingerprint: ConfigurationFingerprintSchema, solution: SolutionSpecSchema, program: ProgramSchema, bindings: z.array(BindingSpecSchema), limits: LimitSpecSchema, createdAt: TimestampSchema, arithmetic: SubmissionWorkSchema, conditionals: SubmissionWorkSchema }).superRefine((snapshot, ctx) => {
  if (snapshot.arithmetic.topic !== 'arithmetic' || snapshot.conditionals.topic !== 'conditionals' || snapshot.arithmetic.agentSessionId === snapshot.conditionals.agentSessionId || [snapshot.arithmetic, snapshot.conditionals].some(work => work.configurationFingerprint !== snapshot.configurationFingerprint)) ctx.addIssue({ code: 'custom', message: 'SUBMISSION_WORK_SCOPE: two distinct topic sessions with one actual configuration' });
});
export type SubmissionSnapshot = z.infer<typeof SubmissionSnapshotSchema>;
export const SubmissionWorkResultSchema = z.strictObject({ topic: SessionTopicSchema, agentSessionId: IdSchema, runId: IdSchema, status: z.enum(['passed', 'not_passed', 'incomplete']), diagnostics: z.array(DiagnosticSchema), freeTextSemanticsVerified: z.literal(false) });
export const SubmissionReportSchema = z.strictObject({ schemaVersion: z.literal(SESSION_CONTROL_VERSION), submissionId: IdSchema, reportId: IdSchema, configurationFingerprint: ConfigurationFingerprintSchema, status: z.enum(['passed', 'not_passed', 'incomplete']), arithmetic: SubmissionWorkResultSchema, conditionals: SubmissionWorkResultSchema, createdAt: TimestampSchema });
export type SubmissionReport = z.infer<typeof SubmissionReportSchema>;
export const SubmitSessionWorksRequestSchema = commandBase.omit({ agentSessionId: true }).extend({ arithmetic: z.strictObject({ agentSessionId: IdSchema, finalRunId: IdSchema, exerciseRunId: IdSchema }), conditionals: z.strictObject({ agentSessionId: IdSchema, finalRunId: IdSchema, exerciseRunId: IdSchema }), configurationFingerprint: ConfigurationFingerprintSchema });
/** Copies the actual accepted kernel/configuration only; no credential references or L05 histories. */
export const SessionCapabilityInheritanceSchema = z.strictObject({ schemaVersion: z.literal(SESSION_CONTROL_VERSION), fromLevelId: IdSchema, toLevelId: IdSchema, acceptedSnapshotId: IdSchema, solution: SolutionSpecSchema, program: ProgramSchema, configurationFingerprint: ConfigurationFingerprintSchema, createEmptySessions: z.literal(true) });
export type SessionCapabilityInheritance = z.infer<typeof SessionCapabilityInheritanceSchema>;

/** Trusted, read-only session compilation. No Run, lease, input consumption, provider probe or
 * evidence is created. Current input/topic validate the profile but never enter its fingerprint.
 * CredentialSession generations are checked again on start; a preflight grants no authority. */
export const SessionCompilationRequestSchema = z.strictObject({ schemaVersion: z.literal(SESSION_CONTROL_VERSION), workspaceId: IdSchema, levelId: IdSchema, levelVersion: VersionSchema, solution: DraftSolutionSchema, budgetPolicy: SessionBudgetPolicySchema.optional(), bindingRefs: StartSessionRunRequestSchema.shape.bindingRefs, maxModelCalls: StartSessionRunRequestSchema.shape.maxModelCalls, topic: SessionTopicSchema, currentInput: SessionInputTextSchema });
export const SessionCompilationResponseSchema = z.strictObject({ schemaVersion: z.literal(SESSION_CONTROL_VERSION), result: CompileResultSchema, configurationFingerprint: ConfigurationFingerprintSchema.nullable(), configuration: SessionConfigurationSnapshotSchema.nullable() }).superRefine((response, ctx) => {
  if (!response.result.ok) {
    if (response.configurationFingerprint !== null || response.configuration !== null) ctx.addIssue({ code: 'custom', message: 'Failed compilation cannot expose a usable configuration or fingerprint' });
  } else if (!response.configurationFingerprint || !response.configuration || JSON.stringify(response.configuration.solution) !== JSON.stringify(response.result.solution) || JSON.stringify(response.configuration.program) !== JSON.stringify(response.result.program)) ctx.addIssue({ code: 'custom', message: 'Successful compilation requires its actual matching configuration and fingerprint' });
});
export type SessionCompilationRequest = z.infer<typeof SessionCompilationRequestSchema>;
export type SessionCompilationResponse = z.infer<typeof SessionCompilationResponseSchema>;
/** Independent of SessionApiClient so existing CRUD/control implementations stay compatible. */
export interface SessionCompilationClient { compileSession(request: SessionCompilationRequest): Promise<SessionCompilationResponse> }
export const SESSION_API_ROUTES = Object.freeze({ compileSession: '/session-compile', agentSessions: '/agent-sessions', agentSession: '/agent-sessions/:agentSessionId', renameAgentSession: '/agent-sessions/:agentSessionId/rename', deleteAgentSession: '/agent-sessions/:agentSessionId/delete', sessionInputs: '/agent-sessions/:agentSessionId/inputs', confirmSessionInput: '/agent-sessions/:agentSessionId/inputs/:inputId/confirm', editSessionInput: '/agent-sessions/:agentSessionId/inputs/:inputId/edit', withdrawSessionInput: '/agent-sessions/:agentSessionId/inputs/:inputId/withdraw', sessionCommand: '/agent-sessions/:agentSessionId/commands/:commandId', sessionRuns: '/agent-sessions/:agentSessionId/runs', cancelSessionStart: '/agent-sessions/:agentSessionId/start-commands/:startCommandId/cancel', sessionRun: '/agent-sessions/:agentSessionId/runs/:runId', stopSessionRun: '/agent-sessions/:agentSessionId/runs/:runId/stop', reconnectSessionRun: '/agent-sessions/:agentSessionId/runs/:runId/reconnect', sessionHeartbeat: '/agent-sessions/:agentSessionId/runs/:runId/heartbeat', sessionCheckpoint: '/agent-sessions/:agentSessionId/runs/:runId/checkpoints/:checkpointId', confirmSessionSave: '/agent-sessions/:agentSessionId/runs/:runId/checkpoints/:checkpointId/confirm', confirmSessionConsumption: '/agent-sessions/:agentSessionId/runs/:runId/consumptions/:consumptionId/confirm', rejectSessionPersistence: '/agent-sessions/:agentSessionId/runs/:runId/persistence-failure', sessionArchiveContent: '/agent-sessions/:agentSessionId/archive/:envelopeId', restoreSessionArchive: '/agent-sessions/:agentSessionId/restore', workspaceSessionRun: '/workspaces/:workspaceId/session-run', sessionEvents: '/agent-sessions/:agentSessionId/events', submissions: '/submissions', submission: '/submissions/:submissionId' });
export const AgentSessionListQuerySchema = z.strictObject({ workspaceId: IdSchema, levelId: IdSchema });
export const AgentSessionReadQuerySchema = z.strictObject({ workspaceId: IdSchema });
export const AgentSessionListResponseSchema = z.strictObject({ schemaVersion: z.literal(SESSION_CONTROL_VERSION), sessions: z.array(AgentSessionSchema) });
export const AgentSessionReadResponseSchema = z.strictObject({ schemaVersion: z.literal(SESSION_CONTROL_VERSION), archive: SessionArchiveSchema });
export const StopSessionRunRequestSchema = commandBase.extend({ connection: SessionConnectionSchema });
/** Linearize cancellation against a possibly unseen start. The two command IDs are independent.
 * settled=true/state=null proves the target start cannot dispatch; otherwise state names the real
 * Run and clients poll that Run until terminal and workspace lease release. Never null/false.
 */
export const CancelSessionStartRequestSchema = commandBase.extend({ startCommandId: IdSchema });
export const CancelSessionStartResponseSchema = z.strictObject({ schemaVersion: z.literal(SESSION_CONTROL_VERSION), commandId: IdSchema, state: SessionRunStateSchema.nullable(), settled: z.boolean() }).superRefine((value, ctx) => { if (!value.settled && value.state === null) ctx.addIssue({ code: 'custom', message: 'SESSION_START_CANCEL: unsettled cancellation requires the actual Run state' }); });
export const SessionRunResponseSchema = z.strictObject({ schemaVersion: z.literal(SESSION_CONTROL_VERSION), state: SessionRunStateSchema, report: RunReportSchema.nullable() });
export const WorkspaceSessionRunResponseSchema = z.strictObject({ schemaVersion: z.literal(SESSION_CONTROL_VERSION), workspaceId: IdSchema, active: SessionRunStateSchema.nullable() });
export const SessionCheckpointResponseSchema = z.strictObject({ schemaVersion: z.literal(SESSION_CONTROL_VERSION), connection: SessionConnectionSchema, bundle: SessionCheckpointBundleSchema });
export const SessionArchiveContentResponseSchema = z.strictObject({ schemaVersion: z.literal(SESSION_CONTROL_VERSION), workspaceId: IdSchema, agentSessionId: IdSchema, evidence: AuthenticatedArchiveContentSchema });
export const SessionEventsQuerySchema = z.strictObject({ workspaceId: IdSchema, afterSequence: z.number().int().nonnegative() });
export const SessionEventsResponseSchema = z.strictObject({ schemaVersion: z.literal(SESSION_CONTROL_VERSION), events: z.array(SessionProtocolEventSchema), nextSequence: z.number().int().nonnegative(), gap: z.boolean(), state: SessionRunStateSchema.nullable() });
export const SessionSubmissionResponseSchema = z.strictObject({ schemaVersion: z.literal(SESSION_CONTROL_VERSION), snapshot: SubmissionSnapshotSchema, report: SubmissionReportSchema, evaluationReport: z.lazy(() => EvaluationReportSchema).nullable() }).superRefine((value, ctx) => {
  const { snapshot, report, evaluationReport } = value;
  if (report.submissionId !== snapshot.submissionId || report.configurationFingerprint !== snapshot.configurationFingerprint || report.arithmetic.agentSessionId !== snapshot.arithmetic.agentSessionId || report.conditionals.agentSessionId !== snapshot.conditionals.agentSessionId || report.arithmetic.runId !== snapshot.arithmetic.finalRunId || report.conditionals.runId !== snapshot.conditionals.finalRunId) ctx.addIssue({ code: 'custom', message: 'SESSION_SUBMISSION_REPORT: report must refer to both fixed works' });
  if (report.status === 'passed' && (report.arithmetic.status !== 'passed' || report.conditionals.status !== 'passed')) ctx.addIssue({ code: 'custom', message: 'SESSION_SUBMISSION_REPORT: both works must pass' });
  if (evaluationReport && (JSON.stringify(evaluationReport.snapshot.sessionSubmission) !== JSON.stringify(snapshot) || evaluationReport.evaluationId !== snapshot.submissionId || (report.status === 'passed') !== (evaluationReport.status === 'completed' && evaluationReport.conclusion === 'passed'))) ctx.addIssue({ code: 'custom', message: 'SESSION_SUBMISSION_COMPLETION: formal combination must retain these exact materials and conclusion' });
  if (report.status !== 'incomplete' && evaluationReport === null) ctx.addIssue({ code: 'custom', message: 'SESSION_SUBMISSION_COMPLETION: complete checks require the formal 1/1 report' });
});
/** Start compiles the trusted level/version, checks existing binding generations and recomputes
 * the fingerprint. A profile must allow purpose=session; general /runs cannot inject session authority.
 * Every path ID must agree with its body ID and the server credential-session/workspace ownership.
 */
export interface SessionApiClient extends SessionArchiveUploadClient {
  list(request: z.infer<typeof AgentSessionListQuerySchema>): Promise<z.infer<typeof AgentSessionListResponseSchema>>;
  read(workspaceId: string, agentSessionId: string): Promise<z.infer<typeof AgentSessionReadResponseSchema>>;
  create(request: z.infer<typeof CreateAgentSessionRequestSchema>): Promise<AgentSession>;
  rename(request: z.infer<typeof RenameAgentSessionRequestSchema>): Promise<AgentSession>;
  delete(request: z.infer<typeof DeleteAgentSessionRequestSchema>): Promise<void>;
  submitInput(request: z.infer<typeof SubmitSessionInputRequestSchema>): Promise<z.infer<typeof SessionCommandResultSchema>>;
  confirmInput(request: z.infer<typeof ConfirmSessionInputRequestSchema>): Promise<z.infer<typeof SessionCommandResultSchema>>;
  editInput(request: z.infer<typeof EditSessionInputRequestSchema>): Promise<z.infer<typeof SessionCommandResultSchema>>;
  withdrawInput(request: z.infer<typeof WithdrawSessionInputRequestSchema>): Promise<z.infer<typeof SessionCommandResultSchema>>;
  command(request: z.infer<typeof SessionCommandQuerySchema>): Promise<z.infer<typeof SessionCommandResultSchema>>;
  start(request: z.infer<typeof StartSessionRunRequestSchema>): Promise<z.infer<typeof SessionRunResponseSchema>>;
  status(workspaceId: string, agentSessionId: string, runId: string): Promise<z.infer<typeof SessionRunResponseSchema>>;
  workspaceStatus(workspaceId: string): Promise<z.infer<typeof WorkspaceSessionRunResponseSchema>>;
  stop(request: z.infer<typeof StopSessionRunRequestSchema>): Promise<z.infer<typeof SessionRunResponseSchema>>;
  cancelStart(request: z.infer<typeof CancelSessionStartRequestSchema>): Promise<z.infer<typeof CancelSessionStartResponseSchema>>;
  reconnect(request: z.infer<typeof ReconnectSessionRunRequestSchema>): Promise<z.infer<typeof SessionRunResponseSchema>>;
  heartbeat(request: z.infer<typeof SessionHeartbeatRequestSchema>): Promise<z.infer<typeof SessionRunResponseSchema>>;
  checkpoint(connection: SessionConnection, checkpointId: string): Promise<z.infer<typeof SessionCheckpointResponseSchema>>;
  confirmSave(request: z.infer<typeof ConfirmSessionSaveRequestSchema>): Promise<SaveAcknowledgement>;
  confirmConsumption(request: z.infer<typeof ConfirmConsumptionRequestSchema>): Promise<InputConsumption>;
  rejectPersistence(request: z.infer<typeof RejectSessionPersistenceRequestSchema>): Promise<z.infer<typeof SessionRunResponseSchema>>;
  archiveContent(workspaceId: string, agentSessionId: string, envelopeId: string): Promise<z.infer<typeof SessionArchiveContentResponseSchema>>;
  restore(request: z.infer<typeof RestoreSessionArchiveRequestSchema>): Promise<z.infer<typeof RestoreSessionArchiveResultSchema>>;
  events(workspaceId: string, agentSessionId: string, afterSequence: number, signal: AbortSignal): AsyncIterable<z.infer<typeof SessionEventsResponseSchema>>;
  submitWorks(request: z.infer<typeof SubmitSessionWorksRequestSchema>): Promise<z.infer<typeof SessionSubmissionResponseSchema>>;
  submission(workspaceId: string, submissionId: string): Promise<z.infer<typeof SessionSubmissionResponseSchema>>;
}

/** Larger recovery archives use bounded chunks. The server validates contiguous chunks, total bytes,
 * whole canonical archive digest and SessionArchiveSchema, then only verifies existing envelopes.
 * Upload never provides a client signing endpoint; limits apply before JSON parse/allocation.
 */
export const BeginSessionArchiveUploadRequestSchema = z.strictObject({ schemaVersion: z.literal(SESSION_CONTROL_VERSION), workspaceId: IdSchema, agentSessionId: IdSchema, commandId: IdSchema, uploadId: IdSchema, totalBytes: z.number().int().positive().max(SESSION_CONTROL_CAPACITY.maxArchiveBytes), chunkCount: z.number().int().min(1).max(64), digest: DigestSchema });
export const SessionArchiveChunkRequestSchema = z.strictObject({ workspaceId: IdSchema, agentSessionId: IdSchema, uploadId: IdSchema, index: z.number().int().min(0).max(63), text: z.string().refine(text => new TextEncoder().encode(text).byteLength <= SESSION_CONTROL_CAPACITY.maxArchiveChunkBytes, 'SESSION_ARCHIVE_CHUNK_LIMIT'), digest: DigestSchema });
export const CompleteSessionArchiveUploadRequestSchema = z.strictObject({ workspaceId: IdSchema, agentSessionId: IdSchema, commandId: IdSchema, uploadId: IdSchema });
export const SessionArchiveUploadResponseSchema = z.strictObject({ schemaVersion: z.literal(SESSION_CONTROL_VERSION), uploadId: IdSchema, receivedIndices: z.array(z.number().int().nonnegative()), complete: z.boolean() });
export const SESSION_ARCHIVE_UPLOAD_ROUTES = Object.freeze({ beginSessionArchiveUpload: '/agent-sessions/:agentSessionId/archive-uploads', sessionArchiveChunk: '/agent-sessions/:agentSessionId/archive-uploads/:uploadId/chunks/:index', completeSessionArchiveUpload: '/agent-sessions/:agentSessionId/archive-uploads/:uploadId/complete' });
export interface SessionArchiveUploadClient {
  beginArchiveUpload(request: z.infer<typeof BeginSessionArchiveUploadRequestSchema>): Promise<z.infer<typeof SessionArchiveUploadResponseSchema>>;
  uploadArchiveChunk(request: z.infer<typeof SessionArchiveChunkRequestSchema>): Promise<z.infer<typeof SessionArchiveUploadResponseSchema>>;
  completeArchiveUpload(request: z.infer<typeof CompleteSessionArchiveUploadRequestSchema>): Promise<z.infer<typeof RestoreSessionArchiveResultSchema>>;
}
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

export type CreateAgentSessionRequest = z.infer<typeof CreateAgentSessionRequestSchema>;
export type RenameAgentSessionRequest = z.infer<typeof RenameAgentSessionRequestSchema>;
export type DeleteAgentSessionRequest = z.infer<typeof DeleteAgentSessionRequestSchema>;
export type SubmitSessionInputRequest = z.infer<typeof SubmitSessionInputRequestSchema>;
export type ConfirmSessionInputRequest = z.infer<typeof ConfirmSessionInputRequestSchema>;
export type EditSessionInputRequest = z.infer<typeof EditSessionInputRequestSchema>;
export type WithdrawSessionInputRequest = z.infer<typeof WithdrawSessionInputRequestSchema>;
export type SessionCommandResult = z.infer<typeof SessionCommandResultSchema>;
export type StartSessionRunRequest = z.infer<typeof StartSessionRunRequestSchema>;
export type SessionRunState = z.infer<typeof SessionRunStateSchema>;
export type ReconnectSessionRunRequest = z.infer<typeof ReconnectSessionRunRequestSchema>;
export type StopSessionRunRequest = z.infer<typeof StopSessionRunRequestSchema>;
export type ConfirmSessionSaveRequest = z.infer<typeof ConfirmSessionSaveRequestSchema>;
export type ConfirmConsumptionRequest = z.infer<typeof ConfirmConsumptionRequestSchema>;
export type RestoreSessionArchiveRequest = z.infer<typeof RestoreSessionArchiveRequestSchema>;
export type SessionRunResponse = z.infer<typeof SessionRunResponseSchema>;
export type SessionEventsResponse = z.infer<typeof SessionEventsResponseSchema>;
export type SessionCheckpointResponse = z.infer<typeof SessionCheckpointResponseSchema>;
export type SubmitSessionWorksRequest = z.infer<typeof SubmitSessionWorksRequestSchema>;
export type SessionSubmissionResponse = z.infer<typeof SessionSubmissionResponseSchema>;
