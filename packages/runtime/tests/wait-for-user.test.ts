// 运行中途停下来等用户决定：等的时间不算进运行时长；停止照样管用。
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { CapabilityExecutor } from '@agent-learning/contracts';
import { createRuntimeService } from '../src';
import { deferred, dependencies, node, prepared, result } from './fixtures';

beforeEach(() => { vi.useFakeTimers(); }); afterEach(() => { vi.useRealTimers(); });
const sleep = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));
function start(executors: Record<string, CapabilityExecutor>, maxDurationMs: number) {
  const names = Object.keys(executors), runtime = createRuntimeService();
  const started = runtime.start(prepared(names.map(name => node(name)), names.slice(1).map((name, index) => ({ from: names[index]!, exit: 'next', to: name })), { maxDurationMs }), dependencies(executors));
  if (!started.ok) throw Error(JSON.stringify(started.diagnostics));
  return { runtime, runId: started.value.runId, done: runtime.wait(started.value.runId) };
}

it('等了再久也不算超时，等完接着计时', async () => {
  const answer = deferred<string>(), seen: number[] = [];
  const { done } = start({ work: async () => { await sleep(40); return result(); }, ask: async (_config, _inputs, context) => { const value = await context.waitForUser(() => answer.promise); seen.push(context.budget.elapsedMs); return result(value); }, after: async () => { await sleep(40); return result(); } }, 100);
  await vi.advanceTimersByTimeAsync(40); await vi.advanceTimersByTimeAsync(10_000); answer.resolve('允许'); await vi.advanceTimersByTimeAsync(40);
  const report = await done; expect(report.diagnostics).toEqual([]); expect(report.status).toBe('completed'); expect(seen).toEqual([40]); expect(report.budget.elapsedMs).toBe(80);
});
it('等之前用掉的时间照算：等完以后超过上限，还是会停', async () => {
  const answer = deferred<string>();
  const { done } = start({ work: async () => { await sleep(70); return result(); }, ask: async (_config, _inputs, context) => result(await context.waitForUser(() => answer.promise)), after: async () => { await sleep(1_000); return result(); } }, 100);
  await vi.advanceTimersByTimeAsync(5_000); answer.resolve('允许'); await vi.advanceTimersByTimeAsync(29); await vi.advanceTimersByTimeAsync(1);
  const report = await done; expect(report.diagnostics.at(-1)?.code).toBe('DURATION_LIMIT'); expect(report.budget.elapsedMs).toBe(100);
});
it('同时有两处在等：全部等完才接着计时', async () => {
  const first = deferred<string>(), second = deferred<string>();
  const { done } = start({ ask: async (_config, _inputs, context) => { await Promise.all([context.waitForUser(() => first.promise), context.waitForUser(() => second.promise)]); return result(); } }, 100);
  await vi.advanceTimersByTimeAsync(500); first.resolve('a'); await vi.advanceTimersByTimeAsync(500); second.resolve('b'); await vi.advanceTimersByTimeAsync(1);
  expect(await done).toMatchObject({ status: 'completed', budget: { elapsedMs: 0 } });
});
it('等的时候点停止：马上结束，等待的一方收到通知，时长不含等待', async () => {
  let aborted = false;
  const { runtime, runId, done } = start({ work: async () => { await sleep(10); return result(); }, ask: async (_config, _inputs, context) => result(await context.waitForUser(signal => new Promise<string>(() => { signal.addEventListener('abort', () => { aborted = true; }); }))) }, 100);
  await vi.advanceTimersByTimeAsync(3_000); runtime.cancel(runId);
  const report = await done; expect(report.status).toBe('cancelled'); expect(report.budget.elapsedMs).toBe(10); expect(aborted).toBe(true);
});
