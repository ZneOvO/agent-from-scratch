import { z } from 'zod';
import { IdSchema } from './common';

/** Ephemeral authorization identity. Never persist this in a graph/draft. */
export const ConnectionScopeSchema = z.strictObject({
  workspaceId: z.uuid(), sessionId: IdSchema, documentKey: z.string().min(1).max(512), scopeId: z.uuid(),
});
export const ConnectionTargetSchema = ConnectionScopeSchema.extend({ bindingId: IdSchema, selectionVersion: z.number().int().positive().safe() });
export type ConnectionScope = z.infer<typeof ConnectionScopeSchema>;
export type ConnectionTarget = z.infer<typeof ConnectionTargetSchema>;
