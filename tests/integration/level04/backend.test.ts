import { createProductionApplication } from '../../../apps/server/src/production';
import { afterEach, describe, expect, it } from 'vitest';
import { PreparedRunSchema, VERSIONS } from '@agent-learning/contracts';
import type { EvidenceBundle, PreparedRun, RunReport } from '@agent-learning/contracts';
import { verifyEvidence } from '../../../packages/environments/src';
import { buildLoopJudge, buildLoopTrustedPages } from '../../../packages/levels/server/build-loop';
import { BUILD_LOOP_PROMPTS, BUILD_LOOP_URLS, buildLoopInput, buildLoopSavedMessages, buildLoopTeachingResult } from '../../../packages/levels/src';
import { correctCards, level04Fixture, solvedBuildLoop } from '../../fixtures/level04/application';
import type { ScriptStep } from '../../fixtures/level04/application';
const fixtures: Awaited<ReturnType<typeof level04Fixture>>[] = [];
afterEach(async () => { for (const fixture of fixtures.splice(0)) await fixture.app.close(); });
const fixture = async (script?: ScriptStep[]) => { const f = await level04Fixture(script); fixtures.push(f); return f; };
async function evaluated(f: Awaited<ReturnType<typeof fixture>>, maxModelCalls = 4) {
  const started = await f.send('/api/v1/evaluations', f.request(buildLoopInput(3, { maxModelCalls })));
  expect(started.statusCode, started.body).toBe(200);
  const evaluation = await f.waitEvaluation(started.json().handle.evaluationId);
  const attempt = evaluation.slots[0].attempts[0];
  const report: RunReport = (await f.send(`/api/v1/runs/${attempt.runId}`)).json().report;
  const evidence: EvidenceBundle = attempt.evidence;
  const prepared: PreparedRun = PreparedRunSchema.parse({ preparedRunId: report.preparedRunId, program: evaluation.snapshot.program, bindings: evaluation.snapshot.bindings, input: evaluation.snapshot.fixedInput, limits: evaluation.snapshot.dependencies.find((item: { id: string }) => item.id === 'execution-profile/build-loop').content.limits, contextMeasurement: 'wireMessages', environmentId: evidence.environmentId, evidenceOrigin: 'test' });
  return { evaluation, report, evidence, prepared };
}
describe('level04 production kernel via isolated HTTP transport', () => {
  it('production API retains the four old levels and adds only the published fifth level', async () => {
    const origin = 'http://127.0.0.1:30885'; const application = await createProductionApplication({ origins: [origin] });
    try {
      const session = await application.app.inject({ method: 'POST', url: '/api/v1/sessions', headers: { origin, host: '127.0.0.1:30885' }, payload: { protocolVersion: '1.0.0' } });
      const headers = { origin, host: '127.0.0.1:30885', cookie: session.headers['set-cookie']!.toString().split(';')[0]! };
      const course = await application.app.inject({ method: 'GET', url: '/api/v1/courses/1.2.0', headers });
      expect(course.statusCode).toBe(200); expect(course.json().course.levels.map((level: { id: string }) => level.id)).toEqual(['connect-model', 'compose-messages', 'call-tools', 'build-loop', 'session-control']);
      expect((await application.app.inject({ method: 'GET', url: '/api/v1/levels/build-loop/1.0.0', headers })).statusCode).toBe(200);
      expect((await application.app.inject({ method: 'GET', url: '/api/v1/levels/g01-mechanism/1.0.0', headers })).statusCode).toBe(404);
    } finally { await application.app.close(); }
  });
  it('opens all four published contents on API and retains old content version reads', async () => {
    const f = await fixture(); const course = await f.send(`/api/v1/courses/${VERSIONS.course}`);
    expect(course.statusCode).toBe(200); expect(course.json().course.levels).toHaveLength(4);
    for (const id of ['connect-model', 'compose-messages', 'call-tools', 'build-loop']) expect((await f.send(`/api/v1/levels/${id}/1.0.0`)).statusCode).toBe(200);
    expect((await f.send('/api/v1/levels/fifth-level/1.0.0')).statusCode).toBe(404);
    expect(f.modelRequests).toHaveLength(0);
  });
  it.each([2, 4, 6])('freezes %i actual model calls in one judged run and one snapshot', async maxModelCalls => {
    const f = await fixture(); const input = buildLoopInput(3, { maxModelCalls }); const body = f.request(input);
    const started = await f.send('/api/v1/evaluations', body); expect(started.statusCode).toBe(200);
    input.task.maxModelCalls = 2; const edited = body.solution.bindings[0]!; if (edited.kind === 'model') edited.model = 'edited-after-start';
    const evaluation = await f.waitEvaluation(started.json().handle.evaluationId);
    expect(evaluation.conclusion).toBe('passed'); expect(evaluation.slots[0].attempts).toHaveLength(1);
    const frozen = evaluation.snapshot.dependencies.find((item: { id: string }) => item.id === 'execution-profile/build-loop').content;
    expect(frozen.limits.maxModelCalls).toBe(maxModelCalls); expect(frozen.contextMeasurement).toBe('wireMessages');
    expect(frozen.adjustableModelCalls).toEqual({ field: 'maxModelCalls', minimum: 2, maximum: 6, default: 4 });
    expect(f.modelRequests).toHaveLength(2); expect(f.toolRequests).toHaveLength(2);
    expect(evaluation.slots[0].acceptedResult.runId).toBe(evaluation.slots[0].attempts[0].runId);
    expect(evaluation.snapshot.bindings[0].model).toBe('deepseek-flash');
    const evidence = evaluation.slots[0].attempts[0].evidence;
    const response = evidence.modelResponses[0];
    expect(f.modelRequests[1]!.messages[2]).toEqual(response.message);
    expect(f.modelRequests[1]!.messages.filter(message => message.role === 'tool').map(message => message.tool_call_id)).toEqual(response.message.tool_calls.map((request: { id: string }) => request.id));
  });
  it('honors the selected two-call limit before a third dispatch', async () => {
    const f = await fixture([{ urls: [BUILD_LOOP_URLS.arithmetic] }, { urls: [BUILD_LOOP_URLS.conditionals] }, {}]); const result = await evaluated(f, 2);
    expect(result.evaluation.conclusion).toBe('not_passed'); expect(result.report.status).toBe('failed');
    expect(result.report.budget.modelCalls).toBe(2); expect(f.modelRequests).toHaveLength(2);
    expect(result.prepared.limits.maxModelCalls).toBe(2); expect(result.report.diagnostics.some(issue => issue.source === 'limit')).toBe(true);
  });
  it.each([1, 7, 2.5, '4'])('rejects %s limit before any external request', async value => {
    const f = await fixture(); const input = buildLoopInput(3); input.task.maxModelCalls = value;
    const result = await f.send('/api/v1/evaluations', f.request(input)); expect(result.statusCode).toBe(400);
    expect(f.modelRequests).toHaveLength(0); expect(f.toolRequests).toHaveLength(0);
  });
  it.each(['limit-injection', 'round-purpose', 'old-history', 'old-source', 'round1-evaluation', 'program-injection'])('rejects %s at the public boundary with zero calls', async kind => {
    const f = await fixture(); const input = buildLoopInput(3); const body = f.request(input);
    if (kind === 'limit-injection') input.task.maxToolCalls = 100;
    if (kind === 'round-purpose') input.task.round = 1;
    if (kind === 'old-history') input.messages.push({ role: 'assistant', content: '已读网页' });
    if (kind === 'old-source') input.task.sourceRunId = 'old-run';
    if (kind === 'round1-evaluation') { body.input = buildLoopInput(1); body.solution = solvedBuildLoop(1); }
    const sent = kind === 'program-injection' ? { ...body, program: {} } : body;
    const result = await f.send('/api/v1/evaluations', sent); expect(result.statusCode).toBe(400);
    expect(f.modelRequests).toHaveLength(0); expect(f.toolRequests).toHaveLength(0);
  });
  it('uses authenticated retained round1 history for one continuation, preserving old graph and no repeated tool', async () => {
    const f = await fixture([{ urls: [BUILD_LOOP_URLS.arithmetic] }, { text: '整除得到商，取模得到余数。' }]);
    const firstSolution = solvedBuildLoop(1);
    const first = await f.send('/api/v1/runs', f.request(buildLoopInput(1), firstSolution)); expect(first.statusCode, first.body).toBe(200);
    const report = await f.waitRun(first.json().handle.runId); expect(report.status).toBe('completed');
    const history = buildLoopSavedMessages(report.outputs.result)!; expect(history).toHaveLength(4);
    expect(buildLoopTeachingResult(1, report)).toMatchObject({ ok: true, history });
    const next = buildLoopInput(2, { history, sourceRunId: report.runId });
    const secondSolution = solvedBuildLoop(2, firstSolution);
    for (const item of firstSolution.agents[0]!.flow.nodes) expect(secondSolution.agents[0]!.flow.nodes).toContainEqual(item);
    for (const item of firstSolution.agents[0]!.flow.edges) expect(secondSolution.agents[0]!.flow.edges).toContainEqual(item);
    const second = await f.send('/api/v1/runs', f.request(next, secondSolution)); expect(second.statusCode, second.body).toBe(200);
    const secondReport = await f.waitRun(second.json().handle.runId);
    expect(buildLoopTeachingResult(2, secondReport)).toMatchObject({ ok: true, text: '整除得到商，取模得到余数。' });
    expect(secondReport.status).toBe('completed'); expect(secondReport.outputs.result).toBe('整除得到商，取模得到余数。');
    expect(secondReport.calls.filter(call => call.kind === 'model')).toHaveLength(1); expect(secondReport.calls.filter(call => call.kind === 'tool')).toHaveLength(0);
    expect(f.modelRequests[1]!.messages).toEqual([...history, { role: 'user', content: BUILD_LOOP_PROMPTS[2] }]);
    expect(f.toolRequests).toHaveLength(1);
    expect((await f.send('/api/v1/evaluations', { ...f.request(next, secondSolution), purpose: 'evaluation' })).statusCode).toBe(400);
    expect(f.modelRequests).toHaveLength(2);
  });
  it('rejects forged/changed/expired/cross-session teaching history without sending its continuation', async () => {
    const f = await fixture([{ urls: [BUILD_LOOP_URLS.arithmetic] }]);
    const first = await f.send('/api/v1/runs', f.request(buildLoopInput(1))); const report = await f.waitRun(first.json().handle.runId);
    const history = buildLoopSavedMessages(report.outputs.result)!;
    for (const mutation of ['changed', 'expired', 'other-level', 'cross-session']) {
      const input = buildLoopInput(2, { history, sourceRunId: report.runId });
      if (mutation === 'changed') input.messages[2] = { role: 'assistant', content: '伪造' };
      if (mutation === 'expired') input.task.sourceRunId = 'expired-run';
      if (mutation === 'other-level') input.task.sourceRunId = 'old-compose-run';
      const target = mutation === 'cross-session' ? await fixture() : f;
      const result = await target.send('/api/v1/runs', target.request(input)); expect(result.statusCode).toBe(400);
      expect(result.body).toMatch(/LOOP_HISTORY/);
      if (target !== f) expect(target.modelRequests).toHaveLength(0);
    }
    expect(f.modelRequests).toHaveLength(1);
  });
  it.each(['batch', 'separate', 'correction', 'reverse'])('passes %s page processing with only the actual task run', async kind => {
    const script: ScriptStep[] = kind === 'separate' ? [{ urls: [BUILD_LOOP_URLS.arithmetic] }, { urls: [BUILD_LOOP_URLS.conditionals] }, {}] : kind === 'correction' ? [{ urls: ['https://docs.python.org/3/tutorial/missing.html'] }, { urls: Object.values(BUILD_LOOP_URLS) }, {}] : [{ urls: kind === 'reverse' ? Object.values(BUILD_LOOP_URLS).reverse() : Object.values(BUILD_LOOP_URLS) }, { text: JSON.stringify(correctCards(kind === 'reverse')) }];
    const f = await fixture(script); const result = await evaluated(f);
    expect(result.evaluation.conclusion).toBe('passed'); expect(buildLoopTrustedPages(result.report, result.evidence)).toHaveLength(2);
    verifyEvidence(result.evidence, result.report, result.prepared, f.source);
    expect(f.modelRequests).toHaveLength(script.length);
    expect(f.modelRequests[0]!.messages).toEqual(buildLoopInput(3).messages);
    if (kind === 'correction') expect(f.modelRequests[1]!.messages.some(message => message.role === 'tool' && message.content.includes('WEBPAGE_HTTP_ERROR'))).toBe(true);
  });
  it.each(['one-page', 'wrong-url', 'duplicate-page', 'bad-json', 'wrong-answer', 'empty-notes', 'length', 'unknown-protocol'])('does not pass %s', async kind => {
    const cards = correctCards(); if (kind === 'wrong-answer') cards.cards[0]!.answers.floorDivision = 4; if (kind === 'empty-notes') cards.cards[1]!.notes = '';
    const urls = kind === 'one-page' ? [BUILD_LOOP_URLS.arithmetic] : kind === 'duplicate-page' ? [BUILD_LOOP_URLS.arithmetic, BUILD_LOOP_URLS.arithmetic] : kind === 'wrong-url' ? [BUILD_LOOP_URLS.arithmetic, 'https://docs.python.org/3/tutorial/other.html'] : Object.values(BUILD_LOOP_URLS);
    const f = await fixture([{ urls }, { text: kind === 'bad-json' ? '{' : JSON.stringify(cards), ...(kind === 'length' ? { finish: 'length' } : kind === 'unknown-protocol' ? { finish: 'unknown-provider-state' } : {}) }]);
    const result = await evaluated(f);
    expect(result.evaluation.conclusion).not.toBe('passed');
    if (kind === 'length') expect(result.evaluation.slots[0].attempts[0].judgement.diagnostics[0].code).toBe('LOOP_LIMIT');
    if (kind === 'unknown-protocol') { expect(result.report.status).toBe('interrupted'); expect(result.report.diagnostics.some(item => item.source === 'protocol')).toBe(true); expect(result.evaluation.status).toBe('incomplete'); }
  });
  it('reauthenticates origin/run/id/request/content; tampered observations never reach a passing judge', async () => {
    const f = await fixture(); const { report, evidence, prepared } = await evaluated(f);
    verifyEvidence(evidence, report, prepared, f.source);
    for (const mutation of ['origin', 'cross-run', 'bad-tool-id', 'bad-result-call', 'bad-model-call', 'missing-result', 'missing-request', 'wrong-request', 'wrong-binding']) {
      const copy = structuredClone(evidence);
      if (mutation === 'origin') copy.origin = 'real';
      if (mutation === 'cross-run') copy.calls[1]!.runId = 'other-run';
      if (mutation === 'bad-tool-id') copy.toolResults[0]!.tool_call_id = 'other-request';
      if (mutation === 'bad-result-call' && copy.toolResults[0]!.status === 'success') copy.toolResults[0]!.callId = 'other-call';
      if (mutation === 'bad-model-call') copy.modelResponses[0]!.callId = 'other-call';
      if (mutation === 'wrong-request') copy.observations.callRequests = [{ callId: 'forged', request: {} }];
      if (mutation === 'missing-result') copy.toolResults = [];
      if (mutation === 'missing-request') copy.observations.callRequests = [];
      if (mutation === 'wrong-binding') copy.calls[1]!.bindingId = 'other-binding';
      expect(() => verifyEvidence(copy, report, prepared, f.source)).toThrow();
    }
    const tool = evidence.calls.find(call => call.kind === 'tool')!;
    expect(() => verifyEvidence(evidence, report, prepared, { getCallRecords: f.source.getCallRecords, readContent: ref => ref.contentId === tool.resultRef!.contentId ? undefined : f.source.readContent(ref) })).toThrow();
    for (const field of ['title', 'textContent']) {
      const missing = structuredClone(evidence); const item = missing.toolResults[0]!;
      if (item.status === 'success' && item.value && typeof item.value === 'object' && !Array.isArray(item.value)) item.value[field] = '';
      expect(buildLoopTrustedPages(report, missing)).toHaveLength(1);
      expect((await buildLoopJudge.judge(report, missing, { caseId: 'x', slotId: 'x', seed: '', input: buildLoopInput(3), scenarioConfig: {} }, {})).outcome).toBe('failure');
    }
    const digestWrong = structuredClone(evidence);
    const result = digestWrong.toolResults[0]!; if (result.status === 'success' && result.value && typeof result.value === 'object' && !Array.isArray(result.value)) result.value.contentDigest = 'forged';
    expect(buildLoopTrustedPages(report, digestWrong)).toHaveLength(1);
    expect((await buildLoopJudge.judge(report, digestWrong, { caseId: 'x', slotId: 'x', seed: '', input: buildLoopInput(3), scenarioConfig: {} }, {})).outcome).toBe('failure');
  });
});
