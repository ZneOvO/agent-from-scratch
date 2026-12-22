// 沙箱页面：主站藏在页面里的 iframe 打开它。它和主站不是一个来源（开发时另一个端口，部署后子域名），
// 所以读不到主站存的 key 和进度。它自己不跑 Python，只管 Worker：
// 总是备好一个加载完 Pyodide 的 Worker，来一次请求用掉一个，用完（或超时）就终止，马上再备一个。
import { SANDBOX_CHANNEL, SandboxRequestSchema } from '../../../packages/contracts/src/sandbox';
import type { SandboxProbeCheck, SandboxRequest, SandboxResponse, SandboxTestResult } from '../../../packages/contracts/src/sandbox';
import workerUrl from './worker.ts?worker&url';
import { probeExternal, type WorkerMessage, type WorkerReply } from './worker-protocol';

const INDEX_URL = new URL(`${import.meta.env.BASE_URL}pyodide/`, location.href).href;

interface Warm { worker: Worker; ready: Promise<string | null> }
let warm: Warm | null = null;

/**
 * Worker 自己只有这几行，真正的脚本用动态 import() 引进来。
 * 不写成静态 import：新版浏览器（见于 Edge 159）把 Worker 里静态引入的脚本也按 CSP 的 worker-src 查，我们只许 blob:，就被拦下了；
 * 动态引入的按 script-src 查，沙箱自己的脚本本来就许。引入要等一会儿，这段时间来的消息先存着，脚本装好以后按先后交给它。
 */
const bootstrap = (url: string) => `const early = []; self.onmessage = event => early.push(event);
import(${JSON.stringify(url)}).then(() => { for (const event of early) self.onmessage(event); }, error => self.postMessage({ kind: 'init-failed', message: String(error?.message ?? error) }));`;
/** 新建一个 Worker 并开始加载。用 blob 地址创建，Worker 才会继承这个页面的 CSP。ready 给出加载失败的原因，成功是 null。 */
function prepare(): Warm {
  const blobUrl = URL.createObjectURL(new Blob([bootstrap(new URL(workerUrl, location.href).href)], { type: 'text/javascript' }));
  const worker = new Worker(blobUrl, { type: 'module' });
  const ready = new Promise<string | null>(resolve => {
    worker.addEventListener('message', (event: MessageEvent<WorkerReply>) => {
      if (event.data.kind === 'ready') resolve(null);
      else if (event.data.kind === 'init-failed') resolve(event.data.message);
    });
    worker.addEventListener('error', event => resolve(event.message || 'Worker 没能启动。'));
  }).finally(() => URL.revokeObjectURL(blobUrl));
  worker.postMessage({ kind: 'init', indexURL: INDEX_URL } satisfies WorkerMessage);
  return { worker, ready };
}

/** 取一个加载好的 Worker，同时马上备下一个。加载失败就再试一次。 */
async function takeWorker(): Promise<Worker | string> {
  let failure: string | null = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    const current = warm ?? prepare();
    warm = null;
    failure = await current.ready;
    if (failure === null) { warm = prepare(); return current.worker; }
    current.worker.terminate();
  }
  return `Python 没能加载：${failure}`;
}

/** 把一件事交给 Worker，等它回话。超时就终止它。不管怎样，这个 Worker 都不再用。 */
async function ask(worker: Worker, message: WorkerMessage, timeoutMs: number): Promise<WorkerReply | 'timeout' | string> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await new Promise<WorkerReply | 'timeout' | string>(resolve => {
      timer = setTimeout(() => resolve('timeout'), timeoutMs);
      worker.addEventListener('message', (event: MessageEvent<WorkerReply>) => resolve(event.data));
      worker.addEventListener('error', event => resolve(event.message || 'Worker 出错停下了。'));
      worker.postMessage(message);
    });
  } finally {
    clearTimeout(timer);
    worker.terminate();
  }
}

async function runTests(files: Record<string, string>, timeoutMs: number): Promise<SandboxTestResult> {
  const worker = await takeWorker();
  if (typeof worker === 'string') return { status: 'crashed', message: worker };
  const answer = await ask(worker, { kind: 'run', files }, timeoutMs);
  if (answer === 'timeout') return { status: 'timeout', timeoutMs };
  if (typeof answer === 'string') return { status: 'crashed', message: answer };
  return answer.kind === 'result' ? answer.result : { status: 'crashed', message: 'Worker 回的不是测试结果。' };
}

async function probe(parentOrigin: string, canary: string): Promise<SandboxProbeCheck[]> {
  const checks: SandboxProbeCheck[] = [];
  checks.push({ id: 'origin', ok: location.origin !== parentOrigin, detail: `沙箱 ${location.origin}，主站 ${parentOrigin}` });
  try {
    void window.parent.document.title;
    checks.push({ id: 'parent-dom', ok: false, detail: '读到了主站页面' });
  } catch (error) {
    checks.push({ id: 'parent-dom', ok: true, detail: error instanceof Error ? error.name : '读不到' });
  }
  try {
    const seen = localStorage.getItem(canary) !== null;
    checks.push({ id: 'storage-local', ok: !seen, detail: seen ? '看到了主站存的东西' : `localStorage 里有 ${localStorage.length} 项，没有主站的` });
  } catch (error) {
    checks.push({ id: 'storage-local', ok: true, detail: `这里用不了 localStorage（${error instanceof Error ? error.name : '出错'}）` });
  }
  try {
    const names = (await indexedDB.databases()).map(database => database.name ?? '');
    const seen = names.filter(name => name === canary || name.startsWith('agent-learning'));
    checks.push({ id: 'storage-indexeddb', ok: seen.length === 0, detail: seen.length ? `看到了：${seen.join('、')}` : `IndexedDB 里有 ${names.length} 个库，没有主站的` });
  } catch (error) {
    checks.push({ id: 'storage-indexeddb', ok: true, detail: `这里用不了 IndexedDB（${error instanceof Error ? error.name : '出错'}）` });
  }
  checks.push(await probeExternal('document-csp', fetch, document));
  const worker = await takeWorker();
  if (typeof worker === 'string') return [...checks, { id: 'worker', ok: false, detail: worker }];
  const answer = await ask(worker, { kind: 'probe' }, 30_000);
  if (typeof answer === 'object' && answer.kind === 'probe-result') checks.push(...answer.checks);
  else checks.push({ id: 'worker', ok: false, detail: answer === 'timeout' ? 'Worker 30 秒没回话' : typeof answer === 'string' ? answer : '回的不是自检结果' });
  return checks;
}

async function answer(request: SandboxRequest, parentOrigin: string): Promise<SandboxResponse> {
  if (request.kind === 'ping') return { channel: SANDBOX_CHANNEL, kind: 'pong', id: request.id, origin: location.origin };
  if (request.kind === 'run-tests') return { channel: SANDBOX_CHANNEL, kind: 'tests-result', id: request.id, result: await runTests(request.files, request.timeoutMs) };
  return { channel: SANDBOX_CHANNEL, kind: 'probe-result', id: request.id, checks: await probe(parentOrigin, request.canary) };
}

// 一次只做一件事，排着队来。
let queue: Promise<unknown> = Promise.resolve();
window.addEventListener('message', event => {
  // 只听嵌着自己的那个页面。
  if (event.source !== window.parent || window.parent === window) return;
  const target = event.source as Window, origin = event.origin;
  const parsed = SandboxRequestSchema.safeParse(event.data);
  if (!parsed.success) {
    const id = typeof (event.data as { id?: unknown })?.id === 'string' ? (event.data as { id: string }).id : '';
    if ((event.data as { channel?: unknown })?.channel === SANDBOX_CHANNEL) target.postMessage({ channel: SANDBOX_CHANNEL, kind: 'rejected', id, message: parsed.error.issues[0]?.message ?? '请求不对' } satisfies SandboxResponse, origin);
    return;
  }
  const request = parsed.data;
  queue = queue
    .then(() => answer(request, origin))
    .catch((error: unknown): SandboxResponse => ({ channel: SANDBOX_CHANNEL, kind: 'rejected', id: request.id, message: error instanceof Error ? error.message : '沙箱出错了' }))
    .then(response => target.postMessage(response, origin));
});

// 页面一打开就开始备 Worker，第一次跑测试不用等加载。
warm = prepare();
