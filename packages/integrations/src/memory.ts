// remember、revise、forget 三个工具的适配器（第八关起用）：把站长亲口交代的工作习惯记进记忆、改一条、划一条。不上网。
// 检查参数、核对原话、拦像密码的内容、记录证据、脱敏都在这里，和 read_skill 一样。
// 原话对不上、像密码、满了、编号不对、存不进去，结果是一条错误，回传给模型，运行继续。细案见 docs/plans/browser-only/level-08-spec.md 第五节。
import type { z } from 'zod';
import {
  checkMemoryQuote, ForgetArgumentsSchema, isMemoryTool, JsonValueSchema, looksLikeCredential, MEMORY_ERROR, MEMORY_TOOLS, MemoryToolResultSchema, quoteInMessage, RememberArgumentsSchema, ReviseArgumentsSchema, shownText, ToolBindingSchema, ToolInvocationSchema,
  type JsonValue, type MemoryAccess, type MemoryAction, type MemoryOutcome, type MemorySource, type MemoryTool, type ToolAdapter, type ToolDeclaration, type ToolResult
} from '@agent-learning/contracts';
import type { TransportCredentials } from './credential-access';
import type { EvidenceWriter } from './evidence';
import { createCall, timedSignal } from './call';
import { fault, safeFailure } from './errors';
import { jsonData } from './redaction';
import { matchesSchema } from './schema';

export const MEMORY_TOOL_VERSION = '1.0.0';
const text = (description: string) => ({ type: 'string' as const, description });
const declaration = (name: MemoryTool, description: string, properties: Record<string, { type: 'string'; description: string }>): ToolDeclaration =>
  Object.freeze<ToolDeclaration>({ type: 'function', function: { name, description, parameters: { type: 'object', properties, required: Object.keys(properties), additionalProperties: false } } });
const QUOTE = text('照抄站长这次消息里的原话，证明是站长亲口说的。');
/** 三个工具的“填入示例”。说明可以改，名称和参数固定。 */
export const MEMORY_TOOL_DECLARATIONS: Readonly<Record<MemoryTool, ToolDeclaration>> = Object.freeze({
  remember: declaration(MEMORY_TOOLS.remember, '把站长亲口交代的一条工作习惯记下来。quote 照抄站长的原话。一次回复最多记两条，多的下次回复再记。', { content: text('要记的习惯，一句话说清。'), quote: QUOTE }),
  revise: declaration(MEMORY_TOOLS.revise, '站长改了主意时，改一条记录。旧的那一版留着，不再发给模型。', { id: text('要改的那一条的编号，例如 m3。'), content: text('改成什么。'), quote: QUOTE }),
  forget: declaration(MEMORY_TOOLS.forget, '站长说某条不要了时，划掉一条记录。划掉的不再发给模型。', { id: text('要划掉的那一条的编号，例如 m3。'), quote: QUOTE })
});
const SCHEMAS: Record<MemoryTool, z.ZodType<{ content?: string; id?: string; quote: string }>> = { remember: RememberArgumentsSchema, revise: ReviseArgumentsSchema, forget: ForgetArgumentsSchema };
const NEEDS: Record<MemoryTool, string> = { remember: 'content 和 quote', revise: 'id、content 和 quote', forget: 'id 和 quote' };

/** memory：这次运行用的记忆。null 表示这一关没有记忆。now 只给测试用。 */
export function createMemoryAdapter(dependencies: { origin: 'real' | 'test'; memory: MemoryAccess | null; credentials: Pick<TransportCredentials, 'redactor'>; writer: EvidenceWriter; now?: () => string }): ToolAdapter {
  const memory = dependencies.memory, now = dependencies.now ?? (() => new Date().toISOString());
  return { origin: dependencies.origin, async invokeTool(binding, request, context) {
    const redactor = dependencies.credentials.redactor(context.sessionId);
    const call = createCall(context, binding.bindingId, 'tool', dependencies.origin, { binding, request }, dependencies.writer, redactor);
    const timing = timedSignal(context.signal, context.limits.toolTimeoutMs, undefined, context.contextMeasurement === 'wireMessages');
    try {
      if (!ToolBindingSchema.safeParse(binding).success || !ToolInvocationSchema.safeParse(request).success || binding.bindingId !== request.bindingId) throw fault('TOOL_BINDING_INVALID', 'solution', '工具请求与固定绑定不一致。', ['binding']);
      const tool = binding.tool;
      if (!isMemoryTool(tool) || binding.version !== MEMORY_TOOL_VERSION || request.request.function.name !== tool) throw fault('TOOL_UNSUPPORTED', 'unsupported_capability', '工具名称或版本未注册。', ['request', 'function', 'name']);
      let args: JsonValue;
      try { args = JsonValueSchema.parse(JSON.parse(request.request.function.arguments)); } catch { throw fault('TOOL_ARGUMENTS_JSON', 'solution', '工具参数不是完整有效的 JSON。', ['request', 'function', 'arguments']); }
      if (!matchesSchema(args, binding.schema)) throw fault('TOOL_DECLARATION_ARGUMENTS', 'solution', '工具参数不符合本次提供的工具声明。', ['request', 'function', 'arguments']);
      const validated = SCHEMAS[tool].safeParse(args);
      if (!validated.success) throw fault('TOOL_ARGUMENTS_INVALID', 'solution', `${tool} 需要且只接受 ${NEEDS[tool]} 这几个字符串参数。`, ['request', 'function', 'arguments']);
      if (memory === null) throw fault(MEMORY_ERROR.unavailable, 'configuration', `这一关没有记忆，不能用 ${tool}。`, ['binding']);
      const { content, id, quote } = validated.data, where = ['request', 'function', 'arguments'];
      // 先拦像密码的，免得下面的回话把它原样念出来。
      if (looksLikeCredential(quote) || (content !== undefined && looksLikeCredential(content))) throw fault(MEMORY_ERROR.credential, 'environment', '这像是密码或 key，不记。', where);
      const quoteProblem = checkMemoryQuote(quote);
      if (quoteProblem) throw fault(quoteProblem.code, 'environment', quoteProblem.message, [...where, 'quote']);
      if (!quoteInMessage(memory.message, quote)) throw fault(MEMORY_ERROR.notQuoted, 'environment', `这句不是站长的原话：${shownText(quote)}。只记站长亲口说的。`, [...where, 'quote']);
      const source: MemorySource = { by: 'run', sessionId: context.sessionId, runId: context.runId, quote: quote.trim(), at: now() };
      const action: MemoryAction = tool === 'remember' ? { kind: 'remember', content: content!, source } : tool === 'revise' ? { kind: 'revise', id: id!.trim(), content: content!, source } : { kind: 'forget', id: id!.trim(), source };
      // 从这里起是真的去改了。改的是浏览器里存的那一份，没有网络请求。
      call.sent(); timing.signal.throwIfAborted();
      let outcome: MemoryOutcome;
      try { outcome = await memory.apply(action); } catch { throw fault(MEMORY_ERROR.storage, 'environment', '没存上：浏览器拒绝了写入。', where); }
      // 写进去以后不再看超时：存上了就照实说存上了。
      if (!outcome.ok) throw fault(outcome.issue.code, 'environment', outcome.issue.message, where);
      if (outcome.outcome === 'cleared') throw fault(MEMORY_ERROR.storage, 'platform', '记忆的改动结果不对。', where);
      const value = MemoryToolResultSchema.parse(redactor.redact(jsonData({ memory: tool, outcome: outcome.outcome, id: outcome.id, message: outcome.message, callId: call.callId })));
      const result: ToolResult = { status: 'success', tool_call_id: request.request.id, callId: call.callId, value: jsonData(value) };
      call.finish(result, 'success'); return result;
    } catch (error) {
      const failure = safeFailure(error, timing.signal, redactor);
      const result: ToolResult = { status: 'error', tool_call_id: request.request.id, callId: call.callId, error: { ...failure, callId: call.callId } };
      call.finish(result, null, failure); return result;
    } finally { timing.close(); }
  } };
}
