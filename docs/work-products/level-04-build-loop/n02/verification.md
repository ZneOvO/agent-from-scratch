# n02 verification

工作树：level04-n02；base 50b4fa797ff5e90cca3a45f2854d8ba957935635。环境 Node24.19.0/pnpm11.19.0；每个命令显式 prepend `.level04-manager` PATH。没有修改 engines、冻结共享 shape、计划/Manager 记录/前端或其他工作树。真实模型和付费请求增量0，凭据只使用隔离测试假值。

| 检查 | 结果 |
| --- | --- |
| `pnpm install --frozen-lockfile --offline` | 成功，lockfile未变 |
| `pnpm exec vitest run packages/levels packages/environments packages/evaluation packages/contracts tests/integration/level04 tests/integration/g01 tests/integration/architecture tests/architecture` | 17 files /221 tests全部通过；旧前三关机制与注册架构回归在内 |
| `pnpm exec vitest run packages/levels/tests/build-loop.test.ts tests/integration/level04/backend.test.ts` | 最后 helper/认证补充后2 files /56 tests全部通过；与上行不相加 |
| `pnpm typecheck` | 最终通过 |
| 改动范围 `pnpm exec eslint ...` | 最终通过；覆盖 levels/environment/evaluation/server/contracts/对应tests和复现脚本 |
| `pnpm exec tsx docs/work-products/level-04-build-loop/n02/upstream-composite-repro.ts` | 当前预期问题退出1；n01普通返修证据，R11未通过 |

新测试 `packages/levels/tests/build-loop.test.ts` 和 `tests/integration/level04/backend.test.ts` 使用生产内核/正式HTTP API与隔离受控 DNS/transport/SSE/Readability（permanently test origin）。覆盖四关生产白名单，逐轮骨架，round1→round2保存原响应与每个原ID/完整正文，round2只一次续问且不重复工具，新任务第三轮，同次两页判定无追加模型，2/4/6有效预算冻结，1/7/小数/字符串和额外limits/purpose/history/program注入零调用，实际两调用上限挡第三次派发，一批/分批/404纠正成功，顺序不计分，一页/错URL/重复页/四答案/笔记/坏JSON/围栏/length失败，未知protocol未完成，origin/跨run/坏模型或结果callId/toolId/请求观察/绑定/缺ref内容/缺标题正文/摘要篡改认证拒绝。

复合奖励接口返回 intended done/result 接法。独立实现已完成，奖励接收上游问题未伪造通过；候选的真实模型、浏览器和最终完整check由Manager后续节点收敛。n01实测 context197632/API312329<524288/trace4268211<5242880依据沿用，不重复测量。
