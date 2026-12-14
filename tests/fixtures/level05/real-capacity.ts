import { createHash } from 'node:crypto';
import { ModelBindingSchema, ModelRequestSchema, ModelResponseSchema } from '@agent-learning/contracts';
import type { CompletionSnapshot } from '@agent-learning/contracts';
import { serializeChatRequestBody } from '../../../packages/integrations/src/model';

export function measureActualSubmission(completion: CompletionSnapshot) {
  const submission = completion.evaluationSnapshot.sessionSubmission; if (!submission) throw Error('Missing formal session submission.');
  const calls = new Map<string, unknown>();
  const works = [submission.arithmetic, submission.conditionals].map(work => {
    const finalMessages = work.finalRequest.messages;
    if (!finalMessages.some(message => message.role === 'assistant' && message.content === work.exerciseOutput)) throw Error('Exact predecessor exercise absent from actual final request.');
    const sources = work.history.messages.filter(message => message.role === 'tool' && finalMessages.some(actual => actual.role === 'tool' && actual.tool_call_id === message.tool_call_id && actual.content === message.content));
    if (!sources.length) throw Error('No complete saved tool message in actual final request.');
    for (const item of work.evidence) {
      if (item.envelope.payload.kind !== 'call') continue;
      const record = item.content.record as { kind?: string; callId: string; runId: string; origin?: string }; if (record.kind !== 'model') continue;
      const original = item.content.request as { binding: unknown; request: unknown }; const request = ModelRequestSchema.parse(original.request), response = ModelResponseSchema.safeParse(item.content.response);
      const binding = ModelBindingSchema.safeParse(original.binding);
      if (!binding?.success) throw Error('Original model binding absent from signed call content.');
      const wire = serializeChatRequestBody(binding.data, request);
      calls.set(`${record.runId}/${record.callId}`, { runId: record.runId, callId: record.callId, origin: record.origin, messagesCodePoints: [...JSON.stringify(request.messages)].length, providerBodyBytes: Buffer.byteLength(wire), providerBodyCodePoints: [...wire].length, providerBodySha256: createHash('sha256').update(wire).digest('hex'), inputTokens: response.success ? response.data.usage?.inputTokens ?? 'unknown' : 'unknown', outputTokens: response.success ? response.data.usage?.outputTokens ?? 'unknown' : 'unknown', finishReason: response.success ? response.data.finishReason : 'unknown', completion: response.success ? response.data.completion : 'unknown', outputLimit: request.maxOutputTokens });
    }
    JSON.parse(work.finalOutput); JSON.parse(work.exerciseOutput);
    return { topic: work.topic, sessionId: work.agentSessionId, finalRunId: work.finalRunId, exerciseRunId: work.exerciseRunId, exactExerciseInFinalRequest: true, exactSavedToolMessagesInFinalRequest: sources.length, finalOutputBytes: Buffer.byteLength(work.finalOutput), exerciseOutputBytes: Buffer.byteLength(work.exerciseOutput), historyBytes: Buffer.byteLength(JSON.stringify(work.history)), evidenceBytes: Buffer.byteLength(JSON.stringify(work.evidence)), completeJson: true };
  });
  return { measurement: 'Original signed per-call request reconstructed by the identical production HTTP serializer; per-call response usage, never Run totals.', calls: [...calls.values()], works, completionBytes: Buffer.byteLength(JSON.stringify(completion)) };
}
