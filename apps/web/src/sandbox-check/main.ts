// 测试沙箱的自检页，只在开发时打开：/sandbox-check.html。正式构建里没有它。
// 第九关的技术验证：沙箱是不是另一个来源、读不读得到主站存的东西、能不能联网、死循环能不能停下、停下以后还能不能接着跑。
import '../styles/tokens.css';
import type { SandboxProbeCheck, SandboxTestResult } from '@agent-learning/contracts';
import { SAMPLE_PROJECTS } from '../../../sandbox/src/samples';
import { createSandboxClient, currentSandboxOrigin } from '../local-backend/sandbox-client';

const root = document.getElementById('root') ?? document.body;

const PROBE_NAMES: Record<string, string> = {
  'origin': '沙箱和主站不是一个来源',
  'parent-dom': '沙箱读不到主站页面',
  'storage-local': '沙箱看不到主站 localStorage 里的东西',
  'storage-indexeddb': '沙箱看不到主站的 IndexedDB',
  'document-csp': '沙箱页面连不了外网',
  'worker-csp': 'Worker 连不了外网',
  'worker-lockdown': 'Worker 里联网和存储的接口拿掉了',
  'python-js-fetch': 'Python 用 js.fetch 连不了外网',
  'python-pyfetch': 'Python 用 pyodide.http 连不了外网',
  'python-run-js': 'Python 用 run_js 执行不了 JavaScript',
  'python-escape-global': 'Python 绕到全局也拿不到 fetch',
  'python-socket': 'Python 的 socket 连不出去',
  'python-urllib': 'Python 的 urllib 连不出去',
  'worker': 'Worker 能回话',
};

function line(text: string, ok?: boolean): HTMLElement {
  const item = document.createElement('li');
  item.textContent = ok === undefined ? text : `${ok ? '✓' : '✗'} ${text}`;
  if (ok === false) item.style.color = 'var(--danger-ink)';
  return item;
}
function section(title: string): HTMLUListElement {
  const heading = document.createElement('h2'), list = document.createElement('ul');
  heading.textContent = title;
  root.append(heading, list);
  return list;
}
function describe(result: SandboxTestResult): string {
  if (result.status === 'timeout') return `超时，${result.timeoutMs / 1000} 秒后停下`;
  if (result.status === 'crashed') return `出错：${result.message}`;
  const problems = result.problems.map(problem => `${problem.kind} ${problem.message}`).join('；');
  return `跑了 ${result.testsRun} 条，退出码 ${result.exitCode}${problems ? `，${problems}` : ''}`;
}

async function timed<T>(work: () => Promise<T>): Promise<[T, string]> {
  const started = performance.now();
  const value = await work();
  return [value, `${((performance.now() - started) / 1000).toFixed(1)} 秒`];
}

async function check() {
  root.replaceChildren(Object.assign(document.createElement('h1'), { textContent: '测试沙箱自检' }));
  const origin = currentSandboxOrigin();
  const basics = section('地址');
  basics.append(line(`主站：${location.origin}`), line(`沙箱：${origin ?? '没有（不在本机，也没设 VITE_SANDBOX_ORIGIN）'}`, origin !== null));
  if (!origin) return;

  // 在主站自己的存储里放一样东西，沙箱应该看不到。
  const canary = `agent-learning-sandbox-canary-${Math.random().toString(36).slice(2)}`;
  localStorage.setItem(canary, '主站的东西');
  await new Promise<void>((resolve, reject) => { const open = indexedDB.open(canary); open.onsuccess = () => { open.result.close(); resolve(); }; open.onerror = () => reject(open.error ?? new Error('IndexedDB 打不开')); });

  const client = createSandboxClient(origin);
  try {
    const [, startTime] = await timed(() => client.ready());
    basics.append(line(`沙箱打开了，用了 ${startTime}`, true));

    const probes = section('防线');
    const [checks, probeTime] = await timed(() => client.probe(canary));
    for (const item of checks as SandboxProbeCheck[]) probes.append(line(`${PROBE_NAMES[item.id] ?? item.id}：${item.detail}`, item.ok));
    probes.append(line(`自检用了 ${probeTime}`));

    const runs = section('跑测试');
    const plan: Array<[string, keyof typeof SAMPLE_PROJECTS, number, (result: SandboxTestResult) => boolean]> = [
      ['都过的项目', 'passing', 10_000, result => result.status === 'completed' && result.exitCode === 0],
      ['有一条没过的项目', 'failing', 10_000, result => result.status === 'completed' && result.problems[0]?.message === '2 != 3 : 码头线应为 3 件'],
      ['测试文件导入不了', 'loadError', 10_000, result => result.status === 'completed' && result.problems[0]?.kind === 'load'],
      ['死循环（3 秒超时）', 'endless', 3_000, result => result.status === 'timeout'],
      ['超时以后再跑一次', 'passing', 10_000, result => result.status === 'completed' && result.exitCode === 0],
    ];
    for (const [title, project, timeout, expected] of plan) {
      const [result, time] = await timed(() => client.runTests(SAMPLE_PROJECTS[project], timeout));
      runs.append(line(`${title}：${describe(result)}（${time}）`, expected(result)));
    }
  } catch (error) {
    basics.append(line(error instanceof Error ? error.message : String(error), false));
  } finally {
    client.dispose();
    localStorage.removeItem(canary);
    indexedDB.deleteDatabase(canary);
  }
  const again = document.createElement('button');
  again.type = 'button'; again.textContent = '再查一遍'; again.onclick = () => void check();
  root.append(again);
}

void check();
