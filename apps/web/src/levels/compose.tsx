import { z } from 'zod';
import { BindingSpecSchema, ConversationRevisionSchema } from '@agent-learning/contracts';
import type { Draft } from '@agent-learning/contracts';

const RoleSchema = z.enum(['system', 'user', 'assistant']);
const RolesSchema = z.object({ system: RoleSchema.default('system'), current: RoleSchema.default('user') });
const AttemptSchema = z.object({ runId: z.string(), sent: ConversationRevisionSchema, bindings: z.array(BindingSpecSchema).default([]), roles: RolesSchema, auto: z.boolean(), reply: z.string().optional(), complete: z.boolean().optional(), applied: z.boolean().optional() });
const ComposeStateSchema = z.object({ roles: RolesSchema.default({ system: 'system', current: 'user' }), attempts: z.array(AttemptSchema).default([]), unlocked: z.boolean().default(false) });
export function composeState(draft: Draft) { return ComposeStateSchema.parse(draft.editorState.fieldValues.composeState ?? {}); }
