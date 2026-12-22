# apps/sandbox：第九关的测试沙箱

第九关里，模型改的是一个 Python 小项目（派件程序），改完要跑项目自己的测试。测试在这里跑。

## 它是什么

- 一个单独的小页面。主站把它放在藏起来的 iframe 里打开，只用 `postMessage` 交项目文件、拿测试结果。消息的格式在 `packages/contracts/src/sandbox.ts`，两边都校验。
- 页面里总备着一个 Web Worker，Worker 里用 [Pyodide](https://pyodide.org)（浏览器里的 Python 3.14）照 `python -m unittest discover -s tests` 跑一遍。
- 一次测试用一个 Worker，跑完就终止，马上备下一个。项目代码改过的 Python 状态留不到下一次。
- 跑太久（默认 10 秒）就终止 Worker，结果是 `timeout`。这是平台自动停，不作为教学内容。

## 三道防线

| 防线 | 挡住什么 |
| --- | --- |
| 另一个来源 | 开发时是主站端口加一，部署后是另一个子域名。沙箱读不到主站的 `localStorage`、IndexedDB（API key、进度都在那里），也碰不到主站页面 |
| CSP | `connect-src 'self'`，只能连沙箱自己（取 Pyodide 的文件）。写在页面的 meta 里，Worker 从 blob 地址创建，继承同一条 |
| 拿掉接口 | Pyodide 加载完、跑任何项目代码之前，Worker 里的 `fetch`、`XMLHttpRequest`、`WebSocket`、`indexedDB`、`importScripts` 等都删掉。Python 的 `js` 模块只看得到计时器和几个基本对象 |

Worker 的脚本用动态 `import()` 引进来，不写静态 `import`：新版浏览器（见于 Edge 159）把 Worker 里静态引入的脚本也按 `worker-src` 查，我们只许 `blob:`，会被拦下，Python 就起不来。

Pyodide 加载时要 `eval`，所以 CSP 里有 `'unsafe-eval'`。沙箱里没有秘密，又连不出去，这一条不放大风险。

自检页 `http://127.0.0.1:5173/sandbox-check.html`（只在开发时有）把每一道防线试一遍：从页面、Worker、Python 的几种写法去连外网，看主站存的东西，再跑几次测试，包括死循环超时和超时以后接着跑。端到端测试 `tests/e2e/sandbox.spec.ts` 对构建后的页面做同样的检查。

## 文件

| 文件 | 内容 |
| --- | --- |
| `index.html` | 沙箱页面。CSP 由 `vite.config.ts` 插进去 |
| `csp.ts` | 沙箱页面的 CSP |
| `vite.config.ts` | 沙箱自己的构建配置：把 Pyodide 的五个文件放到 `/pyodide/`，Worker 用 ES 模块 |
| `src/main.ts` | 页面：只听嵌着它的主站，管 Worker 的备用、超时、终止 |
| `src/worker.ts` | Worker：加载 Pyodide、拿掉接口、跑测试、自检 |
| `src/run-tests.ts` | 在 Pyodide 里跑测试，整理输出和没过的测试。Node 里的单元测试也用它 |
| `src/lockdown.ts` | 拿掉哪些全局接口 |
| `src/python-globals.ts` | Python 的 `js` 模块看得到什么 |
| `src/worker-protocol.ts` | 页面和 Worker 之间的消息；试连外网的办法 |
| `src/samples.ts` | 自检页、单元测试、端到端测试用的几个小项目 |

主站这一边在 `apps/web/src/local-backend/sandbox-client.ts`。

## 怎么开

不用单独开。根目录的 `vite.config.ts` 会带上它：

- `corepack pnpm dev`：主站 5173，沙箱 5174。
- `corepack pnpm build`：主站在 `dist/web`，沙箱在 `dist/web-sandbox`。
- `corepack pnpm preview`：主站 4173，沙箱 4174。
- 端到端测试：主站 41730，沙箱 41731。

主站在本机（`127.0.0.1` 或 `localhost`）时，沙箱地址就是主站端口加一。

## 部署

1. 构建主站之前设 `VITE_SANDBOX_ORIGIN`，写沙箱的来源，不带路径，例如 `https://sandbox.example.com`。它会进主站的 CSP（`frame-src`）和主站找沙箱的地方。
2. `dist/web` 放主站的域名，`dist/web-sandbox` 放沙箱的域名，都放在根路径。
3. 沙箱的服务要把 `.wasm` 按 `application/wasm` 发出去，大多数静态服务默认就是这样。

沙箱的域名必须和主站不同（不同子域名就行）。和主站同一个来源时，主站认为没有沙箱，第九关跑不了测试。

没设 `VITE_SANDBOX_ORIGIN`、又不在本机打开时，同样没有沙箱。

## 大小

Pyodide 的五个文件约 13.5 MB（`pyodide.asm.wasm` 9.6 MB、标准库 2.5 MB、`pyodide.asm.mjs` 1.3 MB，其余很小），第一次打开第九关时下载，之后浏览器会缓存。只用 Python 自带的标准库，不下载别的 Python 包。
