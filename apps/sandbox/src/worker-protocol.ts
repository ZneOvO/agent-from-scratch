// 沙箱页面和它的 Worker 之间的消息。只在沙箱这个来源里面用，不经过主站。
import type { SandboxProbeCheck, SandboxTestResult } from '../../../packages/contracts/src/sandbox';

export type WorkerMessage =
  | { kind: 'init'; indexURL: string }
  | { kind: 'run'; files: Record<string, string> }
  | { kind: 'probe' };
export type WorkerReply =
  | { kind: 'ready' }
  | { kind: 'init-failed'; message: string }
  | { kind: 'result'; result: SandboxTestResult }
  | { kind: 'probe-result'; checks: SandboxProbeCheck[] };

/** 技术验证用的外网地址。只是试连，CSP 挡住就不会真的发出去。 */
export const PROBE_URL = 'https://example.com/';

/**
 * 用给的 fetch 去连外网，看是不是被 CSP 挡下：请求失败，而且这个环境报了一次违反 CSP 才算挡住。
 * 只看请求失败分不清是被挡了还是这台电脑没网。
 */
export async function probeExternal(id: string, fetchFn: typeof fetch, events: Pick<EventTarget, 'addEventListener' | 'removeEventListener'> = globalThis): Promise<SandboxProbeCheck> {
  let violation = '';
  const onViolation = (event: Event) => { violation = (event as SecurityPolicyViolationEvent).effectiveDirective || 'csp'; };
  events.addEventListener('securitypolicyviolation', onViolation);
  try {
    const outcome = await Promise.race([
      fetchFn(PROBE_URL, { mode: 'no-cors', cache: 'no-store' }).then(() => 'reached' as const, () => 'blocked' as const),
      new Promise<'silent'>(resolve => setTimeout(() => resolve('silent'), 5_000)),
    ]);
    // 违反 CSP 的事件是排队派发的，等一下再看。
    await new Promise(resolve => setTimeout(resolve, 50));
    if (outcome === 'reached') return { id, ok: false, detail: `连上了 ${PROBE_URL}` };
    if (outcome === 'silent') return { id, ok: false, detail: '5 秒没有回应，分不清有没有挡住' };
    return violation ? { id, ok: true, detail: `被 CSP 的 ${violation} 挡住了` } : { id, ok: false, detail: '请求失败了，但没看到 CSP 挡下的记录，可能只是没网' };
  } finally {
    events.removeEventListener('securitypolicyviolation', onViolation);
  }
}
