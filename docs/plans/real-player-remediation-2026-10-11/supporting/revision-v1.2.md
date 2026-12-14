# v1.2.0 修订摘要 — APPROVED，本轮用户明确确认

本包仅将 `execution_policy.real_validation.max_additional_session_repair_chains` 从 **2 调整为 3**。既有8节点、依赖、Astra/high初始配置和原条件升档目标不变；n01/n06的xhigh均未消费。没有新增产品范围、派发节点或第二次完整课程尝试。历史v1.1批准不等于v1.2批准，本轮用户原文“确认 v1.2，继续完成（推荐）”已记录到 `approval`；Manager负责集成并按限定范围续行。

## 可审阅的原因与当前停止点

原候选 c22598fec5771fdf41ee196be7d5b85adc5d4a1a 已完成n01–n07验收。g01真实L1–L4 passed、L5 A/B五轮跑完，但正式交付 `not_passed`：四份exercise/self-test全部16处options使用对象，契约要求 `[{key,text},…]` 数组。[正式失败报告](evidence/formal-delivery-not-passed-report.json)与[实际请求/回答对照](evidence/formal-delivery-message-comparison.json)冻结真实反例；这是实际模板“options恰4个对象”漏说明数组，不是评分应放宽。

n07已在原范围把现有实际模板/公开规范写明数组，不增加UI按钮或自动转换。修复commit `5aeb7c4e302f5e491a49f076cd54fda22f285aaa` 已合入候选 `2f71d687fbcd9b7f67b1db5f1e4e92af8cc11ff2`。31定向检查通过；[离线证据](evidence/n07-offline-verification.json)显示明确test-only内存副本仅将16处options按原key/text变数组，四份既有schema/确定性检查、两对exercise-final比较都无诊断。其余字段未变，转换产物不落盘、不进入真实profile/成绩。这仅缩小失败原因，不承诺真实模型修复成功。

[冻结账本](evidence/formal-delivery-frozen-ledger.json)：已用模型26、工具8，全部结算，unresolved=[]；全流程尝试已用1次；已用额外链1条（B round2本地GET429取消后显式修复），正式交付仍not_passed，删除重开尚未执行。原账本、失败/取消/unknown历史、来源和旧成绩保留，绝不清零。

## 唯一增加的权限及更窄的本次包络

计数单位为同一Agent Session的 `runChainId`。每侧initial exercise与queued self-test是同一链内两个Run；A/B分属两条链。因此已用1条加当前所需2条等于3，原上限2不足。

| 项目 | 保持或新增的边界 |
|---|---|
| 额外修复链累计上限 | 2→3；已用1，本次批准A/B各且仅1条，共2条新链 |
| 本次Run | 每侧initial exercise + queued self-test，合计4个Run；不再任意加Run重试 |
| 常态预期 | 合计约4次模型调用，仅预期，不是成功或收费保证 |
| 每Run硬上限 | 原6模型/4工具保持 |
| 本次最多新增 | 24模型/16工具；从26/8累计最多50/24 |
| 全任务硬上限 | 72模型/36工具保持；剩余额度不授权其他尝试 |
| 模型/端点 | 同CommandCode端点、deepseek/deepseek-v4.1-flash，不切供应商/模型 |
| 并发与重试 | 单Session串行、无自动provider重试、成功即停 |
| 全流程 | 上限1已用；禁止重跑L1–L4或另起完整路径 |
| 收尾 | 同profile显式重新正式交付一次；之后删除/重开核验模型/工具调用增量0 |
| 再失败 | 不追加任意修复；新累计上限3全部消耗仍失败即停止、保留账本和失败结论报告，不冒充通关 |

两侧只能基于同profile内真实既有作品，通过现有模板编辑/预览/明确应用和运行/排队入口分别显式修复。初始修复exercise，原队列消费边界再启动self-test；不提前注入队列内容、不伪造助手历史、不用离线转换产物通过评分。旧作品、正式失败快照和来源不能被新提示回写。收费金额和usage缺失如实unknown，本包只限定调用次数。

## 复用与增量检查

复用原815项通过的完整检查（原日志路径在[检查点](revision-checkpoint.json)）、前段L1–L4真实passed和L5已完成五轮机制证据、n01–n07的既有验收及PERF结论。n07此次只改实际模板文字；执行前做受影响检查、生产build、资源/课程摘要兼容核对和零调用预检，不再全量跑815、不重跑前四关。Manager/g01冻结最终候选并绑定本次检查结果；不得将旧源码的全量结果冒充新源码重新运行。

保留所有原验收门槛、评分/schema/公开题、输入上限、保存/清理屏障。n01/n06各一次原条件升档仍可按原触发条件处理，消费事实均false；修订不是重新授予一次。实际请求配置Astra/high，effective未回显，不能称已验证effective模型。

## 包与确认边界

- 机器入口：上级 `plan-manifest.json`，version=1.2.0，status=APPROVED，approval记录本轮人类原文及记录时间。
- 原完整v1.1包只读复制存 `archive/v1.1.0`；其digest仍为 `d450b99a1d683871c75feb158bdada97fad29713ff3c15f686390b1c46384499`。
- 当前包保留全部8张卡，只给g01/n07加必要检查点说明，n01–n06卡字节不变；旧1.0归档保持。
- 本规划没有产品修改、Git提交、凭据读取、真实调用、Owner派发或Manager state/events写入。
- 批准前DRAFT校验保留于 supporting/draft-validation.json；本次运行 `longtask.py validate plan-manifest.json --approved`。校验只证明结构/引用/DAG/模型继承及批准元数据存在，实际批准依据是本轮人类回复。
- 本轮用户已明确确认v1.2，新增两链的用户授权条件已满足。Planner仅定稿，不派发；Manager集成标准计划路径、g01核对既定预检与账本后才续行，不能跳过安全屏障。
