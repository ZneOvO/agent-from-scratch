import { afterEach, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { EvaluationResponseSchema, RunResponseSchema, StartEvaluationResponseSchema, WebpageResultSchema } from '@agent-learning/contracts';
import { toolsTestApplication, toolSolution, N09_KEY } from '../../../tests/fixtures/n09/application';
import { callToolsInput, getCourse, getLevel, normalizeTaskUrl, TOOL_TASK_URL } from '../src';
import { createCallToolsPackage } from '../server';

const clean: (() => Promise<unknown>)[] = [];
afterEach(async () => { await Promise.all(clean.splice(0).map(fn => fn())); });
async function setup(timeout?: number, duration?: number) {
  const h = await toolsTestApplication('http://127.0.0.1:3199', undefined, timeout, duration); clean.push(() => h.app.close());
  const session = await h.app.inject({ method: 'POST', url: '/api/v1/sessions', headers: { origin: 'http://127.0.0.1:3199', host: '127.0.0.1:3199' }, payload: { protocolVersion: '1.0.0' } });
  const headers = { origin: 'http://127.0.0.1:3199', host: '127.0.0.1:3199', cookie: session.cookies.map(item => `${item.name}=${item.value}`).join('; ') };
  const send = (path: string, payload?: object) => h.app.inject({ method: payload ? 'POST' : 'GET', url: `/api/v1${path}`, headers, ...(payload ? { payload } : {}) });
  const bound = await send('/credentials', { protocolVersion: '1.0.0', requestId: randomUUID(), bindingId: 'model', endpoint: 'https://api.deepseek.com', secret: N09_KEY });
  const generation = bound.json().binding.generation as number;
  const request = () => ({ protocolVersion: '1.0.0' as const, requestId: randomUUID(), levelId: 'call-tools', levelVersion: '1.0.0', solution: toolSolution(), bindingRefs: [{ bindingId: 'model', generation }, { bindingId: 'webpage', generation: 0 }], input: callToolsInput(), purpose: 'evaluation' as const });
  const done = async (id: string) => { for (let n = 0; n < 400; n++) { const report = EvaluationResponseSchema.parse((await send(`/evaluations/${id}`)).json()).report; if (!['preparing', 'running'].includes(report.status)) return report; await new Promise(resolve => setTimeout(resolve, 10)); } throw new Error('Evaluation did not settle'); };
  const start = async () => { const result = await send('/evaluations', request()); expect(result.statusCode, result.body).toBe(200); return StartEvaluationResponseSchema.parse(result.json()).handle.evaluationId; };
  return { ...h, send, request, done, start };
}
describe('third level formal package and independent attempt', () => {
  it('publishes four levels and preserves third-level and fixed 1/1, 60/30/90 seconds, 8192 tokens, 2MiB', () => {
    expect(getCourse('1.2.0')?.levels.map(item => item.id)).toEqual(['connect-model', 'compose-messages', 'call-tools', 'build-loop', 'session-control']); expect(getLevel('loop-agent', '1.0.0')).toBeUndefined();
    expect(createCallToolsPackage().profile.limits).toMatchObject({ maxModelCalls: 1, maxToolCalls: 1, modelTimeoutMs: 60000, toolTimeoutMs: 30000, maxDurationMs: 90000, maxOutputTokens: 8192, maxDownloadBytes: 2097152, maxDecodedBytes: 2097152 });
    expect(normalizeTaskUrl('https://DOCS.PYTHON.ORG:443/3/tutorial/introduction.html#numbers')).toBe(TOOL_TASK_URL); expect(normalizeTaskUrl(TOOL_TASK_URL + '?different=1')).not.toBe(TOOL_TASK_URL);
  });
  it('executes one model and one webpage, records actual code blocks, keeps retries independent', async () => {
    const h = await setup();
    for (let i = 0; i < 2; i++) {
      const report = await h.done(await h.start()); expect(report.conclusion, JSON.stringify(report.slots[0]?.attempts[0]?.judgement)).toBe('passed');
      const evidence = report.slots[0]!.attempts[0]!.evidence!; expect(evidence.calls.map(call => call.kind)).toEqual(['model', 'tool']); expect(evidence.calls.every(call => call.origin === 'test')).toBe(true);
      const result = evidence.toolResults[0]!; expect(result.status).toBe('success'); if (result.status !== 'success') throw new Error(); const page = WebpageResultSchema.parse(result.value);
      expect(page.requestedUrl).toBe(TOOL_TASK_URL); expect(page.title).toBe('A changing tutorial title'); expect(page.blocks.find(block => block.kind === 'code')).toMatchObject({ text: 'if 2 + 2 == 4:\n    print("four")' }); expect(page.textContent).toContain('Python expressions');
      expect(evidence.modelResponses[0]!.message.tool_calls?.[0]?.id).toBe(result.tool_call_id); expect(report.snapshot.fixedInput.messages).toEqual(callToolsInput().messages); expect(JSON.stringify(report)).not.toContain(N09_KEY);
    }
    expect(h.requests).toHaveLength(2); expect(h.webpages).toHaveLength(2); expect(h.requests.every(request => request.max_tokens === 8192 && request.model === 'deepseek-flash' && request.messages.length === 2 && request.tools.length === 1)).toBe(true); expect(h.requests[0]!.messages).toEqual(h.requests[1]!.messages);
  });
  it.each(['none', 'unknown', 'multiple', 'missing', 'type', 'incomplete', 'malformed', 'invalid-url', 'extra-argument'])('%s cannot pass and does not fetch a webpage', async mode => {
    const h = await setup(); h.setMode(mode); const report = await h.done(await h.start()); expect(report.conclusion).toBe('not_passed'); expect(h.requests).toHaveLength(1); expect(h.webpages).toHaveLength(0);
    if (mode === 'multiple') expect(report.slots[0]!.attempts[0]!.evidence!.calls.filter(call => call.kind === 'tool')).toHaveLength(0);
  });
  it.each(['wrong', 'empty', 'no-title', 'http-error', 'not-html', 'oversize-network', 'oversize-decoded', 'bad-compression', 'private-redirect', 'length-complete'])('%s produces a valid failure, never a second model request', async mode => {
    const h = await setup(); h.setMode(mode); const report = await h.done(await h.start()); expect(report.conclusion, JSON.stringify(report.slots[0]?.attempts[0])).toBe('not_passed'); expect(h.requests).toHaveLength(1); expect(h.webpages).toHaveLength(1);
  });
  it.each(['normalized', 'redirect'])('accepts %s with the actual source chain', async mode => {
    const h = await setup(); h.setMode(mode); const report = await h.done(await h.start()); expect(report.conclusion).toBe('passed'); expect(h.requests).toHaveLength(1); expect(report.slots[0]!.attempts[0]!.evidence!.calls.filter(call => call.kind === 'tool')).toHaveLength(1);
    const result = report.slots[0]!.attempts[0]!.evidence!.toolResults[0]!; if (result.status !== 'success') throw new Error(); const page = WebpageResultSchema.parse(result.value);
    expect(normalizeTaskUrl(page.requestedUrl)).toBe(TOOL_TASK_URL); if (mode === 'redirect') { expect(page.finalUrl).toContain('/3.14/'); expect(page.redirectChain).toHaveLength(1); expect(h.webpages).toHaveLength(2); }
  });
  it.each(['disconnect-model', 'partial-stream', 'disconnect-tool'])('%s remains incomplete', async mode => {
    const h = await setup(); h.setMode(mode); const report = await h.done(await h.start()); expect(report.status, JSON.stringify(report.slots[0]?.attempts[0]?.judgement)).toBe('incomplete'); expect(report.conclusion).toBeNull(); expect(h.requests).toHaveLength(1);
    if (mode !== 'disconnect-tool') expect(h.webpages).toHaveLength(0);
  });
  it.each(['timeout-model', 'timeout-tool'])('%s is failure under accelerated test-only timeout', async mode => {
    const h = await setup(80); h.setMode(mode); const evaluationId = await h.start(); const report = await h.done(evaluationId); expect(report.conclusion, JSON.stringify(report.slots[0]?.attempts[0])).toBe('not_passed'); expect(h.requests).toHaveLength(1);
    const attempt = report.slots[0]!.attempts[0]!; const run = RunResponseSchema.parse((await h.send(`/runs/${attempt.runId}`)).json()).report; expect(run.status).toBe('interrupted'); expect(run.diagnostics.some(item => item.code === 'CALL_TIMEOUT' || item.code === 'EXTERNAL_TIMEOUT')).toBe(true); expect(attempt.evidence).not.toBeNull(); expect(attempt.judgement?.diagnostics[0]?.code).toBe('TOOL_LIMIT');
    await new Promise(resolve => setTimeout(resolve, 450)); expect(await h.done(evaluationId)).toEqual(report);
  });
  it('overall timeout is failure under accelerated test-only duration', async () => {
    const h = await setup(undefined, 100); h.setMode('slow-model'); const report = await h.done(await h.start()); expect(report.conclusion, JSON.stringify(report.slots[0]?.attempts[0])).toBe('not_passed'); const attempt = report.slots[0]!.attempts[0]!; const run = RunResponseSchema.parse((await h.send(`/runs/${attempt.runId}`)).json()).report; expect(run.status).toBe('failed'); expect(run.diagnostics.some(item => item.code === 'DURATION_LIMIT' && item.source === 'limit')).toBe(true); expect(attempt.evidence).not.toBeNull(); expect(attempt.judgement?.diagnostics[0]?.code).toBe('TOOL_LIMIT');
  });
  it.each(['slow-model', 'slow-tool'])('cancels %s and late return cannot change outcome', async mode => {
    const h = await setup(); h.setMode(mode); const id = await h.start();
    while (mode === 'slow-tool' ? !h.webpages.length : !h.requests.length) await new Promise(resolve => setTimeout(resolve, 10));
    const cancelled = await h.send(`/evaluations/${id}/cancel`, { protocolVersion: '1.0.0', requestId: randomUUID() }); expect(cancelled.statusCode, cancelled.body).toBe(200);
    const first = await h.done(id); expect(first.status).toBe('incomplete'); expect(first.conclusion).toBeNull();
    await new Promise(resolve => setTimeout(resolve, 1500)); expect(await h.done(id)).toEqual(first); expect(h.requests).toHaveLength(1); expect(h.webpages).toHaveLength(mode === 'slow-tool' ? 1 : 0);
  });
  it('rejects history, purpose, unsupported tool model and budget edits before zero calls', async () => {
    const h = await setup(); const history = h.request(); history.input.messages.splice(1, 0, { role: 'assistant', content: 'old Python plan' }); expect((await h.send('/evaluations', history)).statusCode).toBe(400);
    const request = h.request(); request.input = callToolsInput('🙂'.repeat(2001)); expect((await h.send('/evaluations', request)).statusCode).toBe(400);
    const over = h.request(); over.solution.agents[0]!.flow.nodes[1]!.config.maxOutputTokens = 1024; expect((await h.send('/evaluations', over)).statusCode).toBe(400);
    const unknown = h.request(); Object.assign(unknown.solution.bindings[0]!, { model: 'unverified-model' }); expect((await h.send('/evaluations', unknown)).statusCode).toBe(400);
    expect((await h.send('/runs', { ...h.request(), purpose: 'teaching' })).statusCode).toBe(403); expect(h.requests).toHaveLength(0); expect(h.webpages).toHaveLength(0);
  });
  it('requires matching recorded source and nonempty content without trusting model claims', async () => {
    const h = await setup(); const report = await h.done(await h.start()); const attempt = report.slots[0]!.attempts[0]!;
    const run = RunResponseSchema.parse((await h.send(`/runs/${attempt.runId}`)).json()).report; const entry = createCallToolsPackage();
    for (const field of ['title', 'textContent', 'requestedUrl']) { const evidence = structuredClone(attempt.evidence!); const result = evidence.toolResults[0]!; if (result.status !== 'success' || !result.value || typeof result.value !== 'object' || Array.isArray(result.value)) throw new Error(); result.value[field] = field === 'requestedUrl' ? TOOL_TASK_URL + '?other=1' : ''; expect((await entry.judge.judge(run, evidence, entry.profile.cases[0]!, {})).outcome).toBe('failure'); }
    const evidence = structuredClone(attempt.evidence!); evidence.runId = 'other-run'; expect((await entry.judge.judge(run, evidence, entry.profile.cases[0]!, {})).outcome).toBe('failure');
  });
});
