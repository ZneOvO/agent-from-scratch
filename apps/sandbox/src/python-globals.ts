// Python 里的 js 模块能看到什么。默认是 Worker 的整个全局，这里只给几样不能联网、不能存东西的。
// pyodide.http（要 fetch、XMLHttpRequest）、pyodide.code.run_js（要 eval）在这里面都用不了。
// 这只是一道防线：js.Object.constructor 还是能造出看得到全局的函数，所以 Worker 加载完还要 lockDown()，
// 而且整个沙箱和主站不是一个来源、有 CSP。
export function pythonGlobals(): Record<string, unknown> {
  return { setTimeout, clearTimeout, setInterval, clearInterval, Object, Array, Date, WeakRef };
}
