import { z } from 'zod';

/** Public requests carry only a scoped policy id; complete limits remain server owned. */
export const NEW_MODEL_OUTPUT_TOKENS = 8192;
export const CANVAS_LEGACY_BUDGET = 'canvas-legacy-v1' as const;
export const CANVAS_CURRENT_BUDGET = 'canvas-output-8192-v1' as const;
export const SESSION_LEGACY_BUDGET = 'session-legacy-v1' as const;
export const SESSION_CURRENT_BUDGET = 'session-output-8192-v1' as const;
export const CanvasBudgetPolicySchema = z.enum([CANVAS_LEGACY_BUDGET, CANVAS_CURRENT_BUDGET]);
export const SessionBudgetPolicySchema = z.enum([SESSION_LEGACY_BUDGET, SESSION_CURRENT_BUDGET]);
export type CanvasBudgetPolicy = z.infer<typeof CanvasBudgetPolicySchema>;
export type SessionBudgetPolicy = z.infer<typeof SessionBudgetPolicySchema>;
/** Working-draft metadata only. Never part of an execution snapshot or identity. */
export const OutputBudgetMigrationSchema = z.strictObject({
  version: z.literal('working-output-8192-v1'),
  identity: z.string().min(1),
  state: z.enum(['checked', 'upgraded', 'undone', 'chosen', 'invalidated']),
  changes: z.array(z.strictObject({ nodeId: z.string(), tokens: z.number().int().min(1).max(8192) })),
  previousPolicy: z.union([CanvasBudgetPolicySchema, SessionBudgetPolicySchema]).nullable(),
  expectedSemantic: z.string(),
});
export type OutputBudgetMigration = z.infer<typeof OutputBudgetMigrationSchema>;
export const LEGACY_CANVAS_OUTPUT_TOKENS = Object.freeze({ 'connect-model': 512, 'compose-messages': 1024, 'call-tools': 512, 'build-loop': 2048 });
export function canvasOutputBudget(levelId: string, policy: CanvasBudgetPolicy = CANVAS_LEGACY_BUDGET): number {
  const checked = CanvasBudgetPolicySchema.parse(policy);
  if (!Object.hasOwn(LEGACY_CANVAS_OUTPUT_TOKENS, levelId)) throw new Error('Unknown canvas budget scope');
  return checked === CANVAS_CURRENT_BUDGET ? NEW_MODEL_OUTPUT_TOKENS : LEGACY_CANVAS_OUTPUT_TOKENS[levelId as keyof typeof LEGACY_CANVAS_OUTPUT_TOKENS];
}
