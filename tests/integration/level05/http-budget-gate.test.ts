import { request as httpRequest } from 'node:http';
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { it, expect } from 'vitest';
import { SessionRunResponseSchema } from '@agent-learning/contracts';
import type { SessionRunResponse } from '@agent-learning/contracts';
import { submissionApplicationFixture } from '../../fixtures/level05/submission-application';

for (const budget of [2, 6, 8]) for (const overflow of [false, true]) it(`actual HTTP budget ${budget}: ${overflow ? 'next request rejected' : 'last permitted response completes'}`, async () => {
  let release: (() => void) | undefined;
  const f = await submissionApplicationFixture({ beforeModel: () => new Promise<void>(resolve => { release = resolve; }) });
  const url = new URL(await f.app.listen({ host: '127.0.0.1', port: 0 }));
  const send = (path: string, payload?: unknown) => new Promise<{ status: number; json: Record<string, unknown> }>((resolve, reject) => {
    const body = payload === undefined ? undefined : JSON.stringify(payload);
    const req = httpRequest({ hostname: '127.0.0.1', port: Number(url.port), path, method: body ? 'POST' : 'GET', headers: { ...f.headers, ...(body ? { 'content-type': 'application/json', 'content-length': Buffer.byteLength(body) } : {}) } }, res => { const chunks: Buffer[] = []; res.on('data', chunk => chunks.push(Buffer.from(chunk))); res.on('end', () => { try { resolve({ status: res.statusCode!, json: JSON.parse(Buffer.concat(chunks).toString()) }); } catch (error) { reject(error); } }); }); req.on('error', reject); req.end(body);
  });
  let pumping = true, pumpError: unknown;
  try {
    await f.create(); const input = await f.add(); const body = f.startBody(input.inputId); body.maxModelCalls = budget;
    const compilation = await send('/api/v1/session-compile', { schemaVersion: '1.0.0', workspaceId: 'workspace', levelId: 'session-control', levelVersion: '1.0.0', solution: body.solution, bindingRefs: body.bindingRefs, maxModelCalls: budget, topic: 'arithmetic', currentInput: 'initial' });
    expect(compilation.status, JSON.stringify(compilation.json)).toBe(200); body.configurationFingerprint = compilation.json.configurationFingerprint as string;
    const start = await send('/api/v1/agent-sessions/a/runs', body); expect(start.status, JSON.stringify(start.json)).toBe(200); const connection = SessionRunResponseSchema.parse(start.json).state.connection;
    const prefix = `/api/v1/agent-sessions/a/runs/${connection.runId}`;
    const status = async () => { const result = await send(prefix + '?workspaceId=workspace'); expect(result.status).toBe(200); return SessionRunResponseSchema.parse(result.json); };
    const acknowledge = async (value: SessionRunResponse) => {
      if (value.state.consumption) { const consumption = value.state.consumption; const ack = await send(`${prefix}/consumptions/${consumption.consumptionId}/confirm`, { commandId: randomUUID(), connection: value.state.connection, consumptionId: consumption.consumptionId, digest: consumption.digest, persisted: true }); expect(ack.status).toBe(200); }
      if (value.state.checkpoint) { const checkpoint = value.state.checkpoint; const bundle = await send(`${prefix}/checkpoints/${checkpoint.checkpointId}?workspaceId=workspace&runLeaseFence=${connection.runLeaseFence}&connectionGeneration=${connection.connectionGeneration}`); expect(bundle.status).toBe(200); const archiveDigest = (bundle.json.bundle as { archiveDigest: string }).archiveDigest; const ack = await send(`${prefix}/checkpoints/${checkpoint.checkpointId}/confirm`, { commandId: randomUUID(), acknowledgement: { ...value.state.connection, checkpointId: checkpoint.checkpointId, digest: checkpoint.digest, revision: checkpoint.nextRevision, persisted: true }, archiveDigest }); expect(ack.status).toBe(200); }
    };
    const pump = (async () => { try { while (pumping) { await acknowledge(await status()); await new Promise(resolve => setTimeout(resolve, 10)); } } catch (error) { pumpError = error; } })();
    for (let call = 1; call <= budget; call++) {
      await expect.poll(() => { if (pumpError) throw pumpError; return f.requests.length; }, { timeout: 10000 }).toBe(call);
      if (call < budget || overflow) await f.add('supplement', `continue-${call}`, connection);
      const current = release; release = undefined; current?.();
    }
    let terminal: SessionRunResponse | undefined;
    await expect.poll(async () => { if (pumpError) throw pumpError; terminal = await status(); return terminal.state.status; }, { timeout: 10000 }).not.toMatch(/starting|running|stopping/);
    pumping = false; await pump; if (pumpError) throw pumpError;
    expect(f.requests).toHaveLength(budget); expect(terminal!.report!.budget.modelCalls).toBe(budget); expect(terminal!.report!.status).toBe(overflow ? 'failed' : 'completed');
    if (overflow) expect(JSON.stringify(terminal!.report!.diagnostics)).toContain('MODEL_CALL_LIMIT');
    const out = `${process.env.LEVEL05_CHECK_EVIDENCE_DIR ?? 'test-results/level05-check'}/http-budgets`; await mkdir(out, { recursive: true }); await writeFile(`${out}/${budget}-${overflow ? 'overflow' : 'last-success'}.json`, JSON.stringify({ realHttpSocket: true, externalOrigin: 'test', budget, overflow, actualModelCalls: f.requests.length, report: terminal!.report }, null, 2));
  } finally { pumping = false; release?.(); await f.cleanup(); }
}, 60000);
