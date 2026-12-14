import { z } from 'zod';
import { MessageSchema, ModelResponseSchema, ToolDeclarationSchema, ToolResultSchema } from '@agent-learning/contracts';
import type { Draft } from '@agent-learning/contracts';

const ToolAttemptSchema = z.object({ runId: z.string(), declaration: ToolDeclarationSchema, prompt: z.string(), messages: z.array(MessageSchema).optional(), status: z.string().optional(), response: ModelResponseSchema.optional(), result: ToolResultSchema.optional(), diagnostic: z.string().optional() });
const ToolStateSchema = z.object({ urlType: z.enum(['', 'string']).default(''), required: z.boolean().default(false), attempts: z.array(ToolAttemptSchema).default([]) });
export function toolState(draft: Draft) { return ToolStateSchema.parse(draft.editorState.fieldValues.toolState ?? {}); }
