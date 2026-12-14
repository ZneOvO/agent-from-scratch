import { describe, expect, it, vi } from 'vitest';
import { type AttemptRequest, type EnvironmentContext, type Judge } from '@agent-learning/contracts';
import { callToolsFixture } from '../../authoring/fixtures';
import { DEEPSEEK_SAMPLE } from '../../integrations/src';
import { ARTICLE_HTML } from '../../integrations/tests/fixtures';
import { createModelInputEnvironment, createReadonlyWebpageEnvironment, createTaskAttemptRunner } from '../src';
import { createFixtureEnvironment } from '../testing';
import { deferred, harness, profile, response } from '../../evaluation/tests/fixtures';

function attempt(h: ReturnType<typeof harness>): AttemptRequest {
  const request = h.prepare('practice');
  return { attemptId: 'practice-attempt', preparedRun: request.preparedRun, scenario: request.profile.cases[0]!, environment: h.environment, dependencies: h.dependencies, evidenceSource: h.evidenceSource, signal: new AbortController().signal };
}
describe('environment lifecycle and non-scoring path', () => {
  it('returns run and authoritative evidence without forming a grade', async () => {
    const h = harness(), result = await h.runner.executeAttempt(attempt(h));
    expect(result.report?.status).toBe('completed'); expect(result.evidence?.modelResponses[0]?.message.content).toBe('pass');
    expect(result).not.toHaveProperty('conclusion'); expect(result).not.toHaveProperty('judgement');
    expect(h.service.getEvaluation(result.report!.runId)).toBeUndefined(); expect(h.dispatch).toHaveBeenCalledTimes(1);
  });
  it('keeps a private resource lease per attempt and disposes idempotently', async () => {
    const environment = createModelInputEnvironment(), scenario = profile().cases[0]!;
    const cleanups: (() => void | Promise<void>)[] = [];
    const context: EnvironmentContext = { attemptId: 'isolation', signal: new AbortController().signal, evidenceSource: { getCallRecords: () => [], readContent: () => undefined }, registerCleanup: cleanup => cleanups.push(cleanup) };
    const first = await environment.prepare(scenario, context), second = await environment.prepare(scenario, { ...context, attemptId: 'isolation-2' });
    first.input.messages.push({ role: 'assistant', content: 'private first state' });
    expect(second.input.messages).toEqual(scenario.input.messages); expect(first.environmentId).not.toBe(second.environmentId);
    expect(await environment.dispose(first, 'completed', context)).toEqual({ disposed: true, diagnostics: [] });
    expect(await environment.dispose(first, 'completed', context)).toEqual({ disposed: true, diagnostics: [] });
    for (const cleanup of cleanups) await cleanup();
  });
  it('rejects an environment that changes the fixed input and releases its resource', async () => {
    const fixture = createFixtureEnvironment(), prepare = fixture.environment.prepare;
    fixture.environment.prepare = async (...args) => { const result = await prepare(...args); result.input.messages.push({ role: 'assistant', content: 'leaked previous attempt' }); return result; };
    const h = harness(undefined, { environment: fixture.environment }), result = await h.runner.executeAttempt(attempt(h));
    expect(result.diagnostics).toContainEqual(expect.objectContaining({ code: 'ENVIRONMENT_INPUT_CHANGED' })); expect(h.dispatch).not.toHaveBeenCalled(); expect(fixture.released).toHaveLength(1);
  });
  it('cleans a partly allocated preparation when cancelled during its await', async () => {
    const held = deferred<void>(); let allocated = false, released = 0;
    const fixture = createFixtureEnvironment({ async prepare(_scenario, context) { allocated = true; context.registerCleanup(() => { released++; }); await held.promise; } });
    const h = harness(undefined, { environment: fixture.environment }), controller = new AbortController();
    const running = h.runner.executeAttempt({ ...attempt(h), signal: controller.signal });
    expect(allocated).toBe(true); controller.abort(); held.resolve(); const result = await running;
    expect(result.diagnostics[0]?.code).toBe('ATTEMPT_CANCELLED'); expect(released).toBe(1); expect(fixture.disposed).toHaveLength(1); expect(h.dispatch).not.toHaveBeenCalled();
  });
  it('runs every registered cleanup even if one throws and isolates diagnostic observer errors', async () => {
    const released: number[] = [], fixture = createFixtureEnvironment({ prepare(_scenario, context) {
      context.registerCleanup(() => { released.push(1); }); context.registerCleanup(() => { released.push(2); throw new Error('do not expose'); }); context.registerCleanup(() => { released.push(3); });
    } });
    const h = harness(undefined, { environment: fixture.environment }), notified = vi.fn(() => { throw new Error('observer'); }), runner = createTaskAttemptRunner({ runtime: h.runtime, onCleanupDiagnostic: notified });
    const result = await runner.executeAttempt(attempt(h));
    expect(released).toEqual([3, 2, 1]); expect(result.report?.status).toBe('completed'); expect(result.cleanup.disposed).toBe(false); expect(notified).toHaveBeenCalledTimes(1); expect(JSON.stringify(result)).not.toContain('do not expose');
  });
  it('unsubscribes run-started listeners and isolates a failing observer', async () => {
    const h = harness(), listened = vi.fn(), unsubscribe = h.runner.subscribeRunStarted(listened);
    const unthrow = h.runner.subscribeRunStarted(() => { throw new Error('observer cannot cancel'); });
    await h.runner.executeAttempt(attempt(h)); expect(listened).toHaveBeenCalledTimes(1); unsubscribe(); unthrow();
    await h.runner.executeAttempt({ ...attempt(h), attemptId: 'second-attempt' }); expect(listened).toHaveBeenCalledTimes(1); expect(h.dispatch).toHaveBeenCalledTimes(2);
  });
  it('collects read-only webpage source chain through actual N02/N03 and controlled N04 HTML extraction', async () => {
    const solution = callToolsFixture(); solution.bindings[0] = { bindingId: 'model', kind: 'model', ...DEEPSEEK_SAMPLE };
    const environment = createReadonlyWebpageEnvironment(), judge: Judge = { id: 'test-web', version: '1.0.0', judge(_report, evidence) {
      return { outcome: evidence.calls.length === 2 && evidence.toolResults[0]?.status === 'success' ? 'success' : 'failure', summary: 'Explicit test-only webpage result.', diagnostics: [], evidenceRefs: evidence.artifacts };
    } };
    const h = harness(request => {
      if (request.method === 'GET') return { status: 200, headers: { 'content-type': 'text/html' }, body: { async *[Symbol.asyncIterator]() { yield Buffer.from(ARTICLE_HTML); } }, close: async () => {} };
      const wire = response(); wire.body = { async *[Symbol.asyncIterator]() { yield Buffer.from(`data: ${JSON.stringify({ choices: [{ index: 0, delta: { tool_calls: [{ index: 0, id: 'read-target', type: 'function', function: { name: 'read_webpage', arguments: '{"url":"https://example.com/article"}' } }] }, finish_reason: 'tool_calls' }] })}\n\ndata: [DONE]\n\n`); } }; return wire;
    }, { environment, judge, solution });
    const fixed = profile(); fixed.scenario.id = environment.id; fixed.evaluator.id = judge.id;
    fixed.dependencies = fixed.dependencies.map(item => item.kind === 'scenario' ? { ...item, id: environment.id } : item.kind === 'evaluator' ? { ...item, id: judge.id } : item);
    const request = h.prepare('read-web', fixed), started = h.service.startEvaluation(request); if (!started.ok) throw new Error(JSON.stringify(started.diagnostics));
    const report = await h.service.waitEvaluation(started.value.evaluationId);
    expect(report?.conclusion).toBe('passed'); expect(h.dispatch).toHaveBeenCalledTimes(2);
    const evidence = report!.slots[0]!.attempts[0]!.evidence!;
    expect(evidence.calls.map(call => call.kind)).toEqual(['model', 'tool']); expect(evidence.origin).toBe('test');
    expect(evidence.observations.webpages).toEqual([expect.objectContaining({ requestedUrl: 'https://example.com/article', finalUrl: 'https://example.com/article' })]);
    expect(evidence.toolResults[0]).toMatchObject({ status: 'success', tool_call_id: 'read-target', value: { title: 'Fixture Python Guide' } });
  });
});
