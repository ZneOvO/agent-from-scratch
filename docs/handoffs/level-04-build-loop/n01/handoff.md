# n01 handoff · versioned tool loop

状态：**n01 有界 R11 返修自验完成，待 Manager 验收**。原实现与真实受控容量测量已接受；本次修复 n02 接入发现的 composite finish 后继问题，不重测容量。第四关真实模型循环仍由后续节点/g01 验收。

- 输入基线：`9c01ee054b3c6f2acb30453cbddc5d0e2fe1d2aa`，批准计划 `level-04-build-loop@1.0.0`。
- 工作树：`C:/Users/23985/Documents/ChatGPT/.agent-learning-worktrees/level04-n01`。
- 分支：`codex/level-04-build-loop-n01`。
- 初次实现提交：`75df9079ca1ab57e9f637a0c5558bf671515bf9b`；初次阻塞 handoff：`beea4f62f0de35d02c085edc166812f6691e7c55`。
- 恢复后容量配置/证据提交：`9a7db9e203ab22fae6a9531e274f4b14db327050`。本 handoff 在随后的独立文档提交中固定，最终节点 HEAD 由 Owner 回报。
- 只修改 n01 后端契约/运行/能力/编译模块、相关测试、测量脚本与本节点产物。未修改关卡注册、产品版本、前端、网络策略、计划或 Manager state；未创建工作树、进一步委派、读取真实凭据或调用真实模型。

## n02 / n03 冻结接口

所有既有 `@1.0.0` 能力继续注册；不增加全局 `VERSIONS.capability`。新能力通过 `createCapabilityRegistry()` 读取完整端口、schema、presentation 与 exits：

| 能力 | required inputs | outputs | exits / 配置 |
| --- | --- | --- | --- |
| `tools.requests@1.1.0` | `response: modelResponse` | `requests: toolRequests` | `next`；空配置 |
| `tools.execute@1.1.0` | `response: modelResponse`, `requests: toolRequests` | `results: toolResults` | `next`；`LoopToolsConfig`：bindings 含 name/bindingId/parameters，maxRequests 整数 1–2 |
| `messages.appendToolResults@1.1.0` | `messages: messages`, `response: modelResponse`, `results: toolResults` | `messages: messages` | `next`；空配置 |
| `tool.loop@1.1.0` | 无 | `result: json` | `done`；`ToolLoopConfig`：实际完整 flow 与 resultNodeId（真实 finish 节点） |

`response` 必须接同一次 `llm.call` 的原始 response，不能用重新组装的 assistant 替代。请求端口仍从 `tools.requests` 接出。第一轮回传后如需结束，将 append 输出接既有 `finish`；第二轮/第三轮通过显式 `state.write` 和控制线继续。旧 append 的 `assistant` 端口不适用于新版。缺线按既有编译器诊断，不会补线或隐式继续。

新版 `tools.requests` 对 incomplete、length、缺失/重复调用 ID 和不支持的 finishReason 中止；`length` 是 limit。完整无工具 stop 响应才进入无工具分支。新版执行顺序处理整批，最多两个；每个可关联参数错误也增加 `budget.toolCalls`，但不会制造网络 callId。真正派发不再次扣额度。整运行最多处理四个请求；超整批额度在任何该批派发前拒绝。运行保存原始响应，以 run + model callId 认领批次；复制执行节点不能重复处理。append 核对可信结果，即使输入结果倒序也依原请求顺序回传；再次观察同一组返回相同消息，不重复追加。

`ControlledToolHandle.executeBatch(response, requests, bindings, maxRequests)` 和 `appendResults(response, messages, results)` 是受控运行入口；接口可选是为了旧上下文兼容。新版 executor 缺少入口即中止，不降级到旧整批行为。实际 CallRecord 仍由 adapter 产生。第三关旧执行仍整批预检拒绝、默认每批一个、不会自动回传。

成功网页消息内容由 contracts 导出 `projectToolResult`：`JSON.stringify({ sourceUrl: finalUrl, title, textContent })`，正文完整；后端 ToolResult、WebpageResult 与证据仍含 requestedUrl/redirectChain/blocks/digest。普通成功非网页值沿用 JSON 序列化；生产本关工具白名单仍应只有 `read_webpage`。失败序列化 `{ error: Diagnostic }`，通过 tool_call_id 关联。

错误分类导出 `toolFailureDisposition`：

| 错误 | 处理 |
| --- | --- |
| 已知参数/unknown tool（solution） | recoverable，回传该项并继续同批 |
| WEBPAGE_HTTP_ERROR / NOT_HTML / EMPTY / JS_REQUIRED / TITLE_MISSING / PARSE_FAILED（environment） | recoverable，真实状态保留 |
| limit（上下文、输出 length、时间、下载/解压、调用预算） | failed，中止 |
| cancellation | cancelled，中止 |
| network / protocol / provider / platform / 未知 environment | interrupted，中止，保留实际 source |
| configuration / unsupported_capability / 未知 solution | failed，中止 |

超时新版边界由可信 `contextMeasurement: 'wireMessages'` 配置启用；runtime 与 adapter 的 timer 均产生 limit，旧缺省/content 仍产生 network。n02 必须将该策略从 ExecutionProfile 传入 PreparedRun，不能由客户端选择。

contracts 导出 `toWireMessages` / `serializeWireMessages` / `measureContextCodePoints(messages, strategy)`。wireMessages 按实际消息数组 JSON 的 Unicode code points 计量，含 roles/tool_calls/arguments/tool_call_id/结构，排除 messageId；缺省仍只累计 content。runtime 和模型 adapter 共用这些函数。integrations 导出 `serializeChatRequestBody(binding, request)`，测量与真实适配器共用完整请求体构造。

公开可调声明：BuildRules 和 ExecutionProfile 的可选 `adjustableModelCalls` 固定为 contracts 导出的 `TOOL_LOOP_ADJUSTABLE_MODEL_CALLS`：`{ field: 'maxModelCalls', minimum: 2, maximum: 6, default: 4 }`，其他字段不能加入该声明。`TOOL_LOOP_BOUNDS` 定义响应 2 / 全运行 4 与模型 2–6/default4。`TOOL_LOOP_FIXED_LIMITS` 是单一完整公共配置，**maxContextCodePoints 固定为 197632**。恢复后 helper 接口收窄为 **`toolLoopLimits(maxModelCalls = 4)`**，只覆盖允许的模型次数，拒绝 1/7/小数，不再接收任意上下文数字。n02 负责根据可信当前轮配置解析选择值、manifest 硬上限、profile/prepare/evaluation 的允许字段校验及依赖/快照固定。n03/n04 读取相同公共配置展示；所有能力 ID/schema/端口和受控入口保持初次交接一致。

`tool.loop` 的 config 保存实际方案 flow，不替换标准模板；原配置、控制线、InputRefs 全保留并按既有 expandFlow 加命名空间。编译器重新验证展开后图、可用性、循环、绑定、schema 与 source map。生成代码调用相同版本 executor 并使用同一 RuntimeService。n04 封装已通过图时使用实际 flow 与实际 finish ID，bindings 仍在外层 solution；奖励/继承状态由 n04 处理。

## 证据与验收

详见 [verification.json](../../../work-products/level-04-build-loop/n01/verification.json) 与 [measurement.json](../../../work-products/level-04-build-loop/n01/measurement.json)。环境为 Windows / PowerShell / Node 24.19.0 / pnpm 11.19.0，离线 frozen-lockfile 安装成功。

- `pnpm check`：lint/typecheck、35 files / 403 tests、web/server 生产构建通过。随后修正容量脚本的最大路径和 HTTP/超时诊断。
- 修正后五模块回归：19 files / 223 tests 通过；最终共享限制构造与容量计算定向：2 files / 5 tests 通过。最后一次 typecheck、lint、diff --check 通过。测试集合有重叠，不相加。
- 恢复后只运行容量相关三文件：13 tests 通过，包含真实保存页面重算、精确公共上限通过与多一个 code point 在派发前拒绝；typecheck、改动文件 ESLint、diff --check 通过。离线 `--replay` 成功，未重新请求公网或模型。
- R04/R05/R06：双请求顺序、参数错误计数/零假记录、404 后修正、2/4/6 次最后成功与继续超限、第三/第五请求零超额派发、重复执行/回传、反向结果关联、incomplete/length/ID、错误矩阵及真实 adapter timer 已覆盖。
- R07：wire 精确边界、非 ASCII 和长 arguments、无裁剪、正文三字段投影及真实两页容量计算已覆盖；**最终公共上下文数值 197632 已固定**。
- R11 底层：原来只覆盖 composite 作为最终节点的拓扑；n02 外接 done/result 发现 COMPOSITE_FINISH_CONTINUATION。本次返修已补实际 topology 外接后继、nested/composite 后继、source map 与 TypeScript 同内核运行等价，见下面新增证据。
- R13：旧模块与应用完整测试通过；Manager 另核对九项旧 `@1.0.0` 定义 JSON 身份全部一致。前三关浏览器回归由 g01 承担。

历史失败：2026-09-30T15:08:17.376Z 两页均 `OUTBOUND_ADDRESS_BLOCKED / configuration / sent:false`，原记录保留为 `measurement-failed-20260930T150817Z.json`。

成功来源：用户要求重试后，Manager 于 2026-09-30T17:30:47.797Z 运行本节点已提交原脚本，通过原 `createPublicTransport → extractWebpage` 获取指定两页，sent:true、complete:true。原始证据位于 task 工作树 `docs/execution/level-04-build-loop/network-retry-20260930T173042Z/`，已复制至本节点产物；复制时五份文件 SHA-256 与来源字节一致。本节点仅离线复核，不绕过公网地址保护，不调用模型或读取凭据。

两页正文分别 16039 / 35642 code points，三字段 JSON 分别 16682 / 36700。title/text/blocks 摘要重新计算匹配；blocks 重建正文逐字一致；42 / 55 个代码块保留换行，算术与 elif/else 核验段完整。提取 finalUrl 即原指定 URL，redirectChain 为空。

| 路径 | 最大 wire code points | 模型请求体 UTF-8 bytes | 本地 API 内容 + 64 KiB 配置余量 |
| --- | ---: | ---: | ---: |
| 单页续问 | 29838 | 66965 | 132131 |
| 两页总结（分批） | 76126 | 137970 | 203136 |
| 默认四请求最大路径 | 160461 | 247163 | 312329 |

默认最大路径为较长控制流页读三次、算术页一次，共三工具批。按最大 wire × 1.2 + 4096 并向上取 1024 的倍数，最终为 **197632**，总余量 **37171** code points。三路径 code points/字节/轨迹材料离线重放与原报告一致。最大本地 API 估算 312329 < 524288；最大轨迹材料估算 4268211 < 5242880，event 窗口仍 10485760。**无需调整平台传输/轨迹上限**。API 配置余量和轨迹材料是公开说明的保守估算，浏览器最终真实轨迹由 g01 另核验。

测量脚本支持单页续问、两页总结（同批/分批/顺序）、默认四模型/四工具的 56 个覆盖两页的合法路径，分别取 wire、model body UTF-8、本地 API 与轨迹材料最大值。计入 2000 system + 2000 user、每工具批 8192 assistant code points 样本余量、额外结构/比例余量；这不是 token 到字符的保证。完整 API body 使用 adapter serializer；本地 start DTO 消息材料加 64 KiB 配置余量对照 512 KiB，完整轨迹材料保守估算对照 5 MiB，另列 10 MiB event 窗口。公开容量保证测得默认任务及上述必要历史样本；任意长页面/内容仍明确拒绝，不裁剪。

## 重放与后续接入

未来需要重新实测页面变化时在本工作树执行（本次无需再执行）：

```powershell
$env:PATH='C:\Users\23985\Documents\ChatGPT\.agent-learning-worktrees\.level04-manager;' + $env:PATH
pnpm exec tsx scripts/measure-level04-context.ts docs/work-products/level-04-build-loop/n01
```

成功会产生完整 introduction.json、controlflow.json、measurement.json 和 capacity.json。已有完整真实报告才允许无网络重算：

```powershell
$env:PATH='C:\Users\23985\Documents\ChatGPT\.agent-learning-worktrees\.level04-manager;' + $env:PATH
pnpm exec tsx scripts/measure-level04-context.ts --replay docs/work-products/level-04-build-loop/n01
```

本次复核与数字定稿已完成。n02 直接导入 `toolLoopLimits(selectedMaxModelCalls)` 和 `TOOL_LOOP_FIXED_LIMITS`，在可信 profile/PreparedRun 固定 `contextMeasurement: 'wireMessages'`；不复制上下文数字到独立配置。没有已知代码或网络阻塞，待 Manager 对固定提交验收后派发下游节点。


## R11 有界返修 · composite finish 后继

返修基线：0cb2467c07d601203ad7b0be8ccfb1425174fa08。n02 ecf9108db1555251e9d36960cc88c38b052d23ce 的实际第三轮图封装成 tool.loop 后，done→外层 finish、外层 value←loop.result 被旧 compiler 的无条件 finish terminal 检查拒绝；这是编译展开边界缺陷，没有应用层绕过。

修复只改 compiler/expand：expandFlow 通过可信注册的 composite.exitSources 生成具体续接边，并在仅编译期间的 finishContinuations 集合记录该边身份；nested 或后继 composite 改名时保留身份。compiler 仅允许这条唯一映射的 finish.done 后继。用户填写 finish、伪路径名或任何组件内部 finish 后继均不能取得许可；内部图先验证 finish 无后继，重复出口仍失败。该集合不进入 SolutionSpec/Program/API，不增加冻结 schema/capability 版本，不修改旧能力定义。

实际 Program 中继续保留 finish@1.0.0 原执行：产生 result/done。RuntimeService 原调度已沿该真实 done 控制边继续，代码投影共用同一 Program 和 runtime，无新调度器或标准拓扑替换。sourceMap 继续对应原用户组件与每个实际原语。外层可消费原 ModelResponse 或原拓扑的实际 result，接显式 state.write/其他 composite/最终 finish。n04 的 intended buildLoopRewardTemplate(done/result→outer finish) 现在可以直接编译；不以“只能单终点组件”限制代替继承组合。

本次自验：新增 compiler/nested/runtime/projection 3 files /20 tests 通过；五模块整体 21 files /241 tests 通过；typecheck、改动文件 ESLint、diff --check通过。测试重叠不相加。旧 standalone finish 终点成功、有后继失败；伪命名、内部非法边、重复出口失败；nested 和后继 composite 成功；实际 n02 三轮图直接/投影/未封装运行的结果、消息、工具原ID和预算一致（包装只增加明确外层 finish 一步）。没有公网/模型/密钥操作、付费请求增量0，无升档。

证据：[composite-continuation-verification.json](../../../work-products/level-04-build-loop/n01/composite-continuation-verification.json)、[实际输入](../../../work-products/level-04-build-loop/n01/composite-continuation-input.json)、[重放结果](../../../work-products/level-04-build-loop/n01/composite-continuation-result.json)。Manager 可在集成候选重跑原 n02 upstream-composite-repro.ts，也可在 n01 离线执行：

```powershell
pnpm exec tsx docs/work-products/level-04-build-loop/n01/composite-continuation-replay.ts
```

期望退出0，ok:true，保留 loop/finish.done→finish 与外层 finish.value←loop/finish.result。公共数值/容量证据和此前冻结接入接口不变，最终返修 SHA 由 Owner 回报。
