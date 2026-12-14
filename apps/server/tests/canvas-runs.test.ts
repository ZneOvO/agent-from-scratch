import { afterEach, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { join, resolve } from 'node:path';
import { fixtureCanvasService, fixtureCanvas, fixtureUnrolledGraph, fixtureEditor, canvasNode, canvasEdge, FIXTURE_WORKSPACE, teachFixtureCanvas } from '../../../tests/fixtures/canvas';
import type { CanvasStartRequest } from '../src/canvas/protocol';
import { CANVAS_LEVEL_IDS, getCanvasTaskSet } from '../../../packages/levels/src/canvas-tasks';
import { gradeCanvasRun } from '../../../packages/evaluation/src/canvas';
import type { FixtureBehavior } from '../../../tests/fixtures/canvas';
import { mkdir, writeFile } from 'node:fs/promises';

type Harness = Awaited<ReturnType<typeof fixtureCanvasService>>;
const fixtures: Harness[] = [];
afterEach(async () => { for (const h of fixtures.splice(0)) { await h.close(); await h.remove(); } });
async function setup(options: Parameters<typeof fixtureCanvasService>[0] = {}) { const h = await fixtureCanvasService(options); fixtures.push(h); return h; }
const teach = teachFixtureCanvas;
const caseRequest = (h: Harness, levelId: string, caseId: string, value = fixtureCanvas(levelId)) => h.request(levelId, { kind: 'case', taskSetVersion: '2.0.0', caseId }, value);
async function capture(name: string, value: unknown) { if (!process.env.CANVAS_EVIDENCE_DIR) return; const directory = resolve(process.env.CANVAS_EVIDENCE_DIR); await mkdir(directory, { recursive: true }); await writeFile(join(directory, `${name}.json`), JSON.stringify(value, null, 2)); }

describe('trusted persistent canvas Run and nine public tasks', () => {
  it('runs all 2/3/2/2 tasks, accumulates only this method and evaluates with zero external calls', async () => {
    const h = await setup();
    for (const levelId of CANVAS_LEVEL_IDS) {
      await teach(h, levelId);
      const set = getCanvasTaskSet(levelId)!;
      for (const [index, task] of set.cases.entries()) {
        const run = await h.run(caseRequest(h, levelId, task.caseId));
        expect(run.status, JSON.stringify(run.report?.diagnostics)).toBe('completed');
        expect(run.persistence).toBe('durable');
        const before = h.counts(), result = await h.evaluate(run.runId);
        expect(h.counts()).toEqual(before);
        expect(result.judgment.outcome, JSON.stringify(result.judgment)).toBe('success');
        expect(result.progress.passed).toBe(index + 1);
        expect(result.progress.methodCompleted).toBe(index + 1 === set.cases.length);
        expect(result.progress.levelCompleted).toBe(false); // explicit fixture origin never grants production unlock
        expect(result.judgment.externalCalls).toEqual({ model: 0, tool: 0 });
        await capture(`positive-${task.caseId}`, { fixtureOnly: true, realCalls: { model: 0, webpage: 0, dns: 0 }, run: await h.service.evidence(h.sessionId, FIXTURE_WORKSPACE, run.runId), result, callsBeforeEvaluation: before, callsAfterEvaluation: h.counts() });
        const [a, b] = await Promise.all([h.evaluate(run.runId), h.evaluate(run.runId)]);
        expect(a.judgment).toEqual(result.judgment); expect(b.judgment).toEqual(result.judgment); expect(h.counts()).toEqual(before);
        if (index + 1 < set.cases.length) expect(await h.service.lastPassed(h.sessionId, FIXTURE_WORKSPACE, levelId)).toBeNull();
      }
      const completion = await h.service.lastPassed(h.sessionId, FIXTURE_WORKSPACE, levelId);
      expect(completion?.acceptedCases).toHaveLength(set.cases.length);
      expect(new Set(completion?.acceptedCases.map(c => c.methodHash)).size).toBe(1);
    }
    const db = new DatabaseSync(join(h.directory, 'test.sqlite'));
    expect(db.prepare('SELECT count(*) n FROM accepted').get()?.n).toBe(9);
    expect(db.prepare('SELECT count(*) n FROM completions').get()?.n).toBe(4); db.close();
  });
  it('gates tasks behind trusted teaching and never unlocks on the final teaching round', async () => {
    const h = await setup();
    await expect(h.service.start(h.sessionId, caseRequest(h, 'connect-model', 'connect-explain'))).rejects.toMatchObject({ code: 'TEACHING_REQUIRED' });
    const last = await teach(h, 'connect-model');
    expect(last).toBeTruthy();
    const teaching = await h.service.teachingProgress('connect-model'); expect(teaching.readyForCases).toBe(true);
    expect(await h.service.lastPassed(h.sessionId, FIXTURE_WORKSPACE, 'connect-model')).toBeNull();
    expect((await h.service.levelState(h.sessionId, FIXTURE_WORKSPACE, 'compose-messages')).available).toBe(false);
  });
  it('keeps accepted cases on failure, separates methods, and restores the exact old method progress', async () => {
    const behavior: { answer?: (body: unknown) => string } = {};
    const h = await setup({ behavior }); await teach(h, 'compose-messages');
    const a = await h.run(caseRequest(h, 'compose-messages', 'compose-carry')); expect((await h.evaluate(a.runId)).progress.passed).toBe(1);
    behavior.answer = () => JSON.stringify({ goal: 'Python', sessionsPerWeek: 3, minutesPerSession: 30, activities: ['a', 'b', 'c'] });
    const bad = await h.run(caseRequest(h, 'compose-messages', 'compose-override')); const failure = await h.evaluate(bad.runId);
    expect(failure.judgment.outcome).toBe('failure'); expect(failure.judgment.diagnostics.some(d => d.code === 'PLAN_VALUE')).toBe(true); expect(failure.progress.passed).toBe(1);
    const failedPassedTask = await h.run(caseRequest(h, 'compose-messages', 'compose-carry'));
    behavior.answer = () => 'not JSON';
    const retry = await h.run(caseRequest(h, 'compose-messages', 'compose-carry')); expect((await h.evaluate(retry.runId)).progress.passed).toBe(1);
    const changed = fixtureCanvas('compose-messages'); changed.nodes.find(n => n.kind === 'system.prompt')!.config.text = 'a changed method';
    const compiled = await h.service.compile(h.sessionId, caseRequest(h, 'compose-messages', 'compose-carry', changed));
    if (!compiled.ok) throw Error('compile');
    expect((await h.service.progress(h.sessionId, FIXTURE_WORKSPACE, 'compose-messages', compiled.method.methodHash)).passed).toBe(0);
    expect((await h.service.progress(h.sessionId, FIXTURE_WORKSPACE, 'compose-messages', a.method.methodHash)).passed).toBe(1);
    expect(failedPassedTask.input).toEqual(a.input);
    delete behavior.answer;
    const repaired = await h.run(caseRequest(h, 'compose-messages', 'compose-override')); expect((await h.evaluate(repaired.runId)).progress.passed).toBe(2);
    const transfer = await h.run(caseRequest(h, 'compose-messages', 'compose-transfer')); expect((await h.evaluate(transfer.runId)).progress.methodCompleted).toBe(true);
  });
  it('runs multiple LLMs for exploration but rejects formal single-call bypass and unwired history', async () => {
    const h = await setup(); await teach(h, 'connect-model'); await teach(h, 'compose-messages');
    const multiple = fixtureCanvas('connect-model'); multiple.nodes.push(canvasNode('second', 'llm.call', structuredClone(multiple.nodes.find(n => n.id === 'call')!.config)));
    multiple.edges = multiple.edges.filter(e => e.id !== 'answer'); multiple.edges.push(canvasEdge('serial', 'call', 'text', 'second', 'text'), canvasEdge('second-output', 'second', 'text', 'output', 'text'));
    const run = await h.run(caseRequest(h, 'connect-model', 'connect-explain', multiple)); expect(run.report?.calls.filter(c => c.kind === 'model')).toHaveLength(2);
    expect((await h.evaluate(run.runId)).judgment.diagnostics.map(d => d.code)).toContain('SINGLE_MODEL_REQUIRED');
    const ignored = fixtureCanvas('compose-messages'); ignored.edges = ignored.edges.filter(e => e.id !== 'history-compose');
    const ignoredRun = await h.run(caseRequest(h, 'compose-messages', 'compose-carry', ignored));
    expect((await h.evaluate(ignoredRun.runId)).judgment.diagnostics.map(d => d.code)).toContain('HISTORY_ASSEMBLY_PATH');
  });
  it('makes start idempotent, checks expected identities, and keeps layout and task selection outside method identity', async () => {
    const h = await setup(); await teach(h, 'connect-model');
    const body = caseRequest(h, 'connect-model', 'connect-explain'), before = h.counts();
    const [a, b] = await Promise.all([h.service.start(h.sessionId, body), h.service.start(h.sessionId, body)]); await h.service.drain();
    expect(a.handle.runId).toBe(b.handle.runId); expect(h.counts().model - before.model).toBe(1);
    const run = await h.service.getRun(h.sessionId, FIXTURE_WORKSPACE, a.handle.runId);
    await expect(h.service.evaluate(h.sessionId, run.runId, { canvasVersion: '2.0.0', workspaceId: FIXTURE_WORKSPACE, methodHash: `sha256:${'0'.repeat(64)}`, input: run.input, requestId: randomUUID(), editorState: fixtureEditor })).rejects.toMatchObject({ code: 'METHOD_MISMATCH' });
    const second = await h.service.compile(h.sessionId, caseRequest(h, 'connect-model', 'connect-steps'));
    if (!second.ok) throw Error('compile'); expect(second.method.methodHash).toBe(run.method.methodHash); expect(second.inputIdentity).not.toEqual(run.input);
    expect((await h.service.latest(h.sessionId, FIXTURE_WORKSPACE, caseRequest(h, 'connect-model', 'connect-steps'))).run).toBeNull();
    expect((await h.service.latest(h.sessionId, FIXTURE_WORKSPACE, caseRequest(h, 'connect-model', 'connect-explain'))).run?.runId).toBe(run.runId);
    await expect(h.service.evaluate(h.sessionId, run.runId, { canvasVersion: '2.0.0', workspaceId: FIXTURE_WORKSPACE, methodHash: run.method.methodHash, input: second.inputIdentity, requestId: randomUUID(), editorState: fixtureEditor })).rejects.toMatchObject({ code: 'INPUT_MISMATCH' });
    const editor = { ...fixtureEditor, positions: { current: { x: 100, y: 200 } } };
    expect((await h.evaluate(run.runId, editor)).judgment.outcome).toBe('success');
    const secondRun = await h.run(caseRequest(h, 'connect-model', 'connect-steps')); const completed = await h.evaluate(secondRun.runId, editor);
    expect(completed.completion?.editorState).toEqual(editor);
    const stale = { ...body, target: { kind: 'case', taskSetVersion: '1.0.0', caseId: 'connect-explain' } } satisfies CanvasStartRequest;
    await expect(h.service.start(h.sessionId, stale)).rejects.toMatchObject({ code: 'TASK_VERSION_MISMATCH' });
  });
  it('rejects wrong answers or missing mechanisms in each of the nine public cases without evaluation calls', async () => {
    const behavior: FixtureBehavior = {};
    const h = await setup({ behavior });
    for (const levelId of CANVAS_LEVEL_IDS) {
      behavior.answer = undefined; delete behavior.toolUrl; await teach(h, levelId);
      for (const task of getCanvasTaskSet(levelId)!.cases) {
        let value = fixtureCanvas(levelId);
        if (levelId === 'build-loop') value = fixtureUnrolledGraph(task.caseId === 'loop-two-pages' ? 2 : 3);
        else if (levelId === 'call-tools') behavior.toolUrl = task.caseId === 'tool-introduction' ? 'https://docs.python.org/3/tutorial/floatingpoint.html' : 'https://docs.python.org/3/tutorial/introduction.html';
        else behavior.answer = () => levelId === 'connect-model' ? '' : JSON.stringify({ goal: 'Java', sessionsPerWeek: 3, minutesPerSession: 30, activities: ['a', 'b', 'c'] });
        const run = await h.run(caseRequest(h, levelId, task.caseId, value));
        expect(run.status, JSON.stringify(run.report?.diagnostics)).toBe('completed');
        const before = h.counts(), result = await h.evaluate(run.runId); expect(result.judgment.outcome).toBe('failure'); expect(result.progress.passed).toBe(0); expect(h.counts()).toEqual(before);
        if (levelId === 'build-loop') { expect(result.judgment.diagnostics.map(d => d.code)).toContain('LOOP_BACKEDGE_REQUIRED'); expect(run.report?.outputs.result).toContain('cards'); }
        await capture(`negative-${task.caseId}`, { fixtureOnly: true, realCalls: { model: 0, webpage: 0, dns: 0 }, run: await h.service.evidence(h.sessionId, FIXTURE_WORKSPACE, run.runId), result, callsBeforeEvaluation: before, callsAfterEvaluation: h.counts() });
      }
    }
  });
  it('detects forged call associations and absent transport proof, while persistent authentication rejects uploaded edits', async () => {
    const h = await setup(); await teach(h, 'build-loop');
    const run = await h.run(caseRequest(h, 'build-loop', 'loop-two-pages'));
    const saved = await h.store.get(run.runId); if (!saved?.payload) throw Error('payload');
    const forged = structuredClone(saved.payload); forged.evidence.toolCalls[0]!.result.tool_call_id = 'invented-tool-call';
    expect(gradeCanvasRun(forged, getCanvasTaskSet('build-loop')!.cases[0]!).diagnostics.map(d => d.code)).toContain('TOOL_SOURCE_INVALID');
    const missing = structuredClone(saved.payload); missing.calls = missing.calls.filter(c => c.record.kind !== 'tool');
    expect(gradeCanvasRun(missing, getCanvasTaskSet('build-loop')!.cases[0]!).outcome).toBe('inconclusive');
    expect((await h.evaluate(run.runId)).judgment.outcome).toBe('success');
  });
  it('retains complete long tool bodies for round-two continuation and all three-page loop context', async () => {
    const h = await setup({ behavior: { pageTextCharacters: 45_000 } }); await teach(h, 'build-loop');
    const run = await h.run(caseRequest(h, 'build-loop', 'loop-three-pages'));
    expect(run.status, JSON.stringify(run.report?.diagnostics)).toBe('completed'); expect((await h.evaluate(run.runId)).judgment.outcome).toBe('success');
    const bodySizes = h.requests.filter(r => r.body).map(r => Buffer.byteLength(JSON.stringify(r.body)));
    expect(Math.max(...bodySizes)).toBeGreaterThan(130_000); expect(Math.max(...bodySizes)).toBeLessThan(512 * 1024);
    const saved = await h.store.get(run.runId); expect(saved?.payload?.evidence.toolCalls).toHaveLength(3);
    for (const call of saved!.payload!.evidence.toolCalls) if (call.result.status === 'success') expect(JSON.stringify(call.result.value).length).toBeGreaterThan(45_000);
    await capture('long-three-page-capacity', { fixtureOnly: true, realCalls: { model: 0, webpage: 0, dns: 0 }, inputLimit: run.method.limits.maxInputCodePoints, contextLimit: run.method.limits.maxContextCodePoints, bodySizes, largestBodyBytes: Math.max(...bodySizes), modelCalls: saved!.payload!.evidence.modelCalls.length, toolBodyLengths: saved!.payload!.evidence.toolCalls.map(call => call.result.status === 'success' ? JSON.stringify(call.result.value).length : 0), actualBackEdges: saved!.payload!.evidence.controlEdges.filter(edge => edge.backEdge), output: run.report?.outputs.result });
  });
});
