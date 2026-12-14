# n04-final-tests — 当前教材入口的测试迁移

基线 `86811c75bafaeb4b44ea59a71e6f6959997d6b48`。只修改两份测试；生产代码、教材、媒体、Gate 与课程语义没有变化。依赖仅离线安装到本修复树，未改 lockfile、全局配置或旧树。

`tutorial-host-visibility.test.tsx` 不再假定第一张入场页就是视频/动态图。通过当前 catalog 逐页加载并点击下一页，最后显式开始，再点击“更多教学”及真实主题/页按钮定位 `l1-connection-fields` 和 `l2-roles-wires`。不直接写阅读完成状态。仍验证首次隐藏不计阅读、host snapshot/event 顺序、订阅释放、同一视频元素/时间/焦点恢复、手动暂停与减少动态不自动恢复、动态图帧冻结/恢复，以及无 bridge 的浏览器播放。

`platform-initialization.test.tsx` 用当前 `connect-model` catalog 的实际 intro 数量逐页阅读，核对每页 ID 并在末页显式开始。该场景当前读的是第一关 5 页，不是第五关 7 页；L5 controller 在后台参与恢复与关闭 flush。原 recovery/flush/失败重试/save barrier/权限与单次 session 创建断言保持。

## 复现命令与结果

命令工作目录均为本修复树；大日志在 `D:/CodexTaskData/canvas-teaching-content-refinement/n04-final-tests/`。进程级 PATH 前置旧任务只读 pnpm wrapper 与 bundled Node，实际版本分别为 11.19.0 / 24.19.0，见 toolchain.log。

| 命令 | 退出码 / 结果 |
| --- | --- |
| `pnpm install --offline --frozen-lockfile` | 0，install.log；只在本树安装 |
| `node node_modules/vitest/vitest.mjs run apps/web/tests/tutorial-host-visibility.test.tsx apps/web/tests/platform-initialization.test.tsx`，修复前 | 1；2 files，4 failed / 2 passed，tests-before.log 原样保留 |
| 同上，修复后 | 0；2 files / 6 tests passed，tests-after.log |
| `node node_modules/typescript/bin/tsc --noEmit` | 0，typecheck.log |
| `node node_modules/eslint/bin/eslint.js apps/web/tests/tutorial-host-visibility.test.tsx apps/web/tests/platform-initialization.test.tsx` | 0，lint.log |
| `git diff --check` | 0，diff-check.log；仅 Git 的 CRLF 提示，无 whitespace error |
| `node docs/work-products/canvas-teaching-content-refinement/n04-final-tests/collect-evidence.mjs` | 0；证据大小/SHA256、基线和当前测试源码 SHA256、未改生产 blob SHA256 |

修复前独立重现了 g01 的同四个失败，未删测试或将失败改为 skip。`evidence-index.json` 同时记录原 g01/check-02.log 的 hash，并保留本树修复前后对照。jsdom media play/pause、图片 load 和 host 消息是单元/集成测试模拟，不是原生 Windows 门禁或真实媒体解码证明。未运行全量 pnpm check、打包、录像或服务；真实模型/网页工具请求为 0。完整门禁继续由 g01 执行。
