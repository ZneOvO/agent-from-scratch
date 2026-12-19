// 第十一关细案第十节：线断了（模型服务连不上、返回 5xx 或 429、一次电话 60 秒没回）那一份记“未完成”。
// 这里看运行引擎留下的记录，contracts 的 runExternalFault 认不认得出来；答错、超时这些不算线断了。
import { afterEach, describe, expect, it, vi } from 'vitest';
import { EXTERNAL_FAULT_REASON, runExternalFault } from '@agent-learning/contracts';
import type { Diagnostic } from '@agent-learning/contracts';
import { createRuntimeService } from '../src';
import { dependencies, modelRequest, node, prepared, result } from './fixtures';

afterEach(() => { vi.useRealTimers(); });
const problem = (code: string, source: Diagnostic['source'], providerStatus?: number): { diagnostic: Diagnostic } => ({ diagnostic: { code, source, message: '外部请求没有完成。', severity: 'error', path: [], retryable: true, ...(providerStatus ? { providerStatus } : {}) } });
function start(callModel: () => Promise<never>, limits: Record<string, number> = {}) {
  const fixture = dependencies({ ask: async (_config, _inputs, context) => result(await context.model.callModel(modelRequest) as unknown as null) });
  const runtime = createRuntimeService();
  const started = runtime.start(prepared([node('ask')], [], limits), { ...fixture, model: { ...fixture.model, callModel } });
  if (!started.ok) throw Error(JSON.stringify(started.diagnostics));
  return runtime.wait(started.value.runId);
}

describe('线断了：运行记录认得出来', () => {
  it.each([
    ['NETWORK_INTERRUPTED', 'network', undefined, EXTERNAL_FAULT_REASON.unreachable],
    ['PROVIDER_HTTP_ERROR', 'provider', 503, EXTERNAL_FAULT_REASON.server],
    ['PROVIDER_RATE_LIMIT', 'provider', 429, EXTERNAL_FAULT_REASON.rateLimit],
  ] as const)('她的电话 %s：运行停下，认得出是线断了', async (code, source, status, reason) => {
    const report = await start(async () => { throw problem(code, source, status); });
    expect(report.status).not.toBe('completed');
    expect(runExternalFault(report)).toBe(reason);
  });
  it('一次电话 60 秒没动静：运行引擎的 CALL_TIMEOUT 记成“一次电话 60 秒没回”', async () => {
    vi.useFakeTimers();
    const done = start(() => new Promise<never>(() => {}), { modelTimeoutMs: 60_000 });
    await vi.advanceTimersByTimeAsync(61_000);
    const report = await done;
    expect(report.diagnostics.some(item => item.code === 'CALL_TIMEOUT')).toBe(true);
    expect(runExternalFault(report)).toBe(EXTERNAL_FAULT_REASON.stalled);
  });
  it('一次运行超过总时长是超时，算失败，不算线断了', async () => {
    vi.useFakeTimers();
    const done = start(() => new Promise<never>(() => {}), { maxDurationMs: 1_000, modelTimeoutMs: 60_000 });
    await vi.advanceTimersByTimeAsync(2_000);
    const report = await done;
    expect(report.diagnostics.some(item => item.code === 'DURATION_LIMIT')).toBe(true);
    expect(runExternalFault(report)).toBeNull();
  });
  it('服务拒绝了密钥：不算线断了', async () => {
    const report = await start(async () => { throw problem('CREDENTIAL_INVALID', 'provider', 401); });
    expect(runExternalFault(report)).toBeNull();
  });
});
