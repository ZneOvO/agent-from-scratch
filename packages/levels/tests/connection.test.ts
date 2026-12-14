import { afterEach, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { EvaluationResponseSchema, RunResponseSchema, StartEvaluationResponseSchema } from '@agent-learning/contracts';
import { courseTestApplication, N07_KEY } from '../../../tests/fixtures/n07/application';
import { connectModelInput, connectModelLevel } from '../src';
import { createConnectModelPackage } from '../server';

const close: (() => Promise<unknown>)[] = [];
afterEach(async () => { await Promise.all(close.splice(0).map(fn => fn())); });
async function setup() {
  const h = await courseTestApplication('http://127.0.0.1:3197'); close.push(() => h.app.close());
  const session = await h.app.inject({ method: 'POST', url: '/api/v1/sessions', headers: { origin: 'http://127.0.0.1:3197', host: '127.0.0.1:3197' }, payload: { protocolVersion: '1.0.0' } });
  const headers = { origin: 'http://127.0.0.1:3197', host: '127.0.0.1:3197', cookie: session.cookies.map(item => `${item.name}=${item.value}`).join('; ') };
  const send = (path: string, payload?: object) => h.app.inject({ method: payload ? 'POST' : 'GET', url: `/api/v1${path}`, headers, ...(payload ? { payload } : {}) });
  const bound = await send('/credentials', { protocolVersion: '1.0.0', requestId: randomUUID(), bindingId: 'model', endpoint: 'https://api.deepseek.com', secret: N07_KEY });
  expect(bound.statusCode).toBe(200); const generation = bound.json().binding.generation as number;
  const solution = structuredClone(connectModelLevel.starter.template); Object.assign(solution.bindings[0]!, { endpoint: 'https://api.deepseek.com', model: 'deepseek-flash' });
  const request = (prompt: string) => ({ protocolVersion: '1.0.0' as const, requestId: randomUUID(), levelId: 'connect-model', levelVersion: '1.0.0', solution, bindingRefs: [{ bindingId: 'model', generation }], input: connectModelInput(prompt), purpose: 'evaluation' as const });
  const done = async (id: string) => {
    for (let n = 0; n < 150; n++) { const report = EvaluationResponseSchema.parse((await send(`/evaluations/${id}`)).json()).report; if (report.status === 'completed' || report.status === 'incomplete') return report; await new Promise(resolve => setTimeout(resolve, 10)); }
    throw new Error('Evaluation did not settle');
  };
  return { ...h, send, request, done };
}
describe('first course package through actual application / runtime / evaluation', () => {
  it.each(['', ' ', '\n\t\r', '\u3000\u00a0'])('rejects blank input %j at both HTTP entrances before dispatch', async prompt => {
    const h = await setup();
    for (const route of ['/evaluations', '/runs']) {
      const response = await h.send(route, h.request(prompt));
      expect(response.statusCode).toBe(400);
      expect(JSON.stringify(response.json())).toContain(route === '/evaluations' ? 'FIRST_INPUT_EMPTY' : 'USE_EVALUATIONS');
      expect(response.json().handle).toBeUndefined();
    }
    expect(h.requests).toHaveLength(0);
  });
  it('preserves original whitespace and accepts exactly 2000 Unicode codepoints', async () => {
    const h = await setup(); const prompt = ' \n' + '🙂'.repeat(1996) + '\t ';
    const response = await h.send('/evaluations', h.request(prompt));
    expect(response.statusCode).toBe(200);
    const report = await h.done(StartEvaluationResponseSchema.parse(response.json()).handle.evaluationId);
    expect(report.snapshot.fixedInput.task.prompt).toBe(prompt);
    expect(h.requests[0]?.messages[0]?.content).toBe(prompt);
    expect(h.requests).toHaveLength(1);
  });
  it.each([['different topic', 'passed'], ['length', 'passed'], ['empty', 'not_passed'], ['disconnect', null], ['bad-key', null], ['bad-model', null], ['bad-address', null], ['bad-service', null]])('uses one request and grades %s as %s', async (prompt, conclusion) => {
    const h = await setup(); const response = await h.send('/evaluations', h.request(prompt)); expect(response.statusCode).toBe(200);
    const handle = StartEvaluationResponseSchema.parse(response.json()).handle; const report = await h.done(handle.evaluationId);
    expect(report.conclusion).toBe(conclusion); expect(h.requests).toHaveLength(1); expect(h.requests[0]!.model).toBe('deepseek-flash'); expect(h.requests[0]!.max_tokens).toBe(8192);
    expect(report.snapshot.fixedInput.task.prompt).toBe(prompt); expect(report.snapshot.program.bindings).toEqual(report.snapshot.solution.bindings);
    const attempt = report.slots[0]!.attempts[0]!; expect(attempt.cleanup?.disposed).toBe(true); expect(JSON.stringify(report)).not.toContain(N07_KEY);
    if (conclusion === 'passed') expect(attempt.evidence?.modelResponses[0]!.usage).toBeNull();
    if (prompt === 'length') expect(attempt.judgement?.summary).toContain('长度上限');
    if (prompt === 'bad-key') expect(attempt.evidence?.calls[0]?.error?.code).toBe('CREDENTIAL_INVALID');
    if (prompt === 'bad-model') expect(attempt.evidence?.calls[0]?.error?.code).toBe('MODEL_NOT_FOUND');
    if (prompt === 'bad-address') expect(attempt.evidence?.calls[0]?.error?.code).toBe('PROVIDER_NOT_FOUND');
    if (prompt === 'bad-service') expect(attempt.evidence?.calls[0]?.error?.code).toBe('PROVIDER_HTTP_ERROR');
  });
  it('blocks oversize, forged message history, empty fields and changed limits with zero external calls', async () => {
    const h = await setup();
    expect((await h.send('/evaluations', h.request('🙂'.repeat(2001)))).statusCode).toBe(400);
    const forged = h.request('one'); forged.input.messages.unshift({ role: 'user', content: 'old history' }); expect((await h.send('/evaluations', forged)).statusCode).toBe(400);
    const empty = h.request('one'); Object.assign(empty.solution.bindings[0]!, { endpoint: '', model: '' }); expect((await h.send('/evaluations', empty)).statusCode).toBe(400);
    const changed = h.request('one'); Object.assign(changed.solution.bindings[0]!, { endpoint: 'https://api.deepseek.com', model: 'deepseek-flash' }); changed.solution.agents[0]!.flow.nodes[1]!.config.maxOutputTokens = 1024; expect((await h.send('/evaluations', changed)).statusCode).toBe(400);
    expect(h.requests).toHaveLength(0);
  });
  it('never grades running, cancelled, timeout/failed or mismatched response identities as complete', async () => {
    const h = await setup(); const response = await h.send('/evaluations', h.request('complete source'));
    const report = await h.done(StartEvaluationResponseSchema.parse(response.json()).handle.evaluationId);
    const attempt = report.slots[0]!.attempts[0]!; const run = RunResponseSchema.parse((await h.send(`/runs/${attempt.runId}`)).json()).report;
    const entry = createConnectModelPackage();
    for (const status of ['queued', 'running', 'cancelled', 'interrupted', 'failed'] as const) {
      const judgement = await entry.judge.judge({ ...run, status }, attempt.evidence!, entry.profile.cases[0]!, {});
      expect(judgement.outcome).toBe('inconclusive');
    }
    const differentResponse = structuredClone(attempt.evidence!); differentResponse.modelResponses[0]!.callId = 'another-call';
    expect((await entry.judge.judge(run, differentResponse, entry.profile.cases[0]!, {})).outcome).toBe('inconclusive');
    expect(h.requests).toHaveLength(1);
  });
});
