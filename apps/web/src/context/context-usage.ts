// 一次模型调用的上下文：由哪些部分组成，各占多少 token。只算给人看，不影响运行、判分和方案身份。
// 服务商只返回总数，不说每一部分各占多少。所以总数用真实的，各部分按字数分摊。
import { estimateTextTokens, reasoningText, SKILL_LIST_INTRO, SUMMARY_PREFIX, usageWithoutReasoning } from '@agent-learning/contracts';
import type { Message, ModelRequest, ModelResponse } from '@agent-learning/contracts';

/** skillList：系统提示里的 Skill 清单；skillBody：read_skill 读回来的正文。只有用 Skill 的关卡才会有这两块。 */
export type ContextPartId = 'system' | 'skillList' | 'tools' | 'summary' | 'user' | 'reasoning' | 'assistant' | 'toolResult' | 'skillBody';
export interface ContextPart {
  readonly id: ContextPartId;
  readonly label: string;
  /** 按字数分到的 token，各部分加起来正好是总数。 */
  readonly tokens: number;
  /** 占这次输入的比例，0–1。 */
  readonly share: number;
  readonly messages: readonly Message[];
}
export interface ContextUsage {
  readonly inputTokens: number;
  /** 服务商没有返回输入 token，总数也是按字数估的。 */
  readonly estimated: boolean;
  readonly outputTokens: number | null;
  /** 输出里有多少是思考。没有思考，或者服务商没说，就是 0。 */
  readonly reasoningTokens: number;
  /** 只列出有内容的部分，顺序固定。 */
  readonly parts: readonly ContextPart[];
  /** 这次运行开始之前就有的对话，占多少。没有就是 0。 */
  readonly earlierTokens: number;
}
export interface RunUsage { readonly inputTokens: number; readonly outputTokens: number; readonly reasoningTokens: number; readonly estimated: boolean; readonly calls: number }

const labels: Record<ContextPartId, string> = { system: '系统提示', skillList: 'Skill 清单', tools: '工具定义', summary: '摘要', user: '用户消息', reasoning: '模型的思考', assistant: '模型回答', toolResult: '工具结果', skillBody: 'Skill 正文' };
const order = Object.keys(labels) as ContextPartId[];
const byRole: Record<Message['role'], ContextPartId> = { system: 'system', user: 'user', assistant: 'assistant', tool: 'toolResult' };
/** read_skill 的结果回传给模型时只有名称和正文两项（见 contracts 的 projectToolResult）。是的话返回名称。 */
export function skillBodyName(message: Message): string | null {
  if (message.role !== 'tool') return null;
  try {
    const value: unknown = JSON.parse(message.content);
    if (value === null || typeof value !== 'object' || Array.isArray(value)) return null;
    const keys = Object.keys(value), skill: unknown = Reflect.get(value, 'skill');
    return keys.length === 2 && typeof skill === 'string' && skill !== '' && typeof Reflect.get(value, 'body') === 'string' ? skill : null;
  } catch { return null; }
}
/** 摘要也是一条用户消息，靠固定的开头认出来。 */
const partOf = (message: Message): ContextPartId => message.role === 'user' && message.content.startsWith(SUMMARY_PREFIX) ? 'summary' : skillBodyName(message) !== null ? 'skillBody' : byRole[message.role];
/** “Skill 清单”组件把清单接在系统提示的最后：固定的一句开头，后面每份 Skill 一行。认出来就返回前后两段。 */
export function splitSkillList(content: string): { before: string; list: string } | null {
  const at = content.lastIndexOf(SKILL_LIST_INTRO);
  if (at < 0 || (at > 0 && !content.slice(0, at).endsWith('\n\n'))) return null;
  const lines = content.slice(at + SKILL_LIST_INTRO.length).split('\n');
  if (lines[0] !== '' || lines.length < 2 || lines.slice(1).some(line => !line.startsWith('- '))) return null;
  return { before: content.slice(0, Math.max(0, at - 2)), list: content.slice(at) };
}
/** 每条消息归到哪一块。带清单的系统提示拆成两条：前面是系统提示，后面是 Skill 清单。 */
function sorted(messages: readonly Message[]): { id: ContextPartId; message: Message }[] {
  return messages.flatMap(message => {
    const split = message.role === 'system' ? splitSkillList(message.content) : null;
    // 带着思考的模型消息也算两块：思考一块，回答一块。
    if (!split) return [...thoughts(message) ? [{ id: 'reasoning' as const, message }] : [], { id: partOf(message), message }];
    return [...split.before ? [{ id: 'system' as const, message: { ...message, content: split.before } }] : [], { id: 'skillList' as const, message: { ...message, content: split.list } }];
  });
}
/** “Skill 正文：a、b”。同一份读了不止一次标“重复读取”；sent 给了而里面没有这条结果，标“尚未发送”。 */
function skillBodyLabel(messages: readonly Message[], sent: Pick<ModelRequest, 'messages'> | null | undefined): string {
  const names = messages.map(message => skillBodyName(message)!), delivered = sent ? new Set(sent.messages.flatMap(message => message.role === 'tool' ? [message.tool_call_id] : [])) : null;
  const marks = [...new Set(names)].map(name => {
    const mine = messages.filter((_message, index) => names[index] === name);
    const waiting = delivered !== null && mine.every(message => message.role === 'tool' && !delivered.has(message.tool_call_id));
    return `${name}${mine.length > 1 ? '（重复读取）' : ''}${waiting ? '（尚未发送）' : ''}`;
  });
  return `${labels.skillBody}：${marks.join('、')}`;
}
const characters = (text: string) => [...text].length;
/** 这条消息带着的思考。只有模型的消息才有。 */
const thoughts = (message: Message) => message.role === 'assistant' ? reasoningText(message) : '';
/** 一条消息里模型真正读到的字：正文，加上它提出的工具请求。思考单独算一部分。 */
export function messageText(message: Message): string {
  const calls = message.role === 'assistant' ? message.tool_calls ?? [] : [];
  return [message.content ?? '', ...calls.map(call => `${call.function.name}${call.function.arguments}`)].join('');
}
/** 把总数按权重分成整数，加起来不多不少。 */
function divide(total: number, weights: readonly number[]): number[] {
  const sum = weights.reduce((a, b) => a + b, 0);
  if (!sum) return weights.map(() => 0);
  const exact = weights.map(weight => total * weight / sum), result = exact.map(Math.floor);
  const byRemainder = exact.map((value, index) => ({ index, rest: value - result[index]! })).sort((a, b) => b.rest - a.rest);
  for (let left = total - result.reduce((a, b) => a + b, 0), i = 0; left > 0; left--, i++) result[byRemainder[i]!.index]!++;
  return result;
}
/** 这次运行的第一次调用里，最后一条用户消息就是这次的任务。它前面的（系统提示除外）都是之前的对话。 */
export function earlierMessages(firstRequest: Pick<ModelRequest, 'messages'>): readonly Message[] {
  const current = firstRequest.messages.findLastIndex(message => message.role === 'user');
  return firstRequest.messages.slice(0, Math.max(0, current)).filter(message => message.role !== 'system');
}
/**
 * @param firstRequest 同一次运行的第一次调用，用来认出哪些是之前的对话。不给就当这次就是第一次。
 * @param sent request 不是一次真的发出去的请求（例如“现在”）时，给最近一次真的发出去的请求：不在里面的 Skill 正文会标“尚未发送”。
 */
export function contextUsage(request: Pick<ModelRequest, 'messages' | 'tools'>, usage: ModelResponse['usage'], firstRequest: Pick<ModelRequest, 'messages'> = request, sent?: Pick<ModelRequest, 'messages'> | null): ContextUsage {
  const toolText = request.tools.length ? JSON.stringify(request.tools) : '';
  const pieces = sorted(request.messages), groups = order.map(id => ({ id, messages: pieces.filter(piece => piece.id === id).map(piece => piece.message) }));
  const texts = groups.map(group => group.id === 'tools' ? toolText : group.messages.map(group.id === 'reasoning' ? thoughts : messageText).join(''));
  const weights = texts.map(characters), sum = weights.reduce((a, b) => a + b, 0);
  const real = usage?.inputTokens ?? null, inputTokens = real ?? texts.reduce((total, text) => total + estimateTextTokens(text), 0);
  const tokens = divide(inputTokens, weights);
  const earlier = earlierMessages(firstRequest).reduce((total, message) => total + characters(messageText(message) + thoughts(message)), 0);
  return {
    inputTokens, estimated: real === null, outputTokens: usage?.outputTokens ?? null, reasoningTokens: usage?.reasoningTokens ?? 0,
    parts: groups.flatMap((group, index) => weights[index] ? [{ id: group.id, label: group.id === 'skillBody' ? skillBodyLabel(group.messages, sent) : labels[group.id], tokens: tokens[index]!, share: weights[index]! / sum, messages: group.messages }] : []),
    earlierTokens: sum ? Math.round(inputTokens * Math.min(1, earlier / sum)) : 0,
  };
}
/** 一次运行里所有调用加起来。有一次没返回真实数，就算估的。 */
export function runUsage(calls: readonly { request: Pick<ModelRequest, 'messages' | 'tools'>; response: Pick<ModelResponse, 'usage' | 'message'> }[]): RunUsage | null {
  if (!calls.length) return null;
  let inputTokens = 0, outputTokens = 0, reasoningTokens = 0, estimated = false;
  for (const { request, response } of calls) {
    const { usage } = response;
    if (usage?.inputTokens == null || usage.outputTokens == null) estimated = true;
    inputTokens += contextUsage(request, usage).inputTokens;
    outputTokens += usage?.outputTokens ?? estimateTextTokens(messageText(response.message) + thoughts(response.message));
    reasoningTokens += usage?.reasoningTokens ?? 0;
  }
  return { inputTokens, outputTokens, reasoningTokens, estimated, calls: calls.length };
}
/** 有教学窗口的关卡，思考不算进窗口（规则见 usageWithoutReasoning）。显示的数也照这样去掉思考，和运行时判断的一致。 */
export function withoutReasoning<T extends { request: Pick<ModelRequest, 'messages' | 'tools'>; usage: ModelResponse['usage']; firstRequest: Pick<ModelRequest, 'messages'> }>(content: T): T {
  const plain = (messages: readonly Message[]): Message[] => messages.map(message => { if (message.role !== 'assistant') return message; const { reasoning_content: _content, reasoning: _reasoning, reasoning_details: _details, ...rest } = message; return rest; });
  return { ...content, request: { ...content.request, messages: plain(content.request.messages) }, firstRequest: { messages: plain(content.firstRequest.messages) }, usage: content.usage && { ...content.usage, ...usageWithoutReasoning({ options: {} }, content.request.messages, content.usage), reasoningTokens: 0 } };
}
export const formatTokens = (value: number): string => value.toLocaleString('zh-CN');
export function formatShare(share: number): string {
  const percent = share * 100;
  return percent > 0 && percent < 0.1 ? '<0.1%' : `${percent.toFixed(1)}%`;
}
