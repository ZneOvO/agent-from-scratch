import { afterEach, describe, expect, it } from 'vitest';
import { CompletionSnapshotSchema, EvaluationReportSchema, SessionSubmissionResponseSchema, SubmissionSnapshotSchema } from '@agent-learning/contracts';
import { createSessionSubmissionService } from '../../packages/evaluation/src/session-submission';
import { BUILD_LOOP_URLS } from '../../packages/levels/src/build-loop';
import { importSessionToContext } from '../../packages/levels/src/session-control';
import { sessionPage, sessionSolution, sessionWire } from '../fixtures/level05/page';
import type { SessionPage, WireStep } from '../fixtures/level05/page';
import { artifact } from '../fixtures/level05/session-artifact';

const pages: SessionPage[] = [];
afterEach(async () => { for (const page of pages.splice(0).reverse()) await page.close(); });
async function open(steps: WireStep[], options: Partial<Parameters<typeof sessionPage>[0]> = {}) { const wire = sessionWire({ steps }), page = await sessionPage({ wire, ...options }); pages.push(page); return { page, wire }; }
const work = (topic: 'arithmetic' | 'conditionals', kind?: 'self-test') => ({ text: JSON.stringify(kind ? artifact(topic, kind) : artifact(topic)) });
const steps = (badB = false, readB = true): WireStep[] => {
  const b = artifact('conditionals'); if (badB) b.answers[0]!.optionKey = 'A';
  return [{ urls: [BUILD_LOOP_URLS.arithmetic] }, { text: '真实算术笔记' }, work('arithmetic'), work('arithmetic', 'self-test'), ...(readB ? [{ urls: [BUILD_LOOP_URLS.conditionals] }] : []), { text: '真实条件分支笔记' }, { text: JSON.stringify(b) }, { text: JSON.stringify({ ...b, kind: 'self-test' }) }];
};
describe('A、B 两份作品的交付检查', () => {
  it('通过时成绩是 1/1，通关记录带着两份作品的全部材料；同一份记录不能被改成别的样子', async () => {
    const { page, wire } = await open(steps()), selection = await page.prepareWorks(await page.configure()), modelCalls = wire.requests.length, toolCalls = wire.toolRequests.length;
    const value = await page.control.deliver(selection); expect(value.report.status, JSON.stringify(value.report)).toBe('passed'); expect(value.evaluationReport).toMatchObject({ conclusion: 'passed', snapshot: { rule: { trials: 1, requiredSuccesses: 1 } } });
    expect(value.evaluationReport?.slots[0]?.acceptedResult?.runId).toBe(selection.arithmetic.finalRunId); expect(value.report.arithmetic.freeTextSemanticsVerified).toBe(false); expect(wire.requests).toHaveLength(modelCalls); expect(wire.toolRequests).toHaveLength(toolCalls);
    const completion = CompletionSnapshotSchema.parse({ snapshotId: 'completion-session', evaluationId: value.evaluationReport!.evaluationId, evaluationSnapshot: value.evaluationReport!.snapshot, levelId: 'session-control', levelVersion: '1.0.0', passedEvidenceSummary: 'both actual works', rewards: [{ id: 'session.control', version: '1.0.0' }], createdAt: new Date().toISOString() });
    expect(completion.evaluationSnapshot.sessionSubmission?.conditionals.exerciseRunId).toBe(selection.conditionals.exerciseRunId); expect(importSessionToContext(completion)).toEqual({ solution: value.snapshot.solution, createEmptySessions: true });
    const wrong = structuredClone(value.evaluationReport!); wrong.slots[0]!.acceptedResult!.runId = 'synthetic'; expect(EvaluationReportSchema.safeParse(wrong).success).toBe(false);
    await expect(page.control.deliver({ ...selection, conditionals: selection.arithmetic })).rejects.toMatchObject({ code: 'SESSION_SCOPE' });
  }, 60_000);
  it('格式不对算没通过；被截断的回答根本不能拿来交付', async () => {
    const { page, wire } = await open([...steps(), { text: '```json\nnot JSON\n```' }, { text: '{"formatVersion":', finishReason: 'length' }]), configuration = await page.configure(), selection = await page.prepareWorks(configuration), b = selection.conditionals.agentSessionId;
    const bad = await page.runTask(configuration, '任务', b), count = wire.requests.length, rejected = await page.control.deliver({ ...selection, conditionals: { ...selection.conditionals, finalRunId: bad } });
    expect(rejected.report.conditionals.status).toBe('not_passed'); expect(rejected.report.conditionals.diagnostics.some(item => item.code === 'SESSION_ARTIFACT_JSON')).toBe(true); expect(wire.requests).toHaveLength(count);
    const cutoff = await page.runTask(configuration, '任务', b); await expect(page.control.deliver({ ...selection, conditionals: { ...selection.conditionals, finalRunId: cutoff } })).rejects.toMatchObject({ code: 'SESSION_NOT_SAVED' });
    // 就算快照里混进了被截断的回答，检查规则也不会给出成绩。
    const shape = structuredClone(rejected.snapshot); shape.conditionals.finalResponse.finishReason = 'length';
    const guard = await createSessionSubmissionService({ requiredOrigin: 'test' }).check(shape); expect(guard.report.conditionals.status).toBe('incomplete'); expect(guard.report.conditionals.diagnostics.some(item => item.message.includes('没写完'))).toBe(true);
  }, 60_000);
  it('换了模型以后两边都要重做第五轮；以前读过的资料还能用，不用重读网页', async () => {
    const { page: before } = await open(steps()), original = await before.prepareWorks(await before.configure()), accepted = await before.control.deliver(original); expect(accepted.report.status).toBe('passed');
    const browser = before.browser; pages.splice(pages.indexOf(before), 1); await before.close();
    const solution = sessionSolution(), model = solution.bindings.find(binding => binding.kind === 'model')!; if (model.kind !== 'model') throw Error('model'); model.model = 'deepseek-v4-flash';
    const { page, wire } = await open([work('conditionals'), work('conditionals', 'self-test'), work('arithmetic'), work('arithmetic', 'self-test')], { browser, solution }), configuration = await page.configure();
    expect(configuration.configurationFingerprint).not.toBe(original.configurationFingerprint); expect(page.control.getSnapshot().archives.flatMap(archive => archive.history.unverifiableGroupIds)).toEqual([]);
    const redo = async (sessionId: string) => ({ agentSessionId: sessionId, exerciseRunId: await page.runTask(configuration, '任务', sessionId), finalRunId: await page.runTask(configuration, '任务', sessionId) });
    const conditionals = await redo(original.conditionals.agentSessionId), mixed = { ...original, configurationFingerprint: configuration.configurationFingerprint, conditionals };
    await expect(page.control.deliver(mixed)).rejects.toMatchObject({ code: 'SESSION_EVIDENCE_INVALID' });
    const response = await page.control.deliver({ ...mixed, arithmetic: await redo(original.arithmetic.agentSessionId) });
    expect(response.report.status, JSON.stringify(response.report)).toBe('passed'); expect(wire.toolRequests).toHaveLength(0); expect(response.snapshot.arithmetic.evidence.some(item => item.envelope.payload.configurationFingerprint === original.configurationFingerprint)).toBe(true);
    expect(page.control.getSnapshot().submissions[0]).toEqual(accepted);
  }, 60_000);
  it('B 答错时不通过；只重做 B 就行，改会话名字不影响，以前的成绩原样留着', async () => {
    const { page, wire } = await open([...steps(true), work('conditionals'), work('conditionals', 'self-test')]), configuration = await page.configure(), selection = await page.prepareWorks(configuration), original = await page.control.deliver(selection), b = selection.conditionals.agentSessionId;
    expect(original.report).toMatchObject({ status: 'not_passed', arithmetic: { status: 'passed' }, conditionals: { status: 'not_passed' } });
    const conditionals = { agentSessionId: b, exerciseRunId: await page.runTask(configuration, '任务', b), finalRunId: await page.runTask(configuration, '任务', b) }, count = wire.requests.length;
    const repaired = await page.control.deliver({ ...selection, conditionals }); expect(repaired.report.status, JSON.stringify(repaired.report)).toBe('passed'); expect(wire.requests).toHaveLength(count); expect(page.control.getSnapshot().submissions[0]).toEqual(original);
    const corrupt = structuredClone(original); corrupt.evaluationReport!.slots[0]!.acceptedResult!.outcome = 'success'; expect(SessionSubmissionResponseSchema.safeParse(corrupt).success).toBe(false);
    await page.control.rename(selection.arithmetic.agentSessionId, '新显示名称'); expect((await page.control.deliver({ ...selection, conditionals })).report.status).toBe('passed');
  }, 60_000);
  it('没读过资料算材料不全；没保存的运行不能选；测试来源冒充不了真实来源', async () => {
    const { page, wire } = await open(steps(false, false)), selection = await page.prepareWorks(await page.configure()), count = wire.requests.length, response = await page.control.deliver(selection);
    expect(response.report.status).toBe('incomplete'); expect(response.report.conditionals.diagnostics.some(item => item.code === 'SESSION_MATERIAL_INCOMPLETE')).toBe(true);
    await expect(page.control.deliver({ ...selection, arithmetic: { ...selection.arithmetic, finalRunId: 'not-saved' } })).rejects.toMatchObject({ code: 'SESSION_NOT_SAVED' }); expect(wire.requests).toHaveLength(count);
    const result = await createSessionSubmissionService().check(SubmissionSnapshotSchema.parse(response.snapshot)); expect(result.report.status).toBe('incomplete'); expect(result.report.arithmetic.diagnostics.some(item => item.message.includes('来源'))).toBe(true);
  });
});
