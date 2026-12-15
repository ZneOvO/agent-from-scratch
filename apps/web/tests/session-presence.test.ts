// "那个页面还开着吗"靠 Web Locks 回答。Node 里没有 Web Locks，这里用一个按规范行为写的替身。
import { afterEach, describe, expect, it, vi } from 'vitest';
import { webLocksPresence } from '../src/workspace/session-presence';

/** 只实现用到的部分：独占锁、共享锁、排队、query().held。release(name) 模拟占锁的页面关掉。 */
function fakeLocks() {
  const held = new Map<string, { mode: 'exclusive' | 'shared'; count: number }>(), waiting: { name: string; mode: 'exclusive' | 'shared'; grant: () => void }[] = [];
  const free = (name: string, mode: 'exclusive' | 'shared') => { const lock = held.get(name); return !lock || (mode === 'shared' && lock.mode === 'shared'); };
  const pump = () => { for (const item of [...waiting]) if (free(item.name, item.mode)) { waiting.splice(waiting.indexOf(item), 1); item.grant(); } };
  const drop = (name: string) => { const lock = held.get(name); if (!lock) return; if (--lock.count <= 0) held.delete(name); pump(); };
  async function request(name: string, a: unknown, b?: unknown): Promise<unknown> {
    const mode = typeof a === 'object' && a !== null && (a as { mode?: string }).mode === 'shared' ? 'shared' as const : 'exclusive' as const;
    const callback = (typeof a === 'function' ? a : b) as () => unknown;
    if (!free(name, mode)) await new Promise<void>(grant => { waiting.push({ name, mode, grant }); });
    const lock = held.get(name); if (lock) lock.count++; else held.set(name, { mode, count: 1 });
    try { return await callback(); } finally { drop(name); }
  }
  return { locks: { request, query: async () => ({ held: [...held.keys()].map(name => ({ name })), pending: [] }) } as unknown as Pick<LockManager, 'request' | 'query'>, release: (name: string) => { held.delete(name); pump(); } };
}
const settled = async (promise: Promise<void>) => { let done = false; void promise.then(() => { done = true; }); await new Promise(resolve => setTimeout(resolve, 5)); return done; };

describe('webLocksPresence', () => {
  afterEach(() => { vi.unstubAllGlobals(); });
  it('浏览器没有 Web Locks 时返回 undefined', () => { vi.stubGlobal('navigator', {}); expect(webLocksPresence('w')).toBeUndefined(); });

  it('页面声明以后算"还开着"；锁放开以后算"已经关了"，等它的人被叫醒', async () => {
    const browser = fakeLocks(), a = webLocksPresence('w', browser.locks)!, b = webLocksPresence('w', browser.locks)!;
    expect(await b.alive('tab-a')).toBe(false);
    await b.whenGone('tab-a');
    a.announce('tab-a');
    expect(await b.alive('tab-a')).toBe(true);
    const gone = b.whenGone('tab-a'), alsoGone = b.whenGone('tab-a');
    expect(await settled(gone)).toBe(false);
    browser.release('agent-session-owner:w:tab-a');
    await gone; await alsoGone;
    expect(await b.alive('tab-a')).toBe(false);
  });

  it('不同工作区、不同页面互不影响', async () => {
    const browser = fakeLocks();
    webLocksPresence('w1', browser.locks)!.announce('tab-a');
    expect(await webLocksPresence('w2', browser.locks)!.alive('tab-a')).toBe(false);
    expect(await webLocksPresence('w1', browser.locks)!.alive('tab-b')).toBe(false);
    await webLocksPresence('w2', browser.locks)!.whenGone('tab-a');
  });
});
