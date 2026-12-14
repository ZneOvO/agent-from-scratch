import { randomUUID } from 'node:crypto';
import { readdir, writeFile } from 'node:fs/promises';
import { afterEach, expect, it } from 'vitest';
import { API_PREFIX, API_ROUTES, SessionArchiveSchema, SessionCompilationResponseSchema, SESSION_CURRENT_BUDGET, DraftSchema } from '@agent-learning/contracts';
import type { SessionCompilationRequest } from '@agent-learning/contracts';
import { evidenceConfiguration } from '../../packages/authoring/src';
import { planBudgetMigration } from '../../apps/web/src/workspace/output-budget-migration';
import { submissionApplicationFixture } from '../fixtures/level05/submission-application';

const fixtures: Awaited<ReturnType<typeof submissionApplicationFixture>>[] = [];
afterEach(async () => { for (const fixture of fixtures.splice(0)) await fixture.cleanup(); });
async function fixture() { const result = await submissionApplicationFixture(); fixtures.push(result); return result; }
const endpoint = `${API_PREFIX}${API_ROUTES.compileSession}`;
function request(f: Awaited<ReturnType<typeof fixture>>, maxModelCalls = 6): SessionCompilationRequest {
  const start = f.startBody('not-consumed');
  return { schemaVersion: '1.0.0', workspaceId: start.workspaceId, levelId: start.levelId, levelVersion: start.levelVersion, solution: start.solution, bindingRefs: start.bindingRefs, maxModelCalls, topic: 'arithmetic', currentInput: '准备算术资料' };
}

it.each([8192, 512])('propagates migrated policy and actual chosen %i wire value without widening any other limit', async tokens => {
  const f = await fixture(), body = { ...request(f), budgetPolicy: SESSION_CURRENT_BUDGET };
  const draft = DraftSchema.parse({ storageVersion: '1.0.0', draftId: 'wire-draft', levelId: body.levelId, levelVersion: body.levelVersion, solution: body.solution, revision: 0, baseSnapshotId: null, teachingStateRef: null, updatedAt: '2026-11-03T00:00:00Z', editorState: { view: 'form', selectedNodeId: null, collapsedNodeIds: [], positions: {}, autoHistoryEnabled: false, fieldValues: { sessionBudget: 6, sessionRound: 5 } } });
  const migrated = planBudgetMigration(draft, 'workspace/session-control/wire-draft', 'session-control')!;
  body.solution = migrated.solution;
  expect(body.solution.agents[0]!.flow.nodes.filter(n => n.kind === 'llm.call').every(n => n.config.maxOutputTokens === 8192)).toBe(true);
  body.solution.agents[0]!.flow.nodes.find(n => n.kind === 'llm.call')!.config.maxOutputTokens = tokens;
  const response = await f.send(endpoint, body); expect(response.statusCode, response.body).toBe(200);
  const preflight = SessionCompilationResponseSchema.parse(response.json()); expect(preflight.result.ok).toBe(true);
  expect(preflight.configuration!.limits).toEqual({ ...f.configuration.limits, maxOutputTokens: 8192 });
  await f.create(); const input = await f.add();
  const payload = { ...f.startBody(input.inputId), solution: body.solution, budgetPolicy: body.budgetPolicy, configurationFingerprint: preflight.configurationFingerprint };
  const wrong = await f.send('/api/v1/agent-sessions/a/runs', { ...payload, budgetPolicy: undefined }); expect(wrong.statusCode).toBe(400); expect(f.requests).toHaveLength(0);
  const started = await f.send('/api/v1/agent-sessions/a/runs', { ...payload, commandId: randomUUID(), runChainId: randomUUID(), runLeaseFence: 2 }); expect(started.statusCode, started.body).toBe(200);
  await f.finish(started.json().state.connection);
  await f.until(() => f.send('/api/v1/workspaces/workspace/session-run'), r => r.json().active === null);
  expect(f.requestBodies).toHaveLength(1); expect(f.requestBodies[0]!.max_tokens).toBe(tokens);
  if (process.env.BUDGET_SESSION_EVIDENCE) await writeFile(tokens === 8192 ? process.env.BUDGET_SESSION_EVIDENCE : process.env.BUDGET_SESSION_EVIDENCE.replace('.json', '-manual-512.json'), JSON.stringify({ migration: migrated.outputBudgetMigration, policy:body.budgetPolicy, legacyLimits:f.configuration.limits, currentLimits:preflight.configuration!.limits, fingerprint:preflight.configurationFingerprint, requests:f.requestBodies }, null, 2));
  const invalid = structuredClone(body); invalid.solution.agents[0]!.flow.nodes.find(n => n.kind === 'llm.call')!.config.maxOutputTokens = 8193;
  expect((await f.send(endpoint, invalid)).json().result.ok).toBe(false); expect(f.requestBodies).toHaveLength(1);
});

it.each([2, 6, 8])('preflights trusted production profile budget %s without side effects and starts the identical configuration', async budget => {
  const f = await fixture(), body = request(f, budget), before = await readdir(f.directory);
  const response = await f.send(endpoint, body); expect(response.statusCode, response.body).toBe(200);
  const result = SessionCompilationResponseSchema.parse(response.json());
  expect(result.result.ok).toBe(true); expect(result.configuration?.limits.maxModelCalls).toBe(budget);
  if (!result.result.ok || !result.configuration) throw Error('Expected actual successful compilation');
  expect(result.result.code.length).toBeGreaterThan(0); expect(result.result.sourceMap.entries.length).toBeGreaterThan(0);
  expect(result.result.program.dependencies.some(item => item.id === 'execution-profile/session-control')).toBe(true);
  const b = await f.send(endpoint, { ...body, topic: 'conditionals', currentInput: '另一会话完全不同的任务' });
  expect(b.json().configurationFingerprint).toBe(result.configurationFingerprint);
  expect((await f.send('/api/v1/workspaces/workspace/session-run')).json().active).toBeNull();
  expect((await f.send('/api/v1/agent-sessions?workspaceId=workspace&levelId=session-control')).json().sessions).toEqual([]);
  expect((await f.send('/api/v1/session')).json().activeRuns).toEqual([]);
  expect(await readdir(f.directory)).toEqual(before); expect(f.requests).toEqual([]); expect(f.toolRequests).toEqual([]);
  await f.create(); const input = await f.add('initial', '实际启动文本不影响指纹');
  const started = await f.send('/api/v1/agent-sessions/a/runs', { ...f.startBody(input.inputId), maxModelCalls: budget, solution: result.result.solution, configurationFingerprint: result.configurationFingerprint });
  expect(started.statusCode, started.body).toBe(200); expect(started.json().state.connection.configurationFingerprint).toBe(result.configurationFingerprint);
  expect(f.requests).toEqual([]); // the Run exists but its durable consumption is still unconfirmed
  await f.finish(started.json().state.connection);
  await f.until(() => f.send('/api/v1/workspaces/workspace/session-run'), response => response.json().active === null);
  const archive = SessionArchiveSchema.parse((await f.send('/api/v1/agent-sessions/a?workspaceId=workspace')).json().archive);
  const configuration = evidenceConfiguration(archive, archive.evidence.find(item => item.envelope.payload.kind === 'report')!);
  expect(configuration).toEqual(result.configuration); expect(f.requests).toHaveLength(1);
  // Read back compact: the configuration is listed once, not copied into every signed item.
  expect(archive.configurations?.map(entry => entry.configurationFingerprint)).toEqual([result.configurationFingerprint]);
  expect(archive.evidence.every(item => item.envelope.payload.program === undefined && !('configuration' in item.content))).toBe(true);
});

it('returns exact structural diagnostics for a half-built graph and draft binding, with no usable fingerprint', async () => {
  const f = await fixture(), body = request(f); delete body.solution.agents[0]!.flow.nodes.find(node => node.id === 'session-save-answer')!.inputs.response;
  const response = await f.send(endpoint, body); expect(response.statusCode, response.body).toBe(200);
  const result = SessionCompilationResponseSchema.parse(response.json()); expect(result.result.ok).toBe(false);
  expect(result.result.diagnostics.some(item => item.path.includes('response') || item.nodeId === 'session-save-answer')).toBe(true);
  expect(result.configurationFingerprint).toBeNull(); expect(result.configuration).toBeNull();
  const draft = request(f), draftModel = draft.solution.bindings.find(binding => binding.kind === 'model');
  if (!draftModel || draftModel.kind !== 'model') throw Error('Expected model binding'); draftModel.endpoint = 'https://';
  const invalid = await f.send(endpoint, draft); expect(invalid.statusCode, invalid.body).toBe(200);
  expect(invalid.json().result.ok).toBe(false); expect(invalid.json().result.diagnostics.some((item: { path: string[] }) => item.path.includes('endpoint'))).toBe(true);
  expect(invalid.json().configurationFingerprint).toBeNull(); expect(await readdir(f.directory)).toEqual([]); expect(f.requests).toEqual([]); expect(f.toolRequests).toEqual([]);
});

it('recompiles changed graphs and rejects stale CredentialSession generations in both preflight and start', async () => {
  const f = await fixture(), body = request(f), response = await f.send(endpoint, body), original = SessionCompilationResponseSchema.parse(response.json());
  await f.create(); const input = await f.add();
  const changed = structuredClone(body.solution); changed.agents[0]!.flow.nodes.find(node => node.kind === 'llm.call')!.config.maxOutputTokens = 4095;
  const changedCompile = await f.send(endpoint, { ...body, solution: changed }); expect(changedCompile.json().result.ok).toBe(true); expect(changedCompile.json().configurationFingerprint).not.toBe(original.configurationFingerprint);
  const badStart = await f.send('/api/v1/agent-sessions/a/runs', { ...f.startBody(input.inputId), solution: changed, configurationFingerprint: original.configurationFingerprint });
  expect(badStart.statusCode).toBe(400); expect(badStart.json().error.diagnostics[0].message).toContain('fingerprint'); expect(f.requests).toEqual([]);
  const rebound = await f.send('/api/v1/credentials', { protocolVersion: '1.0.0', requestId: randomUUID(), bindingId: 'model', endpoint: 'https://api.deepseek.com', secret: 'another-explicit-test-only-key' }); expect(rebound.statusCode).toBe(200);
  const staleCompile = await f.send(endpoint, body); expect(staleCompile.statusCode).toBe(400); expect(staleCompile.json().error.diagnostics[0].message).toContain('generation');
  const staleStart = await f.send('/api/v1/agent-sessions/a/runs', { ...f.startBody(input.inputId, 'a', 2), configurationFingerprint: original.configurationFingerprint }); expect(staleStart.statusCode).toBe(400);
  const current = await f.send(endpoint, { ...body, bindingRefs: body.bindingRefs.map(ref => ref.bindingId === 'model' ? { ...ref, generation: rebound.json().binding.generation } : ref) }); expect(current.json().configurationFingerprint).toBe(original.configurationFingerprint);
  expect((await f.send('/api/v1/workspaces/workspace/session-run')).json().active).toBeNull(); expect(f.requests).toEqual([]); expect(f.toolRequests).toEqual([]);
});

it('keeps origin/cookie/workspace and binding-reference checks without dispatch or provider probing', async () => {
  const f = await fixture(), body = request(f);
  expect((await f.send(endpoint, body, { origin: 'https://outside.example' })).statusCode).toBe(403);
  expect((await f.send(endpoint, body, { cookie: '' })).statusCode).toBe(401);
  expect((await f.send(endpoint, { ...body, workspaceId: 'different-workspace' })).statusCode).toBe(400);
  expect((await f.send(endpoint, { ...body, bindingRefs: [] })).statusCode).toBe(400);
  const unknown = structuredClone(body), unknownModel = unknown.solution.bindings.find(binding => binding.kind === 'model');
  if (!unknownModel || unknownModel.kind !== 'model') throw Error('Expected model binding'); unknownModel.model = 'unverified-model';
  const unsupported = await f.send(endpoint, unknown); expect(unsupported.statusCode).toBe(200); expect(unsupported.json().result.ok).toBe(false); expect(unsupported.json().configurationFingerprint).toBeNull();
  expect(f.requests).toEqual([]); expect(f.toolRequests).toEqual([]); expect(await readdir(f.directory)).toEqual([]);
});
