import { z } from 'zod';
import { DiagnosticSchema, IdSchema, JsonInputGuardSchema, NonSensitiveObjectSchema, TimestampSchema, VersionedRefSchema, VersionSchema, VERSIONS } from './common';
import type { Diagnostic, Result } from './common';
import { EvaluationSnapshotSchema } from './evaluation';
import type { EvaluationReport } from './evaluation';
import { MessageSchema, ModelBindingSchema, ToolBindingSchema } from './model';
import { AgentSpecSchema } from './solution';
import type { EventGap, DisplayEvent } from './runtime';
import type { LevelManifest } from './levels';
import { OutputBudgetMigrationSchema } from './output-budget';

/** Saving is structural; compile/launch parses the stricter SolutionSpecSchema afterward. */
const draftEndpointSchema = z.string().superRefine((value, ctx) => {
  let url: URL;
  try { url = new URL(value); } catch { return; }
  if (url.username || url.password || url.search) ctx.addIssue({ code: 'custom', message: 'SENSITIVE_FIELD: endpoint credentials and query parameters must not be saved in a draft' });
});
export const DraftBindingSchema = z.discriminatedUnion('kind', [
  ModelBindingSchema.extend({ endpoint: draftEndpointSchema, model: z.string() }),
  ToolBindingSchema
]);
export const DraftSolutionSchema = z.strictObject({ schemaVersion: VersionSchema, agents: z.array(AgentSpecSchema).max(1), entryAgentId: z.string(), bindings: z.array(DraftBindingSchema) });
export type DraftSolution = z.infer<typeof DraftSolutionSchema>;
export const EditorStateSchema = z.strictObject({ view: z.string(), selectedNodeId: IdSchema.nullable(), collapsedNodeIds: z.array(IdSchema), positions: JsonInputGuardSchema.pipe(z.record(IdSchema, z.strictObject({ x: z.number(), y: z.number() }))), fieldValues: NonSensitiveObjectSchema, autoHistoryEnabled: z.boolean() });
export type EditorState = z.infer<typeof EditorStateSchema>;
export const DraftSchema = z.strictObject({ storageVersion: z.literal(VERSIONS.storage), draftId: IdSchema, levelId: IdSchema, levelVersion: VersionSchema, solution: DraftSolutionSchema, editorState: EditorStateSchema, outputBudgetMigration: OutputBudgetMigrationSchema.optional(), revision: z.number().int().nonnegative(), baseSnapshotId: IdSchema.nullable(), teachingStateRef: IdSchema.nullable(), updatedAt: TimestampSchema });
export type Draft = z.infer<typeof DraftSchema>;
export const ConversationRevisionSchema = z.strictObject({ revisionId: IdSchema, draftId: IdSchema, generation: z.number().int().nonnegative(), teachingRound: z.number().int().positive(), system: z.string(), history: z.array(MessageSchema), currentInput: z.string(), sourceRunIds: z.array(IdSchema), createdAt: TimestampSchema });
export type ConversationRevision = z.infer<typeof ConversationRevisionSchema>;
export const CompletionSnapshotSchema = z.strictObject({ snapshotId: IdSchema, evaluationId: IdSchema, evaluationSnapshot: EvaluationSnapshotSchema, levelId: IdSchema, levelVersion: VersionSchema, passedEvidenceSummary: z.string(), rewards: z.array(VersionedRefSchema), createdAt: TimestampSchema }).superRefine((value, ctx) => {
  if (value.levelId !== value.evaluationSnapshot.levelId || value.levelVersion !== value.evaluationSnapshot.levelVersion) ctx.addIssue({ code: 'custom', path: ['evaluationSnapshot'], message: 'COMPLETION_IDENTITY: use the actually evaluated level snapshot' });
});
export type CompletionSnapshot = z.infer<typeof CompletionSnapshotSchema>;
export const ProgressSchema = z.strictObject({ levelId: IdSchema, completedSnapshotIds: z.array(IdSchema), acceptedEvaluationIds: z.array(IdSchema), unlockedCapabilities: z.array(VersionedRefSchema), updatedAt: TimestampSchema });
export type Progress = z.infer<typeof ProgressSchema>;
export const TeachingVisitSchema = z.strictObject({ visitId: IdSchema, draftId: IdSchema, contentId: IdSchema, position: z.number().int().nonnegative(), updatedAt: TimestampSchema });
export type TeachingVisit = z.infer<typeof TeachingVisitSchema>;
export const SaveDraftResultSchema = z.discriminatedUnion('status', [
  z.strictObject({ status: z.literal('saved'), draft: DraftSchema }),
  z.strictObject({ status: z.literal('conflict'), local: DraftSchema, stored: DraftSchema }),
  z.strictObject({ status: z.literal('failed'), diagnostics: z.array(DiagnosticSchema) })
]);
export type SaveDraftResult = z.infer<typeof SaveDraftResultSchema>;
export interface WorkspaceStore {
  openDraft(level: LevelManifest, snapshots: readonly CompletionSnapshot[]): Promise<Draft>;
  saveDraft(draft: Draft, expectedRevision: number): Promise<SaveDraftResult>;
  applyCompletion(report: EvaluationReport, rewards: LevelManifest['rewards']): Promise<Result<CompletionSnapshot>>;
  appendEvents(runId: string, events: readonly DisplayEvent[], gap?: EventGap): Promise<Result<number>>;
}
export interface WorkspaceNotification { draftId: string; revision: number }
export interface StorageFailure { operation: 'save' | 'completion' | 'events' | 'migration'; diagnostics: Diagnostic[] }
