// 第九关的测试沙箱（技术验证）：对构建后的静态页面，在主站页面里放一个沙箱 iframe，
// 照 apps/web/src/local-backend/sandbox-client.ts 的说法直接和它说话。不连模型，不需要 key。
// 不用 support.ts 里的 test：那里把主站以外的地址全拦下，沙箱正好在另一个端口。
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { SANDBOX_CHANNEL } from '../../packages/contracts/src/sandbox';
import type { SandboxResponse, SandboxTestResult } from '../../packages/contracts/src/sandbox';
import { SAMPLE_PROJECTS } from '../../apps/sandbox/src/samples';

const sandboxOf = (base: string) => { const url = new URL(base); return `${url.protocol}//${url.hostname}:${Number(url.port) + 1}`; };
type Ask = (body: Record<string, unknown>, timeoutMs: number) => Promise<SandboxResponse>;

let outside: string[] = [], problems: string[] = [];
test.beforeEach(async ({ context, baseURL, page }) => {
  outside = []; problems = [];
  const allowed = new Set([new URL(baseURL!).origin, sandboxOf(baseURL!)]);
  // 主站和沙箱以外的地址都拦下记着。沙箱自检故意去连的 example.com 应该先被 CSP 挡住，到不了这里。
  await context.route(url => !allowed.has(url.origin), route => { outside.push(route.request().url()); return route.abort(); });
  page.on('pageerror', error => problems.push(error.message));
});
test.afterEach(() => {
  expect(outside, '不该有请求真的发到主站和沙箱以外').toEqual([]);
  expect(problems, '主站页面不该报错').toEqual([]);
});

/** 在主站页面里放上沙箱，等它回话。之后用 ask 发请求。 */
async function openSandbox(page: Page, baseURL: string): Promise<string> {
  const origin = sandboxOf(baseURL);
  await page.goto('/?learn');
  await page.evaluate(async ({ origin, channel }) => {
    const frame = document.createElement('iframe');
    frame.setAttribute('sandbox', 'allow-scripts allow-same-origin');
    frame.hidden = true;
    frame.src = `${origin}/`;
    document.body.append(frame);
    let counter = 0;
    const ask = (body: Record<string, unknown>, timeoutMs: number) => new Promise<unknown>((resolve, reject) => {
      const id = `e2e-${++counter}`;
      const finish = (value: unknown, error?: Error) => { window.removeEventListener('message', onMessage); clearTimeout(timer); if (error) reject(error); else resolve(value); };
      const onMessage = (event: MessageEvent) => { if (event.origin === origin && event.source === frame.contentWindow && (event.data as { id?: unknown } | null)?.id === id) finish(event.data); };
      const timer = setTimeout(() => finish(undefined, new Error('沙箱没有回应')), timeoutMs);
      window.addEventListener('message', onMessage);
      frame.contentWindow?.postMessage({ ...body, channel, id }, origin);
    });
    (window as unknown as { sandboxAsk: typeof ask }).sandboxAsk = ask;
    for (let attempt = 0; attempt < 60; attempt++) {
      try { await ask({ kind: 'ping' }, 500); return; } catch { /* 沙箱页面还没打开，再问。 */ }
    }
    throw new Error('沙箱没有打开');
  }, { origin, channel: SANDBOX_CHANNEL });
  return origin;
}
const ask: (page: Page, ...args: Parameters<Ask>) => Promise<SandboxResponse> = (page, body, timeoutMs) =>
  page.evaluate(({ body, timeoutMs }) => (window as unknown as { sandboxAsk: Ask }).sandboxAsk(body, timeoutMs), { body, timeoutMs });

test('测试沙箱：另一个来源，读不到主站存的东西，从页面、Worker、Python 都连不了外网', async ({ page, baseURL }) => {
  const origin = await openSandbox(page, baseURL!);
  // 主站在自己的 localStorage 和 IndexedDB 里放一样东西，沙箱应该看不到。
  const canary = 'agent-learning-e2e-canary';
  await page.evaluate(name => new Promise<void>((resolve, reject) => {
    localStorage.setItem(name, '主站的东西');
    const open = indexedDB.open(name);
    open.onsuccess = () => { open.result.close(); resolve(); };
    open.onerror = () => reject(open.error ?? new Error('IndexedDB 打不开'));
  }), canary);

  const answer = await ask(page, { kind: 'probe', canary }, 90_000);
  if (answer.kind !== 'probe-result') throw new Error(`沙箱回的是 ${answer.kind}`);
  expect(answer.checks.map(check => check.id).sort()).toEqual([
    'document-csp', 'origin', 'parent-dom', 'python-escape-global', 'python-js-fetch', 'python-pyfetch', 'python-run-js', 'python-socket', 'python-urllib',
    'storage-indexeddb', 'storage-local', 'worker-csp', 'worker-lockdown',
  ]);
  expect(answer.checks.filter(check => !check.ok), '每一道防线都该挡住').toEqual([]);
  expect(answer.checks.find(check => check.id === 'origin')?.detail).toContain(origin);
});

test('测试沙箱：过、没过、导入不了都照实回来；死循环到时间就停，停下以后还能接着跑', async ({ page, baseURL }) => {
  test.setTimeout(240_000);
  await openSandbox(page, baseURL!);
  const run = async (files: Record<string, string>, timeoutMs = 10_000): Promise<SandboxTestResult> => {
    const answer = await ask(page, { kind: 'run-tests', files, timeoutMs }, timeoutMs + 90_000);
    if (answer.kind !== 'tests-result') throw new Error(`沙箱回的是 ${answer.kind}`);
    return answer.result;
  };

  expect(await run(SAMPLE_PROJECTS.passing)).toMatchObject({ status: 'completed', exitCode: 0, testsRun: 2, problems: [] });
  expect(await run(SAMPLE_PROJECTS.failing)).toMatchObject({ status: 'completed', exitCode: 1, problems: [{ kind: 'failure', message: '2 != 3 : 码头线应为 3 件' }] });
  expect(await run(SAMPLE_PROJECTS.loadError)).toMatchObject({ status: 'completed', exitCode: 1, problems: [{ kind: 'load' }] });

  const started = Date.now();
  expect(await run(SAMPLE_PROJECTS.endless, 3_000)).toEqual({ status: 'timeout', timeoutMs: 3_000 });
  expect(Date.now() - started).toBeLessThan(30_000);
  expect(await run(SAMPLE_PROJECTS.passing)).toMatchObject({ status: 'completed', exitCode: 0 });

  // 不合规矩的请求不跑，直接退回来。
  expect(await ask(page, { kind: 'run-tests', files: { '../outside.py': '' }, timeoutMs: 1_000 }, 5_000)).toMatchObject({ kind: 'rejected' });
});
