import type { ConversationRevision, Message } from '@agent-learning/contracts';
import type { IndexedWorkspace } from './store';

export function newConversation(draftId: string): ConversationRevision {
  return { revisionId: crypto.randomUUID(), draftId, generation: 0, teachingRound: 1, system: '', history: [], currentInput: '', sourceRunIds: [], createdAt: new Date().toISOString() };
}
export function reviseConversation(previous: ConversationRevision, change: Partial<Pick<ConversationRevision, 'system' | 'history' | 'currentInput' | 'teachingRound'>>): ConversationRevision {
  return { ...structuredClone(previous), ...change, revisionId: crypto.randomUUID(), createdAt: new Date().toISOString() };
}
export async function appendCompletedPair(store: IndexedWorkspace, sent: ConversationRevision, runId: string, reply: Message, complete: boolean, options: { role?: 'system' | 'user' | 'assistant'; next?: Pick<ConversationRevision, 'teachingRound' | 'currentInput'> } = {}): Promise<ConversationRevision | undefined> {
  const current = await store.conversation(sent.draftId);
  if (!complete || reply.role !== 'assistant' || typeof reply.content !== 'string' || !reply.content.trim() || !current || current.generation !== sent.generation || current.teachingRound !== sent.teachingRound || current.sourceRunIds.includes(runId)) return undefined;
  const user: Message = { messageId: `${runId}-user`, role: options.role ?? 'user', content: sent.currentInput };
  const assistant: Message = { ...reply, messageId: reply.messageId ?? `${runId}-assistant` };
  const ids = new Set(current.history.map(item => item.messageId).filter(Boolean));
  // Manual teaching advancement and the actual pair share one CAS transaction.
  // A failed write cannot persist the run-id deduplication without its next round.
  const next = reviseConversation(current, { ...options.next, history: [...current.history, ...[user, assistant].filter(item => !ids.has(item.messageId))] });
  next.sourceRunIds.push(runId);
  return await store.saveConversation(next, current.revisionId) ? next : undefined;
}
export async function restoreConversation(store: IndexedWorkspace, snapshot: ConversationRevision, stopActive: () => Promise<void>): Promise<ConversationRevision | undefined> {
  await stopActive();
  const current = await store.conversation(snapshot.draftId);
  const restored = { ...structuredClone(snapshot), revisionId: crypto.randomUUID(), generation: (current?.generation ?? snapshot.generation) + 1, createdAt: new Date().toISOString() };
  return await store.saveConversation(restored, current?.revisionId ?? null) ? restored : undefined;
}
