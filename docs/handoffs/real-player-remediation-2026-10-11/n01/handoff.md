# n01 · 生命周期修复与旧存档恢复

状态：完成施工与自验，待 Manager 核验合入。84 项受影响测试、两份基线故障原样升级、完整删除链、既有浏览器 recovery 回归均通过；没有未通过验收项。原报告 LOGIC-05 是否与受控故障同因仍未知，详见下文。最终复用验证结果见同提交 `docs/work-products/real-player-remediation-2026-10-11/n01/acceptance.md`。Owner 分支 `codex/real-player-remediation-n01`；基线产品 `74d94bfb650c5fed8e2bb2d1db8919d80d8a6657`；节点起点 `3abe9b1ffcbad4cc9f0c4e4feab54a144f37709d`（同产品，仅带批准计划）。最终提交 SHA 由 Owner 交接消息给出，候选源摘要见 evidence-manifest.json。

## 变更与因果链

- LOGIC-03：`workspaceStatus` 的活动快照可能在 `reconnect` 前结束，服务端会返回 `SESSION_RUN_ENDED`。旧 controller 没有把这一竞争收敛到新的工作区活动权，刷新后的 controller 还没有 run 可供观察轮询。现在重新查询活动权；同一已结束但适配器尚在 drain 的 run 采用 status，保留锁并继续轮询；真正空闲后先保存档案再释放 lease。后继 Run 仍按身份接回，旧代次仍由 lease CAS 拒绝。
- LOGIC-05：结束/删除后清除属于被删对象的内存 run、observedRun、流游标和配置；释放 lease 时只保留 workspace/fence，移除旧 startRequest；启动恢复增量清理旧版已释放 lease 的历史字段，选中 ID 必须属于现有会话。其他活动会话的 lease 不受影响。
- 已完成的 HTTP archive restore 响应丢失会令旧版无限 reconnecting，恢复按钮也不可用。现在非 SSE 请求包含读取 body 的等待上限为 15 秒；超时进入明确 unknown，保持锁并显示可见重试入口。archive commandId/uploadId 使用完整内容摘要，重复请求不会重新执行模型或工具；断网等待的结束不等于撤销远端操作。
- 服务端旧 `finalize` catch 会在签名失败时提前释放工作区。现在先完成签名再共同发布 report/envelope；失败保留活动权、暂停队列，显式 recover/stop 只重试终态签名，不重跑已结束运行。消费、checkpoint、清理与终态签名屏障均保留。
- 空闲后再次 stop 不会把 controller 永久设为 stopping；recover 串行化，已有未保存结果只进入 retrySave 路径。

## 状态和接口（供 n02 / n03）

权限唯一入口仍为 `SessionController.getSnapshot()` 的 canEdit/canStart/canDeliver，页面不得自行清锁。没有存储版本迁移，也没有 HTTP DTO 的破坏性修改。

| 权威状态 | controller / 权限 | 可行动命令 |
| --- | --- | --- |
| active starting/running；后继准备；其他标签拥有 | starting/running；三权限 false | 明确 recover 可接管代次；stop 依精确 connection |
| runtime report 终态，但适配器清理仍进行 | stopping；三权限 false | 观察 status，或再次 recover / stop；不得凭旧 report 解锁 |
| 终态签名/档案保存尚未确认 | confirming；三权限 false | recover / stop 只重试终态保存；不会 dispatch |
| workspace active=null，完整档案已落盘，当前 lease 已确认释放 | paused；三权限 true | 编辑、绑定、提交；新任务须显式 start/continue |
| 查询/重连/档案 HTTP 超时或权威未知 | unknown；三权限 false | “重新查询会话状态” / recover；失败原因保留 |
| 本地保存失败、有未保存结果 | saveFailed；三权限 false | retrySave；recover 也仅调用 retrySave |
| 旧 Run 服务重启后不存在，或已删除对象的旧引用 | 仅确认 workspace idle 后释放精确旧 lease；paused | 正常建立平台会话后恢复已签名档案；输入不重放 |

新增可选 `recoveryStage: 'query' | 'reconnect' | 'archive' | 'settle' | undefined` 用于区分工作区查询、重连、档案核验、终态对账。`SESSION_REQUEST_TIMEOUT` 是客户端 Error 消息前缀（不是新的后端 SessionErrorCode）；消息说明远端可能完成、应查询原操作。既有 SessionApiFailure.detail.code 及 canEdit/canStart/canDeliver 含义保持。WorkspaceApp 仅接入上述阶段和 unknown 重试按钮。

## 原始问题归因边界

原报告 profile 未提供，本次没有声称恢复报告当时的原始存档。所有故障副本都是固定基线新建的隔离 **test origin** 数据。

LOGIC-03 已通过实际 120 秒 CALL_TIMEOUT（第二次模型调用，含第一次模型和一次工具）触发旧版恢复失败，并保存故障 IndexedDB。LOGIC-05 未加故障注入的完整删除重开链在基线通过，不能声称删除本身已证明是原报告根因。另在同一完整删除链的真实 archive HTTP 边界模拟“服务端已提交、首响应丢失”，稳定复现旧版持续 reconnecting 且不能重试；候选读取其原样副本、在同样故障条件下可恢复。**此受控路径已修复；原报告是否同因仍未证实。**

## 复用与保留

按 work-product `acceptance.md` 的候选复用命令即可读取两份既有故障副本，不必再生成基线任务。origin 固定 `http://127.0.0.1:30905`，服务器端口 30906。仅使用隔离浏览器 context；测试 signer 目录只用于 mode=test。服务重启后通过正常“建立新会话”界面取得新平台会话，原 workspace/IndexedDB/签名材料保留；原基线输入不重播。

归档保存浏览器 storageState（含 IndexedDB）、截图、状态、HTTP 请求摘要、test signer、保护表摘要以及 dispatch 账本。凭据均为测试专用字符串，真实凭据文件未读取；真实模型/网页请求为 0。测试 setup 以已有第四关完成夹具和公开第五轮参考图作为前置条件，A/B 的第五关作品、来源和交付来自 test adapter 经过真实运行与评分，不冒充真实课程验收。

初次试验曾发现截图/快照在点击确认删除后取得过早、C 事务尚未结束；最终脚本改为明确等待弹窗关闭且 agentSessions 只剩 A/B，再冻结和升级。保留该方法修正说明，不使用过早快照作为删除完成证据。

没有使用条件 xhigh 升档。没有修改 application.ts、loop controller、compose、共享 RunPanel、根依赖、主仓库或 Manager state/events。全量 pnpm check 与真实模型验收仍归 g01。

## repair-01 增量交接

首次交付及上述旧存档证据对应 `c89c0d0df568aae75035997925009f50ad557d31`，原 evidence-manifest/sourceHashes 保持冻结。随后 n02 浏览器发现后继 reconnect 尚未返回时点击 stop 会发送旧代次，得到 409。返修只调整 controller 的代次交接与消费 ACK 边界，新增真实 HTTP 反例：stop 等待 reconnect 权威 lease 接收，不等待 recover/synchronize 的 ACK；登记停止意图后不再发出新的消费 ACK。最终 stop 使用 generation 2，ACK 释放前已停止，后继 dispatch=0，清理和两份终态签名正常完成。

增量日志、RED/GREEN、相关回归和候选源摘要均在 `docs/work-products/real-player-remediation-2026-10-11/n01/repair-01/`。旧截图和副本不宣称覆盖该新增修复。未改变公开接口、n02 输入语义或 n03 初始化；Manager 集成时仅需合并 controller 相应字段、stop、reconnect、saveConsumption 区域及测试。n02 负责在其合并版本复跑原始 browser claimed/course 场景，g01 仍复用同两份冻结旧副本。

## repair-02 增量交接

n02 的直接 abort 轨迹确认大交付被 n01 统一 15 秒期限提前中止。基于 repair-01 提交 `5655cc9c34e8962519b1f400d9e9729365bd3d59`，本次仅修改 session-client：默认 submitWorks / submission 两类完整交付请求为有限 60 秒，其余请求（尤其状态及旧 archive 恢复）仍为 15 秒；构造器明确注入第 4 参数数字时统一覆盖两类。没有自动重试或 schema/签名/存储/评分/限额变化。

8 项新增期限测试与相关客户端/HTTP join 共 66 项通过，tsc/lint 通过；完整日志及新源摘要在 `n01/repair-02/`。c89 和 repair-01 的全部原证据保持冻结。60 秒仅调整传输/解析等待策略，n06 响应性目标仍必须独立达标；n02 从已保留大材料 profile 续跑原后半段，30 秒 Playwright 响应观察不变。该浏览器接受及 g01 全量 gate 尚不能由本轮结果宣称通过。
