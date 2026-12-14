import { describe, expect, it } from 'vitest';
import { writeFile } from 'node:fs/promises';
import { NonSensitiveJsonSchema, type CallRecord, type EvidenceBundle, type EvidenceSource, type ModelAdapter, type RunReport, type ToolAdapter } from '@agent-learning/contracts';
import { collectCallEvidence, verifyEvidence } from '../src';
import { ARTICLE_HTML, binding, harness, modelRequest, sse, textChunk, toolBinding, toolInvocation, wire } from '../../integrations/tests/fixtures';
import { createRuntimeService } from '../../runtime/src';
import { deferred, dependencies, node, prepared, result } from '../../runtime/tests/fixtures';
import { settle } from '../../evaluation/tests/fixtures';

const payload = (evidence: EvidenceBundle) => ({ calls: evidence.calls, modelResponses: evidence.modelResponses, toolResults: evidence.toolResults, artifacts: evidence.artifacts });
async function timedCall(mode: 'model' | 'tool' | 'overall' = 'model', ignoreCancellation = false) {
  const gate = deferred<void>();
  const h = harness(() => ({ status: 200, headers: { 'content-type': mode === 'tool' ? 'text/html' : 'text/event-stream' },
    body: { async *[Symbol.asyncIterator]() { await gate.promise; yield Buffer.from(mode === 'tool' ? ARTICLE_HTML : sse(textChunk('late success must not count', 'stop'), '[DONE]')); } }, close: async () => {} }));
  const runtime = createRuntimeService();
  const input = prepared([node('call')], [], { maxToolCalls: 1, modelTimeoutMs: mode === 'model' ? 80 : 500, toolTimeoutMs: mode === 'tool' ? 80 : 500, maxDurationMs: mode === 'overall' ? 80 : 1000 });
  input.bindings = [binding, toolBinding];
  // Explicit test adapter that ignores caller cancellation, to exercise an actual late-success repository transition.
  const model: ModelAdapter = ignoreCancellation ? { ...h.model, callModel: (binding, request, context) => h.model.callModel(binding, request, { ...context, signal: new AbortController().signal, limits: { ...context.limits, modelTimeoutMs: 10_000 } }) } : h.model;
  const tools: ToolAdapter = ignoreCancellation ? { ...h.tools, invokeTool: (binding, request, context) => h.tools.invokeTool(binding, request, { ...context, signal: new AbortController().signal, limits: { ...context.limits, toolTimeoutMs: 10_000 } }) } : h.tools;
  const started = runtime.start(input, dependencies({ call: async (_config, _inputs, context) => {
    if (mode === 'tool') await context.tools.invokeTool(toolInvocation());
    else await context.model.callModel(modelRequest);
    return result('must not commit');
  } }, { sessionId: 'session-1', model, tools, authorize: h.authorize }));
  if (!started.ok) throw new Error(JSON.stringify(started.diagnostics));
  const report = await runtime.wait(started.value.runId), source = h.host.evidence.forSession('session-1');
  return { h, input, runtime, report, source, release: () => gate.resolve(), dispose: () => { gate.resolve(); h.vault.disposeSession('session-1'); } };
}
function modifiedSource(source: EvidenceSource, mutate: (record: CallRecord) => void): EvidenceSource {
  return { getCallRecords(runId) { const records = structuredClone(source.getCallRecords(runId)); records.forEach(mutate); return records; }, readContent: ref => source.readContent(ref) };
}

describe('terminal call evidence across runtime and adapter repository', () => {
  it.each([['model', 'body'], ['tool', 'body'], ['model', 'headers'], ['tool', 'headers']] as const)('%s timeout with abort-responsive %s retains collectable cutoff evidence', async (mode, stage) => {
    const h = harness(request => stage === 'headers' ? new Promise((_resolve, reject) => request.signal.addEventListener('abort', () => reject(request.signal.reason), { once: true })) : ({ status: 200, headers: { 'content-type': mode === 'tool' ? 'text/html' : 'text/event-stream' }, body: { async *[Symbol.asyncIterator]() {
      await new Promise<void>((_resolve, reject) => request.signal.addEventListener('abort', () => reject(request.signal.reason), { once: true }));
      yield Buffer.from('unreachable');
    } }, close: async () => {} }));
    const runtime = createRuntimeService(), input = prepared([node('call')], [], { maxToolCalls: 1, modelTimeoutMs: 80, toolTimeoutMs: 80 }); input.bindings = [binding, toolBinding];
    const started = runtime.start(input, dependencies({ call: async (_config, _inputs, context) => { if (mode === 'tool') await context.tools.invokeTool(toolInvocation()); else await context.model.callModel(modelRequest); return result(); } }, { sessionId: 'session-1', model: h.model, tools: h.tools, authorize: h.authorize }));
    if (!started.ok) throw new Error(JSON.stringify(started.diagnostics));
    try {
      const report = await runtime.wait(started.value.runId), source = h.host.evidence.forSession('session-1');
      const sourceAtWait = source.getCallRecords(report.runId);
      await settle(() => source.getCallRecords(report.runId)[0]?.status !== 'sent');
      if (process.env.N05_RESPONSIVE_EVIDENCE) await writeFile(`${process.env.N05_RESPONSIVE_EVIDENCE}-${mode}-${stage}.json`, `${JSON.stringify({ report, sourceAtWait, sourceAfterCleanup: source.getCallRecords(report.runId) }, null, 2)}\n`);
      const evidence = collectCallEvidence(input.environmentId, report, source); verifyEvidence(evidence, report, input, source);
    } finally { h.vault.disposeSession('session-1'); }
  });
  it.each(['model', 'tool', 'overall'] as const)('%s timeout remains collectable at the terminal observation cutoff', async mode => {
    const fixture = await timedCall(mode), { h, input, runtime, report, source } = fixture;
    try {
      expect(h.dispatch).toHaveBeenCalledTimes(1);
      expect(report.status).toBe(mode === 'overall' ? 'failed' : 'interrupted');
      expect(source.getCallRecords(report.runId)[0]?.status).toBe('sent');
      const originalReport = structuredClone(report), evidence = collectCallEvidence(input.environmentId, report, source), originalEvidence = structuredClone(evidence);
      expect(evidence.calls).toEqual(report.calls); expect(evidence.calls[0]?.error?.code).toBe(mode === 'overall' ? 'DURATION_LIMIT' : 'CALL_TIMEOUT');
      expect(evidence.modelResponses).toEqual([]); expect(evidence.toolResults).toEqual([]); expect(evidence.artifacts).toEqual([report.calls[0]!.requestRef]);
      verifyEvidence(evidence, report, input, source);
      fixture.release(); await settle(() => source.getCallRecords(report.runId)[0]?.status !== 'sent');
      expect(source.getCallRecords(report.runId)[0]?.resultRef).not.toBeNull();
      const later = collectCallEvidence(input.environmentId, report, source);
      expect(payload(later)).toEqual(payload(evidence)); verifyEvidence(evidence, report, input, source);
      expect(runtime.getReport(report.runId)).toEqual(originalReport); expect(evidence).toEqual(originalEvidence); expect(report.outputs).not.toHaveProperty('value', 'must not commit');
    } finally { fixture.dispose(); }
  });

  it.each(['model', 'tool'] as const)('keeps the cutoff incomplete after a noncooperating %s adapter stores a genuine late completed response', async mode => {
    const fixture = await timedCall(mode, true), { input, report, source } = fixture;
    try {
      const evidence = collectCallEvidence(input.environmentId, report, source), frozen = structuredClone(evidence);
      fixture.release(); await settle(() => source.getCallRecords(report.runId)[0]?.status === 'completed');
      const late = source.getCallRecords(report.runId)[0]!;
      expect(source.readContent(late.resultRef!)).toMatchObject(mode === 'model' ? { completion: 'complete', message: { content: 'late success must not count' } } : { status: 'success', value: { title: 'Fixture Python Guide' } });
      expect(payload(collectCallEvidence(input.environmentId, report, source))).toEqual(payload(evidence)); verifyEvidence(evidence, report, input, source);
      expect(evidence).toEqual(frozen); expect(evidence.modelResponses).toEqual([]); expect(evidence.toolResults).toEqual([]); expect(evidence.calls[0]?.status).toBe('incomplete');
    } finally { fixture.dispose(); }
  });

  it('rejects changed stable anchors, invalid status evolution and forged cutoff fields', async () => {
    const fixture = await timedCall(), { input, report, source } = fixture;
    try {
      const mutations: ((record: CallRecord) => void)[] = [
        record => { record.callId = 'other'; }, record => { record.runId = 'other'; }, record => { record.agentId = 'other'; }, record => { record.activationId = 'other'; }, record => { record.bindingId = 'other'; },
        record => { record.kind = 'tool'; }, record => { record.origin = 'real'; }, record => { record.requestedAt = new Date(Date.parse(record.requestedAt) - 1).toISOString(); },
        record => { record.requestRef.contentId = 'other'; }, record => { record.requestRef.digest = 'changed'; }, record => { record.requestRef.byteLength++; }, record => { record.requestRef.mediaType = 'text/plain'; },
        record => { record.status = 'rejected'; record.completedAt = report.endedAt; }, record => { record.completedAt = report.endedAt; }, record => { record.error = report.calls[0]!.error; }, record => { record.finishReason = 'stop'; }, record => { record.resultRef = record.requestRef; },
        record => { record.status = 'incomplete'; record.completedAt = new Date(Date.parse(record.requestedAt) - 1).toISOString(); record.error = report.calls[0]!.error; },
        record => { record.status = 'incomplete'; record.completedAt = report.endedAt; },
        record => { record.status = 'completed'; record.completedAt = report.endedAt; record.resultRef = record.requestRef; record.finishReason = 'stop'; record.error = report.calls[0]!.error; }
      ];
      for (const mutation of mutations) expect(() => collectCallEvidence(input.environmentId, report, modifiedSource(source, mutation))).toThrow();
      const reportMutations: ((value: RunReport) => void)[] = [
        value => { value.calls[0]!.completedAt = new Date(Date.parse(value.endedAt!) - 1).toISOString(); },
        value => { value.calls[0]!.error!.message = 'forged'; }, value => { value.calls[0]!.resultRef = value.calls[0]!.requestRef; },
        value => { value.calls[0]!.finishReason = 'stop'; }, value => { value.status = 'completed'; }, value => { value.diagnostics = []; }
      ];
      for (const mutation of reportMutations) { const changed = structuredClone(report); mutation(changed); expect(() => collectCallEvidence(input.environmentId, changed, source)).toThrow(); }
      const evidence = collectCallEvidence(input.environmentId, report, source); evidence.calls[0]!.status = 'completed';
      expect(() => verifyEvidence(evidence, report, input, source)).toThrow();
      expect(() => collectCallEvidence(input.environmentId, report, fixture.h.host.evidence.forSession('wrong-session'))).toThrow();
    } finally { fixture.dispose(); }
  });

  it('checks the fixed N04 JSON request bytes as well as its reference and binding', async () => {
    const fixture = await timedCall(), { input, report, source } = fixture;
    try {
      for (const altered of [{ binding: { ...binding, model: 'changed-model' }, request: modelRequest }, { binding, request: { ...modelRequest, messages: [{ role: 'user', content: 'changed request' }] } }]) {
        const corrupted: EvidenceSource = { getCallRecords: runId => source.getCallRecords(runId), readContent: () => NonSensitiveJsonSchema.parse(altered) };
        expect(() => collectCallEvidence(input.environmentId, report, corrupted)).toThrow('Cutoff request content');
      }
    } finally { fixture.dispose(); }
  });

  it('still requires exact completed records and rejects changes to completion metadata', async () => {
    const h = harness(() => wire(sse(textChunk('finished', 'stop'), '[DONE]'))), runtime = createRuntimeService();
    const input = prepared([node('call')]); input.bindings = [binding];
    const started = runtime.start(input, dependencies({ call: async (_config, _inputs, context) => { await context.model.callModel(modelRequest); return result(); } }, { sessionId: 'session-1', model: h.model, tools: h.tools, authorize: h.authorize }));
    if (!started.ok) throw new Error(JSON.stringify(started.diagnostics));
    try {
      const report = await runtime.wait(started.value.runId), source = h.host.evidence.forSession('session-1');
      const evidence = collectCallEvidence(input.environmentId, report, source); expect(evidence.modelResponses[0]?.completion).toBe('complete'); verifyEvidence(evidence, report, input, source);
      for (const mutate of [
        (record: CallRecord) => { record.completedAt = new Date(Date.parse(record.completedAt!) + 1).toISOString(); },
        (record: CallRecord) => { record.finishReason = 'length'; }, (record: CallRecord) => { record.resultRef = record.requestRef; },
        (record: CallRecord) => { record.error = { code: 'FORGED', message: 'forged', source: 'network', severity: 'error', path: [], retryable: false }; },
        (record: CallRecord) => { record.status = 'sent'; record.resultRef = null; record.completedAt = null; record.finishReason = null; }
      ]) expect(() => collectCallEvidence(input.environmentId, report, modifiedSource(source, mutate))).toThrow();
    } finally { h.vault.disposeSession('session-1'); }
  });

  it('does not invent a sent call when a timeout occurs before DNS/dispatch finishes', async () => {
    const gate = deferred<{ address: string; family: 4 }[]>(), h = harness(() => wire(sse(textChunk('never sent', 'stop'), '[DONE]')), { dns: () => gate.promise });
    const runtime = createRuntimeService(), input = prepared([node('call')], [], { modelTimeoutMs: 80 }); input.bindings = [binding];
    const started = runtime.start(input, dependencies({ call: async (_config, _inputs, context) => { await context.model.callModel(modelRequest); return result(); } }, { sessionId: 'session-1', model: h.model, tools: h.tools, authorize: h.authorize }));
    if (!started.ok) throw new Error(JSON.stringify(started.diagnostics));
    try {
      const report = await runtime.wait(started.value.runId), source = h.host.evidence.forSession('session-1');
      expect(h.dispatch).not.toHaveBeenCalled(); expect(report.calls).toEqual([]);
      const sourceAtWait = source.getCallRecords(report.runId);
      await settle(() => !!runtime.observe(report.runId, 0)?.events.some(event => event.type === 'diagnostic' && JSON.stringify(event.payload).includes('LATE_CALL_RESULT')));
      expect(sourceAtWait).toEqual([]); expect(source.getCallRecords(report.runId)).toEqual([]);
      // N04 keeps aborted pre-send rejections in late runtime display events, not the authority set.
      // No relaxed count matching or invented sent anchor is needed in the collector.
      const evidence = collectCallEvidence(input.environmentId, report, source), originalEvidence = structuredClone(evidence);
      expect(payload(evidence)).toEqual({ calls: [], modelResponses: [], toolResults: [], artifacts: [] }); verifyEvidence(evidence, report, input, source);
      gate.resolve([{ address: '93.184.216.34', family: 4 }]); await new Promise(resolve => setTimeout(resolve, 5));
      expect(runtime.getReport(report.runId)?.calls).toEqual([]);
      expect(payload(collectCallEvidence(input.environmentId, report, source))).toEqual(payload(evidence)); verifyEvidence(evidence, report, input, source); expect(evidence).toEqual(originalEvidence);
      if (process.env.N05_UNSENT_EVIDENCE) await writeFile(process.env.N05_UNSENT_EVIDENCE, `${JSON.stringify({ report, sourceAtWait, sourceAfterDns: source.getCallRecords(report.runId), adapterDispatches: h.dispatch.mock.calls.length, collectAtWait: 'success: no sent call evidence', lateRejectedTraceRetained: true, evidence, reportUnchangedAfterDns: JSON.stringify(runtime.getReport(report.runId)) === JSON.stringify(report) }, null, 2)}\n`);
    } finally { gate.resolve([{ address: '93.184.216.34', family: 4 }]); h.vault.disposeSession('session-1'); }
  });
});
