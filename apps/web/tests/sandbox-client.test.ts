// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SANDBOX_CHANNEL } from '@agent-learning/contracts';
import { createSandboxClient, sandboxOrigin } from '../src/local-backend/sandbox-client';
import type { SandboxClient } from '../src/local-backend/sandbox-client';

const page = (href: string) => new URL(href);

describe('沙箱开在哪里', () => {
  it('本机：主站端口加一', () => {
    expect(sandboxOrigin(page('http://127.0.0.1:5173/'))).toBe('http://127.0.0.1:5174');
    expect(sandboxOrigin(page('http://localhost:41730/sandbox-check.html'))).toBe('http://localhost:41731');
  });

  it('部署后：用设好的地址，只认来源', () => {
    expect(sandboxOrigin(page('https://course.example.com/'), 'https://sandbox.example.com')).toBe('https://sandbox.example.com');
    expect(sandboxOrigin(page('https://course.example.com/'), 'https://sandbox.example.com/')).toBe('https://sandbox.example.com');
    expect(sandboxOrigin(page('https://course.example.com/'), 'https://sandbox.example.com/run')).toBeNull();
    expect(sandboxOrigin(page('https://course.example.com/'), 'http://sandbox.example.com')).toBeNull();
    expect(sandboxOrigin(page('https://course.example.com/'), 'not a url')).toBeNull();
  });

  it('没设地址、又不在本机，或者和主站同一个来源，就没有沙箱', () => {
    expect(sandboxOrigin(page('https://course.example.com/'))).toBeNull();
    expect(sandboxOrigin(page('https://course.example.com/'), 'https://course.example.com')).toBeNull();
  });
});

describe('和沙箱说话', () => {
  const origin = 'http://127.0.0.1:5174';
  let client: SandboxClient | null = null;
  afterEach(() => { client?.dispose(); client = null; document.body.innerHTML = ''; });

  /** 装一个假的沙箱：收到请求就照 answer 回话。 */
  function fakeSandbox(answer: (request: Record<string, unknown>) => Record<string, unknown> | null) {
    client = createSandboxClient(origin, { startTimeoutMs: 2_000, loadAllowanceMs: 1_000 });
    const frame = document.querySelector('iframe');
    if (!frame?.contentWindow) throw new Error('没有放上 iframe');
    const target = frame.contentWindow, sent: Array<Record<string, unknown>> = [];
    vi.spyOn(target, 'postMessage').mockImplementation(((message: Record<string, unknown>) => {
      sent.push(message);
      const reply = answer(message);
      if (reply) setTimeout(() => window.dispatchEvent(new MessageEvent('message', { data: { channel: SANDBOX_CHANNEL, id: message['id'], ...reply }, origin, source: target })), 0);
    }) as typeof target.postMessage);
    return { frame, sent, client };
  }

  it('iframe 是藏起来的、另一个来源、只许跑脚本', () => {
    const { frame } = fakeSandbox(() => null);
    expect(frame.src).toBe(`${origin}/`);
    expect(frame.hidden).toBe(true);
    expect(frame.getAttribute('sandbox')).toBe('allow-scripts allow-same-origin');
  });

  it('先问一声，再交文件，拿回结果', async () => {
    const result = { status: 'completed', output: 'OK\n', outputTruncated: false, testsRun: 1, skipped: 0, problems: [], exitCode: 0, durationMs: 3 };
    const { sent, client } = fakeSandbox(request => request['kind'] === 'ping' ? { kind: 'pong', origin } : { kind: 'tests-result', result });
    await expect(client.runTests({ 'tests/test_a.py': 'pass\n' }, 5_000)).resolves.toEqual(result);
    expect(sent.map(message => message['kind'])).toEqual(['ping', 'run-tests']);
    expect(sent[1]).toMatchObject({ channel: SANDBOX_CHANNEL, files: { 'tests/test_a.py': 'pass\n' }, timeoutMs: 5_000 });
  });

  it('别的来源、别的窗口发来的消息不认', async () => {
    const { client } = fakeSandbox(() => null);
    const pending = client.ready();
    window.dispatchEvent(new MessageEvent('message', { data: { channel: SANDBOX_CHANNEL, kind: 'pong', id: '1', origin }, origin: 'https://evil.example', source: window }));
    await expect(pending).rejects.toThrow('没有打开');
  });

  it('沙箱一直不回话：跑测试不抛，变成 crashed', async () => {
    const { client } = fakeSandbox(request => request['kind'] === 'ping' ? { kind: 'pong', origin } : null);
    await expect(client.runTests({ 'tests/test_a.py': 'pass\n' }, 100)).resolves.toEqual({ status: 'crashed', message: '测试沙箱没有回应。' });
  });

  it('关掉以后不能再用', async () => {
    const { client } = fakeSandbox(() => null);
    client.dispose();
    expect(document.querySelector('iframe')).toBeNull();
    await expect(client.runTests({}, 100)).resolves.toMatchObject({ status: 'crashed' });
  });
});
