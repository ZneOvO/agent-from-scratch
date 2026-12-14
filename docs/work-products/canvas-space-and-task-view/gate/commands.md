# 门禁复现

源码 `3ea251a54f035782609142aae0b1bcd9515ffe97`；工作树 `D:/CodexWorktrees/canvas-space-and-task-view/gate`；证据根 `D:/CodexTaskData/canvas-space-and-task-view/gate`（下文的 `$task`）。该目录里的日志、脚本和每次尝试的配置都保留原件。再次执行应另设输出根、使用新的尝试标签和隔离 profile。不要复用已完成验收的工作目录作为写入目标。

## 源码、构建与归档

```powershell
$task='D:/CodexTaskData/canvas-space-and-task-view/gate'
$env:PATH='C:/Users/23985/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin;C:/Users/23985/Documents/ChatGPT/从零开始的agent学习/docs/execution/canvas-onboarding-refinement/toolchain/bin;'+$env:PATH
$env:TEMP="$task/scratch"; $env:TMP=$env:TEMP
$env:WORKSHOP_G01_ROOT=$task
$env:CANVAS_PYTHON='C:/Users/23985/.cache/codex-runtimes/codex-primary-runtime/dependencies/python/python.exe'
pnpm.cmd install --offline --frozen-lockfile
& "$task/scripts/check-04.ps1"
& "$task/scripts/package-03.ps1"
```

Node 24.19.0、pnpm 11.19.0、Python 3.12。完整 check 的旧签名兼容夹具来自 `canvas-editability-budget-singletons/n03/baseline-v3`、`workshop-runtime-guidance-polish/n01/baseline-v2` 及负例 `n03/baseline-v1` 的独立副本。`check-04.ps1` 记录确切路径，固定 `SINGLETON_EVIDENCE_ROOT` 和 `BUDGET_COMPAT_EVIDENCE`。正式源码的 `check-04.json`、`package-03.json` 包含开始、结束、退出码及 HEAD。各日志均位于 `logs/`。最终 package 使用本机已经过 SHA 验证的 WebView2 SDK、固定 Runtime 与锁定 Node。首次素材制作及中间打包与最终包分开记账。

```powershell
$zip=Get-Item 'release/AgentLearning-0.3.0-windows-x64-20261105T160155Z.zip'
$bundle=$zip.FullName.Substring(0,$zip.FullName.Length-4)
node "$task/scripts/audit-03.mjs" $bundle
node tests/integration/canvas-onboarding-native/prepare-workshop-fixture.mjs $zip.FullName tests/integration/canvas-workbench/server.ts candidate
& $env:CANVAS_PYTHON -X utf8 "$task/scripts/fixture-audit-03.py"
```

`audit-03.mjs` 对比当前源码身份、仓库 dist、ZIP manifest 及从 ZIP 干净解压的所有文件。第二次独立解压后，仅用仓库受控服务替换自己的 `app/dist/server/index.js`。替身的模型、工具与 DNS 都在进程内应答。`fixture-audit-03.py` 对比两份文件集合、逐文件 SHA 和多余文件；受控副本的宿主与 renderer 和原包一致。中间 ZIP 的文件使用 `-02` 审计，正式候选使用 `-03`，交付目录中只保留后者。

## 实际窗口

```powershell
$original=(Get-Content -Raw "$task/clean-extraction-03.json"|ConvertFrom-Json).bundle
$fixture=(Get-Content -Raw "$task/candidate-fixture-latest.json"|ConvertFrom-Json).bundle
$env:WORKBENCH_SOURCE_RUN='run-ade69a5e-80d1-4669-91f0-e4ec03827532'
# 标签要求唯一。所有固定端口任务在这里依次执行。
& "$task/scripts/run.ps1" clean-final01 clean $original
& "$task/scripts/run.ps1" geometry-final01 geometry $fixture
& "$task/scripts/run.ps1" course-final01 course $fixture
& "$task/scripts/run.ps1" layout-final01 layout $fixture
& "$task/scripts/run.ps1" feedback-final01 feedback $fixture
& "$task/scripts/run.ps1" retained-final01 retained $fixture
# 此次照搬开发阈值的尝试留有 219.65625px 的反例。
& "$task/scripts/run.ps1" sessionlayout-final01 sessionlayout $fixture
$old=(Get-Content -Raw "$task/oldcompare-fixture-latest.json"|ConvertFrom-Json).bundle
& "$task/scripts/run.ps1" sessionold01 sessionreg $old
$oldRun=(Get-ChildItem "$task/native/oldsession"|Sort-Object Name|Select-Object -Last 1).FullName
$env:OLD_SESSION_GEOMETRY="$oldRun/session-geometry.json"
& "$task/scripts/run.ps1" sessionlayout-final02 sessionreg $fixture
& "$task/scripts/run.ps1" stop-old01 sessionhold $old
& "$task/scripts/run.ps1" stop-final01 sessionhold $fixture
```

每次执行生成 `<label>.config.json` 及 `<label>.config.result.json`，写出用于真实启动的目录、命令、桌面、时长、退出码和输入桌面前后状态。底层为 `tests/integration/n06/perf/isolated_desktop.py`，宿主通过 `--desktop-test` 新建独立 profile，CDP 仅操作专用桌面的 WebView2。宿主正常关闭由 `test.close` 发起，等待进程退出和宿主保存/关闭事件。所有窗口实测通过 Win32 调整真实客户区，不使用浏览器 viewport 仿真；CapturePreview 生成 PNG，视频以 CDP 连续抓取真实 WebView 帧和采集时间，按原始时间间隔编码 H.264。系统缩放 150%、窗口 DPI 96、WebView DPR 1，逻辑 1440×900 对应物理客户区 2160×1350。截图和短片表示 WebView 内容。

geometry 使用 `baseline/player-geometry.json` 的节点、边、端口、原布局及视角，配置来自恢复的隔离签名库；完整课程与反馈专项另开空档，从用户可见动作建立自己的方法、运行和成绩。geometry/retained/sessionlayout 的首次启动先让宿主生成本测试 profile 的密钥，再把已签名的任务专属测试数据库复制到该 profile 后重开。几何布置和恢复状态的夹具写入与后续鼠标、键盘、窗口动作分别记录。用户旧录像只读取两张授权原帧及其对应帧时间。

课程驱动基于仓库 `canvas-workbench/journey.mjs`、`canvas-loop/journey.mjs`，额外在 Session 活动请求时观察内核锁和三个尺寸。layout、feedback、retained、sessionlayout 将现有 Playwright 验收步骤接到同一宿主 page；`make-native.mjs`、`tutorial-play.mjs` 和实际执行的脚本保存在证据根 `scripts/`。门禁源文件哈希在每次原生尝试的 `harness-source.json`。所有结果以成功的尝试回执为准。

## 交叉核验

- `guided02` 在专用桌面以隔离开发 Chromium 跑修正后的 `layout.spec.ts` 和 `minimum.spec.ts`。每项使用独立存储，fixture 端口为 5394。它们验证后续工作台操作前先关闭新弹窗。
- `editability01` 在专用桌面端口 5291 依次运行 `apps/web/src/editor/session/harness/editability-check.mjs` 与 sharedcanvas 同目录下的 `editability-check.mjs`、`editability-views.mjs`。数据在 `supplemental/session|shared|views`，标注开发 Chromium，与 Windows 宿主证据分列。
- `node scripts/tutorials/verify-dist.mjs` 的 `TUTORIAL_EVIDENCE_DIR=$task/material-check`，逐项比较发布素材、manifest 与 dist。`before02` 只在旧 ZIP 的受控副本采集同图、同视角的对照；`old-compare-audit.json` 列出其唯一替换。
- `scripts/report.py` 校验对应的桌面回执，按原时间编码两段 MP4 并输出默认和选边对照图。`scripts/index.py` 输出仓库的验收摘要和证据根的 `artifact-index.json`。索引覆盖命令、脚本、关键结果及媒体，个人/测试 profile、凭据、缓存和解压副本内容均不进入仓库。
