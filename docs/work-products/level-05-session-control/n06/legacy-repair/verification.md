# n06 定向旧关布局返修

实现提交：`4f133d8153aff70b789ff522f6ef7640bcb299eb`，基于任务候选 `657d1455e4028de6e21631fbef59c3fde73813f3`。2026-10-10，headless Edge 154.0.4258.53、Node 24.19.0、pnpm 11.19.0。全部模型输入使用明确 test-origin fixture，无用户密钥、无收费调用、无桌面输入。

## 可复现现象与定位

g01 原 n07 首例在绑定后填写 `🙂`.repeat(2001)，无法找到可见“运行并评测”。n06 将前置缩至新会话 → 打开 LLM → 绑定 fixture → 填写超长输入，4.3s 稳定失败，无需教学、刷新或已有成绩。修前命令：`pnpm exec playwright test -c tests/integration/n07/e2e/repair.config.ts legacy-layout.spec.ts`；见 `logs/minimal-before.txt`、`before/error-context.md`、`before/trace.zip`。当时测试在可见性断言前额外打印祖先尺寸，最终回归已清除打印并增加保留原文、零请求与可恢复编辑断言。

现场 `.workspace-stage` 仍是 grid、visible，两个子节点仍在；diagram/function 的 hidden=false、inert=false、aria-hidden=false、display=block、visibility=visible，但所有后代尺寸归零，stage 高度由 722.828125 变为 0。不是 React 卸载或面板关闭。祖先尺寸见 minimal-before；子元素证据见 `logs/dom-probe.txt`。

对照实验只在填写前覆盖 `.workspace-stage { container-type: normal }`，同一输入后 stage/function 高度为 749.4375，图高 420；见 `logs/container-before-probe.txt`。在已经塌陷后修改容器样式未立即恢复，不能把该探针当作生产恢复手段。另一次仅重新包装 fieldset 子内容可触发正常重排（`logs/wrapper-probe.txt`），但未采用此 DOM 改法。

原因定位到旧关全局锁 fieldset 内，工作区 grid 的多余 inline-size containment 与输入更新后的布局交互；这是本机浏览器的实际反例，未声称已定位浏览器内部实现或所有引擎。代码搜索仅有 `.loop-editor` 内的 `@container`，其自身已有 inline-size 容器；workspace-stage 没有消费者。搜索依据见 `logs/container-usage.txt`。

最小修复仅移除 workspace-stage 的 container-type。保留 fieldset、disabled、所有工作区租约检查，以及循环编辑器的独立容器查询。

## 验证

每次命令先 prepend `C:/Users/23985/Documents/ChatGPT/.agent-learning-worktrees/.level05-manager` 到 PATH。浏览器产物均在本目录下，未覆盖原 n06 或 g01 证据。

| 命令 | 结果 |
| --- | --- |
| `pnpm build` | 通过；已有 677.99kB JS chunk 提示，不新增构建错误 |
| `pnpm exec playwright test -c tests/integration/n07/e2e/repair.config.ts` | 7 passed / 53.7s；原完整流程、新最小回归、420px 窄屏、200%缩放、全屏、回放均通过 |
| `pnpm exec playwright test -c tests/integration/level04/e2e/playwright.config.ts` | 3 passed / 1.2m；实际三轮、1440/420/390 接线、奖励与恢复 |
| `pnpm exec playwright test -c tests/integration/level05/e2e/playwright.config.ts -g 'actual browser recovery'` | 1 passed / 2.2m；跨旧关全局锁、双标签锁、原 Run 短刷新接回、队列暂停、保存仅重写、手动继续、停止及后端重启 |
| `pnpm typecheck` | 通过 |
| `pnpm lint` | 清除临时诊断脚本后通过，含 dependency boundary |

n07 临时 repair.config.ts 内容为 `import base from './playwright.config'; export default { ...base, use: { ...base.use, channel: 'msedge' } };`，仅选择后台 Edge；现已删除。原 n07 配置与原测试未改。环境变量 `N02_EVIDENCE_DIR=docs/work-products/level-05-session-control/n06/legacy-repair/early`、`N03_EVIDENCE_DIR=docs/work-products/level-05-session-control/n06/legacy-repair/presentation`、`LEVEL04_EVIDENCE_DIR=docs/work-products/level-05-session-control/n06/legacy-repair/loop`。

修后 n07/Level04/static 在实现提交前的同一未提交补丁上运行，因此旧 browser-observations 的 testedCommit 如实仍是基线 SHA；最终实现固定为上面的 4f133d8，期间无其他产品代码修改。保留原日志，不改写自动记录的候选身份。首次 lint 只被临时 legacy-probe.mjs 中浏览器全局变量声明阻断；脚本已删除，最终 lint-final 通过。

已实际查看 n07 窄屏与第四关 390px 接线截图，布局保留单列、可读控件与完整模块。没有重复完整第五关五轮或全仓测试，原完整门禁由 g01 负责。

第五关故障使用 `LEVEL05_EVIDENCE_DIR=docs/work-products/level-05-session-control/n06/legacy-repair/session`。`session/recovery.json` 确认 initialCalls=0/finalCalls=4、sameRunReconnect、queuePaused、twoTabsLocked、保存重试和停止都零额外 dispatch，已接受后续输入停止后仍 paused。已查看 stopping-1440.png，仍显示“正在停止，等待真实调用结束”与禁用操作。日志中的 401/404 来自测试刻意触发的会话初始化与后端重启，最终断言全部通过。

本次没有未解决的 n06 布局或锁兼容缺口。浏览器引擎覆盖范围与完整课程/真实模型门禁仍按原计划由 g01 汇总。
