// 假的 OpenAI Responses 接口，套在 Chat Completions 的假线路外面：请求翻译过去，回答翻译回来。
// 它照官方文档和真实接口的脾气办事：每次先给一段加密的思考；传回来的思考和工具请求不成对、顺序不对、
// 加密内容不是它给的，或者带了别家的字段，都回 400。
import type { JsonObject } from '@agent-learning/contracts';
import type { Dispatcher, WireResponse } from '../../packages/integrations/testing';

export const OPENAI_SUMMARY = '先看看任务要什么，再决定要不要读资料。';
export interface ResponsesBody { model: string; input: JsonObject[]; tools?: JsonObject[]; reasoning?: { effort?: string; summary?: string }; max_output_tokens: number; store: boolean; stream: boolean; text?: unknown }
/** verified：账号有没有验证过组织。没验证过，要思考摘要就拒绝。 */
export function openaiDispatcher(inner: Dispatcher, options: { verified?: boolean } = {}) {
  const bodies: ResponsesBody[] = [], refused: string[] = [], issued = new Map<string, string>(), encoder = new TextEncoder(); let sequence = 0;
  const reject = (message: string, param: string | null = null): WireResponse => { refused.push(message); return { status: 400, headers: { 'content-type': 'application/json' }, body: { async *[Symbol.asyncIterator]() { yield encoder.encode(JSON.stringify({ error: { message, type: 'invalid_request_error', param, code: param ? 'unsupported_value' : null } })); } }, close: async () => {} }; };
  const allowed = ['model', 'input', 'stream', 'store', 'max_output_tokens', 'tools', 'text', 'temperature', 'top_p', 'reasoning'];
  const dispatch: Dispatcher = async request => {
    if (request.method !== 'POST') return inner(request);
    const body = JSON.parse(request.body!) as ResponsesBody; bodies.push(body);
    if (request.url.href !== 'https://api.openai.com/v1/responses') { request.onSent(); return reject(`地址不对：${request.url.href}`); }
    request.onSent();
    const unknown = Object.keys(body).filter(key => !allowed.includes(key)); if (unknown.length) return reject(`不认识的参数：${unknown.join('、')}`);
    if (body.reasoning?.summary && options.verified === false) return reject('组织没有验证过', 'reasoning.summary');
    if (body.tools?.some(tool => tool.type !== 'function' || typeof tool.name !== 'string' || 'function' in tool)) return reject('工具要写成扁平的');
    // 思考必须原样跟着当时的下一条，工具请求带着编号就必须有它前面的思考。
    const calls = new Set<string>(), messages: JsonObject[] = [];
    for (const [at, item] of body.input.entries()) {
      const before = body.input[at - 1], next = body.input[at + 1];
      if (Object.keys(item).some(key => ['reasoning_content', 'tool_calls', 'output_items', 'reasoning_details', 'reasoning_tokens'].includes(key))) return reject('带了别的接口的字段');
      if (item.type === 'reasoning') { if (!next || issued.get(String(item.id)) !== `${String(item.encrypted_content)}|${String(next.id)}`) return reject(`思考 ${String(item.id)} 后面不是当时的那一条`); }
      else if (item.type === 'function_call') {
        if (item.id !== undefined && before?.type !== 'reasoning' && before?.type !== 'function_call') return reject(`工具请求 ${String(item.id)} 前面少了思考`);
        calls.add(String(item.call_id)); const call = { id: item.call_id!, type: 'function', function: { name: item.name!, arguments: item.arguments! } }, last = messages.at(-1);
        if (last?.role === 'assistant' && Array.isArray(last.tool_calls)) last.tool_calls.push(call); else messages.push({ role: 'assistant', content: null, tool_calls: [call] });
      } else if (item.type === 'function_call_output') { if (!calls.has(String(item.call_id))) return reject('工具结果对不上工具请求'); messages.push({ role: 'tool', tool_call_id: item.call_id!, content: item.output! }); }
      else messages.push({ role: item.role!, content: typeof item.content === 'string' ? item.content : (item.content as JsonObject[]).map(part => String(part.text)).join('') });
    }
    const chat = { model: body.model, messages, max_tokens: body.max_output_tokens, ...(body.tools ? { tools: body.tools.map(({ name, description, parameters }) => ({ type: 'function', function: { name, description, parameters } })) } : {}) };
    const answer = await inner({ ...request, body: JSON.stringify(chat), onSent: () => {} }); if (answer.status !== 200) return answer;
    let text = '', finish = 'stop', usage: JsonObject | null = null, raw = ''; const tools: { id: string; name: string; arguments: string }[] = [], decoder = new TextDecoder();
    for await (const chunk of answer.body) raw += decoder.decode(chunk, { stream: true });
    for (const line of raw.split('\n').filter(line => line.startsWith('data: {'))) {
      const { choices, usage: spent } = JSON.parse(line.slice(6)); if (spent) usage = spent;
      for (const choice of choices) { text += choice.delta.content ?? ''; if (choice.finish_reason) finish = choice.finish_reason; for (const call of choice.delta.tool_calls ?? []) tools.push({ id: call.id, name: call.function.name, arguments: call.function.arguments }); }
    }
    const turn = ++sequence, events: JsonObject[] = [{ type: 'response.created', response: {} }], thinks = body.reasoning?.effort !== 'none';
    const results: JsonObject[] = tools.length ? tools.map((tool, at) => ({ type: 'function_call', id: `fc_${turn}_${at}`, call_id: tool.id, name: tool.name, arguments: tool.arguments, status: 'completed' })) : [{ type: 'message', id: `msg_${turn}`, role: 'assistant', status: 'completed', phase: 'final_answer', content: [{ type: 'output_text', text, annotations: [] }] }];
    let output = 0;
    if (thinks) {
      const encrypted = `gAAAA-${turn}-${'x'.repeat(60)}`, summary = body.reasoning?.summary ? [{ type: 'summary_text', text: OPENAI_SUMMARY }] : []; issued.set(`rs_${turn}`, `${encrypted}|${String(results[0]!.id)}`);
      events.push({ type: 'response.output_item.added', output_index: 0, item: { type: 'reasoning', id: `rs_${turn}`, summary: [] } });
      if (summary.length) { events.push({ type: 'response.reasoning_summary_part.added', output_index: 0, summary_index: 0, item_id: `rs_${turn}`, part: { type: 'summary_text', text: '' } }); for (const delta of OPENAI_SUMMARY) events.push({ type: 'response.reasoning_summary_text.delta', output_index: 0, summary_index: 0, delta }); }
      events.push({ type: 'response.output_item.done', output_index: 0, item: { type: 'reasoning', id: `rs_${turn}`, summary, encrypted_content: encrypted } }); output = 1;
    }
    for (const item of results) {
      const call = item.type === 'function_call';
      events.push({ type: 'response.output_item.added', output_index: output, item: call ? { ...item, arguments: '', status: 'in_progress' } : { ...item, content: [], status: 'in_progress' } });
      for (const delta of (call ? String(item.arguments) : text).match(/[\s\S]{1,7}/g) ?? []) events.push({ type: call ? 'response.function_call_arguments.delta' : 'response.output_text.delta', output_index: output, delta });
      events.push({ type: 'response.output_item.done', output_index: output++, item });
    }
    events.push({ type: finish === 'length' ? 'response.incomplete' : 'response.completed', response: { ...(finish === 'length' ? { incomplete_details: { reason: 'max_output_tokens' } } : {}), usage: { input_tokens: Number(usage?.prompt_tokens ?? 100), output_tokens: Number(usage?.completion_tokens ?? 20) + (thinks ? 40 : 0), total_tokens: 160, output_tokens_details: { reasoning_tokens: thinks ? 40 : 0 } } } });
    return { status: 200, headers: { 'content-type': 'text/event-stream' }, body: { async *[Symbol.asyncIterator]() { for (const event of events) yield encoder.encode(`event: ${String(event.type)}\ndata: ${JSON.stringify(event)}\n\n`); } }, close: async () => {} };
  };
  return { bodies, refused, dispatch };
}
