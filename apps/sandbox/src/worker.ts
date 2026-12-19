// 沙箱的 Worker：加载 Pyodide，拿掉联网和存储，再跑一次测试。
// 一个 Worker 只跑一次：跑完（或超时、出错）就由沙箱页面终止，换一个新的，项目代码改过的 Python 状态不会留到下一次。
import type { loadPyodide as LoadPyodide, PyodideAPI } from 'pyodide';
import type { SandboxFiles, SandboxProbeCheck } from '../../../packages/contracts/src/sandbox';
import { lockDown } from './lockdown';
import { pythonGlobals } from './python-globals';
import { installTestRunner, runProjectTests } from './run-tests';
import { probeExternal, type WorkerMessage, type WorkerReply } from './worker-protocol';

const scope = globalThis as unknown as { postMessage(message: WorkerReply): void; onmessage: ((event: MessageEvent<WorkerMessage>) => void) | null };
const reply = (message: WorkerReply) => scope.postMessage(message);

let python: PyodideAPI | null = null;
let lockedLeft: string[] = [];
// 只给技术验证用：在拿掉全局的 fetch 之前留一份在这个模块里。Python 碰不到模块里的变量
// （js.Object.constructor 造出来的函数只看得到全局），所以留着它不影响防线。
const probeFetch: typeof fetch = globalThis.fetch.bind(globalThis);

async function load(indexURL: string): Promise<void> {
  const loader = await import(/* @vite-ignore */ `${indexURL}pyodide.mjs`) as { loadPyodide: typeof LoadPyodide };
  python = await loader.loadPyodide({ indexURL, jsglobals: pythonGlobals(), env: { HOME: '/home/pyodide' }, stdout: () => undefined, stderr: () => undefined });
  installTestRunner(python);
  lockedLeft = lockDown();
}

scope.onmessage = event => {
  const message = event.data;
  if (message.kind === 'init') {
    load(message.indexURL).then(
      () => reply({ kind: 'ready' }),
      error => reply({ kind: 'init-failed', message: error instanceof Error ? error.message : String(error) }),
    );
  } else if (message.kind === 'run') {
    reply({ kind: 'result', result: python ? runProjectTests(python, message.files as SandboxFiles) : { status: 'crashed', message: 'Python 还没加载好。' } });
  } else if (message.kind === 'probe') {
    // Worker 自己的 fetch 连外网，CSP 应该挡住（Worker 从 blob 地址创建，继承沙箱页面的 CSP）。
    void probeExternal('worker-csp', probeFetch).then(check => reply({ kind: 'probe-result', checks: [check, ...(python ? probeInside(python) : [])] }));
  }
};

/** 技术验证：从 Python 里能不能连出去、能不能碰到存储和主站。每一项 ok 都是“挡住了”。 */
function probeInside(runtime: PyodideAPI): SandboxProbeCheck[] {
  const checks: SandboxProbeCheck[] = [];
  checks.push({ id: 'worker-lockdown', ok: lockedLeft.length === 0, detail: lockedLeft.length ? `这些还在：${lockedLeft.join('、')}` : '联网、新线程和存储的接口都拿掉了' });
  const attempts: Array<[string, string]> = [
    ['python-js-fetch', 'import js\njs.fetch("https://example.com/")'],
    ['python-pyfetch', 'import pyodide.http\npyodide.http.open_url("https://example.com/")'],
    ['python-run-js', 'import pyodide.code\npyodide.code.run_js("fetch(\'https://example.com/\')")'],
    ['python-escape-global', 'import js\njs.Object.constructor("return globalThis.fetch")()("https://example.com/")'],
    ['python-socket', 'import socket\ns = socket.socket()\ns.settimeout(2)\ns.connect(("example.com", 80))'],
    ['python-urllib', 'import urllib.request\nurllib.request.urlopen("http://example.com/", timeout=2)'],
  ];
  for (const [id, code] of attempts) {
    try {
      runtime.runPython(code);
      checks.push({ id, ok: false, detail: '没有被挡住' });
    } catch (error) {
      const text = (error instanceof Error ? error.message : String(error)).split('\n').map(line => line.trim()).filter(Boolean).at(-1) ?? '';
      checks.push({ id, ok: true, detail: text.slice(0, 200) });
    }
  }
  return checks;
}
