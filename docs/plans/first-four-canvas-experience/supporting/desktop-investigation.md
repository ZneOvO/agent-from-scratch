# Windows 桌面化只读调查

日期：2026-11-01。本调查始于桌面方向尚待选择时；随后 Q35–Q39 已确认桌面正式入口、关窗、记住连接、跨重启待评测证据及便携包。下文保留技术选择依据，末节记录已收敛提案。调查不修改产品代码、不读取凭据、不启动服务或真实模型请求。

## 当前形态

- scripts/launcher/Launcher.cs:301 为 WinForms 主窗口；402、425–428 在服务就绪后调用系统默认浏览器。当前 exe 是服务启动器，不承载学习界面。
- scripts/package-windows.mjs 与 docs/release/windows-launcher.md 已定义便携 ZIP，内含 Node、前后端产物和生产依赖。普通用户无需安装 Node/pnpm；当前要求 Windows 10/11 x64 和 .NET Framework 4.8。
- apps/server/src/index.ts 监听 127.0.0.1:3000；application.ts 提供静态页面，严格校验 loopback/Host/Origin/sec-fetch-site；前端相对路径 API 使用同源 cookie 和 SSE。
- 草稿、成绩、轨迹、workspaceId、文件句柄主要在浏览器 IndexedDB，受 profile/origin 影响。后端主要运行/评测 receipt 和模型凭据仍是进程内状态。桌面化不能自动解决跨重启待评测证据恢复。
- 现有单实例、私有启动/关闭管道、Windows Job 和端口冲突处理可以复用设计。窗口退出和后台继续仍是新的产品选择。
- CredentialFileAccess 已有窄接口，可适配桌面文件选择；外链、下载、剪贴板、打印、Worker 仍需嵌入环境核验。是否记住 key/自动绑定需另行确定。

## 官方技术依据

- [WebView2 简介](https://learn.microsoft.com/en-us/microsoft-edge/webview2/)：允许在原生 Windows 应用内使用 HTML/CSS/JS，支持 .NET Framework 4.6.2 及以上。结合现有 WinForms 启动器，可作为继续复用 React 和 Node 服务的候选。
- [WebView2 分发](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/distribution)：生产使用 WebView2 Runtime；不能以系统 Edge 浏览器直接替代。Evergreen 和随包固定版本都有运行时分发要求，安装/缺失处理需纳入交付。
- [Electron 进程模型](https://www.electronjs.org/docs/latest/tutorial/process-model)：主进程提供 Node.js 和窗口/原生能力，renderer 使用 Web 技术；是复用 React 的另一候选，但并不自动替代既有后端业务接口。
- [Electron 安全指南](https://www.electronjs.org/docs/latest/tutorial/security)：本地壳的桥接权限、上下文隔离和外部导航需要明确设计，不能把任意网页内容接入本机能力。
- [Tauri 架构](https://v2.tauri.app/concept/architecture/) 与 [Node sidecar](https://v2.tauri.app/learn/sidecar-nodejs/)：可复用 Web 界面并打包 Node 服务，但会新增 Rust/sidecar 工程链；没有事实表明本项目必须采用它。

## 规划判断与待决边界

基于当前 Windows 本地运行定位，独立桌面窗口有助于统一启动、服务生命周期、应用数据和文件操作。拖拽画布的质量仍取决于本轮交互实现与验证；不能承诺仅改宿主就会更流畅。

建议首先考虑桌面宿主复用现有 React 与 Node 内核，优先评估现有 WinForms + WebView2 的增量路线。纯原生界面重写涉及整套组件、画布和测试重做，当前需求未显示必须付出该成本。

需由用户明确：本轮是否以 Windows 桌面版为正式入口，浏览器是否仍为正式支持入口。选定桌面化后再对齐窗口关闭/后台运行、连接凭据保存、跨重启多任务评测进度及分发形态；不由“桌面化”自动推导托盘、安装器、自动更新或全原生重写。

## Q35–Q39 后的提案

上述产品问题现已收敛，具体回答见 grilling-decisions。v2.0.0 选择增量 WinForms + WebView2 宿主；固定运行时与 Node 随包，程序资源与用户数据独立。Fixed Runtime 需随产品维护更新，Win10 的 AppContainer 读取权限限定于 runtime 目录；UNC 网络路径不作为正式便携运行位置。[微软分发文档](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/distribution)

使用明确的稳定 UDF，避免默认存储位置跟随 exe 路径。草稿、cookie 和 IndexedDB 的 profile/同源身份需在升级中保持。[WebView2 User Data Folder](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/user-data-folder)

Windows 记住连接采用 CurrentUser 范围的 ProtectedData/DPAPI；不是将 key 加字段写进普通草稿 JSON。[ProtectedData 文档](https://learn.microsoft.com/en-us/dotnet/api/system.security.cryptography.protecteddata?view=windowsdesktop-9.0)

只读本地环境检查确认 Node v24.19.0 且 node:sqlite 的 DatabaseSync 可导入。对应 [Node v24 SQLite 源文档](https://raw.githubusercontent.com/nodejs/node/v24.x/doc/api/sqlite.md) 提供该 API；它是同步接口，持久化 Owner 需串行 Worker/队列隔离写入，不照搬 v26 新 API。该检查不等于持久化实现或崩溃恢复已验证。

现有第五关 agent-sessions/authentication.ts 有 HMAC/持久 key 与证据验证模式可借鉴，但作用域、task/topic 和运行上下文与本轮不同；不得直接解除旧校验或只信浏览器保存的 receipt。新版服务端 Run/成绩/证据要以 workspace、方法和任务身份重新建立完整恢复链。
