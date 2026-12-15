import { describe, expect, it } from 'vitest';
import { diagnostic } from '../src/errors';
import { createCall } from '../src/call';
import { createEvidenceRepository } from '../src/evidence';
import { createRedactor } from '../src/redaction';
import { binding, harness, modelRequest, wire } from './fixtures';

describe('aborted calls before transmission', () => {
  it.each([
    { label: 'active pre-send rejection', abort: false, sent: false, success: false, status: 'rejected' },
    { label: 'already sent interruption', abort: true, sent: true, success: false, status: 'incomplete' },
    { label: 'already sent late completion', abort: true, sent: true, success: true, status: 'completed' }
  ] as const)('preserves $label in the authoritative source', ({ abort, sent, success, status }) => {
    const h = harness(() => wire('unused')), repository = createEvidenceRepository('test');
    try {
      const call = createCall(h.context, binding.bindingId, 'model', 'test', modelRequest, repository.writer, createRedactor(() => []));
      if (sent) call.sent();
      if (abort) h.controller.abort();
      call.finish({ response: 'retained' }, success ? 'stop' : null, success ? null : diagnostic('NETWORK_INTERRUPTED', 'network', 'observed failure'));
      const records = repository.reader.forSession(h.context.sessionId).getCallRecords(h.context.runId);
      expect(records).toHaveLength(1); expect(records[0]).toMatchObject({ callId: call.callId, status });
      expect(repository.reader.forSession(h.context.sessionId).readContent(records[0]!.resultRef!)).toEqual({ response: 'retained' });
      expect(h.records.at(-1)).toEqual(records[0]);
      expect(h.dispatch).not.toHaveBeenCalled();
    } finally { h.vault.disposeSession(h.context.sessionId); }
  });
});
