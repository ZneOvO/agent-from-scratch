// 把一次回复一点一点拼起来。Chat Completions 和 Responses 的分片格式不同，各自翻译成这里的几个动作，
// 脱敏、发事件、拼消息只写这一份。
import { ToolRequestSchema, type JsonObject, type JsonValue, type ModelDelta, type ModelResponse, type ToolRequest } from '@agent-learning/contracts';
import { fault } from './errors';
import type { Redactor, StreamRedactor } from './redaction';
import { createThinkSplitter, mergeDetails } from './thinking';

/** 思考往往很长。攒够这么多字再发一次事件，不然一次运行的事件会多到存不下。 */
const REASONING_EVENT_CHARACTERS = 24;
export type ReasoningField = 'reasoning_content' | 'reasoning';
export interface ToolPiece { id?: string | null | undefined; name?: string | null | undefined; arguments?: string | null | undefined; extra?: JsonValue | null | undefined }

/** nullContent：只提工具请求、没有正文时，正文写 null 还是空字符串。 */
export function createReply(emit: (delta: ModelDelta) => void, redactor: Redactor, nullContent: boolean) {
  let text = '', finishReason: string | null = null, usage: ModelResponse['usage'] = null;
  // 思考的字段名：第一次收到哪个就认哪个。阶跃星辰两个字段都给，内容一样，不能加两遍。
  let reasoning = '', reasoningField: ReasoningField | null = null, reasoningReady = '';
  let outputItems: JsonValue[] | null = null, outputReasoningTokens = 0;
  const tools = new Map<number, ToolRequest>(), details: JsonObject[] = [];
  const textStream = redactor.stream(), reasoningStream = redactor.stream(), splitter = createThinkSplitter();
  const toolStreams = new Map<number, { id: StreamRedactor; name: StreamRedactor; arguments: StreamRedactor }>();
  const flushReasoning = () => { if (reasoningReady) emit({ kind: 'reasoning', text: reasoningReady }); reasoningReady = ''; };
  const write = (value: string) => { if (!value) return; flushReasoning(); text += value; const clean = textStream.push(value); if (clean) emit({ kind: 'text', text: clean }); };
  function think(value: string, field: ReasoningField) {
    reasoningField ??= field; if (!value || field !== reasoningField) return;
    reasoning += value; reasoningReady += reasoningStream.push(value);
    if (reasoningReady.length >= REASONING_EVENT_CHARACTERS) flushReasoning();
  }
  function emitTool(index: number, id: string, name: string, args: string) { if (id || name || args) emit({ kind: 'tool_call', index, ...(id ? { id } : {}), ...(name ? { name } : {}), ...(args ? { arguments: args } : {}) }); }
  function flush() {
    const rest = splitter.finish(); if (rest.reasoning) think(rest.reasoning, 'reasoning'); write(rest.text);
    reasoningReady += reasoningStream.finish(); flushReasoning();
    const value = textStream.finish(); if (value) emit({ kind: 'text', text: value });
    for (const [index, streams] of toolStreams) emitTool(index, streams.id.finish(), streams.name.finish(), streams.arguments.finish());
  }
  const requests = () => [...tools.entries()].sort(([a], [b]) => a - b).map(([, value]) => ({ ...value, id: redactor.text(value.id), function: { name: redactor.text(value.function.name), arguments: redactor.text(value.function.arguments) } })).filter(value => ToolRequestSchema.safeParse(value).success);
  return {
    think,
    /** 正文。写在开头的 <think> 会分到思考里。 */
    say(value: string) { const part = splitter.push(value); if (part.reasoning) think(part.reasoning, 'reasoning'); write(part.text); },
    detail(parts: readonly JsonValue[]) { mergeDetails(details, parts); },
    /** 工具请求的一片。没有 index 时：编号没见过就是新的一条，否则接在最后一条后面。编号和名称可能分几片到，也可能每一片都重复写一遍完整的。 */
    tool(at: number | null | undefined, piece: ToolPiece) {
      flushReasoning();
      const index = at ?? (piece.id && ![...tools.values()].some(item => item.id === piece.id) ? tools.size : Math.max(0, tools.size - 1));
      const tool = tools.get(index) ?? { id: '', type: 'function', function: { name: '', arguments: '' } };
      const id = piece.id && piece.id !== tool.id ? piece.id : '', name = piece.name && piece.name !== tool.function.name ? piece.name : '', args = piece.arguments ?? '';
      tool.id += id; tool.function.name += name; tool.function.arguments += args; if (piece.extra != null) tool.extra_content = redactor.redact(piece.extra); tools.set(index, tool);
      const streams = toolStreams.get(index) ?? { id: redactor.stream(), name: redactor.stream(), arguments: redactor.stream() }; toolStreams.set(index, streams);
      emitTool(index, streams.id.push(id), streams.name.push(name), streams.arguments.push(args));
    },
    argumentsOf: (index: number) => tools.get(index)?.function.arguments ?? '',
    hasTools: () => tools.size > 0,
    /** Responses 接口的原始输出，以后原样传回去。 */
    keep(items: JsonValue[], reasoningTokens: number) { outputItems = items; outputReasoningTokens = reasoningTokens; },
    usage(value: NonNullable<ModelResponse['usage']>) { usage = value; emit({ kind: 'usage', usage: value }); },
    finish(reason: string) {
      const clean = redactor.text(reason); if (finishReason && finishReason !== clean) throw fault('MODEL_FINISH_CONFLICT', 'protocol', '模型返回冲突的结束原因。');
      finishReason = clean; flush(); emit({ kind: 'finish', finishReason: clean });
    },
    finishReason: () => finishReason,
    flush,
    /** 收完以后检查：每条工具请求都要有编号和名称，编号不能重复，也不能是被抹掉的密钥。 */
    check() {
      if ([...tools.values()].some(value => !ToolRequestSchema.safeParse(value).success) || new Set([...tools.values()].map(value => value.id)).size !== tools.size) throw fault('MODEL_TOOL_INCOMPLETE', 'protocol', '工具调用的标识或名称未完整返回。');
      if (requests().length !== tools.size) throw fault('MODEL_TOOL_SENSITIVE', 'protocol', '工具调用标识包含敏感内容，已停止该响应。');
    },
    response(callId: string, completion: 'complete' | 'incomplete'): ModelResponse {
      const calls = requests();
      return { callId, message: { role: 'assistant', content: !text && calls.length && nullContent ? null : redactor.text(text), ...(calls.length ? { tool_calls: calls } : {}),
        ...(reasoningField && reasoning ? { [reasoningField]: redactor.text(reasoning) } : {}), ...(details.length ? { reasoning_details: redactor.redact(details) as JsonObject[] } : {}),
        ...(outputItems ? { output_items: outputItems, reasoning_tokens: outputReasoningTokens } : {}) }, completion, finishReason, usage };
    },
  };
}
export type Reply = ReturnType<typeof createReply>;
