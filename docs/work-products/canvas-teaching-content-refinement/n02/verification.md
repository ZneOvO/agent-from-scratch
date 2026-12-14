# n02 验证记录

2026-11-02，工作树 `D:/CodexWorktrees/canvas-teaching-content-refinement/n02`，base `08bdff2274cce648fe8bd2c22aa06acbeead32e4`。最终受影响检查通过，未跑全量 `pnpm check`，未制作新最终 ZIP。机器索引为 `evidence-index.json`，大日志、隔离原生 bundle 和 harness 在 `D:/CodexTaskData/canvas-teaching-content-refinement/n02/`。

## 最终命令与真实结果

使用 Node `C:/Users/23985/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin/node.exe` v24.19.0；pnpm 是只读使用的 `C:/Users/23985/Documents/ChatGPT/从零开始的agent学习/docs/execution/canvas-onboarding-refinement/toolchain/bin/pnpm.cmd` v11.19.0。下列 pnpm 命令均通过该绝对路径调用，Node 所在目录临时加入本进程 PATH。

| 命令 | Exit | 结果 |
| --- | --- | --- |
| `pnpm install --frozen-lockfile` | 0 | 仅安装当前工作树依赖，锁文件无改动 |
| `pnpm typecheck` | 0 | 含旧 UI facade 调用点 |
| 下列 `pnpm exec vitest run …` | 0 | 7 文件 / 41 tests 全通过 |
| 下列 `pnpm exec eslint …` | 0 | 所有受影响 TS/JS |
| `node scripts/check-boundaries.mjs` | 0 | contracts 依赖边界 |
| `powershell -NoProfile -ExecutionPolicy Bypass -File docs/work-products/canvas-teaching-content-refinement/n02/build-native-harness.ps1 -Repository D:/CodexWorktrees/canvas-teaching-content-refinement/n02 -Sdk D:/CodexWorktrees/canvas-onboarding-refinement/g01/release/cache/sdk -Output D:/CodexTaskData/canvas-teaching-content-refinement/n02/native/NativeCredentialsHarness.exe` | 0 | 全部现行 launcher C# 加专项 harness 编译 |
| `python tests/integration/n06/perf/isolated_desktop.py D:/CodexTaskData/canvas-teaching-content-refinement/n02/native/isolated.json` | 0 | 27 原生专项断言 |
| `powershell -NoProfile -ExecutionPolicy Bypass -File scripts/launcher/build-native.ps1 -Source D:/CodexWorktrees/canvas-teaching-content-refinement/n02/scripts/launcher/Launcher.cs -Destination D:/CodexTaskData/canvas-teaching-content-refinement/n02/native/AgentLearning.exe -Sdk D:/CodexWorktrees/canvas-onboarding-refinement/g01/release/cache/sdk` | 0 | 正常宿主入口编译 |
| `python tests/integration/n06/perf/isolated_desktop.py D:/CodexTaskData/canvas-teaching-content-refinement/n02/native/bridge-isolated.json` | 0 | 7 组 WebView2/原生桥用例，含真实隔离 Open/Save 对话框 |
| `git diff --check` | 0 | 无空白错误 |

Python 使用 `C:/Users/23985/.cache/codex-runtimes/codex-primary-runtime/dependencies/python/python.exe`。PowerShell 是 Windows 系统 `C:/Windows/System32/WindowsPowerShell/v1.0/powershell.exe`。`ExecutionPolicy Bypass` 仅该编译进程，未修改系统策略。

```text
pnpm exec vitest run apps/web/tests/connection-controller.test.ts apps/web/tests/connection-http.test.ts apps/web/tests/connection-panel.test.tsx apps/web/tests/connection-bridge.test.ts apps/web/tests/tutorial-host-visibility.test.tsx apps/server/tests/canvas-http.test.ts apps/server/credentials/credentials.test.ts

pnpm exec eslint apps/server/src/connection-selections.ts apps/server/src/application.ts apps/server/src/launcher-control.ts apps/web/src/api/client.ts apps/web/src/credentials/connection-controller.ts apps/web/src/desktop/bridge.ts apps/web/tests/connection-controller.test.ts apps/web/tests/connection-fixture.ts apps/web/tests/connection-http.test.ts apps/web/tests/connection-bridge.test.ts apps/server/tests/canvas-http.test.ts packages/contracts/src/connection-target.ts scripts/launcher/fixture-server.ts scripts/launcher/verify-package.mjs scripts/launcher/verify-import.mjs
```

原生 WebView2 子命令完整记录在 `native-bridge-isolation.json`：使用本树 `scripts/launcher/verify-import.mjs`，只读复用旧包 `D:/CodexWorktrees/canvas-onboarding-refinement/g01/release/AgentLearning-0.3.0-windows-x64-20261102T094941Z` 的 runtime/dependencies，将当前宿主与 fixture assets 放入独立 `D:/CodexTaskData/canvas-teaching-content-refinement/n02/native/bridge-run/bundle`。旧包、旧工作树和个人 profile 没有写入。

## V04–V06 基础覆盖

- **V04**：真实 application HTTP + private desktop callback + vault + graph compiler + runtime + 本地 dispatcher，两个 LLM 串联分别使用 A/B 无效 fixture 密钥。覆盖相同 endpoint/model/options、不同保存 id，以及不同 endpoint/model/options。断言实际请求账户标签、模型、地址、参数和每 binding generation；同保存项可再独立授权另一个 binding。配置/恢复本身计数 0。探索执行使用 2 次本地替身，不是真实模型请求；原正式题评分仍给 `SINGLE_MODEL_REQUIRED`，没有放宽规则。旧 generation 不能再启动 Run。
- **V05**：B 先恢复 A 后恢复、旧选择重新改回相同 metadata、跨 workspace/session/document/scope/binding、旧 selectionVersion、缺 target、同名 binding 跨关、迟到状态/列表/恢复、关闭导入 modal 后迟到 token、确认中取消、删除后 undo 同 id 的版本连续性。native 双池按 token 独立，A 取消/释放不影响 B remember/export，错误 token 不消费其他项；5/30 分钟过期、每池 64 上限、导航/关闭清理。
- **V06**：configure/remember(false)/unbind 只作用当前 binding，不删除共享保存项；forget 精确删除文件且保留当前会话授权，通知使用该 id 的其他 handles 更新持久状态。新保存身份拒绝覆盖旧文件；同参数不同账户可并列。配置已提交但授权失败可只重试 bind；保存失败 `ready=true`、明确持久失败。missing/mismatch、原生写失败与其他文件保留有断言。手输 key 后重新恢复旧保存账户会清掉旧输入，导出不冒用先前 key。
- **运行冻结与隐私**：活动 Run 拒绝 scope 激活/连接变更且旧 Run 正常完成；未修改 Run 授权 origin/generation 校验。targeted bind 调用 HttpApiClient 的本地 protectCredential，保留 SecretGuard 防泄漏。snapshot/events/控制日志不含 fixture secret；任意异常文本不显示给用户。

## 原生证据与限制

`NativeCredentialsHarness.cs` 直接使用当前 C# 实现。旧 DPAPI fixture 用原始 `ProtectedData.Protect` + `CurrentUser` + `AgentLearningDesktop.v2:<workspaceId>` 独立产生，现行 reader 可读；不同 workspace entropy 无法解密。native 与 CredentialFile 1.0.0 JSON 均能解析。此测试没有用浏览器 localStorage 模拟凭据。

独立 desktop：`codex-real-player-n02-credentials`、`codex-real-player-n02-bridge`。两次执行 `input_desktop_before = input_desktop_after = Default`，没有切桌面。profiles 为 `n02-credentials-e5f03e0f`（以及其 `-other` workspace）和 `import-58ab140d`，仅含无效 fixture。全部保留，未打进任何发行包。WebView2 版本 156.0.4314.58 / SDK 1.0.4314.35；只读缓存档案 SHA256 与 lock 一致，实际使用的两个 SDK DLL 与已验证档案字节一致，见 `runtime-provenance.json`。未改变 OS DPI；未声称完成跨 DPI UI 验收。

原生桥用 fixture exact-selection callback，生产 HTTP/Run 链路单独测；未将两者冒称成原生完整组件旅程。n03 的组件事务/表单、L4→L5 全映射，以及 g01 的正式 ZIP 与最终全量检查仍由各自节点承担。历史 `apps/web/tests/connection-native/driver.mjs` 是旧 n05 单连接 UI 旅程，假设 model.dpapi/取消记住即删除，不作为本轮验收入口；本轮原生基线使用已更新的 `scripts/launcher/verify-import.mjs`，n03/g01 用最终组件入口补端到端验证。

过程中的失败没有伪装成通过：首次 Windows PowerShell 编译被本机执行策略拒绝，改用当前进程 Bypass 后编译成功；首次类型检查暴露旧 fixture 签名，已按新 target 修正；旧面板提示词断言已与新安全行为对应；新增“不同服务”fixture 最初携带 DeepSeek 专用 thinking 参数，被原能力校验拒绝，移除不属于该服务的测试参数后通过，生产能力规则未改。

真实模型请求预算消耗 0，真实网页请求预算消耗 0。原生 fixture 外部 DNS/请求计数 0。3210 已检查无监听后交还 Manager。
