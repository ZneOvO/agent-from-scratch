import { afterAll, afterEach, describe, expect, it } from 'vitest';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join, resolve, sep } from 'node:path';
import { tmpdir } from 'node:os';
import { createHash, randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { CANVAS_CURRENT_BUDGET, CANVAS_LEGACY_BUDGET, SESSION_CURRENT_BUDGET, SESSION_LEGACY_BUDGET, SessionArchiveSchema, SessionCompilationRequestSchema, SessionConfigurationSnapshotSchema, SessionSubmissionResponseSchema, SolutionSpecSchema, SubmitSessionWorksRequestSchema } from '@agent-learning/contracts';
import { fixtureCanvasService, FIXTURE_WORKSPACE, FIXTURE_RECEIPT_KEY } from '../fixtures/canvas';
import { submissionApplicationFixture } from '../fixtures/level05/submission-application';
import { CanvasCompileRequestSchema } from '../../apps/server/src/canvas/protocol';
import { CanvasStore } from '../../apps/server/src/canvas/storage';
import { canvasBudgetLimits, canvasPolicyForLimits, importBuildLoopExecution } from '../../packages/levels/src';
import { createSessionSubmissionService } from '../../packages/levels/server';
import { configurationFingerprint } from '../../packages/authoring/src';

const baseline = process.env.BUDGET_BASELINE_FIXTURE;
const observations: unknown[] = [];
afterAll(async () => { if (process.env.BUDGET_COMPAT_EVIDENCE) await writeFile(process.env.BUDGET_COMPAT_EVIDENCE, JSON.stringify({ baseline, observations }, null, 2)); });
const cleanups: (() => Promise<unknown>)[] = [];
afterEach(async () => { for (const close of cleanups.splice(0).reverse()) await close(); });
async function directory() { const path = await mkdtemp(join(tmpdir(), 'budget-compat-')); cleanups.push(async () => { if (!resolve(path).startsWith(resolve(tmpdir()) + sep) || !path.includes('budget-compat-')) throw Error('Unsafe fixture cleanup'); await rm(path, {recursive:true,force:true}); }); return path; }
const read = async (path: string) => JSON.parse(await readFile(join(baseline!,path),'utf8'));
const digest = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex');
function signedRows(path: string) { const db = new DatabaseSync(join(path,'test.sqlite')); try { return digest(db.prepare('SELECT snapshot,snapshot_tag,payload,receipt,tag FROM runs ORDER BY intent_id').all()); } finally { db.close(); } }

describe('scoped output budget whitelist', () => {
  it('changes only output tokens, retains all other dimensions and rejects widened historic limits', () => {
    for (const levelId of ['connect-model','compose-messages','call-tools','build-loop']) {
      for (const calls of [2,4,6]) {
        const legacy = canvasBudgetLimits(levelId,calls,CANVAS_LEGACY_BUDGET), current = canvasBudgetLimits(levelId,calls,CANVAS_CURRENT_BUDGET);
        expect(current).toEqual({...legacy,maxOutputTokens:8192});
        expect(canvasPolicyForLimits(levelId,legacy)).toBe(CANVAS_LEGACY_BUDGET);
        expect(canvasPolicyForLimits(levelId,current)).toBe(CANVAS_CURRENT_BUDGET);
        for (const field of ['maxDurationMs','maxContextCodePoints','modelTimeoutMs','maxToolCalls'] as const) expect(()=>canvasPolicyForLimits(levelId,{...legacy,[field]:legacy[field]+1})).toThrow();
      }
    }
    expect(()=>canvasBudgetLimits('connect-model',7,CANVAS_CURRENT_BUDGET)).toThrow();
  });
});

// These tests intentionally consume original old-code signatures. They do not generate
// or resign historical evidence. See scripts/budget-baseline.mjs and the provenance index.
describe.skipIf(!baseline)('ca08e4b signed fixtures across upgrade', () => {
  it('preserves all four exact identities, evaluates old pending runs without calls, and restores/exports L4', async () => {
    const path = await directory(); await cp(join(baseline!,'canvas-store'),path,{recursive:true});
    const before = signedRows(path), h = await fixtureCanvasService({directory:path}); cleanups.push(()=>h.close());
    const vectors = await read('canvas-vectors.json');
    for (const vector of vectors) {
      const request = CanvasCompileRequestSchema.parse(Object.fromEntries(Object.entries(vector.request).filter(([key])=>!['requestId','editorState','bindingRefs'].includes(key))));
      const compiled = await h.service.compile(h.sessionId,request);
      expect(compiled).toEqual(vector.compiled);
      observations.push({ kind:'original-canvas-identity', levelId:vector.levelId, methodHash:vector.compiled.method.methodHash, limits:vector.compiled.method.limits, originalRunId:vector.runId });
      expect(h.counts()).toEqual({model:0,tool:0});
      const result = await h.evaluate(vector.runId);
      expect(result.judgment.outcome).toBe('success');
      expect(h.counts()).toEqual({model:0,tool:0});
      const restored = await h.service.lastPassedExecution(h.sessionId,FIXTURE_WORKSPACE,vector.levelId);
      expect(restored).toEqual(vector.completion);
      if (vector.levelId === 'build-loop') {
        expect(restored.completion!.method.limits.maxModelCalls).toBe(5);
        expect(canvasPolicyForLimits(vector.levelId,restored.completion!.method.limits)).toBe(CANVAS_LEGACY_BUDGET);
        const imported = importBuildLoopExecution(restored.execution!.solution);
        expect(imported.agents[0]!.flow.nodes.filter(n=>n.kind==='llm.call').map(n=>n.config.maxOutputTokens)).toEqual(restored.execution!.solution.agents[0]!.flow.nodes.filter(n=>n.kind==='llm.call').map(n=>n.config.maxOutputTokens));
      }
    }
    expect(signedRows(path)).toBe(before);
  });
  it('refuses unknown/cross-scope policies and client limits; sends 8192 and rejects 8193', async () => {
    const path = await directory(); await cp(join(baseline!,'canvas-store'),path,{recursive:true});
    const h = await fixtureCanvasService({directory:path}); cleanups.push(()=>h.close());
    for (const vector of await read('canvas-vectors.json')) {
      const current = h.request(vector.levelId, vector.request.target, vector.request.graph);
      current.budgetPolicy = CANVAS_CURRENT_BUDGET;
      current.maxModelCalls = vector.request.maxModelCalls;
      for (const node of current.graph.nodes.filter(n=>n.kind==='llm.call')) node.config.maxOutputTokens=8192;
      const before = h.requests.length, executed = await h.run(current);
      expect(executed.status).toBe('completed');
      const sent = h.requests.slice(before).filter(r=>r.method==='POST');
      expect(sent.length).toBeGreaterThan(0);
      for (const item of sent) expect(item.body).toMatchObject({max_tokens:8192});
      observations.push({ kind:'actual-canvas-wire', levelId:vector.levelId, legacyCap:canvasBudgetLimits(vector.levelId,current.maxModelCalls).maxOutputTokens, policy:current.budgetPolicy, runId:executed.runId, methodHash:executed.method.methodHash, requests:sent.map(item=>({ url:item.url, method:item.method, body:item.body })) });
      current.graph.nodes.find(n=>n.kind==='llm.call')!.config.maxOutputTokens=8193;
      expect((await h.service.compile(h.sessionId,current)).ok).toBe(false);
    }
    const request = h.request('connect-model',{kind:'teaching',round:1,currentInput:'hello',history:[]});
    request.budgetPolicy = CANVAS_CURRENT_BUDGET;
    request.graph.nodes.find(n=>n.kind==='llm.call')!.config.maxOutputTokens = 8192;
    const run = await h.run(request);
    expect(run.status).toBe('completed');
    expect(h.requests.find(r=>r.method==='POST')!.body).toMatchObject({max_tokens:8192});
    request.graph.nodes.find(n=>n.kind==='llm.call')!.config.maxOutputTokens = 8193;
    expect((await h.service.compile(h.sessionId,request)).ok).toBe(false);
    const base = {canvasVersion:request.canvasVersion,workspaceId:request.workspaceId,levelId:request.levelId,graph:request.graph,target:request.target,maxModelCalls:4};
    for (const patch of [{budgetPolicy:'invented'}, {budgetPolicy:SESSION_CURRENT_BUDGET}, {limits:{maxOutputTokens:8192}}, {maxModelCalls:7}, {maxDurationMs:600000}, {maxContextCodePoints:999999}]) expect(CanvasCompileRequestSchema.safeParse({...base,...patch}).success).toBe(false);
  });
  it('authenticates original snapshots before matching limits and rejects forged or foreign storage', async () => {
    const path = await directory(); await cp(join(baseline!,'canvas-store'),path,{recursive:true});
    await expect(CanvasStore.open({directory:path,workspaceId:randomUUID(),origin:'test',receiptKey:FIXTURE_RECEIPT_KEY})).rejects.toMatchObject({code:'WORKSPACE_SCOPE'});
    await cp(join(path,'test.sqlite'),join(path,'real.sqlite'));
    await expect(CanvasStore.open({directory:path,workspaceId:FIXTURE_WORKSPACE,origin:'real',receiptKey:FIXTURE_RECEIPT_KEY})).rejects.toMatchObject({code:'WORKSPACE_SCOPE'});
    const h = await fixtureCanvasService({directory:path}); cleanups.push(()=>h.close());
    const vector = (await read('canvas-vectors.json'))[0];
    const db = new DatabaseSync(join(path,'test.sqlite'));
    const row = db.prepare('SELECT snapshot FROM runs WHERE run_id=?').get(vector.runId)!;
    const snapshot = JSON.parse(String(row.snapshot)); snapshot.method.limits.maxOutputTokens = 8192;
    db.prepare('UPDATE runs SET snapshot=? WHERE run_id=?').run(JSON.stringify(snapshot),vector.runId); db.close();
    await expect(h.evaluate(vector.runId)).rejects.toMatchObject({code:'EVIDENCE_INVALID'});
    expect(h.counts()).toEqual({model:0,tool:0});
  });
  it('recompiles the old L5 draft with original dependency bytes and delivers all four old A/B materials without calls', async () => {
    const path = await directory(); await cp(join(baseline!,'session-profile'),path,{recursive:true});
    const vector = await read('session-vector.json'), old = SessionConfigurationSnapshotSchema.parse(vector.configuration);
    const f = await submissionApplicationFixture({directory:path,solution:SolutionSpecSchema.parse(vector.solution),submissionService:createSessionSubmissionService({requiredOrigin:'test'})}); cleanups.push(()=>f.cleanup());
    expect(f.configuration).toEqual(old); expect(f.fingerprint).toBe(vector.fingerprint);
    observations.push({ kind:'original-session-identity', fingerprint:vector.fingerprint, limits:old.limits });
    expect(await configurationFingerprint(old)).toBe(vector.fingerprint);
    const start = f.startBody('not-used');
    const preflight = {schemaVersion:'1.0.0',workspaceId:'workspace',levelId:'session-control',levelVersion:'1.0.0',solution:old.solution,bindingRefs:start.bindingRefs,maxModelCalls:6,topic:'arithmetic',currentInput:'read-only preflight'};
    const compiled = await f.send('/api/v1/session-compile',preflight);
    expect(compiled.statusCode,compiled.body).toBe(200); expect(compiled.json().configuration).toEqual(old); expect(compiled.json().configurationFingerprint).toBe(vector.fingerprint);
    for (const id of ['a','b']) {
      const archive = SessionArchiveSchema.parse(await read(`session-${id}-archive.json`));
      const response = await f.send(`/api/v1/agent-sessions/${id}/restore`,{...f.base(id),archive});
      expect(response.statusCode,response.body).toBe(200);
      const restored = (await f.send(`/api/v1/agent-sessions/${id}?workspaceId=workspace`)).json().archive;
      expect(restored.evidence).toEqual(archive.evidence);
    }
    const request = SubmitSessionWorksRequestSchema.parse({...vector.request,commandId:randomUUID()});
    const result = await f.send('/api/v1/submissions',request);
    expect(result.statusCode,result.body).toBe(200); expect(SessionSubmissionResponseSchema.parse(result.json()).report.status).toBe('passed');
    observations.push({ kind:'original-session-delivery', report:SessionSubmissionResponseSchema.parse(result.json()).report, modelRequests:f.requests.length, toolRequests:f.toolRequests.length });
    const current = await f.send('/api/v1/session-compile',{...preflight,budgetPolicy:SESSION_CURRENT_BUDGET});
    expect(current.statusCode,current.body).toBe(200); expect(current.json().configuration.limits).toEqual({...old.limits,maxOutputTokens:8192}); expect(current.json().configurationFingerprint).not.toBe(vector.fingerprint);
    const mixed = await f.send('/api/v1/submissions',{...request,commandId:randomUUID(),configurationFingerprint:current.json().configurationFingerprint});
    expect(mixed.json().error.code).toBe('SESSION_EVIDENCE_INVALID');
    for (const patch of [{budgetPolicy:'unknown'},{budgetPolicy:CANVAS_CURRENT_BUDGET},{limits:old.limits},{maxModelCalls:9},{maxDurationMs:700000},{maxContextCodePoints:999999}]) {
      expect(SessionCompilationRequestSchema.safeParse({...preflight,...patch}).success).toBe(false);
      expect((await f.send('/api/v1/session-compile',{...preflight,...patch})).statusCode).toBe(400);
    }
    expect(f.requests).toHaveLength(0); expect(f.toolRequests).toHaveLength(0);
    expect(SESSION_LEGACY_BUDGET).toBe('session-legacy-v1');
  },120_000);
});
