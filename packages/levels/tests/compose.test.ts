import { afterEach, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { EvaluationResponseSchema, RunResponseSchema, StartEvaluationResponseSchema, StartRunResponseSchema } from '@agent-learning/contracts';
import { composeTestApplication, N08_KEY, VALID_PLAN } from '../../../tests/fixtures/n08/application';
import { composeMessagesInput, composeMessagesLevel, parseLearningPlan } from '../src';
import { createComposeMessagesPackage } from '../server';
import { newConversation } from '../../../apps/web/src/workspace/conversation';

const close: (() => Promise<unknown>)[] = [];
afterEach(async () => { await Promise.all(close.splice(0).map(fn => fn())); });
async function setup() {
  const h = await composeTestApplication('http://127.0.0.1:3198'); close.push(() => h.app.close());
  const session = await h.app.inject({ method: 'POST', url: '/api/v1/sessions', headers: { origin: 'http://127.0.0.1:3198', host: '127.0.0.1:3198' }, payload: { protocolVersion: '1.0.0' } });
  const headers = { origin: 'http://127.0.0.1:3198', host: '127.0.0.1:3198', cookie: session.cookies.map(item => `${item.name}=${item.value}`).join('; ') };
  const send = (path: string, payload?: object) => h.app.inject({ method: payload ? 'POST' : 'GET', url: `/api/v1${path}`, headers, ...(payload ? { payload } : {}) });
  const bound = await send('/credentials', { protocolVersion: '1.0.0', requestId: randomUUID(), bindingId: 'model', endpoint: 'https://api.deepseek.com', secret: N08_KEY });
  expect(bound.statusCode).toBe(200); const generation = bound.json().binding.generation as number;
  const solution = structuredClone(composeMessagesLevel.starter.template); Object.assign(solution.bindings[0]!, { endpoint: 'https://api.deepseek.com', model: 'deepseek-flash' });
  const request = (round: number, prompt = 'question', system = '学习助手') => ({ protocolVersion: '1.0.0' as const, requestId: randomUUID(), levelId: 'compose-messages', levelVersion: '1.0.0', solution: structuredClone(solution), bindingRefs: [{ bindingId: 'model', generation }], input: composeMessagesInput({ ...newConversation('test'), currentInput: prompt, system, teachingRound: round }), purpose: round === 4 ? 'evaluation' as const : 'teaching' as const });
  const done = async (id: string, evaluation = true) => {
    for (let n = 0; n < 300; n++) { const raw = (await send(`/${evaluation ? 'evaluations' : 'runs'}/${id}`)).json(); const report = evaluation ? EvaluationResponseSchema.parse(raw).report : RunResponseSchema.parse(raw).report; if (!['pending', 'preparing', 'running', 'queued'].includes(report.status)) return report; await new Promise(resolve => setTimeout(resolve, 10)); }
    throw new Error('Run did not settle');
  };
  return { ...h, send, request, done };
}
describe('second level disclosed Python topic JSON rule', () => {
  const plan = (goal: unknown) => JSON.stringify({ ...JSON.parse(VALID_PLAN), goal });
  it.each(['Python', ' PYTHON ', 'Python入门', '有编程基础，学习 Python 并最终用于开发 Agent', '学习Python3基础', '(python)', 'Python-3', '不学习 Python'])('accepts the disclosed topic marker and preserves raw goal: %s', goal => {
    const result = parseLearningPlan(plan(goal)); expect(result.ok).toBe(true); if (result.ok) expect(result.plan.goal).toBe(goal);
  });
  it.each(['', '   ', 3, null, '学习 Java', 'MontyPython', 'Pythonic', 'CPython', 'xPython3'])('rejects invalid topic/type: %s', goal => { expect(parseLearningPlan(plan(goal)).ok).toBe(false); });
  it('allows alternative activities, ASCII case/whitespace and extra fields', () => { expect(parseLearningPlan(VALID_PLAN).ok).toBe(true); expect(parseLearningPlan(VALID_PLAN.replace(' Python ', 'PYTHON')).ok).toBe(true); });
  it.each(['```json\n' + VALID_PLAN + '\n```', VALID_PLAN.slice(0, -1), VALID_PLAN.replace(':3,', ':"3",'), VALID_PLAN.replace(':30,', ':"30",'), VALID_PLAN.replace('认识变量', '   '), VALID_PLAN.replace('Python', 'Java'), '{"goal":"Python"}'])('does not repair invalid result %s', value => { expect(parseLearningPlan(value).ok).toBe(false); });
});
describe('second level through formal compiler/runtime/environment/evaluation', () => {
  it.each([['goal-python-intro', 'Python入门'], ['goal-python-agent', '有编程基础，学习 Python 并最终用于开发 Agent']])('accepts the reported goal in the private judge with one dispatch: %s', async (prompt, goal) => {
    const h = await setup(); const request = h.request(4, prompt, 'JSON');
    request.input.messages.splice(1, 0, { role: 'user', content: goal });
    const response = await h.send('/evaluations', request);
    const report = EvaluationResponseSchema.parse({ protocolVersion: '1.0.0', report: await h.done(StartEvaluationResponseSchema.parse(response.json()).handle.evaluationId) }).report;
    expect(report.conclusion).toBe('passed'); expect(h.requests).toHaveLength(1); expect(h.requests[0]!.messages[1]!.content).toBe(goal);
    expect(report.slots[0]!.attempts[0]!.evidence!.modelResponses[0]!.message.content).toContain(goal);
    expect(report.snapshot.fixedInput).toEqual(request.input);
  });
  it('first three rounds are ungraded and fourth is the same single call and immutable snapshot', async () => {
    const h = await setup();
    for (const round of [1, 2, 3]) { const response = await h.send('/runs', h.request(round)); expect(response.statusCode, response.body).toBe(200); const run = await h.done(StartRunResponseSchema.parse(response.json()).handle.runId, false); expect(run.status).toBe('completed'); }
    const request = h.request(4, 'latest plan', '只输出 JSON'); const response = await h.send('/evaluations', request); expect(response.statusCode, response.body).toBe(200);
    const report = EvaluationResponseSchema.parse({ protocolVersion: '1.0.0', report: await h.done(StartEvaluationResponseSchema.parse(response.json()).handle.evaluationId) }).report;
    expect(report.conclusion).toBe('passed'); expect(h.requests).toHaveLength(4); expect(h.requests.every(item => item.max_tokens === 8192 && item.messages.length === 2)).toBe(true);
    expect(report.snapshot.fixedInput).toEqual(request.input); expect(report.snapshot.solution.agents[0]!.flow.nodes[0]!.config.autoHistory).toBe(false); expect(report.slots[0]!.attempts).toHaveLength(1);
    expect(createComposeMessagesPackage().profile.limits.modelTimeoutMs).toBe(60000); expect(createComposeMessagesPackage().profile.limits.maxDurationMs).toBe(60000); expect(JSON.stringify(report)).not.toContain(N08_KEY);
  });
  it('rejects premature grading and length/budget bypasses before zero calls', async () => {
    const h = await setup();
    for (const round of [1, 2, 3]) { const request = h.request(round); expect((await h.send('/evaluations', { ...request, purpose: 'evaluation' })).statusCode).toBe(400); }
    expect((await h.send('/runs', { ...h.request(4), purpose: 'teaching' })).statusCode).toBe(400);
    for (const request of [h.request(4, '🙂'.repeat(2001)), h.request(4, 'ok', '🙂'.repeat(2001))]) expect((await h.send('/evaluations', request)).statusCode).toBe(400);
    const history = h.request(4); history.input.messages.unshift({ role: 'assistant', content: 'x'.repeat(24001) }); expect((await h.send('/evaluations', history)).statusCode).toBe(400);
    const over = h.request(4); over.solution.agents[0]!.flow.nodes[1]!.config.maxOutputTokens = 2048; expect((await h.send('/evaluations', over)).statusCode).toBe(400); expect(h.requests).toHaveLength(0);
  });
  it('sends the exact 2000/2000/24000 Unicode boundary without trimming history', async () => {
    const h = await setup(); const request = h.request(4, '🙂'.repeat(2000), 'JSON' + 's'.repeat(1996)); request.input.messages.splice(1, 0, { role: 'assistant', content: 'h'.repeat(20000) });
    const response = await h.send('/evaluations', request); expect(response.statusCode, response.body).toBe(200);
    const result = await h.done(StartEvaluationResponseSchema.parse(response.json()).handle.evaluationId);
    expect(h.requests, JSON.stringify(result)).toHaveLength(1); expect(h.requests[0]!.messages.map(message => [...message.content].length)).toEqual([2000, 20000, 2000]);
    expect(h.requests[0]!.messages.map(message => message.content)).toEqual(request.input.messages.map(message => message.content));
  });
  it('accepts an alternative role organization by result, but refuses partial or fenced replies', async () => {
    const h = await setup();
    for (const [prompt, expected] of [['latest', 'passed'], ['fence', 'not_passed'], ['disconnect', null]] as const) {
      const request = h.request(4, prompt, 'JSON'); request.input.messages.splice(1, 0, { role: 'assistant', content: 'learner-organized history' });
      const response = await h.send('/evaluations', request); expect(response.statusCode, response.body).toBe(200);
      const report = EvaluationResponseSchema.parse({ protocolVersion: '1.0.0', report: await h.done(StartEvaluationResponseSchema.parse(response.json()).handle.evaluationId) }).report; expect(report.conclusion).toBe(expected);
      if (expected === 'passed') { const attempt = report.slots[0]!.attempts[0]!; const run = RunResponseSchema.parse((await h.send(`/runs/${attempt.runId}`)).json()).report; const entry = createComposeMessagesPackage(); const judgement = await entry.judge.judge({ ...run, status: 'cancelled' }, attempt.evidence!, entry.profile.cases[0]!, {}); expect(judgement.outcome).toBe('inconclusive'); }
    }
    expect(h.requests).toHaveLength(3);
  });
});
