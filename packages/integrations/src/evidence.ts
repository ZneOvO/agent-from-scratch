import { createHash, randomUUID } from 'node:crypto';
import { CallRecordSchema, NonSensitiveJsonSchema, type CallRecord, type ContentRef, type EvidenceSource, type ExternalCallContext, type JsonValue } from '@agent-learning/contracts';
import type { Redactor } from './redaction';

export interface EvidenceReader { forSession(sessionId: string): EvidenceSource; getContent(sessionId: string, runId: string, contentId: string): { ref: ContentRef; value: JsonValue } | undefined; disposeSession(sessionId: string): void }
export interface EvidenceWriter { put(context: ExternalCallContext, value: JsonValue, redactor: Redactor): ContentRef; record(context: ExternalCallContext, record: CallRecord): void }

/** The writer never leaves the adapter host. Readers cannot import/upload records. */
export function createEvidenceRepository(origin: 'real' | 'test'): { reader: EvidenceReader; writer: EvidenceWriter } {
  const calls = new Map<string, { sessionId: string; record: CallRecord }>();
  const contents = new Map<string, { sessionId: string; runId: string; ref: ContentRef; value: JsonValue }>();
  // Session IDs are never reopened. Retain only these non-secret tombstones until host disposal.
  const disposedSessions = new Set<string>();
  return {
    writer: {
      put(context, value, redactor) {
        const clean = NonSensitiveJsonSchema.parse(redactor.redact(value));
        const bytes = Buffer.from(JSON.stringify(clean));
        const ref: ContentRef = { contentId: randomUUID(), digest: createHash('sha256').update(bytes).digest('hex'), mediaType: 'application/json', byteLength: bytes.length };
        // A late adapter may finish normal cleanup with this detached, redacted ref, but cannot persist it.
        // Check after redaction too: injected redactors can synchronously dispose the session.
        if (!disposedSessions.has(context.sessionId)) contents.set(ref.contentId, { sessionId: context.sessionId, runId: context.runId, ref, value: clean });
        return structuredClone(ref);
      },
      record(context, record) {
        if (disposedSessions.has(context.sessionId)) return;
        const fixed = CallRecordSchema.parse({ ...record, runId: context.runId, agentId: context.agentId, activationId: context.activationId, origin });
        const prior = calls.get(fixed.callId);
        if (prior && (prior.sessionId !== context.sessionId || prior.record.runId !== context.runId || prior.record.status !== 'sent')) throw new Error('Evidence record is already final or belongs to another run.');
        // A closed runtime wait has no call anchor if transmission never began. Keep
        // that late rejection on the existing diagnostic callback, not in scored calls.
        if (!(context.signal.aborted && !prior && fixed.status === 'rejected')) calls.set(fixed.callId, { sessionId: context.sessionId, record: fixed });
        context.recordCall(structuredClone(fixed));
      }
    },
    reader: {
      getContent(sessionId, runId, contentId) { const item = contents.get(contentId); return item?.sessionId === sessionId && item.runId === runId ? structuredClone({ ref: item.ref, value: item.value }) : undefined; },
      forSession(sessionId) { return {
        getCallRecords(runId) { return [...calls.values()].filter(item => item.sessionId === sessionId && item.record.runId === runId).map(item => structuredClone(item.record)); },
        readContent(ref) { const stored = contents.get(ref.contentId); return stored?.sessionId === sessionId && stored.ref.digest === ref.digest && stored.ref.byteLength === ref.byteLength && stored.ref.mediaType === ref.mediaType ? structuredClone(stored.value) : undefined; }
      }; },
      disposeSession(sessionId) { disposedSessions.add(sessionId); for (const [key, value] of calls) if (value.sessionId === sessionId) calls.delete(key); for (const [key, value] of contents) if (value.sessionId === sessionId) contents.delete(key); }
    }
  };
}
