import { z } from 'zod';
import { ContentRefSchema, DiagnosticSchema, EndpointSchema, IdSchema, JsonSchemaSchema, NonSensitiveJsonSchema, TimestampSchema, VersionSchema } from './common';

export const ToolDeclarationSchema = z.strictObject({ type: z.literal('function'), function: z.strictObject({ name: IdSchema, description: z.string(), parameters: JsonSchemaSchema }) });
/** extra_content：服务商附在工具请求上的内部数据（Gemini 的 thought_signature），看不懂也要原样传回去。 */
export const ToolRequestSchema = z.strictObject({ id: IdSchema, type: z.literal('function'), function: z.strictObject({ name: IdSchema, arguments: z.string() }), extra_content: NonSensitiveJsonSchema.optional() });
/**
 * 模型的一条消息。reasoning 开头的三个字段是思考模式下模型先写的思考，各家叫法不同，收到哪个存哪个，字段名和接口一样。
 * 思考过程中调用了工具时，多数服务要求把思考和工具请求一起传回去，少了会报错。
 */
export const AssistantMessageSchema = z.strictObject({ messageId: IdSchema.optional(), role: z.literal('assistant'), content: z.string().nullable(), tool_calls: z.array(ToolRequestSchema).optional(),
  reasoning_content: z.string().optional(), reasoning: z.string().optional(), reasoning_details: z.array(NonSensitiveJsonSchema).optional(),
  // 只有 OpenAI 的 Responses 接口才有：这次回复的原始输出（思考是加密的，看不到原文），和其中思考用了多少 token。只传回给同一个接口，别的服务不发。
  output_items: z.array(NonSensitiveJsonSchema).optional(), reasoning_tokens: z.number().int().nonnegative().optional() });
/** 思考的文字。没有就是空字符串。 */
export const reasoningText = (message: Pick<AssistantMessage, 'reasoning_content' | 'reasoning'>): string => message.reasoning_content ?? message.reasoning ?? '';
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
/** known：用真实模型试过；unknown：没试过，照样能用；unsupported：确定不行，运行前就拦下。 */
export const CapabilitySupportSchema = z.enum(['known', 'unknown', 'unsupported']);
/** 思考强度。各家认的档位不一样，不认识的由服务商报错。 */
export const ReasoningEffortSchema = z.enum(['minimal', 'low', 'medium', 'high', 'xhigh', 'max']);
export type ReasoningEffort = z.infer<typeof ReasoningEffortSchema>;
export const ModelBindingSchema = z.strictObject({
  bindingId: IdSchema, kind: z.literal('model'), endpoint: EndpointSchema, model: z.string().min(1),
  options: z.strictObject({ temperature: z.number().min(0).max(2).optional(), topP: z.number().min(0).max(1).optional(), thinking: z.enum(['disabled', 'enabled']).optional(), reasoningEffort: ReasoningEffortSchema.optional() })
});
export const ToolBindingSchema = z.strictObject({ bindingId: IdSchema, kind: z.literal('tool'), tool: IdSchema, version: VersionSchema, schema: JsonSchemaSchema });
export const BindingSpecSchema = z.discriminatedUnion('kind', [ModelBindingSchema, ToolBindingSchema]);
export type ModelBinding = z.infer<typeof ModelBindingSchema>;
export type ToolBinding = z.infer<typeof ToolBindingSchema>;
export type BindingSpec = z.infer<typeof BindingSpecSchema>;
export const BindingDescriptionSchema = z.strictObject({ bindingId: IdSchema, capabilities: z.strictObject({ streaming: CapabilitySupportSchema, toolCalls: CapabilitySupportSchema, jsonOutput: CapabilitySupportSchema }), diagnostics: z.array(DiagnosticSchema), verifiedAt: TimestampSchema.optional() });
export type BindingDescription = z.infer<typeof BindingDescriptionSchema>;
export const TokenUsageSchema = z.strictObject({ inputTokens: z.number().int().nonnegative().nullable(), outputTokens: z.number().int().nonnegative().nullable(), totalTokens: z.number().int().nonnegative().nullable(),
  /** 输出里有多少是思考。服务商没说就不写。 */
  reasoningTokens: z.number().int().nonnegative().nullable().optional() });
export type TokenUsage = z.infer<typeof TokenUsageSchema>;
export const ModelRequestSchema = z.strictObject({ bindingId: IdSchema, messages: z.array(MessageSchema), maxOutputTokens: z.number().int().positive(), tools: z.array(ToolDeclarationSchema), requiredCapabilities: z.array(ModelCapabilitySchema) });
export type ModelRequest = z.infer<typeof ModelRequestSchema>;
export const ModelResponseSchema = z.strictObject({ callId: IdSchema, message: AssistantMessageSchema, completion: z.enum(['complete', 'incomplete']), finishReason: z.string().nullable(), usage: TokenUsageSchema.nullable() }).superRefine((value, ctx) => {
  if (value.completion === 'complete' && !value.finishReason) ctx.addIssue({ code: 'custom', path: ['finishReason'], message: 'MODEL_COMPLETION: a complete response requires a service finish reason' });
});
export type ModelResponse = z.infer<typeof ModelResponseSchema>;
export const ModelDeltaSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('text'), text: z.string() }),
  z.strictObject({ kind: z.literal('reasoning'), text: z.string() }),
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
