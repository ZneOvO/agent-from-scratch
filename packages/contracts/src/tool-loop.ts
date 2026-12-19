import { z } from 'zod';
import { CANVAS_DURATION_MS, MAX_MODEL_OUTPUT_TOKENS, MODEL_TIMEOUT_MS } from './output-budget';
import { IdSchema, JsonSchemaSchema, type Diagnostic } from './common';
import { WebpageResultSchema, type ToolResult } from './model';
import { SKILL_READ_ERROR, SkillReadResultSchema } from './skill';
import { MEMORY_RECOVERABLE_ERRORS, MemoryToolResultSchema } from './memory';
import { PROJECT_RECOVERABLE_ERRORS, ProjectToolResultSchema } from './project';
import { PERMISSION_RECOVERABLE_ERRORS } from './permissions';
import { DELEGATE_RECOVERABLE_ERRORS } from './subagents';
import type { LimitSpec } from './runtime';

export const TOOL_LOOP_VERSION = '1.1.0';
/** 第四关的数。maxRequestsPerResponse 同时是没有另外声明时的默认值。 */
export const TOOL_LOOP_BOUNDS = Object.freeze({ maxRequestsPerResponse: 2, defaultModelCalls: 4, minModelCalls: 2, maxModelCalls: 6 });
/** Real Readability measurement 2026-09-30: max default wire 160461 + 20% + 4096, rounded to 1024. */
export const TOOL_LOOP_FIXED_LIMITS = Object.freeze({ maxSteps: 256, maxModelCalls: 4, maxToolCalls: 4, maxDurationMs: CANVAS_DURATION_MS, maxContextCodePoints: 197_632, maxInputCodePoints: 2_000, maxSystemCodePoints: 2_000, maxUserCodePoints: 2_000, maxOutputTokens: MAX_MODEL_OUTPUT_TOKENS, modelTimeoutMs: MODEL_TIMEOUT_MS, toolTimeoutMs: 30_000, maxDownloadBytes: 2 * 1024 * 1024, maxDecodedBytes: 2 * 1024 * 1024, maxRedirects: 5 });
export function toolLoopLimits(maxModelCalls: number = TOOL_LOOP_BOUNDS.defaultModelCalls): LimitSpec {
  if (!Number.isInteger(maxModelCalls) || maxModelCalls < TOOL_LOOP_BOUNDS.minModelCalls || maxModelCalls > TOOL_LOOP_BOUNDS.maxModelCalls) throw new RangeError('Model calls must be an integer from 2 through 6');
  return { ...TOOL_LOOP_FIXED_LIMITS, maxModelCalls };
}
/** 一次模型回复里最多能提几条工具请求。 */
export const toolRequestsPerResponse = (limits: Pick<LimitSpec, 'maxToolRequestsPerResponse'>) => limits.maxToolRequestsPerResponse ?? TOOL_LOOP_BOUNDS.maxRequestsPerResponse;
export const AdjustableModelCallsSchema = z.strictObject({ field: z.literal('maxModelCalls'), minimum: z.literal(2), maximum: z.literal(6), default: z.literal(4) });
export const TOOL_LOOP_ADJUSTABLE_MODEL_CALLS = Object.freeze({ field: 'maxModelCalls' as const, minimum: 2 as const, maximum: 6 as const, default: 4 as const });
export const ToolExecutionBindingSchema = z.strictObject({ name: IdSchema, bindingId: IdSchema, parameters: JsonSchemaSchema });
export type ToolExecutionBinding = z.infer<typeof ToolExecutionBindingSchema>;

/** Only known request-local failures can be returned to a model; an arbitrary diagnostic is not recovery authority. */
export function toolFailureDisposition(error: Diagnostic): 'recoverable' | 'limit' | 'cancelled' | 'interrupted' | 'failed' {
  if (error.source === 'limit') return 'limit';
  if (error.source === 'cancellation') return 'cancelled';
  const recoverable = error.source === 'solution' && ['TOOL_ARGUMENTS', 'UNKNOWN_TOOL', 'TOOL_ARGUMENTS_JSON', 'TOOL_DECLARATION_ARGUMENTS', 'TOOL_ARGUMENTS_INVALID', ...PERMISSION_RECOVERABLE_ERRORS, ...DELEGATE_RECOVERABLE_ERRORS].includes(error.code)
    || error.source === 'environment' && ['WEBPAGE_HTTP_ERROR', 'WEBPAGE_NOT_HTML', 'WEBPAGE_EMPTY', 'WEBPAGE_JS_REQUIRED', 'WEBPAGE_TITLE_MISSING', 'WEBPAGE_PARSE_FAILED', SKILL_READ_ERROR.notFound, SKILL_READ_ERROR.unreadable, ...MEMORY_RECOVERABLE_ERRORS, ...PROJECT_RECOVERABLE_ERRORS].includes(error.code);
  if (recoverable) return 'recoverable';
  return ['network', 'protocol', 'provider', 'platform', 'environment'].includes(error.source) ? 'interrupted' : 'failed';
}
export function projectToolResult(result: ToolResult): string {
  if (result.status === 'error') return JSON.stringify({ error: result.error });
  const webpage = WebpageResultSchema.safeParse(result.value);
  // read_skill：只把名称和正文交给模型，摘要和调用编号是给记录用的。
  const skill = webpage.success ? null : SkillReadResultSchema.safeParse(result.value);
  if (skill?.success) return JSON.stringify({ skill: skill.data.skill, body: skill.data.body });
  // 记、改、划：只把那一句话交给模型。
  const memory = webpage.success ? null : MemoryToolResultSchema.safeParse(result.value);
  if (memory?.success) return JSON.stringify({ result: memory.data.message });
  // 五个项目工具：只把那段话交给模型（文件列表、带行号的全文、测试输出、“改好了……”）。
  const project = webpage.success ? null : ProjectToolResultSchema.safeParse(result.value);
  if (project?.success) return JSON.stringify({ result: project.data.text });
  if (!webpage.success) return JSON.stringify(result.value);
  return JSON.stringify({ sourceUrl: webpage.data.finalUrl, title: webpage.data.title, textContent: webpage.data.textContent });
}
