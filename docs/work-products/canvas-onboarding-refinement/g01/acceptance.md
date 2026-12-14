# g01 原生验收与离线交付

V01–V12 所需证据现已齐备：工程检查、完整 L5、最终 ZIP 桌面集成、20 项原生教材流程和两尺寸 24 个唯一拖出组合均通过。保留一次未到 WebView 的生产服务启动超时；同 SHA 全新目录/profile 完整复验成功，初次原因未确定。

## 源码与证据关系

- 最终生产及测试源候选：`0a7ce5cb9805755eae3c947d9452f030845ece3d`。`pnpm check` 在该提交退出 0，102 文件 / 1003 测试通过，lint、依赖边界、类型检查及生产构建均完成。
- 旧包源为 `d399ea45f0a04c0a10561eb6fac8976fb0d0a4f2` 的生产实现，加当时尚未提交的 g01 离线说明。旧 ZIP SHA256 为 `a986e5976b375fdc0ebca7af790dfb0177dbdec3503ba00d6cdd4e31d79a3ddb`，391,952,270 字节；保留作失败/修复前证据，不作为最终交付。
- `source-relationship.json` 逐项给出旧/新 Git 对象：服务、全部 packages、L5 工作区、CanvasWorkbench、教材 catalog、几何/路由/手势/组件图形/CSS 均保持原对象。它不声称整个 renderer 未变化。
- 上游定向修复：`85397d8` 提供真实宿主可见性；`15a0374` 夹取画布外拖出浮层，保持画布内 anchor/drop；最终 L1 视频来源 `cb2fce76`，SHA256 `d4079dbacd5383bfc8847c4abda400c521e8cda5bdf947a46792bade092a32e3`。其余五片来源及字节保持不变。
- 打包后 `6e329be0a84bfacef1d0e6db2375c6d7eee361a0` 只修正 native pointer harness 的滚动前置动作与命中断言，并增加小尺寸定向参数；不是仅文档变动。它在 affected ESLint / node --check 通过并提交后才运行小尺寸补验。`post-package-harness-source.json` 证明相对 `0a7ce5c` 仅这一个测试文件变化，所有产品源不变。之后的封存提交只添加报告、证据及其汇总脚本。

最终 ZIP：`D:/CodexWorktrees/canvas-onboarding-refinement/g01/release/AgentLearning-0.3.0-windows-x64-20261102T094941Z.zip`，391,953,071 字节，SHA256 `d22e71225276022a1a9fd4db958776d0beff0ea41beb2f4dae44dba1fe5fe23b`。8150 文件，解压 863,735,626 字节；同名 `.manifest.json` 是逐文件清单，`.sha256` 是校验值；逐文件清单也复制到 `package-file-manifest.json`。`g01-zip-readonly-audit-final.json` 独立核对所有 CRC/SHA/路径、173 dist 文件、163 教材素材及 manifest 的 public/Git/dist/ZIP 四方字节。媒体总计 3,420,213 字节，在该 ZIP 的压缩 payload 为 2,927,449 字节；manifest 180,069 字节 / 压缩 payload 21,174 字节（不含 ZIP 头，详 `media-package-size.json`）。六片均 VP8、25fps、无音频。

包内 `使用说明.txt` 与已提交 `scripts/launcher/README.txt` 精确等字节：2609B、LF、SHA256 `00f2a1348b45ce1b2bf6856f62ef9b8ecc5d322c27eb52d72dc5c9842d252011`。公开锁文件 `webview2-lock.json` 的包/工作区 CRLF 与 Git LF 仅行尾不同，解析值相同；未把它冒称为字节相同。SDK/runtime、Node 锁、许可证和不含测试 profile/key 的结果见独立审计。

新包原生教材证据：`tutorials/attempt-1793613790983/`，`tutorials-final-02.result.json` 退出 0 / 299.219s，20 项通过。未替换生产服务的四个冷启动/门槛步骤先执行；之后只换测试副本服务，renderer 的 SHA 保持不变。七个后台 PID 的独立 baseline 和每次 close 前比较保存在 `fixture-count-generations.json`，均为 model/tool 0/0。`fixture-seed-ledger.json` 单列用于解锁课程的前置 fixture seed，不混作阅读调用。

新包实际 minimize/restore 共四轮（motion、video、手动暂停、减少动态），有八个 Win32 IsIconic 状态和真实 native visibility 事件。视频隐藏时停在 1.48s，恢复后 1.5022→1.9114s；手动暂停 1.9519s 和 reduced 偏好 2.0145s 均保持。document.visibilityState 仍为 visible，未注入 hidden 或更改播放政策。

## 逐项 V01–V12

所有证据路径相对于本目录。实际命令、退出码和运行配置见 `commands.json` 及相应原始日志/配置；不同源与包的继承关系逐行明示。

| 项 | 当前实际结果与证据 | 继承/补验边界 |
| --- | --- | --- |
| V01 | 旧包原生 `pointer/attempt-1793609037411/arrow-measurements.json`：60 个箭头样本，正常/selected data/control/hover/展开端口，zoom .8/1/1.5/2；最小计算间隔 1.999998px（浮点误差，设计 2px），实际命中均至少 24px。11 类轮廓两尺寸图；`pointer/attempt-1793610272766` 真实互斥输入 compile 失败态补验退出 0。 | 几何、路由、socket 图形/CSS 保持原字节；旧 attempt02 的末段选择器失败独立保留，不能把该整次退出码写 0。 |
| V02 | 最终包两尺寸 × LLM/history/Tool Use × .8/1/1.5/2，共 24 个唯一组合：首 RAF 主体/完整标题/socket 伪元素 border+outline 在视窗内；预览不拦命中；跨箱/入画布/drop 前 graph 不变；落点不变，恰1实例、1次撤销。`V02-preview-combined.json` 链接每组 raw 与截图。 | 1440 的12组来自 `pointer/attempt-1793614126591` 的成功子步骤，该整个命令后因小尺寸 offscreen 取点退出1。修正 helper 后 `attempt-1793614542330` 的1366全部12组退出0/168.062s。没有把前一次总体退出码改写为0。 |
| V03 | `pointer/attempt-1793609037411/crossing-first-outside-frame.json` 在跨界前安装 RAF 记录；首个 outside 坐标 (139.5,564.36328125)，视角 `translate(183.5px, 25px) scale(1)`；47 帧 / 765.2ms 均不变。再入继续平移；外侧释放还原 graph/位置/视角；显式删除/撤销；Esc、pointercancel、blur、教程到达均清理。 | 继承同字节手势实现；pointercancel/blur 的事件注入在脚本中明示，实际 pointer 拖动与跨界是 WebView2 输入。 |
| V04 | n03/n04 成品与 Manager/只读审计已覆盖 64 页：15 必读、22 个有序 topic、49 详细页；31 motion、26 illustration、7 视频位置 / 6 独立视频。最终 catalog SHA256 `6052a3ff54e385ac3d28638b564148007c9d1fb21d3ef92ac43721363f0cf150`。 | 仅 L1 一片及 poster 刷新；最终 ZIP 的163素材与所有引用已由静态/实际 GET/hash 核对。未改的全部联系表不重复生成。 |
| V05 | 最终包真实首次冷启动及视频页正常关闭重启，在任何点击前观察到 muted/defaultMuted、volume0、currentTime 增长。六视频自然循环、离页 paused 且移除 src；host 时钟及偏好如上。 | 旧 hide 缺陷已由新包真实 IsIconic / visibility / 时钟证据关闭。生产启动参数没有强制 autoplay-policy。 |
| V06 | 最终包再走未读末页不可点、键盘/Delete/程序 Add 不改图、Esc 回目录、全页已见未 Start 仍锁、Start 后重启不强制；真实五关各三页与最终 Start。 | 20 项原生结果、`required-page-visits.json` 的 15 页记录；没有注入 completed=true。 |
| V07 | 最终包五关更多教学、对应 tabs、Esc 焦点回入口、各关已读重启；旧 L5 native 活动 A→B→More→返回，同 Run IDs 和同 mounted DOM。 | 保留 Run 的实测范围是身份/solution/DOM/queue，不声称直接比较 JS controller 对象。 |
| V08 | 最终包 163 素材全部 localhost GET200/hash 正确，六片实际 native 解码/自然循环；缺文件/坏编码/play 拒绝的完整回退及重试、减少动态与手动重播均通过。 | 阅读计数按七代 PID 逐一核对；renderer 外网探针被阻断。仅异常 fallback 通过不会替代正常播放。 |
| V09 | `persistence/attempt-1793610116418` 原九题通过记录、四关草稿 graph 与整个 lastPassed 响应深等；逐页补读后清图/恢复不清阅读，正常重启不强制。`session/attempt-1793610030973` 保留旧 Run IDs、solution、输入文本/状态与暂停队列。最终包真实 IDB 写失败拒绝关闭、明确报错，重试/关闭/重启持久保留。 | 只声称脚本实际比较字段，不扩大为所有草稿字段/所有对象。旧单回调 native flush 证据与最终平台单测、最终包错误/重试合并覆盖。 |
| V10 | `canvas-loop.log` 原九题、三轮 L4 和 L5 前两轮旅程退出 0；原生 `session/attempt-1793610030973` 四段 active/unknown/Stop/recover/空闲必读通过。最终 `level05-final.result.json` 退出 0，1 测试 9.1m / 总9.4m：完整五轮、首次 A/B、坏 A 拒绝、修复 A、reward、两份打印、改配置拒绝与删除 B 后完成快照保持。 | L5 完整旅程本地 fixture 模型 22 次，errors[]；release gates 1–6 各一次。原生 session 另接纳 2 次 fixture 请求；不能拿重启后的末尾计数当累计值。外部真实调用为 0。 |
| V11 | `check-final.result.json` 在 `0a7ce5c` 退出 0；102 文件 / 1003 测试；生产构建完成。完整 L5 退出 0。新包两逻辑客户区、最小客户区、最长端口/复杂图/footer 已截图并查看。 | 打包后唯一 `.mjs` 测试 helper 修正按影响 lint/语法检查及实际 native 补验通过；不把后续 harness/evidence commit 伪写为执行过整轮 check。产品字节完全相同。 |
| V12 | 最终 `package-final.result.json` 退出 0；`desktop-final.result.json` 退出 0 /170.609s，19 项；独立静态审计通过。新解压、新 profile 的完整教材 native 重试退出 0，素材/README/源码对应关系如上。 | 首次新包启动发生一次未到 WebView 的 60 秒服务 ready 超时，原因未知，完整保留；同 SHA quietfresh 成功复验，不把失败删去或定论为资源竞争。 |

## 已保留的失败与修复

- `attempts/check-01`：首轮 check 退出 1，101 文件 / 1002 测试通过，唯一 EXDEV：C 盘 Node 无法硬链接到 D 盘临时 fixture。仅测试增加 EXDEV copyFile fallback，同卷仍 hardlink，其他错误原样抛出；原 LocalService 5 测试与最终 check 已通过。该失败轮没有执行 build。
- `attempts/level05-01`：首轮完整 L5 达到 660 秒总预算后退出 1；修复侧 A 已 passed，但奖励/打印尾段未结束，不计通过。新总预算 1200 秒仅测试配置，原业务限流、预算、全部断言保持。
- `tutorials/attempt-1793608368425`：生产冷启动四步已过，切换 fixture origin 后原生正确要求新 scope 必读；旧 harness 末页按钮选择器预期错误，后续修正。
- `tutorials/attempt-1793608525162`、`hide-probe/attempt-1793608782763`：真实最小化后 document.visibilityState 仍为 visible，视频时间 1.2718→3.0776；这是已返工的产品缺陷，不能用 poster/回退代替补验。
- `pointer/attempt-1793608871224`：过快 reload 触发原有限流；加入真实 61 秒空闲窗口，没有放宽服务限制。attempt02 的首帧裁切是真实视觉缺陷；末段错误 socket 选择器改为真实焦点/Enter 后独立退出 0。
- 原生 session 两次早期 attempt 为故障/选择器前提问题，原件保留；最终 attempt03 四项通过。
- `attempts/native-final-startup-01`：新包首次完整教材启动退出 1 /99.203s，原生生产 LocalService 在 60 秒 ready 截止失败，尚无 WebView/CDP/媒体；profile `onboarding-tutorials-84d73afb`。没有改变包、启动截止或播放策略；独立静态读取结束后，同 SHA 新目录、新 profile 的完整 20 项流程退出 0。初次根因未确定，不能声称已证明是资源竞争。
- `pointer/attempt-1793614126591`：新包1440全部12组通过，小尺寸 Tool Use 在组件箱滚动区外；旧脚本直接用该 offscreen boundingBox 发 pointer，未开始真正拖动，故 first.exists=false，整体退出1。修正仅滚入真实按钮并以 elementFromPoint/closest 核对命中，原首 RAF/边界/drop 断言全部保留；1366完整12组新命令退出0。

## 取证与执行边界

所有 WinForms 实例由 `isolated_desktop.py` 在 `codex-real-player-...` 独立 desktop 启动，没有切换输入 desktop；配置记录执行前后均为 Default。最终复验使用实际 visible 窗口，不能把 windowsHide 当隔离。

实际系统为 Windows 11 build 26200，系统缩放 150%，WebView DPR1；主逻辑客户区 1440×900、1366×768，宿主实际最小 1008×661，1366×768 对应物理客户区 2049×1152。最终包实际记录在 `tutorials/attempt-1793613790983/dpi.json` 与 `cold-intro-physical.json`。CapturePreview 证明 WebView 渲染；PrintWindow 只作物理诊断。未实测 100% / 125%，未改用户全局 DPI。

外网阻断在该 WebView context/renderer，localhost 保留；后台 fixture 使用封闭 deterministic dispatcher。没有声称系统或后台 Node 全网络防火墙。真实外部模型/网页工具调用均为 0；fixture 调用和前置 seed 分开记录，阅读计数按后台代核对。不读取个人 key/profile，不创建真实账号或充值。

实际仅使用两个 Owner；初始 spawn 明确指定 `gpt-6-astra/xhigh`、`fork:none`，之后复用原 Owner，无再次委派。工具没有独立回显 effective 配置，Manager 运行记录中的有效值为 null/unknown；不能写成工具已证明有效配置。

Node 24.19.0、固定 pnpm 11.19.0，PATH 仅当前进程前置；测试 jsdom preload 仅当前检查进程；TEMP/TMP/profile/解压/录像位于 D。没有全局配置修改、master merge、push、发布、旧资料删除或新增未经 Manager 管理的 worktree。
