import { z } from 'zod';
import { ContentRefSchema, DiagnosticSchema, EndpointSchema, IdSchema, JsonSchemaSchema, NonSensitiveJsonSchema, TimestampSchema, VersionSchema } from './common';

export const ToolDeclarationSchema = z.strictObject({ type: z.literal('function'), function: z.strictObject({ name: IdSchema, description: z.string(), parameters: JsonSchemaSchema }) });
export const ToolRequestSchema = z.strictObject({ id: IdSchema, type: z.literal('function'), function: z.strictObject({ name: IdSchema, arguments: z.string() }) });
export const AssistantMessageSchema = z.strictObject({ messageId: IdSchema.optional(), role: z.literal('assistant'), content: z.string().nullable(), tool_calls: z.array(ToolRequestSchema).optional() });
export const MessageSchema = z.discriminatedUnion('role', [
  z.strictObject({ messageId: IdSchema.optional(), role: z.literal('system'), content: z.string() }),
  z.strictObject({ messageId: IdSchema.optional(), role: z.literal('user'), content: z.string() }),
  AssistantMessageSchema,
  z.strictObject({ messageId: IdSchema.optional(), role: z.literal('tool'), content: z.string(), tool_call_id: IdSchema })
]);
export type Message = z.infer<typeof MessageSchema>;
export type AssistantMessage = z.infer<typeof AssistantMessageSchema>;
export type ToolRequest = z.infer<typeof ToolRequestSchema>;
export type ToolDeclaration = z.infer<typeof ToolDeclarationSchema>;
export const ModelCapabilitySchema = z.enum(['streaming', 'toolCalls', 'jsonOutput']);
export const CapabilitySupportSchema = z.enum(['known', 'unknown', 'unsupported']);
export const ModelBindingSchema = z.strictObject({
  bindingId: IdSchema, kind: z.literal('model'), endpoint: EndpointSchema, model: z.string().min(1),
  options: z.strictObject({ temperature: z.number().min(0).max(2).optional(), topP: z.number().min(0).max(1).optional(), thinking: z.enum(['disabled', 'enabled']).optional() })
});
export const ToolBindingSchema = z.strictObject({ bindingId: IdSchema, kind: z.literal('tool'), tool: IdSchema, version: VersionSchema, schema: JsonSchemaSchema });
export const BindingSpecSchema = z.discriminatedUnion('kind', [ModelBindingSchema, ToolBindingSchema]);
export type ModelBinding = z.infer<typeof ModelBindingSchema>;
export type ToolBinding = z.infer<typeof ToolBindingSchema>;
export type BindingSpec = z.infer<typeof BindingSpecSchema>;
export const BindingDescriptionSchema = z.strictObject({ bindingId: IdSchema, capabilities: z.strictObject({ streaming: CapabilitySupportSchema, toolCalls: CapabilitySupportSchema, jsonOutput: CapabilitySupportSchema }), diagnostics: z.array(DiagnosticSchema), verifiedAt: TimestampSchema.optional() });
export type BindingDescription = z.infer<typeof BindingDescriptionSchema>;
export const TokenUsageSchema = z.strictObject({ inputTokens: z.number().int().nonnegative().nullable(), outputTokens: z.number().int().nonnegative().nullable(), totalTokens: z.number().int().nonnegative().nullable() });
export const ModelRequestSchema = z.strictObject({ bindingId: IdSchema, messages: z.array(MessageSchema), maxOutputTokens: z.number().int().positive(), tools: z.array(ToolDeclarationSchema), requiredCapabilities: z.array(ModelCapabilitySchema) });
export type ModelRequest = z.infer<typeof ModelRequestSchema>;
export const ModelResponseSchema = z.strictObject({ callId: IdSchema, message: AssistantMessageSchema, completion: z.enum(['complete', 'incomplete']), finishReason: z.string().nullable(), usage: TokenUsageSchema.nullable() }).superRefine((value, ctx) => {
  if (value.completion === 'complete' && !value.finishReason) ctx.addIssue({ code: 'custom', path: ['finishReason'], message: 'MODEL_COMPLETION: a complete response requires a service finish reason' });
});
export type ModelResponse = z.infer<typeof ModelResponseSchema>;
export const ModelDeltaSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('text'), text: z.string() }),
  z.strictObject({ kind: z.literal('tool_call'), index: z.number().int().nonnegative(), id: z.string().optional(), name: z.string().optional(), arguments: z.string().optional() }),
  z.strictObject({ kind: z.literal('finish'), finishReason: z.string() }),
  z.strictObject({ kind: z.literal('usage'), usage: TokenUsageSchema })
]);
export type ModelDelta = z.infer<typeof ModelDeltaSchema>;
export const WebpageBlockSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('heading'), level: z.number().int().min(1).max(6), text: z.string() }),
  z.strictObject({ kind: z.literal('paragraph'), text: z.string() }),
  z.strictObject({ kind: z.literal('code'), text: z.string(), language: z.string().optional() }),
  z.strictObject({ kind: z.literal('list'), ordered: z.boolean(), items: z.array(z.string()) })
]);
export const WebpageResultSchema = z.strictObject({ requestedUrl: z.url(), finalUrl: z.url(), redirectChain: z.array(z.url()).max(5), title: z.string(), textContent: z.string(), blocks: z.array(WebpageBlockSchema), fetchedAt: TimestampSchema, contentDigest: z.string().min(1), callId: IdSchema });
export type WebpageResult = z.infer<typeof WebpageResultSchema>;
export const ToolInvocationSchema = z.strictObject({ bindingId: IdSchema, request: ToolRequestSchema });
export type ToolInvocation = z.infer<typeof ToolInvocationSchema>;
export const ToolResultSchema = z.discriminatedUnion('status', [
  z.strictObject({ status: z.literal('success'), tool_call_id: IdSchema, callId: IdSchema, value: NonSensitiveJsonSchema }),
  z.strictObject({ status: z.literal('error'), tool_call_id: IdSchema, callId: IdSchema.optional(), error: DiagnosticSchema })
]);
export type ToolResult = z.infer<typeof ToolResultSchema>;
export const CallRecordSchema = z.strictObject({
  callId: IdSchema, runId: IdSchema, agentId: IdSchema, activationId: IdSchema, bindingId: IdSchema,
  kind: z.enum(['model', 'tool']), origin: z.enum(['real', 'test']), requestedAt: TimestampSchema, completedAt: TimestampSchema.nullable(),
  requestRef: ContentRefSchema, resultRef: ContentRefSchema.nullable(),
  status: z.enum(['rejected', 'sent', 'completed', 'incomplete']), finishReason: z.string().nullable(), error: DiagnosticSchema.nullable()
});
export type CallRecord = z.infer<typeof CallRecordSchema>;
