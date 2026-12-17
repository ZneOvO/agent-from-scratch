import type { Message } from './model';

export type ContextMeasurement = 'content' | 'wireMessages';
export type WireMessage = Message extends infer Item ? Item extends Message ? Omit<Item, 'messageId' | 'output_items' | 'reasoning_tokens'> : never : never;

/** 去掉内部编号和只给 Responses 接口用的原始输出，其余和 Chat Completions 接口一样。个别服务对思考内容有特别要求，在 integrations 的 chatMessages 里处理。 */
export function toWireMessages(messages: readonly Message[]): WireMessage[] {
  return messages.map(message => { const { messageId: _messageId, ...wire } = message; if (wire.role !== 'assistant') return wire; const { output_items: _items, reasoning_tokens: _tokens, ...plain } = wire; return plain; });
}
export function serializeWireMessages(messages: readonly Message[]): string { return JSON.stringify(toWireMessages(messages)); }
export function measureContextCodePoints(messages: readonly Message[], strategy: ContextMeasurement = 'content'): number {
  return strategy === 'wireMessages' ? [...serializeWireMessages(messages)].length : messages.reduce((sum, message) => sum + [...(message.content ?? '')].length, 0);
}
