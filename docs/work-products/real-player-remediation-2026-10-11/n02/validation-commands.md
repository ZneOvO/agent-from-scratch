# n02 验证命令索引

所有命令的 cwd：C:/Users/23985/Documents/ChatGPT/.agent-learning-worktrees/real-player-n02。
所有 pnpm 命令均先设置 PATH 为 C:\Users\23985\Documents\Codex\2026-10-11\new-chat\work\toolchain\node_modules\.bin; 加原 PATH。Node 24.19.0 / pnpm 11.19.0。
PowerShell统一使用 2>&1 | Tee-Object -FilePath 对应log，末尾追加 exit_code=$LASTEXITCODE 后返回同一退出码。

| 原始日志 | 实际命令 | 退出码 / 结果 |
|---|---|---|
| install.log | pnpm install --frozen-lockfile | 0 |
| targeted-initial.log | pnpm exec vitest run --pool=threads apps/web/tests/session-control.test.ts apps/web/tests/session-http-join.test.ts tests/integration/level05-session-server.test.ts tests/integration/level05/frontend.test.ts | 1，89通过、legacy cancel超时1 |
| legacy-cancel-isolated.log | pnpm exec vitest run --pool=threads tests/integration/level05-session-server.test.ts -t 'does not allow an Agent start to bypass' | 1，稳定复现 |
| legacy-cancel-trace.log | 同上，临时trace（随后还原） | 1，cancel等待与test gate形成死等 |
| controller-matrix.log | pnpm exec vitest run --pool=threads apps/web/tests/session-control.test.ts | 0，37通过 |
| http-matrix.log | pnpm exec vitest run --pool=threads apps/web/tests/session-control.test.ts apps/web/tests/session-http-join.test.ts | 0，64通过 |
| presentation-and-cancel.log | pnpm exec vitest run --pool=threads apps/web/tests/session-input-presentation.test.tsx tests/integration/level05-session-server.test.ts -t 'ledger|renders|rejected remove|consumed row|maps|structured generation|does not allow an Agent start' | 0，27通过、25未选中 |
| targeted-final.log | pnpm exec vitest run --pool=threads apps/web/tests/session-control.test.ts apps/web/tests/session-http-join.test.ts apps/web/tests/session-input-presentation.test.tsx tests/integration/level05-session-server.test.ts tests/integration/level05/frontend.test.ts | 0，125通过 |
| feedback-rebind.log | pnpm exec vitest run --pool=threads apps/web/tests/session-http-join.test.ts apps/web/tests/session-input-presentation.test.tsx tests/integration/level05/frontend.test.ts | 0，63通过 |
| cas-archive-final.log | pnpm exec vitest run --pool=threads apps/web/tests/session-control.test.ts | 0，38通过 |
| controller-delivery.log | pnpm exec vitest run --pool=threads apps/web/tests/session-control.test.ts apps/web/tests/session-http-join.test.ts | 0，67通过 |
| typecheck-*.log | pnpm exec tsc --noEmit | initial/second/final曾有测试或JSX错误；third/repaired/delivery/checkpoint均0 |
| lint-final.log / lint-delivery.log | pnpm exec eslint 本节点修改的apps/web/src、apps/web/tests及level05受影响测试文件（精确写集见commit） | 0 |
| lint-checkpoint.log | pnpm exec eslint apps/web/src/workspace/session-controller.ts apps/web/tests/session-control.test.ts apps/web/tests/session-http-join.test.ts tests/integration/level05/e2e/boundaries.spec.ts tests/integration/level05/e2e/course.spec.ts | 0 |
| repair-join.log | pnpm exec vitest run --pool=threads apps/web/tests/session-http-join.test.ts apps/web/tests/session-input-presentation.test.tsx | 0，57通过（HTTP31+DOM26），固定aa3ec5 |
| typecheck-integrated.log | pnpm exec tsc --noEmit | 0，集成n01修复后 |
| typecheck-diagnostic.log | pnpm exec tsc --noEmit | 0，诊断hook调整后 |
| lint-diagnostic.log / lint-diagnostic-final.log | pnpm exec eslint tests/integration/level05/e2e/course.spec.ts | 0 |

浏览器命令均设置 LEVEL05_EVIDENCE_DIR=docs/work-products/real-player-remediation-2026-10-11/n02/browser。Playwright配置为 tests/integration/level05/e2e/playwright.config.ts，隔离headless msedge，后台本地30905/30906，无真实提供商。

| 日志 | 命令（前缀均为 pnpm exec playwright test --config tests/integration/level05/e2e/playwright.config.ts） | 结果 |
|---|---|---|
| browser-n02.log | --grep 'n02 browser'（当时2个新增场景） | 0，2通过 |
| browser-full.log | 无grep，完整配置（当时10个场景） | 1，8通过2失败，失败证据保留first-full-failures |
| browser-repaired.log | --grep 'n02 browser|browser reconnect and stop win|actual inherited five rounds' | 1，3个新增场景通过、claimed及course未通过 |
| claimed-trace.log | --grep 'browser reconnect and stop win' | 1，stop gen1晚于reconnect gen2被409拒绝，转n01修复 |
| course-final.log | --grep 'actual inherited five rounds' | 1，接线时Vite导航，源码期间有编辑，明确排除为产品回归结论；待固定源码复验 |
| browser-fixed-source.log | --grep 'n02 browser|browser reconnect and stop win|actual inherited five rounds' | 1，固定aa3ec5，4通过；course第3次交付waitForResponse 30s超时。前两次交付符合预期，后半段未完成 |
| course-diagnostic.log | --grep 'actual inherited five rounds'；另设LEVEL05_DIAGNOSE_DELIVERY=1、LEVEL05_RETAIN_SCENE=1、独立out=browser/diagnostic-course | 1，单次新诊断，第3次15s客户端中止有直接证据；afterEach技术详情被modal遮挡，未生成最终profile。保留预交付profile与test signer |
| repair-02-suffix.log | --grep 'actual inherited five rounds'；另设LEVEL05_RESUME_SCENE=1、LEVEL05_RETAIN_SCENE=1、LEVEL05_DIAGNOSE_DELIVERY=1，out=browser/repair-02-suffix | 0，1通过（5.1m），固定b5648af；恢复预交付profile，仅后半段，第三交付及旧成绩保留通过 |

未跑全量pnpm check，未跑真实模型/网页请求测试。失败记录不删除、不伪装为通过；同一用例重复执行不累加成唯一覆盖数。
