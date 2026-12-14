# n04 验证索引

所有本目录内容均为测试 fixture 证据，真实供应商调用为0。浏览器使用正式 React 入口、真实HTTP路由/编译/执行/评测/内容API及IndexedDB；仅外部模型/网页由确定性传输替身提供。不得用此目录冒充g01真实供应商验收。

## 命令与结果

在 n04 工作树，每个shell前置 `.agent-learning-worktrees/.level04-manager` PATH，Node24.19.0/pnpm11.19.0，无新增依赖。

| 命令 | 结果 |
|---|---|
| `pnpm exec vitest run apps/web/tests tests/integration/level04` | 6 files / 84 passed |
| `pnpm exec vitest run tests/integration/level04/frontend.test.ts` | 13 passed，最终局部复查 |
| `pnpm typecheck` | 通过 |
| `pnpm exec vite build` | 通过，chunk大小提示保留 |
| `pnpm exec playwright test --config tests/integration/level04/e2e/playwright.config.ts` | 1完整正式三轮路径通过 |
| `pnpm exec playwright test --config tests/integration/n09/e2e/playwright.config.ts` | 3通过 |
| `pnpm exec playwright test --config apps/web/tests/e2e/playwright.config.ts` | 10通过，1项原有OPFS skip保留 |

旧套件请设 `WORKSPACE_EVIDENCE_DIR=docs/work-products/level-04-build-loop/n04/regression/workspace`；n09设 `N03_EVIDENCE_DIR=docs/work-products/level-04-build-loop/n04/regression`。本次意外写入历史目录的产物已归档到regression，旧受跟踪文件恢复base，不作为历史验收更新。早期workspace测试的course.version=1.0.0/productVersion=0.1.0在固定base同样不满足common.ts的1.1.0/0.2.0 literal，故公共入口报“服务返回格式不兼容”；修复夹具引用VERSIONS后，原9项失败的全部机制断言通过。

## 可核对证据

- `browser/actual-fixture-records.json`：各轮attempt.before完整graph/editorState/conversation、runId、callId/activationId、实际request/response/tool结果、完整messages、actual完成snapshot、readonly代码文本。第二轮请求可对照第一轮消息；第三轮新任务及实际两卡对应相同report。全部标记evidenceOrigin=test。
- `browser/live-tool-activation.png`：工具暂停期间真实execute/activationId与锁定端口。正式测试同时暂停model核对call节点，切Tab仍同activation且只启动一次。
- `browser/wiring-viewport-1440.png`、`fullscreen-viewport-1440.png`：并排功能面板/全屏，焦点及Escape协调。
- `browser/wiring-viewport-420.png`、`wiring-viewport-390.png`：窄屏首屏；同名round3-wiring完整图用于结构核查。
- `browser/cards-viewport-1440.png`、`cards-viewport-390.png`：真实fixture网页标题的最终卡片，长URL换行，无横向溢出。
- `browser/round1-evidence-1440.png`：原始content:null/tool_calls及工具结果。
- `browser/passed-loop-expanded-1440.png`：已保存的实际通过solution及冻结限制/绑定/配置；不取恢复后的当前草稿。
- `regression/workspace`、`regression/n09`：旧布局、存储、第三关行为回归产物。

人工复核首屏蓝白圆角、全屏三列、窄屏单列、长标题换行、终端节点活动描边。回边可能跨多张卡，右侧明确列出真实出口/目标；默认数据线关闭降低交叉，可显式开启，真实inputs仍是唯一数据边。

## 有界反例覆盖

13项前端集成包含：完整三轮与次数2、实际历史继承/最终空history、实际快照幂等、后续接收预算6、缺失历史限制、不变before；API pending、事务已提交但响应延迟、内容迟到、旧finally不能清新barrier、重复stop后新启动、工具迟到、replay/evaluation/advance晚到；事务abort/双标签CAS；填充v1升级；API拒绝后可恢复；第三轮失败重试新任务；内容身份/摘要伪造拒绝；快速独立补丁保留及过时占线冲突拒绝。

HTTP inject单测会缓冲SSE，因此运行时节点切换以正式原生fetch浏览器的延迟model/tool边界验证为准，单测仅用真实已保存事件前缀验证投影，不把缓冲后的终态当实时证据。
