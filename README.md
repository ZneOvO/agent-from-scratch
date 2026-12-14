# 从零开始的 Agent 学习

在 Windows 独立桌面窗口中亲手搭建 Agent：连接模型、组织消息、调用网页工具、显式搭建循环，再学习会话与运行控制。前四关使用自由组件画布，草稿、完整运行证据和成绩保存到稳定的新版用户数据目录。

当前为 **0.4.0 本地候选**，注册前五关，没有自动发布。0.4.0 是界面改版：全部界面换成中性灰白加靛蓝的配色与新布局，功能与课程规则没有变化；改版范围、每个阶段验证了什么和没有验证什么，见[改版方案与进度记录](docs/plans/ui-refresh-b/implementation-plan.md)，现行视觉规范见[视觉与交互规范](docs/plans/ui-refresh-b/visual-spec.md)。教学里的图解和 8 段录像都已按新界面重新制作。0.3.0 时前四关改版的实际验收状态见 [g01 门禁报告](docs/work-products/first-four-canvas-experience/g01/verification.md)和[候选说明](docs/release/first-four-canvas-experience.md)。第五关保留原五轮教学与五次四过规则。旧版报告不代表本候选已通过全部门禁。

## 安装和启动

Windows 正式入口是 **WinForms + WebView2 独立窗口**：将便携 ZIP 完整解压到本地磁盘，双击 `Agent学习.exe`。包内包含 Node 和运行所需依赖，无需安装 Node 或 pnpm；标准版使用系统 WebView2 Runtime（Windows 11 自带，Windows 10 通常随 Edge 已安装，缺失时窗口内提供官方下载入口），文件名带 `offline` 的离线版另含 WebView2 Fixed Runtime。宿主要求 Windows 10/11 x64 与 .NET Framework 4.8，实际实测系统见门禁报告。不要在 ZIP 内直接运行，不支持 UNC/网络盘。重复启动复用当前用户/profile 的实例，固定本地 origin 为 `http://127.0.0.1:3210`。详见 [桌面启动说明](docs/release/windows-launcher.md)。

以下命令用于从源码开发、构建与运行：

使用 **Node 24.19.0** 与 **pnpm 11.19.0**。首次安装需要联网下载锁文件指定的依赖；这不是完全离线的二进制安装包。支持在 Windows PowerShell 的中文和含空格路径中操作，先进入项目根目录：

```powershell
Set-Location -LiteralPath 'C:\你的目录\Agent 学习'
pnpm install --frozen-lockfile
pnpm check
pnpm start
```

`pnpm check` 依次执行 lint、类型检查、确定性测试和构建，不产生付费模型或真实课程网页请求。构建输出在 `dist/web` 与 `dist/server`；`pnpm package:windows` 生成 `release` 下的标准便携包，`pnpm package:windows:offline` 生成内置 Fixed Runtime 的离线包。浏览器 3000/5173 仅用于开发调试，前四关可信工作区依赖桌面 bootstrap，普通浏览器不能自行取得桌面身份。`pnpm test:e2e` 运行第五关的端到端测试（`tests/integration/level05/e2e`，使用本机 Edge，模型与工具请求由本地测试替身应答）；`tests/integration/` 下其余目录是历次交付留下的验收脚本，现状见[该目录的说明](tests/integration/README.md)。

仅在**源码调试模式**中，在启动终端按 **Ctrl+C** 停止；Windows 若提示 `Terminate batch job (Y/N)?`，输入 `Y` 结束命令。先停止活动运行、等待终态再关服务；停止不会撤销既有成绩。浏览器调试会话重启后需要重新绑定，活动请求不能崩溃续跑。正式桌面主动记住的连接会通过 DPAPI 零探测恢复。当前前四关的同次评测不执行远端请求，没有付费评测任务需要取消。旧版调试故障说明见 [本地运行与恢复](docs/release/0.1.0/local-running.md)。

开发模式使用 `pnpm dev`，页面为 `http://127.0.0.1:5173`，API 代理到 3000。Ctrl+C 关闭开发子服务。单独命令为 `pnpm dev:web` 和 `pnpm dev:server`；同时启动开发与生产前先避免端口占用。

## 学习和凭据

第一关从空画布开始，后续关卡首次复制上一关最后完整通过的图，然后独立保存。默认官方 API ID 为 `deepseek-flash`，保留 `deepseek-v4-flash` 别名与精确 CommandCode 规则；第三方密钥不能发送到官方地址。绑定与恢复不探测模型，只有主动运行才验证远端服务。应用 token 数不是人民币账单或供应商费用硬封顶。

前四关教学可执行轮数为 **1/4/1/3**，随后分别完成 **2/3/2/2** 个公开固定任务，共九题。工具用途/schema 确认是编辑步骤，不额外付费运行。“运行”执行当前图和输入，可先阅读真实输出及节点 I/O；“评测本次结果”只读取该次完整可信证据，零新增外部调用。同关各题共用图、模型、提示、工具配置和上限；语义修改形成新方法成绩，布局/线形调整不影响成绩。达到 N/N 才通关并保存最后通过版，同方法失败可只重试失败题。

“记住连接”默认关闭，主动勾选才使用 Windows DPAPI CurrentUser 加密保存；普通草稿、日志和包中不保存明文密钥。恢复绑定零探测。显式导出连接 JSON 含明文密钥，应自行妥善保管，不加入 Git；更换供应商/endpoint 会清除旧绑定。

新版数据位于 `%LOCALAPPDATA%\AgentLearningDesktop`，与解压目录分离：`profile-v2` 保存草稿，`data-v2` 保存可信证据/成绩，`connections` 保存主动记住的加密连接。更换包目录保留新版数据，不迁移/删除旧版个人记录。关窗先保存并等待服务写入；有活动运行时可继续运行或停止并退出。完整已保存但未评测的 Run 可在重启后零调用评测，崩溃中断请求不会自动重发。不要删除用户数据目录；本版没有跨设备同步或活动请求崩溃续跑。

## 开发与交付资料

- [蓝白组件图 UI 本地交付与八态实图](docs/work-products/blue-white-progressive-ui/g01/delivery.md)
- [0.2.0 发布草案](docs/release/0.2.0/release-notes.md)
- [历史发布说明与范围](docs/release/0.1.0/release-notes.md)
- [版本、构建与证据索引](docs/work-products/v0.1-local-first-three/R01/verification.md)
- [模块接入说明](docs/development/module-integration.md)
- [计划包](docs/plans/v0.1-local-first-three/plan-manifest.yaml)

`pnpm test` 是确定性测试，不消耗真实模型费用。各阶段的浏览器验证资产在 `tests/integration/`；R01 实际发布浏览器脚本需显式凭据与费用授权，绝不由 `pnpm check` 自动执行。测试夹具不进入生产注册或浏览器构建；隔离第五关接收夹具不进入生产课程；当前注册前五关；第六至十一关尚未开放，完整目标见 [十一关课程](docs/curriculum.md)与[整体规划](docs/roadmap.md)。
