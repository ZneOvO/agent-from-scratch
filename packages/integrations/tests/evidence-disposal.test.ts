import { describe, expect, it, vi } from 'vitest';
import { INITIAL_LEVEL_LIMITS, type CallRecord, type ExternalCallContext } from '@agent-learning/contracts';
import { createEvidenceRepository } from '../src/evidence';
import { createRedactor } from '../src/redaction';
import { binding, FAKE_SECRET, harness, modelRequest, sse, textChunk, wire } from './fixtures';

function context(sessionId: string): ExternalCallContext {
  return { sessionId, runId: 'run-1', agentId: 'agent-1', activationId: 'activation-1', signal: new AbortController().signal,
    limits: INITIAL_LEVEL_LIMITS['call-tools'], emitDelta: vi.fn(), recordCall: vi.fn() };
}

describe('disposed session evidence', () => {
  it('permanently rejects late content and records, suppresses callbacks, and leaves another session usable', () => {
    const repository = createEvidenceRepository('test');
    const closed = context('closed-session'), other = context('other-session');
    const redactor = createRedactor(() => [FAKE_SECRET]);
    const requestRef = repository.writer.put(closed, { prompt: 'before disposal' }, redactor);
    const record: CallRecord = { callId: 'call-1', runId: closed.runId, agentId: closed.agentId, activationId: closed.activationId, bindingId: 'model', kind: 'model', origin: 'test', requestedAt: new Date().toISOString(), completedAt: null, requestRef, resultRef: null, status: 'sent', finishReason: null, error: null };
    repository.writer.record(closed, record);
    const source = repository.reader.forSession(closed.sessionId);
    expect(source.getCallRecords(closed.runId)).toHaveLength(1);
    expect(source.readContent(requestRef)).toEqual({ prompt: 'before disposal' });

    repository.reader.disposeSession(closed.sessionId);
    repository.reader.disposeSession(closed.sessionId);
    const lateRef = repository.writer.put(closed, { text: 'late ' + FAKE_SECRET }, redactor);
    repository.writer.record(closed, { ...record, resultRef: lateRef, status: 'completed', finishReason: 'stop', completedAt: new Date().toISOString() });
    // Even a fresh reader/call using the same disposed session ID cannot reopen it.
    const newRef = repository.writer.put(closed, { prompt: 'new call on old session ID' }, redactor);
    repository.writer.record(closed, { ...record, callId: 'call-2', requestRef: newRef });

    expect.soft(source.getCallRecords(closed.runId)).toEqual([]);
    expect.soft(repository.reader.forSession(closed.sessionId).getCallRecords(closed.runId)).toEqual([]);
    for (const ref of [requestRef, lateRef, newRef]) {
      expect.soft(source.readContent(ref)).toBeUndefined();
      expect.soft(repository.reader.getContent(closed.sessionId, closed.runId, ref.contentId)).toBeUndefined();
    }
    expect.soft(closed.recordCall).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(lateRef)).not.toContain(FAKE_SECRET);

    const otherRef = repository.writer.put(other, { text: 'still active' }, redactor);
    repository.writer.record(other, { ...record, callId: 'other-call', requestRef: otherRef });
    expect(repository.reader.forSession(other.sessionId).getCallRecords(other.runId)).toHaveLength(1);
    expect(repository.reader.getContent(other.sessionId, other.runId, otherRef.contentId)?.value).toEqual({ text: 'still active' });
    expect(other.recordCall).toHaveBeenCalledTimes(1);
  });

  it('does not resurrect evidence when a held model transport completes after session cancellation and disposal', async () => {
    let release!: () => void, entered!: () => void;
    const held = new Promise<void>(resolve => { release = resolve; });
    const started = new Promise<void>(resolve => { entered = resolve; });
    const h = harness(async () => { entered(); await held; return wire(sse(textChunk('late ' + FAKE_SECRET, 'stop'), '[DONE]')); });
    const result = h.model.callModel(binding, modelRequest, h.context);
    const checked = expect(result).rejects.toMatchObject({ diagnostic: { source: 'cancellation' } });
    await started;
    const existing = h.host.evidence.forSession(h.context.sessionId).getCallRecords(h.context.runId);
    expect(existing).toHaveLength(1); expect(existing[0]?.status).toBe('sent');
    h.controller.abort(); h.vault.disposeSession(h.context.sessionId); h.host.evidence.disposeSession(h.context.sessionId);
    release(); await checked;
    expect(h.host.evidence.forSession(h.context.sessionId).getCallRecords(h.context.runId)).toEqual([]);
    expect(h.host.evidence.getContent(h.context.sessionId, h.context.runId, existing[0]!.requestRef.contentId)).toBeUndefined();
    expect(h.records).toHaveLength(1);
    expect(JSON.stringify(h.deltas)).not.toContain(FAKE_SECRET);
    expect(h.dispatch).toHaveBeenCalledTimes(1);
  });
});
