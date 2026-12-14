# N05 验证记录

日期：2026-09-09。工作树 `C:/Users/23985/Documents/ChatGPT/.agent-learning-worktrees/v0.1-N05`，分支 `codex/v0.1-local-first-three-N05`。

- node_base_commit：`2e42b4fd027460b7e6116ff72b9f78c426419f92`
- 最终依赖刷新：`b7a1ad8fb470640c5d137ded20abd04f1a4003a9`，包含已接受 N06 与 N04 真实来源对象认证补齐；原工作树无冲突快进。
- Node 24.19.0、pnpm 11.19.0，Windows PowerShell。根依赖/配置/contracts/apps 未改。

| 验证 | 结果与证据 |
| --- | --- |
| N05 定向 | `pnpm exec vitest run packages/evaluation packages/environments`，31/31，通过；[targeted-test.log](targeted-test.log) |
| 最终检查 | `pnpm check`，lint/共享边界、typecheck、218/218 tests（18 文件）、Vite/esbuild build 全通过；[final-check.log](final-check.log) |
| 实际结构化观测 | [observations.json](observations.json) 保存测试传输的真实请求体、独立环境、固定快照、RunReport 派生 EvidenceBundle 与槽位接受记录；全部明确 origin=test |
| N04 实物正式工厂身份 | 用实际 createRealIntegrations/verifyRealSessionSources 允许同 host/session 原始对象创建轮次，同 tick 取消后 attempts=0；浅拷贝 model、跨 session source 均拒绝。未发网络 |
| 隐私 | 定向测试将已知假 credential 写入固定输入，评测及非评分路径均在启动前拒绝；结果不保留秘密值。observations 不含该假 key 或 Authorization 头 |
| 文件检查 | result 提交前 `git diff --cached --check` 通过 |

## 行为证据

全部核心协调器测试使用真实 N02 compileForExecution/能力注册、N03 MemoryRuntimeService、N04 createTestIntegrations 受控传输。仅 HTTP 外部响应确定性，没有伪造 RuntimeService 的最终报告或直接手工填写评测成绩。

- 一槽成功、错误答案失败、断连未完成：各仅一个模型传输，结论分别 passed/not_passed/null。
- 四成功第五断连：五槽完整保留，status=incomplete/conclusion=null；显式补测第五返回有效失败后才得到 success/success/success/success/failure 与 passed。总六个传输、六个独立环境，末两次固定案例/种子/输入相同。
- 前两项有效失败仍跑完五项，不提前停止；已有失败不能在另一槽未完成时一起补掉。初次加最多两次手动补测，第三次额外请求拒绝；不自动重试。
- start 与 resume 重复请求原子去重，同 requestId 更改内容冲突；修改模型/方案/消息创建新轮次，不迁移旧结果。快照保存原方案、Program、SourceMap、模型配置、能力和案例实际内容，客户端复制/另拼 snapshot 拒绝。
- 每槽/补测产生独立环境与消息，实际送出的消息只有对应 case 文本，不携带私有 reference 或旧尝试历史。
- 实际 N03 队列中的评测在外部请求前取消；runId 在运行中已可观察，取消不启动后续四槽。活动第二槽取消保留第一槽成功，迟到服务响应不改分。会话 dispose 遗忘旧句柄，活动环境仍 finally 释放。
- prepare 部分分配后抛错、取消等待中的 prepare、collectEvidence 抛错都清理资源；输入被环境替换时不启动。多项 cleanup 倒序执行，单项失败不阻碍其它项；释放失败保留已充分证明的 success。
- 非评分 executeAttempt 只返回运行、证据与清理，没有 judgement/conclusion。第四教学轮原始 runner receipt 进入 acceptExistingAttempt，沿用同 runId/attemptId，整个过程仅一个模型传输；复制 receipt 或同 run 换 request 再评分拒绝。
- 正式评测拒绝 test profile、自称 real 的假模型/源。每次评分重新读取权威 request/result 内容，对照报告、固定绑定和 receipt，环境伪造 pass 文本时保持未完成。
- 只读网页环境通过实际工具方案、内核、测试 HTTP、N04 JSDOM/Readability 提取与评测走通，模型一次加网页一次。证据包含对应模型/工具记录、网页 requestedUrl/finalUrl/fetchedAt/contentDigest，未执行第二次模型或自动回传。

observations 中 `initial-round` 在生成时复制，补测后的数组不能回写初轮证据。`environments/released` 仅跟踪默认 fixture；替换为故障环境的用例在测试断言自己的资源记录，相关真实 cleanup 结果在对应 report 中。

## 发现及修正

首轮测试因测试 fixture 把 endpoint 完整路径传给 CredentialService.authorize(origin) 而全部拒绝；修正为 URL.origin 后 20 项通过。这是 N05 fixture 接线错误，不是 N04 产品缺陷。随后扩充环境生命周期、只读网页、来源对象身份与隐私验证至最终 31 项。

施工中识别 N04 origin 字符串不能单独认证对象，由 Manager 安排原 N04 Owner 增补私有 WeakMap 身份认证。N05 只注入通用 verifier，不导入厂商产品代码；上游补齐后用实物正式工厂作无网络联验。另加强本节点 PreparedRun 复制冻结、同编译发行 snapshot 与 runner receipt 的执行内容核对；不静默更换方案或输入。

## 验收边界

本节点只证明环境/任务/评测正式模块边界及确定性外部传输的规定矩阵；实际各关 Judge 在 N07–N09，完整循环/复合/五槽正式装配在 G02。G01 应先合入固定产品候选，再提供跨端与真实 DeepSeek 证据。当前无专用模型 key 或费用授权，本节点未读取个人/环境 key，未发付费请求，也未重读真实网页。

没有 Computer Use、前台窗口激活、桌面键鼠或系统显示/输入/辅助设置修改。未重复 N06 浏览器与原生文件权限矩阵，未声称真实模型、三关课程或最终发布已通过。
