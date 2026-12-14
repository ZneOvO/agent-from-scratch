import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { it, expect } from 'vitest';
import { SessionRunResponseSchema } from '@agent-learning/contracts';
import { createProductionApplication } from '../../../apps/server/src/production';
import { sessionRoundReference } from '../../../packages/levels/src';
import { solvedBuildLoop } from '../../fixtures/level04/application';
import { openRealLedger } from '../../fixtures/level05/real-ledger';

it('production consumption acknowledgement reaches persistent permit guard before reserve or adapter dispatch', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'g01-production-gate-'));
  const ledger = openRealLedger(join(directory, 'test-ledger.jsonl'), { sourceApproved: true, candidate: 'no-network-production-gate' }, true);
  let validations = 0;
  const origin = 'http://127.0.0.1:30935';
  const { app } = await createProductionApplication({ origins: [origin], agentSessionUserDataDirectory: directory, sessionModelContextValidator: (binding, request) => { validations++; ledger.validator(binding, request); throw Error('G01_NO_NETWORK_AFTER_PERMIT'); } });
  try {
    const session = await app.inject({ method: 'POST', url: '/api/v1/sessions', headers: { origin, host: '127.0.0.1:30935' }, payload: { protocolVersion: '1.0.0' } });
    const headers = { origin, host: '127.0.0.1:30935', cookie: session.headers['set-cookie']!.toString().split(';')[0]!, 'content-type': 'application/json' };
    const send = (url: string, payload?: unknown) => app.inject({ method: payload === undefined ? 'GET' : 'POST', url, headers, ...(payload === undefined ? {} : { payload: JSON.stringify(payload) }) });
    const solution = sessionRoundReference(solvedBuildLoop(3), 2); const model = solution.bindings.find(binding => binding.kind === 'model')!; if (model.kind !== 'model') throw Error('model missing'); model.endpoint = 'https://api.deepseek.com'; model.model = 'deepseek-v4-flash'; model.options = {};
    for (const node of solution.agents[0]!.flow.nodes) if (node.kind === 'llm.call') node.config.maxOutputTokens = 4096;
    const binding = await send('/api/v1/credentials', { protocolVersion: '1.0.0', requestId: randomUUID(), bindingId: 'model', endpoint: model.endpoint, secret: 'NONSECRET-NETWORK-ALWAYS-BLOCKED' }); expect(binding.statusCode).toBe(200);
    const bindingRefs = [{ bindingId: 'model', generation: binding.json().binding.generation }, ...solution.bindings.filter(binding => binding.kind === 'tool').map(binding => ({ bindingId: binding.bindingId, generation: 0 }))];
    const base = { schemaVersion: '1.0.0', workspaceId: 'gate-workspace', agentSessionId: 'a' };
    expect((await send('/api/v1/agent-sessions', { ...base, commandId: randomUUID(), levelId: 'session-control', name: 'a', topic: 'arithmetic' })).statusCode).toBe(200);
    const added = await send('/api/v1/agent-sessions/a/inputs', { ...base, commandId: randomUUID(), inputId: randomUUID(), kind: 'initial', text: 'No-network production guard', source: 'manual', connection: null, locallyPersisted: true }); expect(added.statusCode).toBe(200); const input = added.json().input;
    expect((await send(`/api/v1/agent-sessions/a/inputs/${input.inputId}/confirm`, { ...base, commandId: randomUUID(), inputId: input.inputId, revision: input.revision, sequence: input.sequence, persisted: true })).statusCode).toBe(200);
    const compiled = await send('/api/v1/session-compile', { schemaVersion: '1.0.0', workspaceId: base.workspaceId, levelId: 'session-control', levelVersion: '1.0.0', solution, bindingRefs, maxModelCalls: 6, topic: 'arithmetic', currentInput: input.text }); expect(compiled.statusCode, compiled.body).toBe(200);
    const chainId = randomUUID(); ledger.begin(chainId, 'arithmetic', 2, 'main');
    const started = await send('/api/v1/agent-sessions/a/runs', { ...base, commandId: randomUUID(), levelId: 'session-control', levelVersion: '1.0.0', purpose: 'session', solution, bindingRefs, inputId: input.inputId, ownerId: 'gate', runChainId: chainId, runLeaseFence: 1, connectionGeneration: 1, configurationFingerprint: compiled.json().configurationFingerprint, maxModelCalls: 6, expectedRevision: 0 }); expect(started.statusCode, started.body).toBe(200);
    const connection = SessionRunResponseSchema.parse(started.json()).state.connection, prefix = `/api/v1/agent-sessions/a/runs/${connection.runId}`;
    const status = async () => SessionRunResponseSchema.parse((await send(`${prefix}?workspaceId=${base.workspaceId}`)).json());
    await expect.poll(async () => (await status()).state.consumption !== null).toBe(true);
    const actual = await status(); expect(actual.state.connection.runChainId).toBe(chainId); expect(validations).toBe(0); expect(ledger.count()).toBe(0);
    ledger.registerRun(chainId, actual.state.connection.runId);
    const consumption = actual.state.consumption!; expect((await send(`${prefix}/consumptions/${consumption.consumptionId}/confirm`, { commandId: randomUUID(), connection: actual.state.connection, consumptionId: consumption.consumptionId, digest: consumption.digest, persisted: true })).statusCode).toBe(200);
    await expect.poll(async () => (await status()).report?.status).toBe('interrupted'); const terminal = await status();
    expect(validations).toBe(1); expect(ledger.count()).toBe(1); expect(terminal.report!.budget.modelCalls).toBe(0); expect(terminal.report!.calls).toHaveLength(0);
    ledger.reconcile(chainId, [terminal.report!]); ledger.close();
    const out = `${process.env.LEVEL05_CHECK_EVIDENCE_DIR ?? 'test-results/level05-check'}/production`; await mkdir(out, { recursive: true }); await writeFile(out + '/ledger-integration.json', JSON.stringify({ productionFactory: true, testTransportOverride: false, userCredentialRead: false, actualRunRegisteredBeforeAck: connection.runId, validations, permits: 1, modelReservations: 0, actualCalls: 0, report: terminal.report }, null, 2));
  } finally { await app.close(); await rm(directory, { recursive: true, force: true }); }
}, 30000);
