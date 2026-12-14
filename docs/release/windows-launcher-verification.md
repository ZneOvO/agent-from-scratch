> 历史 v1 外部浏览器启动器记录，非当前 WebView2 验收。当前证据见 [n01 verification](../work-products/first-four-canvas-experience/n01/verification.md)。

# Windows 一体启动器验证记录

验证日期：2026-10-25。应用版本 0.3.0，Windows x64，包内 Node 24.19.0。

## Fake-IP 通用兼容更新

后续实测发现网页工具仍被 Clash 的 Fake-IP 拦截：`docs.python.org → 198.18.0.6`、`developer.mozilla.org → 198.18.0.7`，生产传输均返回 `OUTBOUND_ADDRESS_BLOCKED`，`sent=false`。逐域名修改代理配置只能解决当前配置，因此改为服务默认识别常见 Fake-IP 并通过固定公网地址的 HTTPS DNS 重新解析，保留所有目标地址与实际连接校验。

回归用例先运行失败，精确复现 GET/POST 的同一错误，再实现修复。`node node_modules/vitest/vitest.mjs run packages/integrations apps/server/credentials`：14 个文件、163 项全部通过，包含 29 项新增的 Fake-IP、私网混合答案、DNS 备用服务、响应校验/大小、取消与超时测试。类型检查、相关源码 ESLint、共享模块边界及 diff 检查通过。未重复运行全量课程/前端测试。

本机保持上述 Fake-IP 解析、不再添加网页域名排除项，真实 `read_webpage` 工具两项成功：Python 文档提取 16039 字符 / 103 块，MDN 提取 5577 字符 / 54 块，来源记录均为 real。未读取凭据或调用付费模型。[实测记录](../work-products/windows-launcher/fakeip-webpages.json)。

自动兼容范围为系统 DNS 返回 `198.18.0.0/15` 的域名。真正的内网地址和字面量受限 IP 继续拒绝；自定义其他 Fake-IP 网段及阻断公共 HTTPS DNS 的网络不承诺兼容。使用新包需先退出旧启动器，避免单实例机制复用旧服务。

本次完整重新构建的包为 `release/AgentLearning-0.3.0-windows-x64-20261025T055757Z.zip`，大小 49,987,267 字节；SHA-256 为 `64dd16348c4c22a1999d3d9e9b72ef15f2933db6202819cf74253fc711b37157`。已通过 Python `zipfile -t` 独立校验。包内后端包含自动 Fake-IP 解析，内置使用说明已同步更新。

对该新版 ZIP 执行 `scripts/launcher/verify-package.mjs`，9 项专项检查全部通过，包括仓库外独立启动、真实浏览器加载、重复启动复用、正常停止、IndexedDB 保留、父进程异常退出、端口冲突、缺失文件和 stdin EOF。[新版包验收记录](../work-products/windows-launcher/fakeip-launcher-verification.json)。验收使用隔离浏览器和临时端口，没有停止使用者当前运行的旧版本。

## 初版交付物

- 目录：`release/AgentLearning-0.3.0-windows-x64-20261025T044751Z/`
- 入口：目录中的 `Agent学习.exe`
- ZIP：`release/AgentLearning-0.3.0-windows-x64-20261025T044751Z.zip`
- SHA-256：`a932ce6a7219507115299192c203372e427223ac5874d2359d65acec43f404a2`
- 自动验收原始记录：ZIP 旁的 `.verification.json`，以及 [证据副本](../work-products/windows-launcher/verification.json)。
- [启动窗口](../work-products/windows-launcher/launcher.png) / [真实网页](../work-products/windows-launcher/learning-page.png)。

最终包由 `node scripts/package-windows.mjs` 完整生成成功；该脚本即 `pnpm package:windows` 的入口。ZIP 另经 Python 标准库 `zipfile -t` 独立解压校验通过，保留包内 Node 及全部运行依赖的许可证。

## 初版发布包专项：9 项通过

执行：`node scripts/launcher/verify-package.mjs release/AgentLearning-0.3.0-windows-x64-20261025T044751Z.zip`

| 场景 | 结果 |
| --- | --- |
| 实际 ZIP 解压到仓库外中文和含空格目录，PATH 不含 Node/pnpm，注入无效 NODE_OPTIONS/NODE_PATH | 真实 exe 和内置 Node 独立启动成功 |
| 重复启动 | 复用原启动器，后端保持同一实例 |
| 真实浏览器加载 | React 页面正常渲染，无浏览器 JavaScript 错误 |
| 浏览器打开且保留未发送 HTTP 的 TCP 预连接时退出 | 私有管道正常停止，返回 0，端口释放 |
| 同一浏览器来源和 profile 重启 | IndexedDB 探针数据仍存在 |
| 强制结束启动器 | Windows Job 清理所属 Node，端口释放 |
| 端口被其他程序占用 | 明确报错，不换端口、不结束对方 |
| 缺失网页文件 | 明确提示完整解压，未启动残缺服务 |
| 后端不依赖 Windows Job 的父管道 EOF | 正常退出并释放端口 |

验证没有读取用户凭据，没有发起真实模型调用，浏览器使用隔离 profile。启动器窗口采用同一原生 Form 离屏绘制并人工查看；该证据不等于逐按钮桌面自动化。

## 代码与现有回归

- `tsc --noEmit`：通过。
- 对全部本次变更的 TypeScript/JavaScript 运行 ESLint：通过。
- `scripts/check-boundaries.mjs`、`git diff --check`：通过。
- 正式生产构建：通过，保留现有前端大于 500 kB 的 bundle 提示。
- 全量 Vitest 首轮：71 个文件，818 个用例；810 通过、8 失败。首轮与打包同时进行，失败包括超时及异步状态断言；没有把资源竞争视为已经证实的唯一原因。
- 对全部失败用例定向串行复测：全部通过。第四关 1 项通过；其余 4 个文件中 8 项通过（其中包含同组参数化用例）。这不是第二次全量通过记录。

涉及首轮失败的文件：`tests/integration/level04/frontend.test.ts`、`tests/integration/level05-session-server.test.ts`、`tests/integration/level05-submission.test.ts`、`tests/integration/level05/frontend.test.ts`、`apps/web/tests/session-http-join.test.ts`。

## 修复与限制

浏览器预连接曾使托管服务停止等待到 10 秒上限。已用真实 Node 子进程和一条不发送 HTTP 的 TCP 连接最小复现：修复前退出码 1、10057 ms；在应用取消钩子之后关闭本服务 HTTP 连接后，退出码 0、42 ms。该反例已并入发布包验收。

Windows 图形程序的无控制台验证改为直接读写继承管道；启动等待上限为 60 秒，以容纳观察到的首次依赖加载延迟。系统归档工具在本机出现崩溃，最终构建改用锁定的 fflate 0.8.3，生成标准 UTF-8 ZIP 并独立校验。

尚未在全新 Windows 虚拟机验证，也未逐一验证各系统默认浏览器关联。运行要求仍是 Windows 10/11 x64、系统 .NET Framework 4.8；应用尚未代码签名。学习记录仍由原浏览器存储机制管理，未新增跨浏览器存档迁移或活动任务崩溃续跑。
