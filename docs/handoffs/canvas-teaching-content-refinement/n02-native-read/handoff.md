# n02-native-read：原生启动纯读取不授予用户激活

这项最小修复只把 `DesktopWindow` 的启动 root 就绪读取从 `ExecuteScriptAsync` 改成 `Runtime.evaluate`，显式 `userGesture:false`，按返回的布尔值保留原有 100 次 / 100ms 等待和失败行为。没有改媒体策略、自动播放开关、页面业务或超时限额。Manager 已授权隔离诊断；正式合入及重包仍由 Manager / g01 完成。

## 因果证据

测试使用正式 ZIP 的两个独立包，诊断包仅重新编译 EXE；恢复阶段探针后逐文件 SHA256 比较，原包中不同的文件只有 `Agent学习.exe`，详见工作产品 `evidence-index.json`。额外的原 server 备份和阶段探针备份只是外部诊断文件，不打入交付包。

- `native-cold-probe-03`：修复 EXE，fresh UUID profile、直接 Node WebSocket CDP，完全没有 Playwright 连接或输入；三次 `hasBeenActive/isActive=false/false`，原生 flush / close 正常，exit 0。
- 紧接的 `native-cold-probe-04`：原 EXE，完全相同脚本与隔离条件；三次均 `true/true`，正常 flush / close 后断言失败，exit 1。之前原包 `native-cold-probe-01` 也得到同样结果。
- `native-cold-resume-03`：修复 EXE，真实读完入场教学并 Start → More → 配置模型连接第 4 页 `l1-connection-reuse` → 等待 saved → 原生关闭 / 冷启动；冷端只通过真实 More / 同主题 DOM 按钮进入，未点击页 dot、未调用 play/seek、未注入 React/IDB。非默认页自动恢复，视频自然从 0.0867 到 1.0544 秒；前、中、后用户激活始终 false/false，muted/loop 且未暂停，exit 0。More 本身不在启动时弹出。

以上均在 CreateDesktop `codex-real-player-*` 上执行，无 SwitchDesktop，input desktop 前后均 Default。冷阶段所有 CDP 发包只经自建 raw client 留有 method/userGesture 记录，所有 Runtime.evaluate 显式 false；未使用 Playwright 内部测量来授予激活。截图为 WebView2 CapturePreview，不宣称桌面合成字体证明。

## 命令与失败保留

固定 Node 24.19.0 / Python，编译：`powershell.exe -NoProfile -File scripts/launcher/build-native.ps1 -Source scripts/launcher/Launcher.cs -Destination <diagnostic>/Agent学习.exe -Sdk <g01>/release/cache/sdk`，真实 exit 0，日志 `D:/CodexTaskData/canvas-teaching-content-refinement/g01/logs/native-read-compile-01.log`。

原生命令外层均为 `python -X utf8 tests/integration/n06/perf/isolated_desktop.py <task-data>/native-*.json`。内层 `node tests/integration/canvas-onboarding-native/{cold-probe,cold-resume}.mjs <bundle>`，脚本在 g01；证据索引列出外部绝对路径、字节和 SHA256。

所有失败保留：cold-resume-01 错把第一主题当目标主题，dot 第 4 页不存在；02 误用 exact 标签忽略页数文本，定位超时；03 改为 catalog 第 2 主题后通过。均为 harness 定位修复，未改产品断言。

独立未解决问题：此前原包 / fixture / 诊断包出现过 Node 私有 ready announcement 60s 超时（发生在 HTTP 所有权校验 / WebView 建立之前）。本修复不声称解决它。移除并行重任务后的阶段观察 `native-startup-watch-01` exit 0，bootstrap 11ms、application 458ms、HTTP listen 13ms、private-ready-publish 1ms；一次成功不能解释旧失败，g01 继续诊断并保留所有 profile、事件和日志。

## 集成与影响门禁

仅 cherry-pick 此提交（产品 C# + 本 handoff / 证据索引），不要合入本分支的 g01 前置祖先。正式 ZIP 必须重建，保持原包。g01 在最终新包重跑冷恢复自然播放、正常原生启动 / flush / close / restart，并完成其余 V 项；当前仅证明此窄修复因果，不宣称 g01 完成。无外部真实模型/网页请求，无个人 profile / 凭据读取。
