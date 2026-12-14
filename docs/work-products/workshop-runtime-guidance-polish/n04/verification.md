# n04 状态与证据索引

所有路径以下述外置根为起点：`D:/CodexTaskData/workshop-runtime-guidance-polish/n04`。这是 headless 完整应用证据；原生验收留 g01。

| 状态/边界 | 权威事实与界面行为 | 证据 |
| --- | --- | --- |
| 检查/未启动/启动未知 | 原 AttemptSelection；无确认不选旧 Run，评测禁用 | `feedback-final-02/start-unknown.png`、result JSON；原 attempt-state tests |
| 运行 | 同 Run RuntimeProjection 与原读取器；Canvas 观察使用已验证 canvas workspace | `feedback-final-02/feedback-result.json` events 200 / header |
| 终态先于持久化 | SSE terminal 覆盖 stale running，显示完整证据尚未保存；编辑与评测仍锁定 | `feedback-final-02/terminal-before-durable.png`；新增整页假运行标签反例 |
| 读取失败/恢复 | reader phase/evidence error，明确未回退旧运行；原入口显式 refresh/re-observe | `feedback-final-02/read-failure.png`、`recovered-terminal.png` |
| 可评测/评测通过与失败 | 原 evaluationBarrier / 原 Run judgment；修改后旧成绩标“旧记录” | `feedback-final-02/feedback-result.json`、`course-02/canvas-result.json` |
| 零额外评测调用 | 两次 evaluate 各有相等 before/after；一次新 Run 的整段计数另列 | `feedback-final-02/feedback-result.json` evaluations / segmentWithOneNewRun |
| 失败/停止/中断 | 原 projection terminal 与 report diagnostics；不保留启动 notice | current-task 4 终态测试；`minimum-04`、course、Session recovery |
| L5 保存失败 | 原 controller.hasUnsavedResults / phase，保留失败与只重试保存 | `session-recovery-02` save-failure 三尺寸图及 recovery.json |
| L5 同 controller 跨 tab | 常驻父层，选择 B 不改变 A 的 Run/queue/预算 | `session-recovery-02/active-a-viewing-b-{1440,1366,1008}.png`、recovery.json |
| L5 清空编辑稿/真实账本 | 同 session + consumedByRunId + kind；编辑/接受/消费/未知分明 | session-task-card 7 tests、完整五轮及 recovery |
| B 两个 Run 无序历史 | 依据真实 createdAt；同时间不猜；不借 A 账本 | current-task 与 SessionTaskCard 的乱序两 B Run 反例 |
| L2 真实追加 | 本轮通过且 durable、addedRunIds guard；新轮清空 | `course-02/task-source-audits.json`、canvas-result；compose-history tests |
| L4 真实历史 | 第二轮 sourceRunId；换轮图保持 | `course-02/task-source-audits.json`、loop-result transitions |
| 错误域拒绝/脱敏隔离 | 错 workspace 仍 403；局部 observer identity 不改 legacy global | feedback result wrongWorkspace；client.test scoped identity / SecretGuard |

`course-02/task-source-audits.json` 共 24 次 Run 审计，公开任务覆盖 connect-explain/connect-steps、compose-carry/compose-override/compose-transfer、tool-introduction/tool-floatingpoint、loop-two-pages/loop-three-pages；教学覆盖 L1 第1轮、L2 第1–4轮、L3 第1轮、L4 第1–3轮。

## 几何与实际可用性

- `initial-layout-02/workbench-geometry.json`：三客户区基础边界；该空画布证据不能单独证明编辑可用。
- `course-02/checkpoints.json`：各关完成与 L5 继承截图/右卡来源/三尺寸几何。
- `minimum-04/minimum-result.json`：1008×661 真正三节点添加、拖动、键盘接线、配置/设置跳转、运行/停止和评测；对应 running/completed 图。
- `session-initial-layout-02/session-geometry.json`：四 tab×三客户区、无会话和 B 独立编辑稿。内核图早于紧凑修正，最终内核以后一项为准。
- `session-minimum-02/session-minimum-result.json` 与两张 kernel 图：最终 1008×661 内核实际端口操作、实例配置/undo、右卡常驻。高节点用内部滚动，不声称 488px 整卡全见。
- `session-course-01`：delivery-confirmation、session-long-history、actual-kernel-detail、fullscreen-return 三尺寸图；详情图不代替编辑器操作图。
- `session-recovery-02`：active-a-viewing-b、save-failure、manual-continue、队列/停止三尺寸图。

## 失败保留与范围限制

早期 proxy Host/Same-Origin、L5 host 高度、旧表单选择器、最小窗不可见 input 节点拖动、反馈拦截器缺 Origin、SSE 错 workspace、TypeScript union narrowing 等失败均保留原日志与 trace。修正后对应范围通过；没有删除失败证据。

course-01 的 last-passed 409 是 n01 恢复链缺陷，源隔离数据库与 `last-passed-edge-id-repro.json` 保留；原 Owner 修复经 Manager 合入后 course-02 通过。未在 n04 降低服务身份校验或评分要求。

完整 L5 命令中第一项主体通过、第二项恢复失败，因此 session-course-01 总 exit 为 1；之后只跑恢复项通过，不把第一次整体记为成功。外部模型/网页请求预算 0，所有 wire 行为均为 fixture；图片中文字提到真实运行，是应用实际 Run/报告流程，不表示真实外网模型调用。
