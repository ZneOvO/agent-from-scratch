# N01 交接：工程与共享契约

状态：节点范围已完成，待 Manager 核验合入。

- 分支：`codex/v0.1-local-first-three-N01`
- node_base_commit：`76b25f8e98656799969e0df7e8c50f28434fcf5d`
- result commit：`c91a6b54c130dfb9a61e11d512b75d1c3583a653`
- 工作树：`C:/Users/23985/Documents/ChatGPT/.agent-learning-worktrees/v0.1-N01`
- 本文件为独立交接提交，不改变已测试产品源码。

## 交付

建立 Node 24.19.0 / pnpm 11.19.0 的精确锁定 TypeScript 工程，包含 React/Vite、Fastify cookie/static 同源启动壳、Zod、IndexedDB、受控 HTTP/IP、非执行 DOM/Readability 与浏览器/存储测试依赖。完整版本表及字段约定见 [模块接入说明](../../../development/module-integration.md)，实际锁定值以根 package.json 与 pnpm-lock.yaml 为准。

公开入口 `@agent-learning/contracts` 覆盖方案、输入引用、Program/SourceMap/循环区域/输入可用性、能力定义/注册/投影/执行、模型/工具消息和分片、可信调用记录、受控上下文、运行/预算/事件/缺口、PreparedRun、环境/证据/清理、评测槽位/固定快照、公开/私有关卡、会话/API、Draft/ConversationRevision/CompletionSnapshot 与独立凭据文件。

`packages/contracts/fixtures/index.ts` 提供 compile/API/事件、草稿与方案、Program/PreparedRun、模型完成信号、评测未完成状态、能力有效/无效样例，以及合成旧版本副本迁移。fixtures 不在公开源码导出，不是生产能力注册。

## 自验结果

在上述 Windows PowerShell 工作树完成：

| 命令 / 检查 | 结果 |
| --- | --- |
| `pnpm install`、`pnpm install --frozen-lockfile` | 成功，直接/传递依赖固定 |
| `pnpm typecheck` | 通过 |
| `pnpm lint` | 通过，包括 contracts 仅依赖 Zod/相对源码 |
| `pnpm test:contracts` | 13/13 通过 |
| `pnpm build` | Vite 浏览器与 esbuild 服务端成功 |
| `pnpm start` + 后台 loopback HTTP | health/index 200；未实现 runs API 为 404；已停止该后台服务 |
| `git diff --cached --check` | 通过 |

详细事实、已修复的 schema 无效 URL 异常及原始日志在 [N01 验证记录](../../../work-products/v0.1-local-first-three/N01/verification.md)；启动响应在 [startup.json](../../../work-products/v0.1-local-first-three/N01/startup.json)。没有调用模型或读取个人密钥。

## 下游约定

1. N02/N03/N04/N06 不改根清单、锁文件、配置或 contracts；缺口返回 N01 定向修复。自动源码 glob 已覆盖后续模块。跨前后端稳定 alias 是 `@agent-learning/contracts`，其他逻辑模块可相对导入，G01 负责最终装配。
2. `DraftSolutionSchema` 允许 endpoint/model 未填完、空入口和缺连接；未解析的非敏感表单内容可放 `editorState.fieldValues`。正式启动使用严格 `SolutionSpecSchema`，后端 compile 接受 DraftSolution 并给诊断。草稿不是可执行证明，敏感字段仍拒绝。
3. N02 的 Program 使用 `agents[].flow` 表达展开后的流程；输出引用由 `inputAvailability` 证明，循环失效由 `loopRegions` 和激活迭代元数据执行。任务输入引用根为完整 `FixedInput`。
4. N03 的 `start` 快速返回 `Result<RunHandle>`；同一取消/预算源控制所有步骤和调用。`observe.nextSeq` 为返回后可保存的最后序号，续读使用 `afterSeq=nextSeq`。终态报告只能定稿一次。
5. N04 的真实来源必须由后端记录入口保证；`origin` schema 不证明真实调用。运行依赖授权必须固定凭据 generation。`CredentialResolver` 仅注入实际适配构造，不注入能力或公共 API。完整工具分片组装后才能执行。
6. N05 使用统一 TaskAttemptRunner prepare/collect/finally dispose，部分准备资源通过 registerCleanup 登记。第四教学轮用 `acceptExistingAttempt` 复用同次响应，不增加模型调用。完整评测才有 passed/not_passed。
7. N06 按独立 ConversationRevision/generation 管理历史；completion 使用被测快照、事务去重与不可变保存。未知展示事件保留原文；未知执行版本拒绝，迁移产生副本。
8. G01 实现会话/归属/幂等/权限/Origin/Host/SSE/限流与实际 API 路由。健康响应只说明启动；测试适配器、内部关卡不能进入生产注册。限制常量已固定，不能悄悄收紧。

## 未验证与风险边界

本节点未实现编译算法、能力执行、内核、外部请求、凭据库、存储、课程或评分；这些由下游 Owner 完成。没有真实模型 key/额度，真实模型不在 N01 通过声明中。Playwright 已配置隔离 headless 默认，但未安装浏览器或执行原生文件授权/UI 验收，这属于 N06/G01/R01。

所有验证使用后台命令和 HTTP，没有激活前台、键鼠操作或显示/输入/辅助设置变更。节点既定检查通过即交付；后续接口反例可在本分支复用 Owner 定向返修。

## 2026-09-09 定向返修：JSON 保留键丢失

- repair_base：`b578413789c72536f8ea760256cb17f75b7eefd2`（已包含 N03）。返修前工作树干净，已按 Manager 指定 fast-forward。
- repair result commit：`b54b34b6967933fe40ef2453d03a6c83cfce9c3e`。
- 失败：N02 发现 JSON own `__proto__` 在 Zod record 转换中被静默跳过，方案/存档成功解析后数据已改变；新增 8 项回归在修复前 7 失败、1 通过。
- 修复：contracts 在 JSON 与所有 record 字典转换前只读检查原始键，返回带精确路径的 `JSON_RESERVED_KEY`，阻止转换；不改原数据或原型。普通 JSON、`constructor` / `prototype` 字段仍无损。N02 编译 canonical 差异防线保持独立。
- 复验：`pnpm exec vitest run packages/contracts packages/runtime` 48/48 通过；`pnpm typecheck`、`pnpm lint`（含共享依赖边界）通过；`git diff --cached --check` 通过。
- 范围：仅 contracts、针对性回归与 N01 证据。没有修改 runtime/N02 实现、根依赖、版本或评分；未重复完整产品构建，未执行前台 UI 或付费请求。
- 证据：[返修验证记录](../../../work-products/v0.1-local-first-three/N01/repair-json-verification.md)，包含失败日志、修复后测试与检查日志。

本追加交接提交仅记录上述被测修复 SHA；Manager 合入修复后可继续下游节点。

## 2026-09-09 定向补齐：大内容 API

- repair_base：`1ea1e0e493fda482300e93d1b722cf3522783476`；原 node_base 保持不变，开始前工作树干净并已 fast-forward。
- repair result commit：`d2242d000287d9a7f9fcbeb6bc3087d963e2da25`。
- 缺口：N06 消费已有 content 路由时缺响应 DTO 与 ApiClient 方法。
- 补齐：公开 `ContentResponseSchema` / `ContentResponse` 为 `{protocolVersion,runId,contentRef,content}`，正文使用 `NonSensitiveJsonSchema`；`ApiClient.getContent(runId,contentId): Promise<ContentResponse>`。请求沿用 `GET /api/v1/content/:contentId?runId=...`，SSE `ObservationResponse` 不变。
- 消费约定：G01 先校验 session/run 归属及有效期，再将 N03/N04 的 `{ref,value}` 映射为 `contentRef/content`。公共 fixtures 新增 `fixtureContentResponse` 与 `invalidFixtures.content`，N06 已收到字段与方法约定。
- 自验：contracts 24/24、全候选 typecheck、lint/导入边界与提交格式检查通过；未改 N06/G01、未重跑真实网络或产品构建。
- 证据：[大内容契约补齐记录](../../../work-products/v0.1-local-first-three/N01/repair-content-verification.md)，包含检查日志与授权职责说明。

本追加交接提交只记录已验证结果。N06 可在 Manager 合入后刷新并接入公共接口。

## 2026-09-09 定向返修：根测试执行配置

- repair_base：`276f01c13b8678b88c5587a88939c033ee20486b`（N01–N06 已接受候选）；原 node_base 保持不变。开始前工作树干净，按该 SHA fast-forward，未同步 G01 未接受分支。
- repair result commit：`739e30fe96cb3c6aeb6a4da9be7ee616f0cefb80`。
- 失败：G01 默认全量 227/228，唯一 N02 TypeScript 语义检查 5522ms 超默认 5000ms；后续串行 18/19，唯一同项 8096ms 超时。浏览器并发负载曾让更多编译/DOM 检查超时；G01 将单文件等待调为 30 秒后 4/4 通过，无行为断言失败。
- 修复：仅根 Vitest 设置 `testTimeout: 30_000`、`maxWorkers: 2`，为实际编译等待并约束并发资源争用。测试隔离、断言及产品运行/模型公开 60 秒限制不变。
- 复验：与 G01 协调独占验证窗口后，一次标准 `pnpm check` 退出 0，lint/共享边界、typecheck、18 文件 218/218 测试、前后端 build 全通过；测试段 41.37 秒。提交格式检查通过。
- 证据：[根测试执行返修记录](../../../work-products/v0.1-local-first-three/N01/repair-test-execution-verification.md) 与其中原始标准检查日志，记录 G01 失败来源及本次候选差异。
- 下游：检查退出后已通知 G01/Manager 释放窗口；G01 同步被接受的修复后再运行包含其 10 项应用测试的标准入口。本次无公网/付费请求或桌面操作。

本追加交接仅引用已经测试的配置修复 SHA，节点规定检查完成后交付，不扩大测试范围。
