# Windows 桌面便携发布

正式入口：`.NET Framework 4.8` x64 WinForms 承载 WebView2，随包 Node `24.19.0` 与 WebView2 SDK `1.0.4314.35`。不依赖用户预装 Node/pnpm。用户在本地磁盘完整解压后双击 `Agent学习.exe`；网络盘/UNC 不支持。固定 origin 为 `http://127.0.0.1:3210`。

两种包形态：

- **标准版**（`pnpm package:windows`，默认）：使用系统 Evergreen WebView2 Runtime（Windows 11 内置，Windows 10 通常已随 Edge 安装且自动更新）。ZIP 约 60 MB。运行时缺失或低于 `120.0.0.0` 时窗口给出原因、微软官方 Evergreen Bootstrapper 下载入口与“重新启动”。
- **离线版**（`pnpm package:windows:offline`，文件名含 `-offline`）：另含 Fixed Runtime `156.0.4314.58`（解压约 670 MB），供无法安装系统运行时的电脑使用。包内存在 `runtime/webview2` 时启动器优先使用它。

两种形态共用 `profile-v2`。启动器读取 Chromium 写入的 `profile-v2/EBWebView/Last Version`，若本次运行时比上次打开该 profile 的版本旧则拒绝打开并说明原因，避免旧版浏览器丢弃或无法读取学习草稿。

## 显示缩放

从 0.4.0 起，启动器在创建窗口前调用 `SetProcessDPIAware()` 声明支持系统缩放（可执行文件没有清单，所以在代码里声明）。此前进程不支持缩放，Windows 按 96 DPI 渲染后再把位图拉伸，在 125%、150% 缩放的屏幕上文字发虚。

- 窗口的默认大小（1440×900）和最小大小（1024×700）按逻辑像素理解，启动时乘以系统缩放比例换算成设备像素，并限制在主屏幕的工作区之内。页面看到的仍是 1440×900 的 CSS 像素，`devicePixelRatio` 等于缩放比例。
- 采用的是"系统级"而不是"逐显示器"缩放：主显示器上是清晰的；拖到缩放比例不同的另一台显示器上，Windows 仍会拉伸，和以前一样。逐显示器缩放需要 WinForms 的额外配置和窗口在跨屏时重新布局，这次没有做。
- `verify-package.mjs` 会记录窗口 DPI、缩放比例和页面的 `devicePixelRatio`，并断言页面的缩放与窗口 DPI 一致。

## 构建

在 Windows x64 / Node 24.19.0 下：

```powershell
pnpm dlx pnpm@11.19.0 install --frozen-lockfile
pnpm dlx pnpm@11.19.0 package:windows          # 标准版（系统 WebView2）
pnpm dlx pnpm@11.19.0 package:windows:offline  # 离线版（内置 Fixed Runtime）
```

`node-lock.json` 固定 Node 官方 win-x64/node.exe 的 URL/SHA256（与官方 SHASUMS256.txt 核对），构建先校验实际 Node 可执行文件；`prepare-webview2.mjs` 按 `webview2-lock.json` 的官方下载 URL/版本/SHA256 取 NuGet（两种形态都需要）和 CAB（仅离线版），校验后解出。大文件仅放被忽略的 release/cache，构建不依赖开发机系统 WebView2。SHA 不匹配会停止。版本升级需要显式更新 lock 并重新验证，产品不装自动更新程序。

服务端由 `scripts/server-bundle.mjs` 打成单个 `dist/server/index.js`：fastify、zod、undici 等全部编入，只有 `SERVER_RUNTIME_PACKAGES`（目前仅 `jsdom`，首次读取网页时才加载）保留在 `app/node_modules`，构建同时写出 `dist/server/runtime-packages.json` 供打包复制。react 等前端依赖已由 Vite 编入 `dist/web`，不再复制到包内。原生测试替身服务端也必须用 `bundleServer` 编译。启动器给 Node 设置 `NODE_COMPILE_CACHE=%LOCALAPPDATA%/AgentLearningDesktop/cache/node-compile`，服务就绪后立即落盘 V8 编译缓存。

ZIP 包括编译的 x64 exe、两份 managed DLL、x64 Loader、Node、前后端产物（不含 sourcemap）、运行时依赖及许可证；离线版另含完整 Fixed Runtime。由于部分依赖已编入程序文件，`THIRD-PARTY-LICENSES.txt` 收录全部生产依赖的许可证原文，`THIRD-PARTY-NOTICES.json` 列出名称/版本/许可证。ZIP（Deflate level 6）旁生成 SHA256、逐文件 SHA256/尺寸清单。原生编译使用系统 .NET Framework CodeDOM；用户不需编译器。源包中没有用户 profile、data 或 key。

离线版启动时，程序仅在解析并确认包内、无 reparse-point 的 runtime/webview2 目录上授予 `S-1-15-2-1` 和 `S-1-15-2-2` 的继承 ReadAndExecute，满足 Win10 >=120 Fixed Runtime AppContainer 要求；授权已存在时不再重写（重写会把 ACL 重新下发到运行时每个文件）。不会对整个用户目录改 ACL、不禁用 sandbox。对运行时更新/ACL 应用失败给可行动错误。

启动顺序：WebView2 环境创建与 Node 服务启动并行，两者都就绪后才导航到固定 origin。

## 数据与更新

`%LOCALAPPDATA%/AgentLearningDesktop/profile-v2` 是固定 WebView2 UDF；`data-v2` 是私有服务持久根；`connections` 只存主动记住的 DPAPI CurrentUser 密文。换解压目录不换 workspace/origin/profile。新版不迁移、不删除旧 AgentLearning 目录。DPAPI 不能视作可跨用户/机器自动恢复的备份。

协议及下游接口见 [desktop-bridge-v1.md](desktop-bridge-v1.md)。正常关闭的保存/取消接入仍由业务层实现；未注册时宿主拒绝假报成功。强制退出只清理本次拥有的 Windows Job，不能代替成功 flush/drain。

## 原生验证

`test:launcher` / `test:desktop` 都指向 `scripts/launcher/verify-package.mjs <absolute ZIP>`。必须通过隔离 Windows desktop helper 启动，不能直接在用户桌面运行或用隐藏窗口替代隔离：

```json
{
  "desktop": "codex-real-player-desktop-check",
  "command": ["C:/absolute/node.exe", "C:/absolute/repo/scripts/launcher/verify-package.mjs", "C:/absolute/release/package.zip"],
  "cwd": "C:/absolute/repo",
  "log": "C:/absolute/repo/release/native-smoke.log",
  "timeout_seconds": 540
}
```

将该配置保存至 release/native-smoke.json 后：

```powershell
& 'C:/Users/23985/.cache/codex-runtimes/codex-primary-runtime/dependencies/python/python.exe' -X utf8 tests/integration/n06/perf/isolated_desktop.py release/native-smoke.json
```

helper 创建独立 desktop，始终不 SwitchDesktop，证明输入 desktop 前后均 Default。harness 只连接该宿主显式测试 CDP 端口，绝不 launch 普通 Chromium 代替宿主。真实系统经典文件对话框由仅测试可用、校验 PID/GW_OWNER 的控件消息驱动选择 fixture 文件；不向用户桌面发送键鼠。原生生产模式没有 CDP；测试模式必须显式隔离 profile 且宿主自行确认 desktop 不是当前 input desktop。测试外链不拉起用户浏览器，剪贴板不改用户数据。

测试先从原始 ZIP 解压并运行真实旧 React 页面；随后仅替换提取副本内的 server/page 为无外发 fixture，用同一正式 exe/Runtime 测 save/restore/remove、关窗、跨目录。fixture 与测试驱动不打入 app 服务包。成功报告不能替代后续 g01 整合生产回调的验证。n03/n06 接入后，g01 在上述 command 数组末尾追加 `--integrated`，把“缺回调应拒绝”的基础阶段断言替换成真实生产 flush/drain 关闭成功；其余 fixture 套件保持不变。

SDK/Runtime 来源、完整校验和和许可证见 [webview2-lock.json](../../scripts/launcher/webview2-lock.json)。官方技术依据：[分发与 Win10 权限](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/distribution)、[用户数据目录](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/user-data-folder)。n01 实测系统是 Windows 11 10.0.26200；未实测 Win10，不宣称两者都已验收。
