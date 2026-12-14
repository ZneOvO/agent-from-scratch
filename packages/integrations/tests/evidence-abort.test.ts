import { describe, expect, it } from 'vitest';
import { diagnostic } from '../src/errors';
import { createCall } from '../src/call';
import { createEvidenceRepository } from '../src/evidence';
import { createRedactor } from '../src/redaction';
import { binding, harness, modelRequest, toolBinding, toolInvocation, wire } from './fixtures';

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

  it.each(['model', 'tool'] as const)('keeps a late unsent %s rejection out of the authoritative call set', async kind => {
    let entered!: () => void, release!: (value: { address: string; family: 4 }[]) => void;
    const started = new Promise<void>(resolve => { entered = resolve; });
    const dns = new Promise<{ address: string; family: 4 }[]>(resolve => { release = resolve; });
    const h = harness(() => wire('must never dispatch'), { dns: () => { entered(); return dns; } });
    const source = h.host.evidence.forSession(h.context.sessionId);
    const pending = kind === 'model' ? h.model.callModel(binding, modelRequest, h.context) : h.tools.invokeTool(toolBinding, toolInvocation(), h.context);
    const checked = kind === 'model'
      ? expect(pending).rejects.toMatchObject({ diagnostic: { code: 'CALL_TIMEOUT', source: 'network' } })
      : expect(pending).resolves.toMatchObject({ status: 'error', error: { code: 'CALL_TIMEOUT', source: 'network' } });
    try {
      await started;
      h.controller.abort({ diagnostic: diagnostic('CALL_TIMEOUT', 'network', 'trusted runtime deadline') });
      await checked;
      expect(h.dispatch).not.toHaveBeenCalled();
      expect(source.getCallRecords(h.context.runId)).toEqual([]);
      // Runtime uses this existing callback to record a late diagnostic/trace without accepting a call.
      expect(h.records.at(-1)).toMatchObject({ status: 'rejected', error: { code: 'CALL_TIMEOUT' } });
      release([{ address: '93.184.216.34', family: 4 }]);
      await dns; await Promise.resolve();
      expect(h.dispatch).not.toHaveBeenCalled();
      expect(source.getCallRecords(h.context.runId)).toEqual([]);
    } finally { release([{ address: '93.184.216.34', family: 4 }]); h.vault.disposeSession(h.context.sessionId); }
  });
});
