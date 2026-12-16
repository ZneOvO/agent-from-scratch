// 一次模型调用的上下文：由哪些部分组成，各占多少 token。只算给人看，不影响运行、判分和方案身份。
// 服务商只返回总数，不说每一部分各占多少。所以总数用真实的，各部分按字数分摊。
import { estimateTextTokens, SUMMARY_PREFIX } from '@agent-learning/contracts';
import type { Message, ModelRequest, ModelResponse } from '@agent-learning/contracts';

export type ContextPartId = 'system' | 'tools' | 'summary' | 'user' | 'assistant' | 'toolResult';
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
  /** 只列出有内容的部分，顺序固定。 */
  readonly parts: readonly ContextPart[];
  /** 这次运行开始之前就有的对话，占多少。没有就是 0。 */
  readonly earlierTokens: number;
}
export interface RunUsage { readonly inputTokens: number; readonly outputTokens: number; readonly estimated: boolean; readonly calls: number }

const labels: Record<ContextPartId, string> = { system: '系统提示', tools: '工具定义', summary: '摘要', user: '用户消息', assistant: '模型回答', toolResult: '工具结果' };
const order = Object.keys(labels) as ContextPartId[];
const byRole: Record<Message['role'], ContextPartId> = { system: 'system', user: 'user', assistant: 'assistant', tool: 'toolResult' };
/** 摘要也是一条用户消息，靠固定的开头认出来。 */
const partOf = (message: Message): ContextPartId => message.role === 'user' && message.content.startsWith(SUMMARY_PREFIX) ? 'summary' : byRole[message.role];
const characters = (text: string) => [...text].length;
/** 一条消息里模型真正读到的字：正文，加上它提出的工具请求。 */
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
 */
export function contextUsage(request: Pick<ModelRequest, 'messages' | 'tools'>, usage: ModelResponse['usage'], firstRequest: Pick<ModelRequest, 'messages'> = request): ContextUsage {
  const toolText = request.tools.length ? JSON.stringify(request.tools) : '';
  const groups = order.map(id => ({ id, messages: request.messages.filter(message => partOf(message) === id) }));
  const texts = groups.map(group => group.id === 'tools' ? toolText : group.messages.map(messageText).join(''));
  const weights = texts.map(characters), sum = weights.reduce((a, b) => a + b, 0);
  const real = usage?.inputTokens ?? null, inputTokens = real ?? texts.reduce((total, text) => total + estimateTextTokens(text), 0);
  const tokens = divide(inputTokens, weights);
  const earlier = earlierMessages(firstRequest).reduce((total, message) => total + characters(messageText(message)), 0);
  return {
    inputTokens, estimated: real === null, outputTokens: usage?.outputTokens ?? null,
    parts: groups.flatMap((group, index) => weights[index] ? [{ id: group.id, label: labels[group.id], tokens: tokens[index]!, share: weights[index]! / sum, messages: group.messages }] : []),
    earlierTokens: sum ? Math.round(inputTokens * Math.min(1, earlier / sum)) : 0,
  };
}
/** 一次运行里所有调用加起来。有一次没返回真实数，就算估的。 */
export function runUsage(calls: readonly { request: Pick<ModelRequest, 'messages' | 'tools'>; response: Pick<ModelResponse, 'usage' | 'message'> }[]): RunUsage | null {
  if (!calls.length) return null;
  let inputTokens = 0, outputTokens = 0, estimated = false;
  for (const { request, response } of calls) {
    const { usage } = response;
    if (usage?.inputTokens == null || usage.outputTokens == null) estimated = true;
    inputTokens += contextUsage(request, usage).inputTokens;
    outputTokens += usage?.outputTokens ?? estimateTextTokens(messageText(response.message));
  }
  return { inputTokens, outputTokens, estimated, calls: calls.length };
}
export const formatTokens = (value: number): string => value.toLocaleString('zh-CN');
export function formatShare(share: number): string {
  const percent = share * 100;
  return percent > 0 && percent < 0.1 ? '<0.1%' : `${percent.toFixed(1)}%`;
}
