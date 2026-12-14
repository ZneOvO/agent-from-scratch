# n04 交接：常驻任务卡与一致运行反馈

五关已使用常驻右侧任务卡，前四关旧 `workbench-controls` 整排折叠布局已删除。输入、真实追加、共享工具声明、预算与连接重试迁到实际入口；组件详情跳转打开同一设置并聚焦字段。L5 四 tab 继续使用原共同父层和同一 controller，明确区分查看会话、活动归属、编辑稿与账本输入。

## 基线与范围

- 原派发基线：`2173a7c3818fb8fbbcc3806d4309d5476d1af32d`。Manager 为修复完整课程发现的 n01 恢复链缺陷机械合入 `b3a0750568d5c8888434cab1eba66797703585ad`；本树合入点 `b8acd125f3abee2276805098ac3c887435ad20c8`，未丢弃 WIP。n01 返修见其独立 handoff。
- 主要实现：`CurrentTaskCard`、`current-task`、`SessionTaskCard`、CanvasWorkbench / SessionWorkspace / CSS；WorkspaceApp 只增加保留原 lifetime 的 host class。
- 经 Manager 明确允许的两处接缝：HttpApiClient 新增仅暴露 `observeRun` 的 `observeWorkspace(workspaceId)`，保留原 SecretGuard、transport、sessionHistory，局部身份不覆盖 legacy business identity；TeachingCanvas 只把锁提示改成“接线与配置已锁定 · 可调整布局”，未改变锁或几何。
- 未修改课程正文、catalog、评分、协议、observer 算法、Session controller、预算服务、图编译或源录像。旧成绩与 legacy L5 依赖保留。
- 25 份批准计划保持原字节；批准 digest `8d55b7de7234c23ecd436bb3b01f4ee6e804d2e21bb08eb83c08d26523565d5e`。计划的 Git stat 刷新不形成内容提交。

## 行为与接口

输入来源、九题 ID 和录制入口见 `docs/work-products/workshop-runtime-guidance-polish/n04/source-and-entry-map.md`。状态表见同目录 `verification.md`。

公开题直接取 catalog 的 input/requirements/expected；教学取真实草稿。L2 只有通过、durable、当前教学轮、未追加的 Run 可以追加其原问题和回复，下一轮仍清空输入。L4 第二轮仍由服务端 sourceRunId 读取历史，换轮不重建图。L3/L4 工具共享声明的确认和绑定更新沿用原回调。

L5 卡片按 selectedSession、agentSessionId、consumedByRunId 和 kind 读取账本，清空编辑框不丢原 Run 输入。观察 A 时查看 B，B 的历史依据真实 createdAt 选择并标注，不依赖无序 reports 数组尾；同时间无唯一依据时不猜选。原 Session 普通编辑使配置 undo 失效的 guard 未改。

运行反馈复用 n03 RuntimeProjection。已确认的同 Run SSE 终态优先于尚未追上的 HTTP running；完成未保存仍保持原编辑/评测屏障。只有过期启动确认被隐藏，保存失败和修改需重跑提示保留。原始读取错误可通过“重新读取运行状态”恢复，未增轮询真相。

完整宿主发现 Canvas SSE 携带 legacy business workspace header，导致 403 WORKSPACE_SCOPE。现在只给 Canvas 观察入口使用已读 canvas workspace 的局部身份；effect 随原 run/key/method/workspace 生命周期 detach。共享 client 的扩展只提供只读观察能力，原业务身份、脱敏与传输继续共用。最终反例记录正常 events 200/正确 header 和故意错域 403；局部 client 测试确认 legacy identity 不变且 scoped 错误仍脱敏。

L5 精确路径证据仍采用批准 fallback：节点读取真实事件，连线保持中性，保留“当前会话记录未提供精确路径证据，连线保持中性”。没有根据 completed.exit 猜边，也没有新增证据端点。

## 验证结果

- `course-02`：完整 Canvas Workbench 与 Loop journey 通过，24 次 Run 来源审计覆盖全部九道公开题和 L1/L2 四轮/L3/L4 三轮；输入、真实追加、共享声明、换轮、任务选择、运行/停止/评测与通过版恢复贯通。外部模型/网页/DNS 调用均 0。
- `session-course-01`：完整 L5 五轮主体通过（9.9 分钟），A/B 历史、补充/后续、正式交付、坏 A 反例与修复、旧配置成绩、实际请求详情、全屏往返均通过。同命令第二项恢复测试因旧隐藏输入选择器失败，整体 exit 1；保留原日志，未冒称整体通过。
- `session-recovery-02`：迁到真实模型组件入口后，仅补恢复段，exit 0。覆盖全局锁、A 活动看 B 跨四 tab、提交账本、连接代次续接、保存失败仅重试保存、队列/停止和服务重启。
- `minimum-04`：1008×661 真正三节点画布添加、可见 LLM 拖动、键盘接线、组件配置到共享输入、预算设置、运行/停止/评测；中央 ReactFlow 约 232px 高，右卡和操作可达，评测计数不增加。
- `session-minimum-02`：最终紧凑 L5 的 1008×661 实际断线重连、实例参数修改和 graph+policy 原子 undo。右卡常驻，固定内部滚动区约 213px；488px 高、8 端口模型节点通过内部滚动依次操作，不声称整卡同时可见。两幅 header/data-ports 图已复核。
- `feedback-final-02`：真实 SSE + 暂存较早真实 HTTP 字节制造终态先于 durable；503 读取失败/显式恢复、启动 POST 未确认不选旧 Run、重新启动与修改后重跑、终态不再有假“运行中”标签、原锁仍生效，均通过。两次评测分别前后计数相等；包含一次新 Run 的整段增量单独记录。
- 受影响最终单元检查 7 文件 63 tests、类型检查、受影响 ESLint、依赖边界均 exit 0。早期 44 tests 与 20 tests 检查亦通过；所有失败和修正说明收录 commands.json。

三客户区为 1440×900、1366×768、1008×661。全课程、L5 A/B 活动、交付/长历史/详情与全屏返回均有三尺寸图；初始图仅作布局对照，最小编辑结论由上述实际操作测试支持。

## 工件与继续方式

外置根：`D:/CodexTaskData/workshop-runtime-guidance-polish/n04`。仓内 `external-artifacts.json` 列出每个工件的相对路径、长度与 SHA256；包含失败 traces、截图、隔离 SQLite/存档和测试日志。`commands.json` 列出真实退出码与环境。所有数据来自本节点隔离 fixture/profile，不读取个人凭据或业务库。

5294/5305 自有服务已核对进程命令行后停止；最终 server exec 被主动停止返回 1，这不是测试失败。旧树、包、失败证据与旧数据库均保留。最终提交后此树冻结，不 merge master/push/发布。

本节点仅为 headless Chromium 完整应用证据，不称原生通过。g01 负责最终全量 check、打包、正式原生跨模块门禁与最小窗口操作；n05 按真实新入口重录八片。n02 V07/V08 自验与媒体规范仍见 n02 handoff，本节点未重复媒体遍历或修改教学导航。
