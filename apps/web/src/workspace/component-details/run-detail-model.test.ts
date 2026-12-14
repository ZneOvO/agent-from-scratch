import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mkdir, writeFile } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { getCanvasTaskSet } from '../../../../../packages/levels/src/canvas-tasks';
import { fixtureCanvasService, fixtureCanvas, fixtureEditor, teachFixtureCanvas, FIXTURE_WORKSPACE, canvasNode } from '../../../../../tests/fixtures/canvas';
import type { FixtureBehavior } from '../../../../../tests/fixtures/canvas';
import type { CanvasEvidenceView } from '../canvas-api';
import { buildRunDetailModel, attemptScope } from './run-detail-model';
import type { DetailReadState, DetailScope } from './run-detail-model';

const behavior: FixtureBehavior = {};
let h: Awaited<ReturnType<typeof fixtureCanvasService>>, completed: CanvasEvidenceView, failed: CanvasEvidenceView, cancelled: CanvasEvidenceView;
function scopeFor(view: CanvasEvidenceView): DetailScope { return { canvasVersion: '2.0.0', workspaceId: view.run.workspaceId, levelId: view.run.levelId, scope: attemptScope(view.run.target), origin: view.run.origin }; }
function read(view: CanvasEvidenceView): DetailReadState { return { scope: scopeFor(view), phase: 'ready', run: view.run, evidence: view.evidence, evidenceState: view.evidence ? 'available' : 'missing', message: null }; }
function model(view: CanvasEvidenceView, nodeId = 'call') { return buildRunDetailModel({ nodeId, document: { graph: view.run.method.canonicalSolution, editorState: fixtureEditor }, scope: scopeFor(view), read: read(view), currentMethodHash: view.run.method.methodHash, currentInput: view.run.input }); }
beforeAll(async () => {
  h = await fixtureCanvasService({ behavior });
  await teachFixtureCanvas(h, 'build-loop');
  const success = await h.run(h.request('build-loop', { kind: 'case', taskSetVersion: '2.0.0', caseId: 'loop-three-pages' }));
  completed = await h.service.evidence(h.sessionId, FIXTURE_WORKSPACE, success.runId);
  const failureGraph = fixtureCanvas('build-loop'); failureGraph.nodes.find(n => n.id === 'tool')!.config.maxRequests = 1;
  const failure = await h.run(h.request('build-loop', { kind: 'teaching', round: 3, currentInput: String(getCanvasTaskSet('build-loop')!.cases[1]!.input.task.currentInput), history: [] }, failureGraph));
  failed = await h.service.evidence(h.sessionId, FIXTURE_WORKSPACE, failure.runId);
  let release!: () => void; behavior.hold = new Promise<void>(resolve => { release = resolve; });
  const before = h.counts().model, start = await h.service.start(h.sessionId, h.request('build-loop', { kind: 'case', taskSetVersion: '2.0.0', caseId: 'loop-two-pages' }));
  for (let i = 0; i < 100 && h.counts().model === before; i++) await new Promise(resolve => setTimeout(resolve, 5));
  const stopping = h.service.cancel(h.sessionId, FIXTURE_WORKSPACE, start.handle.runId); release(); await stopping; delete behavior.hold;
  cancelled = await h.service.evidence(h.sessionId, FIXTURE_WORKSPACE, start.handle.runId);
  if (process.env.CANVAS_DETAILS_EVIDENCE_DIR) {
    const directory = resolve(process.env.CANVAS_DETAILS_EVIDENCE_DIR); await mkdir(directory, { recursive: true });
    await writeFile(join(directory, 'real-service-fixture.json'), JSON.stringify({ fixtureOnly: true, external: { model: 0, webpage: 0 }, counts: h.counts(), completed, failed, cancelled }, null, 2));
  }
  // The first webpage read loads jsdom lazily, so that cost now lands inside this hook.
}, 60_000);
afterAll(async () => { await h?.close(); await h?.remove(); });
describe('RunDetailModel from the real service/runtime fixture evidence', () => {
  it('preserves three ordered model activations, projection roles and multiple tools by request ID', () => {
    expect(completed.run.status).toBe('completed'); const detail = model(completed);
    expect(detail.activations).toHaveLength(3); expect(detail.activations.map(a => a.ordinal)).toEqual([1, 2, 3]);
    for (const activation of detail.activations) {
      const actual = completed.evidence!.activations.find(a => a.activationId === activation.activationId)!;
      expect(activation.inputs).toEqual(actual.inputs); expect(activation.outputs).toEqual(actual.outputs);
      expect(activation.modelCalls).toEqual(completed.evidence!.modelCalls.filter(c => c.activationId === actual.activationId));
      expect(activation.records.every(c => c.activationId === actual.activationId && c.runId === completed.run.runId)).toBe(true);
    }
    const history = model(completed, 'history'); expect(new Set(history.activations.map(a => a.runtimeNodeId)).size).toBeGreaterThan(1); expect(new Set(history.activations.map(a => a.role)).size).toBeGreaterThan(1);
    const tool = model(completed, 'tool'); expect(tool.activations).toHaveLength(2); expect(tool.activations[0]!.toolCalls).toHaveLength(2);
    for (const activation of tool.activations) for (const call of activation.toolCalls) expect(call.result?.tool_call_id).toBe(call.invocation.request.id);
  });
  it('distinguishes failed input without output, cancelled partial results, confirmed non-execution and unavailable evidence', () => {
    expect(failed.run.status).toBe('failed'); const failure = model(failed, 'tool'); expect(failure.activations).toHaveLength(1);
    expect(failure.activations[0]!.inputs).toEqual(failed.evidence!.activations.find(a => a.activationId === failure.activations[0]!.activationId)!.inputs);
    expect(Object.keys(failure.activations[0]!.inputs).length).toBeGreaterThan(0); expect(failure.activations[0]!.outputs).toBeNull(); expect(failure.activations[0]!.status).toBe('failed');
    expect(cancelled.run.status).toBe('cancelled'); expect(model(cancelled).activations[0]!.outputs).toBeNull();
    expect(model(cancelled, 'current').activations[0]!.outputs).not.toBeNull(); expect(model(cancelled, 'output').status).toBe('not-executed');
    expect(model({ ...cancelled, evidence: null }, 'output').status).toBe('unavailable');
  });
  it('keeps the frozen snapshot after invalid graph/input edits and gives a new same-kind instance no old output', async () => {
    const frozen = JSON.stringify(completed.run), changed = fixtureCanvas('build-loop');
    changed.edges = []; changed.nodes.find(n => n.id === 'call')!.config.maxOutputTokens = 128; changed.nodes.push(canvasNode('new-call', 'llm.call', changed.nodes.find(n => n.id === 'call')!.config));
    const input = { nodeId: 'call', document: { graph: changed, editorState: fixtureEditor }, scope: scopeFor(completed), read: read(completed), currentTarget: { kind: 'teaching' as const, round: 3, currentInput: 'changed', history: [] } };
    const detail = buildRunDetailModel(input); expect(detail.difference).toBe('different'); expect(detail.configuration?.node?.config.maxOutputTokens).toBe(2048);
    expect(buildRunDetailModel({ ...input, nodeId: 'new-call' }).status).toBe('node-absent'); expect(JSON.stringify(completed.run)).toBe(frozen);
    const before = h.counts(), progress = await h.service.progress(h.sessionId, FIXTURE_WORKSPACE, 'build-loop', completed.run.method.methodHash);
    const latest = await h.service.latestAttempt(h.sessionId, scopeFor(completed)); expect(latest.run?.runId).toBe(completed.run.runId);
    expect((await h.service.compile(h.sessionId, h.request('build-loop', completed.run.target, changed))).ok).toBe(false);
    expect((await h.service.latestAttempt(h.sessionId, scopeFor(completed))).run?.method).toEqual(completed.run.method);
    for (const record of completed.run.report!.calls) { const content = await h.service.content(h.sessionId, FIXTURE_WORKSPACE, completed.run.runId, record.requestRef.contentId); expect(content?.ref).toEqual(record.requestRef); }
    expect(h.counts()).toEqual(before); expect(await h.service.progress(h.sessionId, FIXTURE_WORKSPACE, 'build-loop', completed.run.method.methodHash)).toEqual(progress);
  });
  it('rejects cross-Run evidence and mismatched tool request IDs without positional pairing', () => {
    const wrong = { ...completed, evidence: failed.evidence }; expect(model(wrong).status).toBe('unavailable');
    const reversed = structuredClone(completed); reversed.evidence!.toolCalls.reverse();
    const calls = model(reversed, 'tool').activations.flatMap(a => a.toolCalls); expect(calls.every(c => c.invocation.request.id === c.result?.tool_call_id)).toBe(true);
    reversed.evidence!.toolCalls[0]!.result.tool_call_id = 'foreign-request';
    expect(model(reversed, 'tool').activations.flatMap(a => a.toolCalls).find(c => c.identityError)?.result).toBeNull();
    const detail = buildRunDetailModel({ nodeId: 'call', document: { graph: fixtureCanvas('build-loop'), editorState: fixtureEditor }, read: read(completed), scope: { ...scopeFor(completed), workspaceId: 'other' } }); expect(detail.run).toBeNull();
  });
  it('selects newest failure/stopped attempt in its own scope, and skips a reservation that never started', async () => {
    expect((await h.service.latestAttempt(h.sessionId, scopeFor(failed))).run?.runId).toBe(failed.run.runId);
    expect((await h.service.latestAttempt(h.sessionId, scopeFor(cancelled))).run?.runId).toBe(cancelled.run.runId);
    const request = h.request('build-loop', cancelled.run.target); request.bindingRefs[0]!.generation = 99999;
    await expect(h.service.start(h.sessionId, request)).rejects.toMatchObject({ code: 'BINDING_CHANGED' });
    expect((await h.service.latestAttempt(h.sessionId, scopeFor(cancelled))).run?.runId).toBe(cancelled.run.runId);
  });
  it('reads a truly interrupted attempt after process death as missing evidence, with no fallback or redispatch', async () => {
    const separate = await fixtureCanvasService(); await separate.close();
    try {
      const result = await promisify(execFile)(process.execPath, ['--import', 'tsx', resolve('tests/fixtures/canvas-crash-child.ts'), separate.directory, 'before-evidence', 'start', ''], { cwd: process.cwd(), timeout: 20_000 }).then(() => 0, (error: { code: number }) => error.code);
      expect(result).toBe(77);
      const reopened = await fixtureCanvasService({ directory: separate.directory });
      try {
        const scope: DetailScope = { canvasVersion: '2.0.0', workspaceId: FIXTURE_WORKSPACE, origin: 'test', levelId: 'connect-model', scope: { kind: 'teaching', round: 1 } };
        const latest = await reopened.service.latestAttempt(reopened.sessionId, scope); expect(latest.run?.status).toBe('interrupted');
        const evidence = await reopened.service.evidence(reopened.sessionId, FIXTURE_WORKSPACE, latest.run!.runId);
        expect(evidence.evidence).toBeNull(); expect(model(evidence).status).toBe('unavailable'); expect(model(evidence).message).toContain('无法确认'); expect(reopened.counts()).toEqual({ model: 0, tool: 0 });
        const db = new DatabaseSync(join(separate.directory, 'test.sqlite')); expect(db.prepare('SELECT count(*) n FROM judgments').get()?.n).toBe(0); db.close();
        if (process.env.CANVAS_DETAILS_EVIDENCE_DIR) await writeFile(join(resolve(process.env.CANVAS_DETAILS_EVIDENCE_DIR), 'interrupted-fixture.json'), JSON.stringify({ processExitCode: result, external: { model: 0, webpage: 0 }, afterRestartCounts: reopened.counts(), ...evidence }, null, 2));
      } finally { await reopened.close(); }
    } finally { await separate.remove(); }
  });
});
