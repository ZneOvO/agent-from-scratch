import { z } from 'zod';
import { DependencySnapshotSchema, IdSchema, NonSensitiveObjectSchema, VersionedRefSchema, VersionSchema, VERSIONS } from './common';
import type { Diagnostic, Result } from './common';
import type { CapabilityRegistry } from './capability';
import { ContextMeasurementSchema, FixedInputSchema, LimitSpecSchema } from './runtime';
import { AdjustableModelCallsSchema } from './tool-loop';
import { SessionAdjustableModelCallsSchema } from './session';
import { SolutionSpecSchema } from './solution';
import type { CompileResult } from './solution';

export const PUBLIC_LEVEL_IDS = ['connect-model', 'compose-messages', 'call-tools', 'build-loop', 'session-control'] as const;
/** N 次里要过 M 次。 */
export const EvaluationRuleSchema = z.strictObject({ trials: z.number().int().min(1).max(10), requiredSuccesses: z.number().int().min(1) }).refine(rule => rule.requiredSuccesses <= rule.trials, { path: ['requiredSuccesses'], message: 'EVALUATION_RULE: cannot require more successes than trials' });
export const RunPurposeSchema = z.enum(['evaluation', 'teaching', 'diagnostic', 'free', 'session']);
export type RunPurpose = z.infer<typeof RunPurposeSchema>;
export const ImportRuleSchema = z.strictObject({ fromLevelId: IdSchema, select: z.enum(['modelBindings', 'messageStructure', 'capabilities']), capabilityRefs: z.array(VersionedRefSchema) });
export type ImportRule = z.infer<typeof ImportRuleSchema>;
export const EditableSlotSchema = z.strictObject({ slotId: IdSchema, nodeId: IdSchema.optional(), path: z.array(z.string()), label: z.string(), control: z.enum(['text', 'textarea', 'number', 'toggle', 'binding', 'messages', 'json', 'flow']) });
export const BuildRulesSchema = z.strictObject({ availableCapabilities: z.array(VersionedRefSchema), editableSlots: z.array(EditableSlotSchema), limits: LimitSpecSchema, adjustableModelCalls: z.union([AdjustableModelCallsSchema, SessionAdjustableModelCallsSchema]).optional(), allowedBindingKinds: z.array(z.enum(['model', 'tool'])), allowedTools: z.array(VersionedRefSchema), maxAgents: z.literal(1) });
export type BuildRules = z.infer<typeof BuildRulesSchema>;
export const LevelManifestSchema = z.strictObject({
  id: IdSchema, version: VersionSchema, contractVersion: z.literal('1.0.0'), title: z.string(), prerequisites: z.array(IdSchema),
  teaching: z.strictObject({ objective: z.string(), instructions: VersionedRefSchema, hints: z.array(VersionedRefSchema), firstVisitPrompt: z.string() }),
  starter: z.strictObject({ template: SolutionSpecSchema, imports: z.array(ImportRuleSchema) }),
  authoring: z.strictObject({ view: z.strictObject({ kind: IdSchema, version: VersionSchema }), rules: BuildRulesSchema }),
  challenge: z.strictObject({ goal: z.string(), restrictions: z.array(z.string()), limits: LimitSpecSchema }),
  scenario: VersionedRefSchema, evaluator: VersionedRefSchema, evaluation: EvaluationRuleSchema,
  rewards: z.array(VersionedRefSchema), allowedPurposes: z.array(RunPurposeSchema)
});
export type LevelManifest = z.infer<typeof LevelManifestSchema>;
export const CourseManifestSchema = z.strictObject({ id: IdSchema, version: z.literal(VERSIONS.course), productVersion: z.literal(VERSIONS.product), title: z.string(), levels: z.array(VersionedRefSchema), futureRoute: z.array(z.strictObject({ title: z.string(), description: z.string() })) });
export type CourseManifest = z.infer<typeof CourseManifestSchema>;
export const TeachingContentSchema = z.strictObject({ id: IdSchema, version: VersionSchema, title: z.string(), markdown: z.string(), images: z.array(z.strictObject({ src: z.string().regex(/^\/(?!\/)/), alt: z.string() })) });
export type TeachingContent = z.infer<typeof TeachingContentSchema>;
export const CasePlanSchema = z.strictObject({ caseId: IdSchema, slotId: IdSchema, seed: z.string(), input: FixedInputSchema, scenarioConfig: NonSensitiveObjectSchema });
export type CasePlan = z.infer<typeof CasePlanSchema>;
export const ExecutionProfileSchema = z.strictObject({
  level: VersionedRefSchema, origin: z.enum(['production', 'test']), scenario: VersionedRefSchema, evaluator: VersionedRefSchema,
  scenarioConfig: NonSensitiveObjectSchema, evaluatorConfig: NonSensitiveObjectSchema, cases: z.array(CasePlanSchema),
  evaluation: EvaluationRuleSchema, limits: LimitSpecSchema, contextMeasurement: ContextMeasurementSchema.optional(), adjustableModelCalls: z.union([AdjustableModelCallsSchema, SessionAdjustableModelCallsSchema]).optional(), allowedPurposes: z.array(RunPurposeSchema),
  requiredEvidenceOrigin: z.enum(['real', 'test']), dependencies: z.array(DependencySnapshotSchema)
});
export type ExecutionProfile = z.infer<typeof ExecutionProfileSchema>;
export interface PublicLevelCatalog {
  getCourse(version: string): CourseManifest | undefined;
  getLevel(id: string, version: string): LevelManifest | undefined;
  getTeaching(id: string, version: string): TeachingContent | undefined;
  getHint(id: string, version: string): TeachingContent | undefined;
}
export interface ExecutionProfileRegistry { getExecutionProfile(id: string, version: string): ExecutionProfile | undefined }
export interface AuthoringService { validate(solution: unknown, rules: BuildRules, capabilities: CapabilityRegistry): Diagnostic[]; compile(solution: unknown, rules: BuildRules, capabilities: CapabilityRegistry): CompileResult }
export interface ContentValidator { validatePackage(level: LevelManifest, profile: ExecutionProfile): Result<null> }
