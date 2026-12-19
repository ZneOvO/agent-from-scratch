// 第九关跑测试的地方：主站页面里藏一个 iframe，打开另一个来源的测试沙箱（apps/sandbox）。
// 主站只把项目文件发过去，拿回测试结果。沙箱和主站不是一个来源，读不到主站存的 key 和进度，也不能联网。
import { SANDBOX_CHANNEL, SANDBOX_LIMITS, SandboxResponseSchema } from '@agent-learning/contracts';
import type { SandboxFiles, SandboxProbeCheck, SandboxRequest, SandboxResponse, SandboxTestResult } from '@agent-learning/contracts';

const LOCAL_HOSTS = new Set(['127.0.0.1', 'localhost']);

/**
 * 沙箱的来源。设了 VITE_SANDBOX_ORIGIN 就用它（部署时是另一个子域名）；没设时，本机开发和预览用主站端口加一
 * （5173 → 5174，4173 → 4174），根目录的 vite.config.ts 会在那里开沙箱。都不行就是 null，第九关跑不了测试。
 * 和主站同一个来源的地址不算：那样沙箱就读得到主站存的东西了。
 */
export function sandboxOrigin(page: Pick<URL, 'origin' | 'protocol' | 'hostname' | 'port'>, configured?: string): string | null {
  let origin: string | null = null;
  if (configured) {
    try {
      const url = new URL(configured);
      const secure = url.protocol === 'https:' || url.protocol === 'http:' && LOCAL_HOSTS.has(url.hostname);
      // 只写来源，不带路径、查询之类：https://sandbox.example.com
      if (secure && configured.replace(/\/$/, '') === url.origin) origin = url.origin;
    } catch { origin = null; }
  } else {
    const port = Number(page.port);
    if (LOCAL_HOSTS.has(page.hostname) && Number.isInteger(port) && port > 0 && port < 65_535) origin = `${page.protocol}//${page.hostname}:${port + 1}`;
  }
  return origin === page.origin ? null : origin;
}

/** 这次打开页面用的沙箱来源。 */
export function currentSandboxOrigin(): string | null {
  const configured: unknown = import.meta.env.VITE_SANDBOX_ORIGIN;
  return sandboxOrigin(new URL(location.href), typeof configured === 'string' && configured.trim() ? configured.trim() : undefined);
}

export interface SandboxClient {
  readonly origin: string;
  /** 等沙箱页面打开、能收消息。打不开会报错。 */
  ready(): Promise<void>;
  /** 跑一次项目的测试。沙箱没回应、超时、出错都不抛，变成结果里的 timeout 或 crashed。 */
  runTests(files: SandboxFiles, timeoutMs?: number): Promise<SandboxTestResult>;
  /** 技术验证用：沙箱自己查一遍几道防线。canary 是主站在自己的存储里放的名字，沙箱应该看不到。 */
  probe(canary: string): Promise<SandboxProbeCheck[]>;
  /** 拿掉 iframe。还在等的请求都会失败。 */
  dispose(): void;
}

export interface SandboxClientOptions {
  /** iframe 放进哪个页面。默认是当前页面。 */
  document?: Document;
  /** 等沙箱页面打开最多多久。 */
  startTimeoutMs?: number;
  /** 除了测试本身的时间，再给沙箱多少时间加载 Python。第一次在浏览器里加载要几秒。 */
  loadAllowanceMs?: number;
}

type Pending = { resolve: (response: SandboxResponse) => void; reject: (error: Error) => void; timer: ReturnType<typeof setTimeout> };
type RequestBody = SandboxRequest extends infer R ? R extends unknown ? Omit<R, 'channel' | 'id'> : never : never;

export function createSandboxClient(origin: string, options: SandboxClientOptions = {}): SandboxClient {
  const doc = options.document ?? document, view = doc.defaultView;
  if (!view) throw new Error('没有可以放测试沙箱的页面。');
  const startTimeoutMs = options.startTimeoutMs ?? 30_000, loadAllowanceMs = options.loadAllowanceMs ?? 60_000;
  const frame = doc.createElement('iframe');
  // 沙箱是另一个来源，allow-same-origin 只是让它保有自己的来源（Worker 和加载 Python 要用），碰不到主站。
  frame.setAttribute('sandbox', 'allow-scripts allow-same-origin');
  frame.setAttribute('referrerpolicy', 'no-referrer');
  frame.title = '测试沙箱';
  frame.hidden = true;
  frame.src = `${origin}/`;
  doc.body.append(frame);

  const pending = new Map<string, Pending>();
  let counter = 0, disposed = false, started: Promise<void> | null = null;
  const nextId = () => `${Date.now().toString(36)}-${++counter}`;

  const onMessage = (event: MessageEvent) => {
    if (event.origin !== origin || event.source !== frame.contentWindow) return;
    const parsed = SandboxResponseSchema.safeParse(event.data);
    if (!parsed.success) return;
    const waiting = pending.get(parsed.data.id);
    if (!waiting) return;
    pending.delete(parsed.data.id);
    clearTimeout(waiting.timer);
    waiting.resolve(parsed.data);
  };
  view.addEventListener('message', onMessage);

  function send(body: RequestBody, timeoutMs: number): Promise<SandboxResponse> {
    if (disposed) return Promise.reject(new Error('测试沙箱已经关了。'));
    const id = nextId();
    return new Promise<SandboxResponse>((resolve, reject) => {
      const timer = setTimeout(() => { pending.delete(id); reject(new Error('测试沙箱没有回应。')); }, timeoutMs);
      pending.set(id, { resolve, reject, timer });
      frame.contentWindow?.postMessage({ ...body, channel: SANDBOX_CHANNEL, id }, origin);
    });
  }

  function ready(): Promise<void> {
    // 沙箱页面加载完之前发的消息会丢，所以隔一会儿问一次，直到它回话。
    started ??= (async () => {
      const deadline = Date.now() + startTimeoutMs;
      while (Date.now() < deadline) {
        try {
          const answer = await send({ kind: 'ping' }, 500);
          if (answer.kind === 'pong' && answer.origin === origin) return;
        } catch (error) {
          if (disposed) throw error;
        }
      }
      throw new Error(`测试沙箱（${origin}）没有打开。`);
    })();
    started.catch(() => { started = null; });
    return started;
  }

  return {
    origin,
    ready,
    async runTests(files, timeoutMs = SANDBOX_LIMITS.testTimeoutMs) {
      try {
        await ready();
        const answer = await send({ kind: 'run-tests', files, timeoutMs }, timeoutMs + loadAllowanceMs);
        if (answer.kind === 'tests-result') return answer.result;
        return { status: 'crashed', message: answer.kind === 'rejected' ? `沙箱拒绝了这次请求：${answer.message}` : '沙箱回的不是测试结果。' };
      } catch (error) {
        return { status: 'crashed', message: error instanceof Error ? error.message : '测试沙箱出错了。' };
      }
    },
    async probe(canary) {
      await ready();
      const answer = await send({ kind: 'probe', canary }, loadAllowanceMs);
      if (answer.kind === 'probe-result') return answer.checks;
      throw new Error(answer.kind === 'rejected' ? answer.message : '沙箱回的不是自检结果。');
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      view.removeEventListener('message', onMessage);
      for (const waiting of pending.values()) { clearTimeout(waiting.timer); waiting.reject(new Error('测试沙箱已经关了。')); }
      pending.clear();
      frame.remove();
    },
  };
}
