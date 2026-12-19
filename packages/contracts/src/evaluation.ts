import { z } from 'zod';
import { ContentRefSchema, DependencySnapshotSchema, DiagnosticSchema, IdSchema, NonSensitiveObjectSchema, TimestampSchema, VersionedRefSchema, VersionSchema } from './common';
import type { ContentRef, Diagnostic, JsonValue, Result } from './common';
import type { RuntimeDependencies, RuntimeService } from './capability';
import { CasePlanSchema, EvaluationRuleSchema } from './levels';
import type { CasePlan, ExecutionProfile } from './levels';
import { BindingSpecSchema, CallRecordSchema, ModelResponseSchema, ToolResultSchema } from './model';
import type { CallRecord } from './model';
import { FixedInputSchema, PreparedRunSchema, RunReportSchema } from './runtime';
import type { FixedInput, PreparedRun, RunReport, TerminalRunStatus } from './runtime';
import { ProgramSchema, SolutionSpecSchema, SourceMapSchema } from './solution';
import { finalRun, SubmissionSnapshotSchema } from './session';
import { DELIVERY_SET_IDS } from './anniversary';
import { ANNIVERSARY_RULE, AnniversaryRoundRefSchema } from './anniversary-round';

export const EvidenceBundleSchema = z.strictObject({ evidenceId: IdSchema, runId: IdSchema, environmentId: IdSchema, origin: z.enum(['real', 'test']), collectedAt: TimestampSchema, calls: z.array(CallRecordSchema), modelResponses: z.array(ModelResponseSchema), toolResults: z.array(ToolResultSchema), artifacts: z.array(ContentRefSchema), observations: NonSensitiveObjectSchema });
export type EvidenceBundle = z.infer<typeof EvidenceBundleSchema>;
export const CleanupResultSchema = z.strictObject({ disposed: z.boolean(), diagnostics: z.array(DiagnosticSchema) });
export type CleanupResult = z.infer<typeof CleanupResultSchema>;
export const JudgementSchema = z.strictObject({ outcome: z.enum(['success', 'failure', 'inconclusive']), summary: z.string(), diagnostics: z.array(DiagnosticSchema), evidenceRefs: z.array(ContentRefSchema) });
export type Judgement = z.infer<typeof JudgementSchema>;
/** Session combination uses the first work's finalRunId as an actual work anchor. It is never a
 * synthetic Run; the evaluated snapshot retains both topics' final/exercise Runs and evidence. */
export const AcceptedResultSchema = z.strictObject({ evaluationId: IdSchema, slotId: IdSchema, attemptId: IdSchema, runId: IdSchema, outcome: z.enum(['success', 'failure']), summary: z.string(), evidenceId: IdSchema, acceptedAt: TimestampSchema });
export type AcceptedResult = z.infer<typeof AcceptedResultSchema>;
export const AttemptRecordSchema = z.strictObject({ attemptId: IdSchema, runId: IdSchema.nullable(), startedAt: TimestampSchema, endedAt: TimestampSchema.nullable(), judgement: JudgementSchema.nullable(), evidence: EvidenceBundleSchema.nullable(), cleanup: CleanupResultSchema.nullable(), diagnostics: z.array(DiagnosticSchema) });
export type AttemptRecord = z.infer<typeof AttemptRecordSchema>;
export const EvaluationSlotSchema = z.strictObject({ slotId: IdSchema, caseId: IdSchema, input: FixedInputSchema, seed: z.string(), attempts: z.array(AttemptRecordSchema).max(3), acceptedResult: AcceptedResultSchema.nullable() });
export type EvaluationSlot = z.infer<typeof EvaluationSlotSchema>;
export const EvaluationSnapshotSchema = z.strictObject({
  snapshotId: IdSchema, createdAt: TimestampSchema, levelId: IdSchema, levelVersion: VersionSchema,
  solution: SolutionSpecSchema, program: ProgramSchema, sourceMap: SourceMapSchema, bindings: z.array(BindingSpecSchema),
  dependencies: z.array(DependencySnapshotSchema), fixedInput: FixedInputSchema, cases: z.array(z.lazy(() => CasePlanSchema)),
  scenario: VersionedRefSchema, evaluator: VersionedRefSchema, rule: z.lazy(() => EvaluationRuleSchema),
  sessionSubmission: z.lazy(() => SubmissionSnapshotSchema).optional(),
  /** 第十一关：一轮三份题的评测（3 次 2 过）。会话提交那种只许 1/1，这一种是三份交付题、要两份成功。 */
  anniversaryRound: z.lazy(() => AnniversaryRoundRefSchema).optional()
}).superRefine((snapshot, ctx) => {
  if (snapshot.anniversaryRound && (snapshot.sessionSubmission || snapshot.rule.trials !== ANNIVERSARY_RULE.trials || snapshot.rule.requiredSuccesses !== ANNIVERSARY_RULE.requiredSuccesses || snapshot.cases.map(item => item.caseId).join() !== DELIVERY_SET_IDS.join())) ctx.addIssue({ code: 'custom', path: ['anniversaryRound'], message: 'ANNIVERSARY_ROUND_RULE: a level 11 round is three delivery sets in order, two successes required' });
  if (snapshot.sessionSubmission) {
    const material = snapshot.sessionSubmission;
    if (snapshot.rule.trials !== 1 || snapshot.rule.requiredSuccesses !== 1 || material.levelId !== snapshot.levelId || JSON.stringify(material.solution) !== JSON.stringify(snapshot.solution) || JSON.stringify(material.program) !== JSON.stringify(snapshot.program) || JSON.stringify(material.bindings) !== JSON.stringify(snapshot.bindings)) ctx.addIssue({ code: 'custom', path: ['sessionSubmission'], message: 'SESSION_SUBMISSION_IDENTITY: a combined 1/1 grade uses the actual fixed configuration and works' });
  }
  if (snapshot.cases.length !== snapshot.rule.trials) ctx.addIssue({ code: 'custom', path: ['cases'], message: 'CASE_COUNT: a snapshot must fix every trial case' });
  if (new Set(snapshot.cases.map(item => item.slotId)).size !== snapshot.cases.length) ctx.addIssue({ code: 'custom', path: ['cases'], message: 'DUPLICATE_SLOT: trial slots must be unique' });
  if (snapshot.rule.trials === 5 && new Set(snapshot.cases.map(item => item.caseId)).size !== 5) ctx.addIssue({ code: 'custom', path: ['cases'], message: 'DISTINCT_CASES: five-slot evaluation requires five distinct cases' });
});
export type EvaluationSnapshot = z.infer<typeof EvaluationSnapshotSchema>;
const reportBase = z.strictObject({ evaluationId: IdSchema, snapshot: EvaluationSnapshotSchema, slots: z.array(EvaluationSlotSchema), diagnostics: z.array(DiagnosticSchema), createdAt: TimestampSchema, updatedAt: TimestampSchema });
export const EvaluationReportSchema = z.discriminatedUnion('status', [
  reportBase.extend({ status: z.literal('preparing'), conclusion: z.null() }),
  reportBase.extend({ status: z.literal('running'), conclusion: z.null() }),
  reportBase.extend({ status: z.literal('incomplete'), conclusion: z.null() }),
  reportBase.extend({ status: z.literal('completed'), conclusion: z.enum(['passed', 'not_passed']) })
]).superRefine((report, ctx) => {
  if (report.slots.length !== report.snapshot.rule.trials) ctx.addIssue({ code: 'custom', path: ['slots'], message: 'SLOT_COUNT: all fixed slots must remain represented' });
  if (new Set(report.slots.map(slot => slot.slotId)).size !== report.slots.length) ctx.addIssue({ code: 'custom', path: ['slots'], message: 'DUPLICATE_SLOT' });
  report.slots.forEach((slot, index) => {
    const accepted = slot.acceptedResult;
    if (accepted && (accepted.evaluationId !== report.evaluationId || accepted.slotId !== slot.slotId || !slot.attempts.some(attempt => attempt.attemptId === accepted.attemptId))) ctx.addIssue({ code: 'custom', path: ['slots', index, 'acceptedResult'], message: 'RESULT_IDENTITY: acceptance must refer to this evaluation, slot and attempt' });
  });
  if (report.snapshot.sessionSubmission) {
    const material = report.snapshot.sessionSubmission, anchor = finalRun(material.works[0]!).runId;
    if (report.evaluationId !== material.submissionId || report.slots.some(slot => slot.acceptedResult && slot.acceptedResult.runId !== anchor)) ctx.addIssue({ code: 'custom', message: 'SESSION_COMBINATION_ANCHOR: use the submission identity and the first work\'s final Run as anchor' });
    if (report.status === 'completed' && report.conclusion === 'passed' && material.works.flatMap(work => work.runs).some(run => run.report.status !== 'completed' || run.report.runId !== run.runId || !run.report.calls.some(call => call.callId === run.callId && call.status === 'completed') || run.response.callId !== run.callId)) ctx.addIssue({ code: 'custom', message: 'SESSION_COMBINATION_WORKS: every selected run must be complete' });
  }
  if (report.status === 'completed') {
    if (report.slots.some(slot => slot.acceptedResult === null)) ctx.addIssue({ code: 'custom', path: ['status'], message: 'INCOMPLETE_RESULTS: no full grade until every slot has one accepted result' });
    const passed = report.slots.filter(slot => slot.acceptedResult?.outcome === 'success').length >= report.snapshot.rule.requiredSuccesses;
    if ((report.conclusion === 'passed') !== passed) ctx.addIssue({ code: 'custom', path: ['conclusion'], message: 'CONCLUSION: does not match the fixed accepted results' });
  }
});
export type EvaluationReport = z.infer<typeof EvaluationReportSchema>;
export const EvaluationHandleSchema = z.strictObject({ evaluationId: IdSchema, status: z.enum(['preparing', 'running', 'incomplete', 'completed']) });
export type EvaluationHandle = z.infer<typeof EvaluationHandleSchema>;
export const TaskAttemptResultSchema = z.strictObject({ preparedRun: PreparedRunSchema.nullable(), report: RunReportSchema.nullable(), evidence: EvidenceBundleSchema.nullable(), cleanup: CleanupResultSchema, diagnostics: z.array(DiagnosticSchema) });
export type TaskAttemptResult = z.infer<typeof TaskAttemptResultSchema>;
export interface EvidenceSource { getCallRecords(runId: string): CallRecord[]; readContent(ref: ContentRef): JsonValue | undefined }
export interface EnvironmentContext { attemptId: string; signal: AbortSignal; evidenceSource: EvidenceSource; registerCleanup(cleanup: () => Promise<void> | void): void }
export interface PreparedEnvironment { environmentId: string; input: FixedInput }
export interface TaskEnvironment {
  id: string; version: string;
  prepare(scenario: CasePlan, context: EnvironmentContext): Promise<PreparedEnvironment>;
  collectEvidence(environment: PreparedEnvironment, report: RunReport, context: EnvironmentContext): Promise<EvidenceBundle>;
  dispose(environment: PreparedEnvironment | undefined, reason: TerminalRunStatus | 'prepare_failed' | 'collect_failed', context: EnvironmentContext): Promise<CleanupResult>;
}
export interface EnvironmentRegistry { get(id: string, version: string): TaskEnvironment | undefined }
export interface AttemptRequest { attemptId: string; preparedRun: PreparedRun; scenario: CasePlan; environment: TaskEnvironment; dependencies: RuntimeDependencies; evidenceSource: EvidenceSource; signal: AbortSignal }
export interface TaskAttemptRunner { executeAttempt(request: AttemptRequest): Promise<TaskAttemptResult> }
export interface Judge { id: string; version: string; judge(report: RunReport, evidence: EvidenceBundle, scenario: CasePlan, config: Readonly<Record<string, JsonValue>>): Promise<Judgement> | Judgement }
export interface JudgeRegistry { get(id: string, version: string): Judge | undefined }
export interface EvaluationStartRequest { requestId: string; snapshot: EvaluationSnapshot; profile: ExecutionProfile; preparedRun: PreparedRun; dependencies: RuntimeDependencies; evidenceSource: EvidenceSource }
export interface EvaluationService {
  startEvaluation(request: EvaluationStartRequest): Result<EvaluationHandle>;
  getEvaluation(evaluationId: string): EvaluationReport | undefined;
  resumeEvaluation(evaluationId: string, requestId: string, slotIds: string[]): Result<EvaluationHandle>;
  cancelEvaluation(evaluationId: string): EvaluationHandle | undefined;
  /** Accept the already completed fourth teaching run without another model call. */
  acceptExistingAttempt(request: EvaluationStartRequest, attemptId: string, result: TaskAttemptResult): Result<EvaluationHandle>;
}
export interface AttemptRunnerDependencies { runtime: RuntimeService; onCleanupDiagnostic?: (diagnostic: Diagnostic) => void }
