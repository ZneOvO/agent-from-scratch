// Pyodide 加载完以后、跑任何项目代码之前，把 Worker 里能联网、能开新线程、能碰存储的东西都拿掉。
// 这是第三道防线：第一道是另一个来源（读不到主站的数据），第二道是沙箱页面的 CSP（connect-src 'self'），
// Worker 从 blob 地址创建，继承页面的 CSP。这里再删一遍，CSP 万一没生效，测试也连不出去。

/** 要拿掉的全局名字。只删这些，postMessage、setTimeout 这些 Pyodide 和沙箱自己要用的留着。 */
export const LOCKED_GLOBALS = Object.freeze([
  'fetch', 'XMLHttpRequest', 'WebSocket', 'WebSocketStream', 'EventSource', 'WebTransport', 'RTCPeerConnection',
  'importScripts', 'Worker', 'SharedWorker', 'indexedDB', 'caches', 'BroadcastChannel', 'navigator',
]);

/** 从全局对象和它的原型链上删掉这些名字（fetch 之类定义在 WorkerGlobalScope 的原型上，只删自己那一层删不干净）。 */
export function lockDown(scope: object = globalThis): string[] {
  const left: string[] = [];
  for (const name of LOCKED_GLOBALS) {
    for (let owner: object | null = scope; owner && owner !== Object.prototype; owner = Object.getPrototypeOf(owner)) {
      if (Object.prototype.hasOwnProperty.call(owner, name)) {
        try { Reflect.deleteProperty(owner, name); } catch { /* 删不掉的下面会报出来。 */ }
      }
    }
    if ((scope as Record<string, unknown>)[name] !== undefined) left.push(name);
  }
  return left;
}
