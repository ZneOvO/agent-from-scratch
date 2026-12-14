// 第 1–4 关画布接口的请求和响应结构。原来在 apps/server/src/canvas/protocol.ts，
// 阶段 1 挪到这里，前端和以后的本地后端都从 contracts 取，不再反过来依赖服务端。
import { z } from 'zod';
import { CanvasEditorStateSchema, CanvasGraphSchema, RunInputIdentitySchema } from './canvas';
import type { AcceptedCase, CanvasCompletion, CanvasEditorState, CanvasSourceMap, ExecutionEvidence, MethodRevision, RunReceipt } from './canvas';
import { IdSchema } from './common';
import type { Diagnostic } from './common';
import { MessageSchema } from './model';
import { CanvasBudgetPolicySchema } from './output-budget';
import type { RunReport } from './runtime';
import type { Program, SolutionSpec } from './solution';

export const CanvasTargetSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('case'), taskSetVersion: z.string(), caseId: IdSchema }),
  z.strictObject({ kind: z.literal('teaching'), round: z.number().int().min(1).max(4), currentInput: z.string(), history: z.array(MessageSchema), sourceRunId: IdSchema.optional() }),
]);
export const CanvasCompileRequestSchema = z.strictObject({
  canvasVersion: z.literal('2.0.0'), workspaceId: z.uuid(), levelId: IdSchema,
  graph: CanvasGraphSchema, budgetPolicy: CanvasBudgetPolicySchema.optional(), target: CanvasTargetSchema, maxModelCalls: z.number().int().min(2).max(6).default(4),
});
/** Reading an attempt does not require a valid current graph or current input. */
export const CanvasAttemptScopeSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('teaching'), round: z.number().int().min(1).max(4) }),
  z.strictObject({ kind: z.literal('case'), taskSetVersion: z.string(), caseId: IdSchema }),
]);
export const CanvasLatestAttemptRequestSchema = z.strictObject({
  canvasVersion: z.literal('2.0.0'), workspaceId: z.uuid(), levelId: IdSchema, scope: CanvasAttemptScopeSchema,
});
export type CanvasAttemptScope = z.infer<typeof CanvasAttemptScopeSchema>;
export type CanvasLatestAttemptRequest = z.infer<typeof CanvasLatestAttemptRequestSchema>;
export const CanvasStartRequestSchema = CanvasCompileRequestSchema.extend({
  requestId: IdSchema, editorState: CanvasEditorStateSchema,
  bindingRefs: z.array(z.strictObject({ bindingId: IdSchema, generation: z.number().int().nonnegative().nullable() })),
});
export const CanvasEvaluateRequestSchema = z.strictObject({
  canvasVersion: z.literal('2.0.0'), workspaceId: z.uuid(), methodHash: z.string(), input: RunInputIdentitySchema,
  requestId: IdSchema, editorState: CanvasEditorStateSchema,
});
export type CanvasTarget = z.infer<typeof CanvasTargetSchema>;
export type CanvasCompileRequest = z.infer<typeof CanvasCompileRequestSchema>;
export type CanvasStartRequest = z.infer<typeof CanvasStartRequestSchema>;
export type CanvasEvaluateRequest = z.infer<typeof CanvasEvaluateRequestSchema>;
export interface CanvasEligibility { eligible: boolean; code: string; message: string }
export interface CanvasTeachingProgress { completedRounds: number; totalRounds: number; currentRound: number; readyForCases: boolean }
export interface CanvasProgress {
  workspaceId: string; levelId: string; methodHash: string; origin: 'real' | 'test';
  taskSetId: string; taskSetVersion: string; acceptedCases: AcceptedCase[]; passed: number; required: number;
  /** Fixture completions remain test-only; production unlocks require origin=real. */
  methodCompleted: boolean; levelCompleted: boolean; lastPassedMethodHash: string | null;
  teaching: CanvasTeachingProgress;
}
export interface CanvasJudgment {
  evaluationId: string; runId: string; outcome: 'success' | 'failure' | 'inconclusive'; summary: string;
  diagnostics: Diagnostic[]; evaluatedAt: string; externalCalls: { model: 0; tool: 0 };
  teachingPassed: boolean; acceptedCase: AcceptedCase | null;
  methodCompleted: boolean; levelCompleted: boolean; firstCompletion: boolean;
}
export interface CanvasRunView {
  /** Frozen Run layout. History evaluation must not use the current working draft. */
  editorState: CanvasEditorState;
  report: RunReport | null; runId: string; status: RunReport['status']; method: MethodRevision;
  input: RunReceipt['input']; target: CanvasTarget; workspaceId: string; levelId: string; origin: 'real' | 'test';
  createdAt: string; sourceMap: CanvasSourceMap; eligibility: CanvasEligibility;
  evaluation: CanvasJudgment | null; persistence: 'pending' | 'durable' | 'failed';
  /** Public receipt metadata; its private authentication tag/key never leaves storage. */
  receipt: RunReceipt | null;
}
export interface CanvasEvidenceView { run: CanvasRunView; evidence: ExecutionEvidence | null }
export interface CanvasEvaluationResponse { judgment: CanvasJudgment; progress: CanvasProgress; completion: CanvasCompletion | null }
export interface CanvasLastPassedResponse { completion: CanvasCompletion | null; execution: { solution: SolutionSpec; program: Program; sourceMap: CanvasSourceMap } | null }
export class CanvasFault extends Error {
  constructor(readonly code: string, message: string, readonly status = 400, readonly diagnostics: Diagnostic[] = [{ code, message, severity: 'error', source: 'configuration', path: [], retryable: false }]) { super(message); }
}
