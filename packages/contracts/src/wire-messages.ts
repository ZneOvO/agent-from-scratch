import type { Message } from './model';

export type ContextMeasurement = 'content' | 'wireMessages';
export type WireMessage = Omit<Message, 'messageId'>;

/** The sole Chat Completions message projection: internal identity is never sent. */
export function toWireMessages(messages: readonly Message[]): WireMessage[] {
  return messages.map(message => { const { messageId: _messageId, ...wire } = message; return wire; });
}
export function serializeWireMessages(messages: readonly Message[]): string { return JSON.stringify(toWireMessages(messages)); }
export function measureContextCodePoints(messages: readonly Message[], strategy: ContextMeasurement = 'content'): number {
  return strategy === 'wireMessages' ? [...serializeWireMessages(messages)].length : messages.reduce((sum, message) => sum + [...(message.content ?? '')].length, 0);
}
