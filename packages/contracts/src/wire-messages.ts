import type { Message } from './model';

export type ContextMeasurement = 'content' | 'wireMessages';
export type WireMessage = Message extends infer Item ? Item extends Message ? Omit<Item, 'messageId' | 'output_items' | 'reasoning_tokens'> : never : never;

/** 去掉内部编号和只给 Responses 接口用的原始输出，其余和 Chat Completions 接口一样。个别服务对思考内容有特别要求，在 integrations 的 chatMessages 里处理。 */
export function toWireMessages(messages: readonly Message[]): WireMessage[] {
  return messages.map(message => { const { messageId: _messageId, ...wire } = message; if (wire.role !== 'assistant') return wire; const { output_items: _items, reasoning_tokens: _tokens, ...plain } = wire; return plain; });
}
/** 去掉思考：各家的思考原文，和附在工具请求上的加密思考。 */
const withoutReasoning = (message: WireMessage): WireMessage => {
  if (message.role !== 'assistant') return message;
  const { reasoning_content: _content, reasoning: _reasoning, reasoning_details: _details, ...plain } = message;
  return plain.tool_calls ? { ...plain, tool_calls: plain.tool_calls.map(({ extra_content: _extra, ...call }) => call) } : plain;
};
/**
 * 写摘要时发给模型的旧内容：没用过工具的回答不带当时的思考，摘要用不上，还可能比对话本身长很多。
 * 用过工具的那几条原样留着：不少服务规定思考要和工具请求一起传回，少了会报错。
 */
export const withoutOldReasoning = (messages: readonly Message[]): Message[] => messages.map(message => {
  if (message.role !== 'assistant' || message.tool_calls?.length) return message;
  const { reasoning_content: _content, reasoning: _reasoning, reasoning_details: _details, output_items: _items, reasoning_tokens: _tokens, ...plain } = message;
  return plain;
});
export function serializeWireMessages(messages: readonly Message[]): string { return JSON.stringify(toWireMessages(messages)); }
/** 发给模型的内容有多少字。思考不算：它多长由型号和强度决定，学习者管不了，和教学窗口的算法一样。 */
export function measureContextCodePoints(messages: readonly Message[], strategy: ContextMeasurement = 'content'): number {
  return strategy === 'wireMessages' ? [...JSON.stringify(toWireMessages(messages).map(withoutReasoning))].length : messages.reduce((sum, message) => sum + [...(message.content ?? '')].length, 0);
}
