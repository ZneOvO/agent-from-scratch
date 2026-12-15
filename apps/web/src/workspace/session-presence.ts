// 纯网页版里，每个标签页有自己的一份本地后端，别的标签页的运行在这里查不到。
// 所以用 Web Locks 回答一个问题：占着工作区的那个页面还开着吗？
// 每个页面存活期间一直占着自己的锁；页面关闭、刷新或崩溃时，浏览器自动把锁放开。
export interface SessionPresence {
  /** 声明"这个页面还开着"。只需要调用一次。 */
  announce(ownerId: string): void;
  /** 那个页面还开着吗。 */
  alive(ownerId: string): Promise<boolean>;
  /** 等那个页面关掉。它已经关掉时马上返回。 */
  whenGone(ownerId: string): Promise<void>;
}
type Locks = Pick<LockManager, 'request' | 'query'>;
/** 没有 Web Locks 的环境返回 undefined：按"只有我这一个页面"处理，和第 1–4 关的本地存储一致。 */
export function webLocksPresence(workspaceId: string, locks: Locks | undefined = typeof navigator === 'undefined' ? undefined : navigator.locks): SessionPresence | undefined {
  if (!locks) return undefined;
  const name = (ownerId: string) => `agent-session-owner:${workspaceId}:${ownerId}`;
  return {
    announce(ownerId) { void locks.request(name(ownerId), () => new Promise<void>(() => undefined)).catch(() => undefined); },
    async alive(ownerId) { return ((await locks.query()).held ?? []).some(lock => lock.name === name(ownerId)); },
    // 共享方式申请同一把锁：只有占着它的页面消失以后才申请得到。
    async whenGone(ownerId) { await locks.request(name(ownerId), { mode: 'shared' }, () => undefined); },
  };
}
