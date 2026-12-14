# N02 验证记录

工作树：`C:/Users/23985/Documents/ChatGPT/.agent-learning-worktrees/v0.1-N02`。基础提交：`d4d669b6ed4eb2753965d92c2ff18bcc3db49d66`。全部验证为后台 Node/PowerShell，不操作桌面、前台窗口、显示/输入/辅助设置，不读取用户凭据或调用付费服务。

| 检查 | 结果 |
| --- | --- |
| `pnpm install --frozen-lockfile` | 通过，现有精确锁未修改 |
| `pnpm check` | lint、typecheck、45/45 tests、Vite/esbuild build 全部通过；原始输出 check.log |
| N02 用例 | 32/32：12 能力、16 编译、4 投影；另有 N01 原始 13 项 contracts 用例 |
| `pnpm exec tsx packages/authoring/fixtures/capture-evidence.ts` | 成功生成 8 项编译/实际激活观察；observations.json 与四份 TypeScript 样例 |
| 加入证据脚本与生成代码后的 `pnpm typecheck`、`pnpm lint` | 均通过 |

可执行投影测试用 TypeScript Compiler API 对手工、复合和工具循环代码做真实类型检查；另将生成模块转换为 JavaScript 并实际导入、执行其 helper callbacks。不是只比较字符串。固定三激活 harness 不读取控制边、不实现分支/回边调度。

observations.json 记录手工和复合展开的 primitive / projected 四组实际模型请求。每组恰好一次模型、零工具、三次显式激活、无 stateChanges；实际请求为 bindingId=model、maxOutputTokens=512、tools=[]、requiredCapabilities=[]、messages=[{role:user,content:Hello}]，产物 result=Hello back。内部 loop/nested-loop 在该文件仅记录编译元数据，没有冒充完整循环运行。

模块用例同时证明：system/user/assistant 角色与顺序保留；llm.call 不追加/执行/重试；未完成响应不发工具请求；工具数量、未知名称、参数 JSON/类型、重复请求 ID 全批预检且零执行；显式工具执行与 assistant/tool_call_id 回传关联；stateChanges 和有限谓词；受控句柄异常不吞。

编译用例覆盖可保存而不可运行的断连草稿、全部路径 output/state 可用性、回边输出清除证明、嵌套区域、不可归约图拒绝、未知版本/缺投影、常量/端口/绑定/限制、固定任务路径、可信执行上下文、复合命名空间、递归展开拒绝、编辑范围、确定性冻结和 SourceMap/密钥占位符。

测试过程中发现并修复了两个具体实现问题：

1. 生成代码里把同配置节点的常量内嵌，会导致 helper 分派时第二个 state.write 复用第一个常量。投影现统一读取内核当前已解析的端口，按配置与端口布局匹配回调，专门反例验证先写 1 后写 2。
2. shared SolutionSpecSchema 的 Zod JSON 解析会静默丢弃 own `__proto__` 数据键。N02 在 compile 比较 schema 前后数据并提供 SCHEMA_DATA_CHANGED 与具体字段路径，阻止静默修复；该共享缺陷已经报告 Manager，由 N01 返修草稿/存档等其他入口。此记录的首次验证基于 N01 原始提交；N01 修复合入后另做依赖复验。

剩余验收：N03/G02 才组合真正 RuntimeService 的队列、循环激活失效、取消预算及投影 helper 运行。没有真实供应商请求证据，也没有浏览器 UI/前台操作证据。N02 的执行入口 compileForExecution 已要求可信 baseline、bindingDescriptions、fixedInput；应用仍必须用后端规则调用并完成会话授权，不能把编辑 compile.ok 当作启动授权。

## N01 依赖修复复验

首次实现结果为 `d1e106ce36e6c9b34f43ec394477b16379f5b6fd`。随后按 Manager 指令合入候选 `6e017d16e1d1a1d47e99e52b84a7e65d8dab312a`（含 N01 JSON 保留键修复与已接受 N03），没有修改共同契约或运行内核。

N01 现在于转换前返回 JSON_RESERVED_KEY 和具体路径；N02 的同一反例改为核对 SOLUTION_SCHEMA 包含该共享诊断且路径精确到 constant.value.__proto__。编译端防静默变化的第二道比较仍保留。其余 N02 31 项首次即通过；仅将此旧预期适配为新共享诊断。

依赖刷新后 `pnpm exec vitest run packages/capabilities packages/authoring` 32/32、`pnpm typecheck`、`pnpm lint` 均通过，输出为 dependency-refresh-*.log。重新运行 capture-evidence 更新四份投影与 observations.json，使其匹配修复后的公共 schema。没有重复 build/start 或调用外部服务。N03 已在本工作树中存在，但本次仍未冒充完整 RuntimeService 联合验收。
