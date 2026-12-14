import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';
import { cp, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { CANVAS_CURRENT_BUDGET, CANVAS_LEGACY_BUDGET, CanvasGraphSchema } from '@agent-learning/contracts';
import { CanvasCompileRequestSchema, CanvasStartRequestSchema } from '../../apps/server/src/canvas/protocol';
import { CanvasStore } from '../../apps/server/src/canvas/storage';
import { fixtureCanvasService, FIXTURE_WORKSPACE } from '../fixtures/canvas';
import { compile } from '../../packages/authoring/src';
import { createCapabilityRegistry } from '../../packages/capabilities/src';
import { importBuildLoopExecution, sessionRoundReference, sessionControlRules, sessionFixedInput } from '../../packages/levels/src';
import { historicalEvaluationBarrier, evaluationBarrier } from '../../apps/web/src/workspace/attempt-state';
import { RunDetailReader, attemptScope } from '../../apps/web/src/workspace/component-details';

const baseline = process.env.SINGLETON_BASELINE_FIXTURE, root = process.env.SINGLETON_EVIDENCE_ROOT;
const observations: unknown[] = [], closers: (() => Promise<void>)[] = [];
afterEach(async () => { for (const close of closers.splice(0).reverse()) await close(); });
afterAll(async () => { if (root) await writeFile(join(root, 'service-evidence.json'), JSON.stringify({ baseline, observations }, null, 2)); });
const vectors = async (source = baseline!) => JSON.parse(await readFile(join(source, 'canvas-vectors.json'), 'utf8'));
async function setup(source = baseline!) {
  const path = await mkdtemp(join(root!, 'service-'));
  await cp(join(source, 'canvas-store'), path, { recursive: true });
  const h = await fixtureCanvasService({ directory: path }); closers.push(() => h.close()); return h;
}
function signedRows(path: string) { const db = new DatabaseSync(join(path, 'test.sqlite')); try { return createHash('sha256').update(JSON.stringify(db.prepare('SELECT snapshot,snapshot_tag,payload,receipt,tag FROM runs ORDER BY intent_id').all())).digest('hex'); } finally { db.close(); } }

describe.skipIf(!baseline || !root)('e954 original signed duplicate graphs', () => {
  it('retains the original explicit double-output run and both generic finishes; original ambiguous L5 import still refuses it', async () => {
    const source = join(root!, 'baseline-v1'), h = await setup(source), v = (await vectors(source))[3], before = signedRows(h.directory);
    const compiled = await h.service.compile(h.sessionId, v.request);
    expect(compiled.ok).toBe(false); expect(compiled.diagnostics.map(d => d.nodeId).sort()).toEqual(['legacy-output', 'output']);
    await expect(h.service.start(h.sessionId, { ...v.request, requestId: randomUUID(), budgetPolicy: CANVAS_LEGACY_BUDGET })).rejects.toMatchObject({ code: 'CANVAS_COMPILE' });
    expect((await h.evaluate(v.runId)).judgment.outcome).toBe('success');
    const restored = await h.service.lastPassedExecution(h.sessionId, FIXTURE_WORKSPACE, v.levelId);
    expect(restored).toEqual(v.completion);
    expect(restored.execution!.program.agents[0]!.flow.nodes.filter(n => n.kind === 'finish')).toHaveLength(2);
    expect(() => importBuildLoopExecution(restored.execution!.solution)).toThrow('无法唯一定位');
    expect(signedRows(h.directory)).toBe(before); expect(h.counts()).toEqual({ model: 0, tool: 0 });
    observations.push({ kind: 'explicit-multiple-output', runId: v.runId, methodHash: v.run.method.methodHash, originalL5Ambiguity: 'retained', signedRows: before, calls: h.counts() });
  });
  it('public compile/start reject every singleton with absent/legacy/current policies before reserve, despite claimed historical status', async () => {
    const h = await setup(), reserve = vi.spyOn(h.store, 'reserve');
    for (const v of await vectors()) for (const policy of [undefined, CANVAS_LEGACY_BUDGET, CANVAS_CURRENT_BUDGET]) {
      expect(CanvasGraphSchema.parse(v.request.graph)).toEqual(v.request.graph);
      const body = { ...v.request, requestId: randomUUID(), ...(policy ? { budgetPolicy: policy } : {}), skipSingletonValidation: true, history: true };
      const checked = await h.service.compile(h.sessionId, body);
      expect(checked.ok).toBe(false); expect(checked.diagnostics).toHaveLength(2);
      expect(checked.diagnostics.every(d => d.code === 'TEACHING_SINGLETON' && d.nodeId)).toBe(true);
      await expect(h.service.start(h.sessionId, body)).rejects.toMatchObject({ code: 'CANVAS_COMPILE', diagnostics: checked.diagnostics });
      const publicCompile = { canvasVersion: '2.0.0', workspaceId: FIXTURE_WORKSPACE, levelId: v.levelId, graph: body.graph, target: body.target, maxModelCalls: 4 };
      for (const patch of [{ skipSingletonValidation: true }, { history: true }, { canvasVersion: '1.0.0' }, { authenticatedHistory: v.runId }]) {
        expect(CanvasCompileRequestSchema.safeParse({ ...publicCompile, ...patch }).success).toBe(false);
        expect(CanvasStartRequestSchema.safeParse({ ...v.request, ...patch }).success).toBe(false);
      }
      observations.push({ kind: 'public-rejection', level: v.levelId, policy: policy ?? 'absent', diagnostics: checked.diagnostics });
    }
    expect(reserve).not.toHaveBeenCalled(); expect(h.counts()).toEqual({ model: 0, tool: 0 });
  });
  it('reads/evaluates frozen Run and restores exact completions without new execution; L5 still compiles duplicated definitions and two saves/takes', async () => {
    const h = await setup(), before = signedRows(h.directory);
    for (const v of await vectors()) {
      const original = await h.service.getRun(h.sessionId, FIXTURE_WORKSPACE, v.runId);
      expect(original.method).toEqual(v.run.method); expect(original.receipt).toEqual(v.run.receipt);
      expect(original.editorState).toEqual(v.request.editorState);
      const reader = new RunDetailReader({ latestAttempt: q => h.service.latestAttempt(h.sessionId, q), evidence: id => h.service.evidence(h.sessionId, FIXTURE_WORKSPACE, id), content: async () => { throw Error('unused'); } });
      await reader.select({ canvasVersion: '2.0.0', workspaceId: FIXTURE_WORKSPACE, origin: 'test', levelId: v.levelId, scope: attemptScope(original.target) });
      expect(historicalEvaluationBarrier(original, false, reader.getSnapshot())).toBe('');
      expect(evaluationBarrier(original, { ok: false, diagnostics: [] }, false, reader.getSnapshot())).toContain('方法或输入');
      for (const patch of [{ status: 'failed' as const }, { persistence: 'pending' as const }, { workspaceId: randomUUID() }]) expect(historicalEvaluationBarrier({ ...original, ...patch }, false, reader.getSnapshot())).not.toBe('');
      expect(historicalEvaluationBarrier(original, true, reader.getSnapshot())).not.toBe('');
      const grade = await h.service.evaluate(h.sessionId, v.runId, { canvasVersion: '2.0.0', workspaceId: FIXTURE_WORKSPACE, methodHash: original.method.methodHash, input: original.input, requestId: randomUUID(), editorState: original.editorState });
      expect(grade.judgment.outcome).toBe('success'); expect(grade.progress.methodHash).toBe(original.method.methodHash);
      const restored = await h.service.lastPassedExecution(h.sessionId, FIXTURE_WORKSPACE, v.levelId);
      expect(restored).toEqual(v.completion);
      if (v.levelId === 'build-loop') {
        const imported = importBuildLoopExecution(restored.execution!.solution);
        expect(imported.agents[0]!.flow.nodes.filter(n => n.kind === 'tools.define')).toHaveLength(2);
        const session = sessionRoundReference(imported, 5), flow = session.agents[0]!.flow;
        expect(flow.nodes.filter(n => n.kind === 'session.save')).toHaveLength(2);
        expect(flow.nodes.filter(n => n.kind === 'session.takeSupplements')).toHaveLength(2);
        const compiled = compile(session, sessionControlRules(5), createCapabilityRegistry(), { fixedInput: sessionFixedInput() });
        expect(compiled.ok, JSON.stringify(compiled.diagnostics)).toBe(true);
      }
      observations.push({ kind: 'authenticated-history', level: v.levelId, runId: v.runId, methodHash: original.method.methodHash, grade: grade.judgment, completionUnchanged: true });
    }
    expect(h.counts()).toEqual({ model: 0, tool: 0 }); expect(signedRows(h.directory)).toBe(before);
    observations.push({ kind: 'signed-run-bytes', before, after: signedRows(h.directory), calls: h.counts() });
  });
  it('rejects method/input/scope forgery and partial data, then detects original signature tampering without resigning', async () => {
    const h = await setup(), v = (await vectors())[3], original = await h.service.getRun(h.sessionId, FIXTURE_WORKSPACE, v.runId);
    const body = { canvasVersion: '2.0.0' as const, workspaceId: FIXTURE_WORKSPACE, methodHash: original.method.methodHash, input: original.input, requestId: randomUUID(), editorState: original.editorState };
    await expect(h.service.evaluate(h.sessionId, v.runId, { ...body, methodHash: 'forged' })).rejects.toMatchObject({ code: 'METHOD_MISMATCH' });
    await expect(h.service.evaluate(h.sessionId, v.runId, { ...body, input: { kind: 'teaching', inputDigest: 'sha256:' + '0'.repeat(64) } })).rejects.toMatchObject({ code: 'INPUT_MISMATCH' });
    await expect(h.service.getRun(h.sessionId, randomUUID(), v.runId)).rejects.toThrow();
    await expect(CanvasStore.open({ ...h.storeOptions, workspaceId: randomUUID() })).rejects.toMatchObject({ code: 'WORKSPACE_SCOPE' });
    const db = new DatabaseSync(join(h.directory, 'test.sqlite'));
    const row = db.prepare('SELECT snapshot,payload,receipt,tag,status FROM runs WHERE run_id=?').get(v.runId)!;
    db.prepare("UPDATE runs SET status='failed',payload=NULL,receipt=NULL,tag=NULL WHERE run_id=?").run(v.runId);
    await expect(h.service.evaluate(h.sessionId, v.runId, body)).rejects.toMatchObject({ code: 'RUN_NOT_EVALUABLE' });
    db.prepare('UPDATE runs SET status=?,payload=?,receipt=?,tag=? WHERE run_id=?').run(String(row.status), String(row.payload), String(row.receipt), String(row.tag), v.runId);
    const snapshot = JSON.parse(String(row.snapshot)); snapshot.sourceMap.nodes[0].userNodeId = 'forged';
    db.prepare('UPDATE runs SET snapshot=? WHERE run_id=?').run(JSON.stringify(snapshot), v.runId); db.close();
    await expect(h.service.evaluate(h.sessionId, v.runId, body)).rejects.toMatchObject({ code: 'EVIDENCE_INVALID' });
    expect(h.counts()).toEqual({ model: 0, tool: 0 });
    observations.push({ kind: 'negative-identities', method: 'METHOD_MISMATCH', input: 'INPUT_MISMATCH', scope: 'WORKSPACE_SCOPE', partial: 'RUN_NOT_EVALUABLE', signature: 'EVIDENCE_INVALID', calls: h.counts() });
  });
});
