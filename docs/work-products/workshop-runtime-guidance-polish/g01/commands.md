# g01 实际命令索引

所有命令工作目录为 `D:/CodexWorktrees/workshop-runtime-guidance-polish/g01`。日志根为 `D:/CodexTaskData/workshop-runtime-guidance-polish/g01/logs`。Node 24.19.0、pnpm 11.19.0、Python 3（固定本机 runtime）均未切换。

本表中 pnpm 的完整路径是 `C:/Users/23985/Documents/ChatGPT/从零开始的agent学习/docs/execution/canvas-onboarding-refinement/toolchain/bin/pnpm.cmd`。原生配置为避免 shell 查找歧义直接使用固定 Node 和该工具链的 `pnpm-11.19.0/bin/pnpm.cjs`；参数与对应 package.json script 一致。

| 命令 | 日志 | exit / 结果 |
| --- | --- | --- |
| `pnpm install --offline --frozen-lockfile` | install.log | 0；384 reused，0 downloaded |
| `pnpm check` | check-01.log | 1；冻结附件 lint |
| `pnpm check` | check-02.log | 1；Vitest 分工与过时断言 |
| `pnpm exec vitest run packages/runtime/tests/runtime.test.ts packages/integrations/tests/model.test.ts packages/contracts/tests/tool-loop.test.ts apps/web/src/workspace/canvas-output-limits.test.tsx apps/web/tests/platform-initialization.test.tsx apps/web/src/editor/loop/editor-state.test.tsx` | affected-01.log | 0；6 files / 67 tests。文件范围与检查点中修正的六文件一致。 |
| `pnpm check` | check-03.log | 0；lint、边界、tsc、112 files / 1128 tests、build |
| `pnpm package:windows` | package-01.log | 0；精确 ZIP 见 release-map |
| ZIP/dist/source/media 逐文件 hash 与模式审计 | package-audit-01.log、package-audit.json | 0；不读取个人 key |
| 早期工具链调用 | harness-typecheck-01.log | shell exit 0，但日志只有 pnpm “Already up to date”，不单独据此声明 tsc 通过；后续改为直接固定 Node 调用 tsc。 |
| 早期受影响 `eslint` | 01–03 工具结果；harness-lint-04.log、05.log | 01 缺全局声明 exit 1，02/03 工具返回 exit 0但未留独立日志；04/05 shell exit 0但日志仅“Already up to date”，不据此认定 eslint 执行。 |
| 直接固定 Node 调用 eslint | harness-lint-06.log…12.log | 06 缺诊断脚本全局声明 exit 1；07–12 实际 eslint exit 0。 |
| `node node_modules/typescript/bin/tsc --noEmit` | harness-typecheck-02.log、03.log | 0；实际新增 fixture/config 类型检查，无错误输出。 |

最终完整 check 的环境包含：

```
BUDGET_BASELINE_FIXTURE=D:/CodexTaskData/workshop-runtime-guidance-polish/n01/baseline-v2
TEMP=D:/CodexTaskData/workshop-runtime-guidance-polish/g01/temp
TMP=D:/CodexTaskData/workshop-runtime-guidance-polish/g01/temp
```

四个旧签名资料测试实际执行；`budget-compat-final.json` 保存观察值。1128 为 Vitest 用例数，不能替代课程 E2E。

## 原生执行

每次实际父命令为固定 Python `-X utf8 tests/integration/n06/perf/isolated_desktop.py <本轮 .config.json>`。`native-command-results.json` 逐次保存完整子命令数组、cwd、日志、exit code、耗时、独立桌面及输入桌面前后值；原始 `.config.json` 和 `.config.result.json` 同在外置根。不能直接在用户桌面运行这些 EXE/CDP 测试。

- lifecycle：`pnpm test:desktop <ZIP> --integrated`，原包启动/重启后再测试生命周期副本。
- tutorials：`node tests/integration/canvas-onboarding-native/verify.mjs <ZIP>`，原包阶段及专用教程 fixture 阶段分开。
- course：`node …/course.mjs <Canvas fixture>`，原 `canvas-workbench/journey.mjs` + `canvas-loop/journey.mjs`。记录数组为 16+7 Run / 16+6 evaluate，另有专门停止、继承 Session 流程，不把这些数组长度当作全程服务调用总数。
- runtime：`node …/runtime.mjs <onboarding fixture>`，两条 direct/loop；`--failed-only` 只补真实预算耗尽 Run。
- feedback：`node …/feedback.mjs <Canvas fixture>`；`--geometry-only` 只补父布局证据。
- pointer：`node …/pointer.mjs <onboarding fixture>`；`--after-preview` 跳过已成功的 18 项首帧/drop，完整执行其余矩阵。
- session：`node …/session.mjs <onboarding fixture>`；第五轮预置图由现有参考函数构造，真实历史来自实际 UI Run，不能把此故障旅程当作五轮课程完成。
- budget：`node scripts/budget-browser.mjs`，额外环境 `BUDGET_NATIVE_BUNDLE=<Canvas fixture>`、`BUDGET_BROWSER_OUTPUT=D:/CodexTaskData/workshop-runtime-guidance-polish/g01/native-budget-02` 和原 BUDGET_BASELINE_FIXTURE。22 个实际 UI 动作。
- legacy A/B：`node …/legacy-session.mjs <legacy fixture>`，原 BUDGET_BASELINE_FIXTURE 和 LEGACY_BOOTSTRAP_BUNDLE=<Canvas fixture>；先空profile正常启动/关闭，再只复制原签名数据到新 profile，不写源基线。

`prepare-workshop-fixture.mjs <ZIP> <测试服务入口> <独立标签>` 先从原 ZIP 解压，记录原服务器/renderer/host 来源，再只替换该副本服务器；prepare-canvas-01、prepare-legacy-ab-01/02/03、prepare-startup-diagnostic-01 均 exit 0。提取副本不作为交付包。

## L5 完整 E2E

现有 `tests/integration/level05/e2e/course.spec.ts` 的 2 条测试由 `tests/integration/canvas-onboarding-native/session-course.config.ts` 选择。服务实际命令为 `node node_modules/tsx/dist/cli.mjs tests/integration/level05/e2e/server.ts`，测试实际命令为 `node node_modules/@playwright/test/cli.js test --config tests/integration/canvas-onboarding-native/session-course.config.ts`。这是完整 Workspace/SessionWorkspace headless 课程与恢复用例；原生 Session 另测正式宿主布局和活动归属。

端口按 Manager 保留分配：3196 前端、3197 fixture；与 3210 原生阶段串行。环境将 LEVEL05_EVIDENCE_DIR 指向本轮 `session-course-01`，LEVEL05_RETAIN_SCENE=1 保留签名数据库，N04_CUSTOMER_LAYOUT=1，LEVEL05_TEST_TIMEOUT_MS=900000、LEVEL05_RECOVERY_TIMEOUT_MS=300000 仅为测试总预算；没有改产品限流/单次模型调用/保存窗口。

根 `playwright.config.ts` 的 `tests/e2e` 目录在当前仓库不存在；早期 g01/n06/n07 等机制演示配置具有旧 UI/旧路径/特定非课程 fixture，未盲跑。适用前四关正式旅程已经通过同一原 journey 的原生驱动运行；L5 使用当前 course.spec。不会用 lifecycle fixture 或 Vitest 计数替代这些实际课程入口。

最终 `session-course-01` 两例 passed，exit0，9.8m/1.2m，共11.0m；精确开始结束在 `session-course-01-command.json`。主体/恢复累计模型调用22→26，保存重试与停止零新增。服务自有PID52624，Ctrl+C主动结束的exec exit1只表示停止，非测试失败；profile保留。3196/3197实值已与服务源码/环境/监听核对。

最后只读近景 `native-legacy-readonly-04` exit0/48.562s，原生测试脚本及fixture与legacy03同源，仅补真正卡片上下部三尺寸截图；原有零调用/签名交付断言仍通过。`harness-lint-13.log`为最终索引脚本小增补后的直接eslint结果；类型代码未再变更，沿用tsc03。

`node tests/integration/canvas-onboarding-native/index-evidence.mjs` 最终exit0：1010个工件、199,556,174字节、24次原生命令；同时断言原source-map每个文件和ZIP SHA不变。索引本身使用g01目录精确 -text，工作树与Git blob原字节核对。
