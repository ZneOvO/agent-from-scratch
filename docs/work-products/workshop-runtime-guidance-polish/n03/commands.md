# n03 命令、退出码与证据索引

所有施工命令显式工作目录为 `D:/CodexWorktrees/workshop-runtime-guidance-polish/n03`。`pnpm` 指 `C:/Users/23985/Documents/ChatGPT/从零开始的agent学习/docs/execution/canvas-onboarding-refinement/toolchain/bin/pnpm.cmd`（11.19.0），Node 24.19.0。大证据变量 `D` 指 `D:/CodexTaskData/workshop-runtime-guidance-polish/n03`；下表文件名未写目录者均在本目录。日志原字节保留，`log-index.json` 提取日志内实际 `EXIT=` 并记录 SHA256；空日志不事后补造退出码。

## 依赖与服务

| 操作 | 命令/参数 | 结果 |
| --- | --- | --- |
| 当前独立依赖 | `pnpm install --offline --frozen-lockfile` | install.log，0 |
| 基线独立依赖 | `pnpm --dir D:/CodexWorktrees/workshop-runtime-guidance-polish/baseline-n03 install --offline --frozen-lockfile` | baseline-install.log，0 |
| 当前前端 | `pnpm exec vite --config apps/web/src/editor/sharedcanvas/harness/polish-vite.config.ts` | 5293；最终 PID20960，人工 Ctrl-C 关闭 |
| 基线前端 | `pnpm --dir D:/CodexWorktrees/workshop-runtime-guidance-polish/baseline-n03 exec vite --host 127.0.0.1 --port 5293 --strictPort` | 冻结基线8776；最后性能服务 session18610，完成后 Ctrl-C 关闭 |
| 隔离 fixture | `pnpm exec tsx apps/web/src/editor/sharedcanvas/harness/interaction-server.ts`，`CANVAS_FIXTURE_PORT=5303`、`CANVAS_HARNESS_ORIGIN=http://127.0.0.1:5293`、`CANVAS_EVIDENCE_RUNTIME=$D/service` | 最终 PID24292，Ctrl-C 关闭；L5 按需监听5304。成功 L5 那轮 PID52740 在证据 JSON 内 |

服务启动是持续命令，没有冒称 exit0。主动停止时 PTY 返回 exit1；这是服务生命周期记录。封存前已核实5293/5303/5304没有监听。基线树产品 apps/packages/tests `git diff` 为空；其完整计划为 Manager 放入的 untracked 原文件。

## 浏览器命令及版本

下表 `node` 命令均通过 `pnpm exec node`，浏览器为 @playwright/test Chromium153.0.8010.12 headless、新 context/DPR1。无 Windows 前台键鼠。

| 日志/证据目录 | 实际命令入口与环境 | EXIT / 结果 |
| --- | --- | --- |
| baseline-pointer-v1/v2/v3 | `apps/web/src/editor/sharedcanvas/harness/interaction-journey.mjs`；CANVAS_EVIDENCE 对应目录，CANVAS_HARNESS_ORIGIN=http://127.0.0.1:5293，CANVAS_SERVICE_ORIGIN=http://127.0.0.1:5303；前端为 baseline8776 | 1 / 1 / 0；v3 21步pass |
| current-pointer-v1 | 同一个 interaction-journey 和环境，前端为 n03 | 0，21步pass |
| visual-v1/v2/v3 | `apps/web/src/editor/sharedcanvas/harness/polish-visual.mjs`；CANVAS_EVIDENCE 对应目录 | 1 / 0 / 0；v1 包导入修正；v3 全11类+16 legacy内核+只读展开及4缩放 |
| visual-v4-local | 当次 inline headless Playwright 脚本，实际点击 Session harness、逐卡截取 takeAnswer/takeTool/branch，读取 controls 相对边界并切活动状态比较；生成geometry.json | 0；三卡端口 stateCoordinatesEqual=true；截图是实际返修后的renderer |
| imported-visual-v1 | `apps/web/src/editor/session/harness/polish-imported.mjs`；CANVAS_EVIDENCE=$D/imported-visual-v1 | 0；真实编译/导入20节点清单、完整solution与逐卡截图 |
| runtime-browser-v1 | `apps/web/src/editor/sharedcanvas/harness/polish-runtime.mjs`；CANVAS_EVIDENCE=$D/runtime-browser-v1 | 0；真实编排hold/release，运行完成/路径/几何/reduced-motion/隐藏 |
| session-browser-v1/v2 | `apps/web/src/editor/session/harness/polish-runtime.mjs`；CANVAS_EVIDENCE 对应目录 | 1 / 0；v2 真实HTTP/SSE、2次activation和保存屏障 |
| preview-v1 | `apps/web/src/editor/sharedcanvas/harness/preview-viewport.mjs`；CANVAS_EVIDENCE=$D/preview-v1，CANVAS_HARNESS_ORIGIN=http://127.0.0.1:5293 | 0；31 checks |
| current-performance-v1/v2/v3 | `apps/web/src/editor/sharedcanvas/harness/polish-performance.mjs`；CANVAS_EVIDENCE 对应目录 | 0 / 0 / 0；v1/v2 有其他检查负载，仅探索；v3安静串行 |
| baseline-performance-v1 | 同一 n03 polish-performance.mjs，CANVAS_EVIDENCE=$D/baseline-performance-v1；前端为固定 baseline8776 | 0，紧随 current-v3 串行、同端口/浏览器/视口/场景 |

所有成功JSON含调用来源/计数或对应真实fixture证明。性能脚本不执行模型或工具；实际执行 harness 的 HTTP transport 明确为 fixture。test-only server 里的 URL 文本不表示发出了网页请求。

## 单元、类型与 lint

| 日志 | 命令/检查范围 | EXIT / 结果 |
| --- | --- | --- |
| affected-first | `pnpm exec vitest run` 受影响编辑器选择 | 0；7 files/32 tests |
| runtime-v1/v2 | `pnpm exec vitest run apps/web/src/workspace/runtime-projection.test.ts`，WORKSHOP_RUNTIME_EVIDENCE 指向对应 runtime-vN | 1 / 0；v2初始5 tests通过 |
| affected-v2/v3/v4 | `pnpm exec vitest run` 受影响观察器/共享画布/Loop/Session选择；输出快照分别保留 | 0 / 1 / 0；v2 60tests；v3 61pass/1fail；v4 11files/62tests全过 |
| final-affected | 最终投影与renderer/Session adapter窄集：runtime-projection.test.ts、TeachingCanvas.test.tsx、SessionKernelEditor.test.tsx、session/adapter.test.ts | 0；4files/26tests；WORKSHOP_RUNTIME_EVIDENCE=$D/runtime-v6 |
| session-report-final | `pnpm exec vitest run apps/web/src/editor/session/SessionKernelEditor.test.tsx` | 0；4tests；最后新增历史report/gap/无node错误反例 |
| typecheck-first | `pnpm exec tsc --noEmit` | 原日志为空，执行时工具返回0；不补写EXIT |
| typecheck-second/third/fourth/final | `pnpm exec tsc --noEmit` | 2 / 0 / 0 / 0 |
| typecheck-delivery | `pnpm exec tsc --noEmit` | 2；新增测试Diagnostic缺retryable字段 |
| typecheck-delivery-v2 | `pnpm exec tsc --noEmit` | 0；补齐retryable:false后 |
| eslint-first/final | `pnpm exec eslint` 当前变更与新文件的ts/tsx/mjs/js选择 | 1 / 0；首轮 browser globals 未声明 |
| eslint-delivery | `pnpm exec eslint apps/web/src/editor/session/SessionKernelEditor.test.tsx apps/web/src/editor/session/SessionKernelEditor.tsx apps/web/src/levels/session/SessionWorkspace.tsx apps/web/src/editor/session/harness/runtime-main.tsx` | 0；最新诊断prop接入范围 |

早期 affected 聚合日志只有文件/测试数量，未输出 argv 全清单；此处保留实际范围与数量，不臆造已丢失的完整参数。最终命名文件、测试代码和日志用于复核。完整工程 gate 不在此重跑。

## 失败原因和修正

1. baseline-pointer-v1/v2：旧隔离server未按n01带入 budgetPolicy、未为新增独立binding建立fixture授权，服务无法编译/运行；只修测试server传参/绑定，不改基线产品，不重写图和其他实例。v3通过。
2. visual-v1：`playwright` 导入包不存在；改用仓库已有 `@playwright/test`。
3. runtime-v1：只解锁前置关却没完成当前教学轮，服务正确拒绝；fixture按课程通过当前轮后取实际Run/evidence。
4. typecheck-second：RunEvent[] 与 DisplayEvent[] 接口不兼容；投影明确接受两种实际事件形状并经RunEventSchema校验。
5. affected-v3：人工反例使用不合法Diagnostic.source=`model`，schema正确拒绝导致期望不符；改为真实provider来源，规则不放宽。
6. session-browser-v1：harness遗漏首次消费点确认，真实SESSION_SAVE_TIMEOUT触发；当次截图保留。v2通过既有fixture acknowledge，再hold/release及确认实际屏障；未调整原超时/预算限制。
7. eslint-first：新.mjs中的browser回调缺globals声明；补文件级声明，未关闭lint规则。
8. typecheck-delivery：最后新增测试数据漏必需retryable，补false；窄测试本身已过，最终类型检查通过。日志保留EXIT2。
9. 恢复期间若干只读路径探查指向不存在文件（如旧summary.json、session/service.ts），仅返回路径错误，没有修改或测试结论；正确实际文件随后已找到。
10. 首次封存脚本 EXIT1：空的 typecheck-first.log 令正则 Matches 输入为 null。脚本显式保留空日志的空退出码数组后重新运行；第二次EXIT0但总bytes未正确聚合有序字典，随后改为逐条取bytes再求和并重生成。逐文件hash/bytes未受影响；不修改原日志或产品代码。

Manager额外审查提出的 retained-gap 游标、终态持久化暂失败、失败标签优先级/历史报告、>512连续批次、gap未知及展开重布局都已有确定性反例。没有靠增加队列常量、提高读限额、重新签名或新业务接口规避。

## 封存与限制

执行 `./docs/work-products/workshop-runtime-guidance-polish/n03/freeze-evidence.ps1` 生成 artifact-sha256.json、log-index.json、pointer-baseline-equality.json。大文件不入仓库。测试profile仅隔离fixture，没有个人key、个人历史或业务数据。

正式Windows尺寸/DPI/最小化及最终全量check归g01；完整Workbench/SessionWorkspace的终态文案和常驻任务卡整合归n04/g01。L5缺精确线条证据是已批准fallback，始终显示不可用和中性，不能称为已验证未执行。详见 n03 handoff。
