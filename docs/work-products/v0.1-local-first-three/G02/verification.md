# G02 架构组合验收

状态：节点表中要求的架构样例均有通过证据；Owner 完成，待 Manager 接受。这里只验收基础架构，不宣称第三关或最终本地发布已完成。

- node_base_commit：`5fc8727460da4113f979ac3a94964a6b2df15d5e`
- result / 实际被测候选：`e694dda7657e8f5f09018897b131ce290179714e`
- 工作树：`C:/Users/23985/Documents/ChatGPT/.agent-learning-worktrees/v0.1-G02`
- 分支：`codex/v0.1-local-first-three-G02`
- 环境：Windows、Node 24.19.0、pnpm 11.19.0、TypeScript 5.9.3。2026-09-09 13:18–13:19 UTC 最终检查。

候选包含 N07 正式课程目录。所有新增测试包先通过 `createCourseRegistration({packages,capabilities,views,tools})` 的真实内容校验，再由目录提供固定 profile/rules/baseline，调用 `prepareEvaluation`、同一个 N03 RuntimeService 与 N05 环境/评测。没有 G01 临时 provider、浏览器提交 Program、自造生产真实来源或产品模块修改。新增 `g02.text`、`g02.loop` 与 `g02.decorate` 只在本节点测试文件中注册。

## 最终检查

| 命令 | 结果 |
| --- | --- |
| `pnpm exec vitest run tests/architecture tests/integration/architecture` | 两文件 **10/10**，14.60 秒；[tests.log](./tests.log) |
| `pnpm typecheck` | 通过；[typecheck.log](./typecheck.log) |
| `pnpm lint` | ESLint 与共享契约依赖边界通过；[lint.log](./lint.log) |
| `pnpm build` | Vite/esbuild 通过；[build.log](./build.log) |
| `node tests/architecture/verify-boundaries.mjs` | 上游证据输入一致、正式前后端 bundle 无测试标记；[boundaries.json](./boundaries.json)、[boundaries.log](./boundaries.log) |

捕获证据时在同一个 PowerShell 调用设置 `$env:G02_CAPTURE_EVIDENCE='1'` 再运行上述定向 Vitest 命令。该标记只使测试把实际观察写入本节点目录。未重新跑未受影响的全部上游单测。三个证据 JSON 均固定同一 candidate SHA；本文件及日志在 result 后独立提交。

## 节点覆盖表

| 节点卡样例 | 本候选新增事实 | 有效复用及范围 |
| --- | --- | --- |
| 显式工具循环 | `explicit-loop`：实际 N02 原语 → N03 → N04 明确 test wire，顺序为 model1/tool1/model2/tool2/model3。消息长度 1/3/5；两个网页正文分别含 result1/result2，原 assistant 请求 ID 与 tool_call_id 相同。删除 append/write 后后续模型只有最初 user；删除回边只剩一次模型和一次工具。 | 不用第三关默认单次行为代替循环。 |
| 分支与激活 | `compile-and-budget-boundaries`：未走分支输出在执行编译被拒，零请求；失控循环分别达到模型 2 次或步骤 10 次即失败。每次模型/节点 activation 唯一，循环迭代为 0/1/2。`equivalence-and-agent-isolation`：同一 runtime 两次实际运行状态/Agent ID 独立，产物分别 case-1 / isolated second。 | N03 [verification.md](../N03/verification.md) 的旧分支输出失效、伪可用性证明拒绝、嵌套区域清除与同时运行隔离；整个 runtime 目录相对其已接受 SHA 无差异。 |
| 手工/复合/投影 | 手工消息调用与 `conversation.call` 的原生/投影四种行为相同；完整两轮工具循环还封装为单个 `g02.loop` 组件，展开与生成 TypeScript 的真实 `start` 都运行同一 runtime。断言投影导出的 Program 与实际 PreparedRun.program 全等；模型输入、工具顺序、状态、产物相同，展开事件映射到 user-loop/componentPath/代码行。 | N02 生成 TS 的语义类型检查仍有效。不同真实测试调用的 webpage.callId / fetchedAt 在比对前各自验证类型/时间后归一；其余消息、tool_call_id、参数、正文、digest、顺序与状态原样比较。原始循环观察保留，未隐藏差异。 |
| 五槽评测 | `five-slot-formal-registration`：五个独立 case，前四成功第五断连 → incomplete / null；显式补第五得到 failure 后才 completed / passed。重复 start/resume 只执行 6 次。有效第五失败不可再补。6 个不同 environmentId，补测案例与原第五完全相同，消息逐例独立，6 次 dispose/release。 | N05 两次额外补测限额、失败槽不可洗、原始 runner receipt/快照发行身份与清理异常矩阵；环境/评测两个目录与已接受版本完全相同。 |
| 冻结与试运行 | `freeze-stop-nonscoring`：等待期间改模型创建新 snapshot，原 snapshot 字节内容不变；停止旧轮后新轮通过，迟到 wrong 不改两轮结论；非评分直接调用同一个 runner，真实 prepare/start/collect/dispose，返回对象没有 conclusion/evaluationId。 | N05 部分 prepare 失败、收集失败、排队停止、同第四次 receipt 评分且零新增调用矩阵保持有效。 |
| 换任务扩展 | 本地 `g02-architecture-only` 通过正式目录发布，使用新 `g02-independent-environment` 和 `g02-text-judge`，编译、执行、五槽与单槽判定成功；独立公开目录包含该局部包，而生产默认目录查不到它。 | 生产候选不改课程包/调度器/评测代码。 |
| 新能力/新工具 | `extension-seams`：`g02.text@1.0.0` 有 config/input/output schema、版本、投影及 next/error 出口；正常字符串转成 prefix:CASE-1，空串走 error 且零工具。`g02.decorate@1.0.0` 经工具声明/绑定、tools.execute 与独立 ToolAdapter 实际产生 `[payload]`，N05 收到关联证据并判通过。投影同样调用工具一次。错误 schema/版本拒绝；错误工具参数产生带原请求 ID 的 error result，零工具调用。 | ToolAdapter/source 永远 origin=test；工具源码仅测试入口，不叫 MCP/Skill。注册版本和固定 schema 仍由既有层级检查。 |
| 内容与安全边界 | `formal-registration-authority-rejections`：生产服务拒绝 test profile、伪 real adapter/source；unknown Program 版本启动前拒绝且零请求。`registered-loop-security`：模型 generation 撤销后回边无法发第二个模型；公开网页重定向到 loopback 被拦，未发送私网 GET，原错误结果可显式回传。实际 HTTP 路由跨 session 读 run 返回 404。正式 bundle 无局部包/私有 Judge/测试工厂标记，公开目录/快照没有私有判定哨兵，报告/事件/存档没有伪 key。 | N04 完整 DNS/socket/重绑定/逐跳/2 MiB 双限额/分片秘密脱敏矩阵，G01 HTTP/SSE/content 归属及会话处置；只新增跨层绕过检查，不重复全部 URL 单测。 |
| 故障与恢复 | [recovery.json](./recovery.json)：正式首关包经真实 Fastify 路由注入和 HTTP SSE 帧得到评测；实际报告交给 IndexedWorkspace。重复事件只存一次，显式缺口与未知 event99 原文保留；关闭应用再构造后端，旧 cookie 失效，恢复只读一次、零新模型，UI observer 明确“未完成/重新绑定”。旧快照/已存草稿/成绩全等。 | 新组合使用 fake-indexeddb，未冒充浏览器原生 IDB；N06 真实 headless 浏览器已覆盖冲突、QuotaExceededError+真实事务 abort、未知/缺口、旧草稿副本迁移、快照不变；其 store/API/credentials 源码完全相同。N07 最新正式生产浏览器确认当前 shell 的保存/通关/停止/隐私。 |

[observations.json](./observations.json) 保存上述九项命名观察（188,920 bytes），含实际请求、循环状态、部分报告、环境与 SourceMap。[recovery.json](./recovery.json) 单独保存跨层恢复结果。

## 证据复用与失效条件

`boundaries.json` 实际执行 git diff，而非仅靠版本标签认定有效：

| 已有证据 | 固定来源 SHA / 现状 | 后续失效条件 |
| --- | --- | --- |
| N07 [browser-observations.json](../N07/browser-observations.json)、[production.json](../N07/production.json)、255/255标准检查 | `75ba660f80a6794f6ec03eb79bf796012e94879f`；本候选 apps/web/src、server/src、credentials、全部 packages、scripts、锁与配置无差异。重新构建浏览器文件仍为 index-BJfs01Eo.js。 | N08/N09 修改课程/页面后，复验受影响教学/启动/保存/目录/私有代码边界；不能把此处“生产只有第一关”的断言带到最终三关。 |
| N03 激活/预算/终态/事件 | `2a2b6175fd575a58cedd814686fb21916b28a64d`；packages/runtime 无差异。 | runtime、编译循环元数据或新能力状态/出口语义变化，重验对应分支/嵌套/预算/停止。 |
| N04 安全矩阵与处置返修 | `fcd02dd89184210c726dfa196c6e164bff05407c`；integrations、credentials 无差异；含 [repair-disposal-verification.md](../N04/repair-disposal-verification.md)。 | 网络策略、传输、证据库、redactor、身份认证或授权装配改变，重验对应安全路径。 |
| N05 生命周期/评测 | `9f69c08736d64527b7a02244bcc718f308eda870`；environments/evaluation 无差异。 | case准备、评分器/环境接缝、snapshot/receipt、接受/补测/取消变更。私有判定隐藏答案不得写入可持久 profile。 |
| N06 存储/恢复与原生补查 | `6d47179aa7c7aad84541bc05f6d03cd3ab3bbb17`；workspace/API/credentials算法无差异。参见 [verification.md](../N06/verification.md) 与 [native-followup.md](../N06/native-followup.md)。N07 UI shell 已变化，不能宣称 N06 整个页面未变；已审阅其启动扩展/文案/教学布局，存储失败和冲突处理代码沿用，当前 shell 事实由 N07浏览器证据补足。 | 存储版本/事务/observer、初始化扩展、消息回滚、新UI接线改变，定向重验。额度故障证据是故障注入，并非耗尽真实磁盘；合成0.0.0只证明副本迁移，不代表历史发布兼容承诺。 |
| G01 [real-smoke.json](../G01/real-smoke.json) | `fbdbbe11a7235062ad58407c3f6499f20467180f`；只读复用真实文本接入事实：1次 Flash、22 tokens、10 deltas、同次 completed/passed。没有用这份记录伪造本节点来源。 | 模型协议/正式factory/授权/装配改变则检查影响；该证据不能替代 R01六次模型+网页的正常教学路径。 |

R01 原生人类文件选择、写入/取消、授权持久/撤销/重新授权、获授权后移动/删除/重选、产品重新bind与兼容路径仍是必验项。N06后台补查已证明真实外部 FileSystemFileHandle 在 IDB 可序列化并可刷新/重启恢复，但恢复后权限是 prompt、读文件实际 NotAllowedError；未得到人类授权。G02不增加权限承诺，不把这些未验项改成普通已知限制。

## 测试修正与范围说明

开发期曾纠正测试本身的假设：循环区域 ID 使用 `/`；两次独立网页调用的时间/内部 callId 自然不同；PreparedRun 没有 purpose 字段；ApplicationCore 不公开 runtime/evaluations，恢复样例改用正式 HTTP 路由；被阻断的网页重定向返回工具错误，明确循环仍可回传该错误并结束，不能据此假定整个运行必然失败。上述修正没有修改产品或跳过预期行为。最终 10/10、类型、lint、build 和边界全部通过。

测试传输全部是确定性的 test 工厂/ToolAdapter；没有公网请求、没有读专用或个人 key、没有收费模型请求，G02费用为0。未使用 Computer Use、前台窗口/桌面输入、个人profile或系统设置。恢复测试 finally 关闭应用和本地DB；运行进程均已结束，未留下测试服务。只提交本节点 tests 与 evidence/handoff。
