import { afterAll, describe, expect, it, vi } from 'vitest';
import { mkdir, writeFile } from 'node:fs/promises';
import { type Judge } from '@agent-learning/contracts';
import { callToolsFixture, connectModelFixture, fixtureRules } from '../../authoring/fixtures';
import { DEEPSEEK_SAMPLE } from '../../integrations/src';
import { ARTICLE_HTML, sse, textChunk, wire } from '../../integrations/tests/fixtures';
import { prepareEvaluation } from '../src';
import { deferred, harness, profile, settle } from './fixtures';

const observations: unknown[] = [];
afterAll(async () => {
  if (process.env.N05_TIMEOUT_EVIDENCE === '1') {
    const dir = 'docs/work-products/v0.1-local-first-three/N05/timeout-repair'; await mkdir(dir, { recursive: true });
    await writeFile(`${dir}/observations.json`, `${JSON.stringify({ capturedAt: new Date().toISOString(), origin: 'test', actualNetworkRequests: 0, observations }, null, 2)}\n`);
  }
});

describe('compiler/runtime/adapter/runner/evaluation timeout integration', () => {
  it.each(['model', 'tool', 'overall', 'cancel'] as const)('%s cutoff reaches the judge promptly and never accepts a late success', async mode => {
    const gate = deferred<void>(), hasTool = mode === 'tool';
    const solution = hasTool ? callToolsFixture() : connectModelFixture();
    solution.bindings[0] = { bindingId: 'model', kind: 'model', ...DEEPSEEK_SAMPLE };
    const judge: Judge = { id: 'test-text', version: '1.0.0', judge: vi.fn<Judge['judge']>((report, evidence) => ({ outcome: report.status === 'completed' ? 'success' : 'failure', summary: 'Test judge received the immutable terminal facts.', diagnostics: [], evidenceRefs: evidence.artifacts })) };
    const h = harness((request, index) => {
      if (hasTool && index === 0) return wire(sse({ choices: [{ index: 0, delta: { tool_calls: [{ index: 0, id: 'target', type: 'function', function: { name: 'read_webpage', arguments: '{"url":"https://example.com/article"}' } }] }, finish_reason: 'tool_calls' }] }, '[DONE]'));
      return { status: 200, headers: { 'content-type': request.method === 'GET' ? 'text/html' : 'text/event-stream' }, body: { async *[Symbol.asyncIterator]() { await gate.promise; yield Buffer.from(hasTool ? ARTICLE_HTML : sse(textChunk('late', 'stop'), '[DONE]')); } }, close: async () => {} };
    }, { solution, judge });
    const fixed = profile(); fixed.limits = { ...fixed.limits, modelTimeoutMs: mode === 'model' ? 80 : 500, toolTimeoutMs: hasTool ? 80 : 500, maxDurationMs: mode === 'overall' ? 80 : 1000 };
    const prepared = prepareEvaluation({ solution, baseline: solution, rules: { ...fixtureRules(), limits: fixed.limits }, capabilities: h.dependencies.capabilities, bindingDescriptions: solution.bindings.flatMap(binding => binding.kind === 'model' ? [h.dependencies.model.describeBinding(binding)] : []), fixedInput: fixed.cases[0]!.input, profile: fixed });
    if (!prepared.ok) throw new Error(JSON.stringify(prepared.diagnostics));
    const started = h.service.startEvaluation({ requestId: `timeout-${mode}`, ...prepared.value, dependencies: h.dependencies, evidenceSource: h.evidenceSource });
    if (!started.ok) throw new Error(JSON.stringify(started.diagnostics));
    try {
      await settle(() => h.dispatch.mock.calls.length === (hasTool ? 2 : 1));
      if (mode === 'cancel') h.service.cancelEvaluation(started.value.evaluationId);
      // The body gate remains unresolved through collection, verification, judgement and cleanup.
      const report = (await h.service.waitEvaluation(started.value.evaluationId))!, attempt = report.slots[0]!.attempts[0]!;
      expect(judge.judge).toHaveBeenCalledTimes(1); expect(attempt.diagnostics).toEqual([]); expect(attempt.cleanup?.disposed).toBe(true); expect(h.fixture.released).toHaveLength(1);
      expect(attempt.evidence?.calls.at(-1)?.status).toBe('incomplete'); expect(attempt.evidence?.calls.at(-1)?.resultRef).toBeNull();
      expect(attempt.evidence?.modelResponses).toHaveLength(hasTool ? 1 : 0); expect(attempt.evidence?.toolResults).toEqual([]);
      expect(report.conclusion).toBe(mode === 'cancel' ? null : 'not_passed'); expect(attempt.judgement?.outcome).toBe(mode === 'cancel' ? 'inconclusive' : 'failure');
      const original = structuredClone(report), runAtCutoff = h.runtime.getReport(attempt.runId!)!, sourceAtCutoff = h.evidenceSource.getCallRecords(attempt.runId!);
      gate.resolve(); await settle(() => h.evidenceSource.getCallRecords(attempt.runId!).at(-1)?.status !== 'sent');
      expect(h.service.getEvaluation(started.value.evaluationId)).toEqual(original); expect(h.runtime.getReport(attempt.runId!)).toEqual(runAtCutoff); expect(judge.judge).toHaveBeenCalledTimes(1);
      observations.push({ mode, requests: h.dispatch.mock.calls.length, gateStillClosedAtJudgement: true, judgeCalls: 1, reportAtCutoff: runAtCutoff, sourceAtCutoff, sourceAfterBody: h.evidenceSource.getCallRecords(attempt.runId!), evaluationStatus: report.status, conclusion: report.conclusion, judgement: attempt.judgement, evidence: attempt.evidence, cleanup: attempt.cleanup, reportAndGradeUnchangedAfterBody: true });
    } finally { gate.resolve(); h.vault.disposeSession(h.dependencies.sessionId); }
  });
});
