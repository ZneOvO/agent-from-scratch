import { describe, expect, it } from 'vitest';
import { LOCKED_GLOBALS, lockDown } from '../src/lockdown';
import { probeExternal } from '../src/worker-protocol';

describe('拿掉 Worker 的联网和存储接口', () => {
  it('自己身上和原型上的都拿掉', () => {
    const proto = { fetch: () => 'proto', indexedDB: {} };
    const scope = Object.assign(Object.create(proto) as Record<string, unknown>, { WebSocket: class {}, importScripts: () => undefined, keep: 1 });
    expect(lockDown(scope)).toEqual([]);
    for (const name of LOCKED_GLOBALS) expect(name in scope).toBe(false);
    expect(scope['keep']).toBe(1);
  });

  it('拿不掉的报出来', () => {
    const scope = {} as Record<string, unknown>;
    Object.defineProperty(scope, 'fetch', { value: () => undefined, configurable: false });
    expect(lockDown(scope)).toEqual(['fetch']);
  });
});

describe('试连外网', () => {
  const events = () => {
    const target = new EventTarget();
    return { target, violate: () => target.dispatchEvent(Object.assign(new Event('securitypolicyviolation'), { effectiveDirective: 'connect-src' })) };
  };

  it('请求失败而且报了违反 CSP 才算挡住', async () => {
    const { target, violate } = events();
    const check = await probeExternal('x', () => { violate(); return Promise.reject(new TypeError('Failed to fetch')); }, target);
    expect(check).toEqual({ id: 'x', ok: true, detail: '被 CSP 的 connect-src 挡住了' });
  });

  it('只是失败、没有违反 CSP 的记录，不算', async () => {
    const check = await probeExternal('x', () => Promise.reject(new TypeError('Failed to fetch')), new EventTarget());
    expect(check.ok).toBe(false);
  });

  it('连上了就是没挡住', async () => {
    const check = await probeExternal('x', () => Promise.resolve(new Response('')), new EventTarget());
    expect(check).toMatchObject({ ok: false, detail: '连上了 https://example.com/' });
  });
});
