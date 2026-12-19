// 沙箱页面的 CSP。写进 index.html 的 meta（开发和构建都有），开发和预览的服务器另外作为响应头发一份。
// Worker 从 blob 地址创建，继承这一条，所以 Worker 里也只能连沙箱自己。
// Pyodide 加载时要 eval（Emscripten 的 EM_ASM），所以要 'unsafe-eval'；沙箱里没有任何秘密，又连不出去，这一条不放大风险。

export const SANDBOX_CSP = [
  "default-src 'none'",
  "script-src 'self' 'unsafe-eval' 'wasm-unsafe-eval'",
  "connect-src 'self'",
  'worker-src blob:',
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

/** 只在本机的开发和预览服务器上作为响应头发：只许本机的主站把沙箱嵌进去。meta 里写 frame-ancestors 不管用。 */
export const SANDBOX_LOCAL_FRAME_ANCESTORS = "frame-ancestors http://127.0.0.1:* http://localhost:*";
