# 失败与定位记录

外置根：`D:/CodexTaskData/workshop-runtime-guidance-polish/g01`。所有原日志、截图、profile 和提取副本保留；成功结果不覆盖此前失败。

| 执行 | 真实结果 | 原因和后续范围 |
| --- | --- | --- |
| check-01 | exit 1 | 冻结参考附件 CJS 被 ESLint 收入，24 项错误。按既有工程模式精确忽略这一批准附件；计划原字节不改。 |
| check-02 | exit 1；12 files fail / 106 pass，9 assertions fail / 1119 pass | 6 个 Playwright spec 被 Vitest 误收；6 个旧 unit 文件含旧表单/标题和默认 cap 断言。精确 runner 分工和真实入口更新；保留 current 8192/8193、legacy 512/513、旧 L4 cap、零 adapter dispatch、wire/undo 等原行为。 |
| affected-01 / check-03 | exit 0 | 6 files / 67 tests，然后完整 lint/boundaries/typecheck/112 files、1128 tests/build。四项原基线签名回归实际运行，不跳过。 |
| harness-lint-01 | exit 1 | 新 native feedback 缺 browser fetch 全局声明；02 修正通过。 |
| native-tutorials-01 | exit 1；76.25s | host 30300、子 Node 60140 已生成，但 48.415s / 66.484s 时 3210 无 health、无 CDP；host 原 60 秒 ready 超时。profile 无业务 DB/后端 diagnostic。没有记录私有 bootstrap pipe 内容。 |
| native-tutorials-02 | exit 0；571.218s | 新提取副本/新 profile 通过全部原生教程组合。成功不解释前一次失败。 |
| native-feedback-01 | exit 1；65.406s | 第二次同形态启动超时：host 22992、Node 49168，49.597s / 64.842s health 缺失，无 CDP。保留与教程超时累计；不能仅因无 DB 就断言 bootstrap 堵塞。 |
| native-startup-diagnostic-01 | exit 0；54.609s，诊断专用 | 全新副本 wrapper 先记录再 dynamic import：静态依赖求值 38.795s；bootstrap reader→消息验证 22ms；createApplication 4.476s；listen 10ms。CPU/IO 读计数持续增加。证明本次主要延迟在依赖加载；没有证据将前两次失败归因于 AV、特定模块或 bootstrap。未改 60 秒产品阈值。 |
| native-feedback-02 | exit 1；8.625s | 宿主启动正常。移植的 Playwright page.request 使用相对 URL、CDP context 没有 baseURL。改为 renderer 同源 fetch。 |
| native-feedback-03 | exit 1；6.390s | 整页端口坐标相等的 harness 假设不适用于新增运行观察说明。全部端口宽高相同、统一下移；未改变产品。 |
| native-feedback-04 | exit 0；11.859s | 完整状态/恢复/评测/错误域旅程通过；端口相对节点与卡片尺寸严格相等。 |
| native-feedback-geometry-01 / 02 | exit 0；7.297s / 7.719s | 独立几何补验。02 明确 status rect 完全不变；新增“正在恢复运行观察…”为 19.1875px，加 6px gap，使 canvas 与所有 socket 统一下移 25.1875px。节点 transform、连线 path、保存的 editorState/viewport 全相同。归因是父布局新增说明，不是动画位移，也不是顶栏换行。 |
| harness-lint-06 | exit 1 | 诊断脚本缺 fetch/AbortSignal 声明；07 原范围通过，08 Session 增补通过。 |
| harness-lint-04 / 05、harness-typecheck-01 | shell exit 0，预期子检查证据不足 | 原日志只有 pnpm “Already up to date”。不将其当 eslint/tsc 通过；最终直接固定 Node 调用 eslint 和 tsc，真实退出码另记。02/03 为工具结果，无独立日志。 |
| native-pointer-01 | exit 1；391.437s；18 项首帧/drop 通过 | 取消阶段继承最后 1008 窗口，未滚动到 LLM 就按其 bounding box 中心；实图仅有组件箱前三项可见，preview 未产生。补真实 scrollIntoView/elementFromPoint 守卫，并以 --after-preview 续全部尚未执行的取消/几何/重接/近景/预检；不跳过取消门禁。 |
| native-pointer-02 | exit 0；522.453s | 后半全部 16 组通过；配置诊断按最终契约为 data-diagnostic=true、idle、“配置需检查”，零 dispatch。不是 actual Run failed。 |
| native-runtime-failed-01 | exit 0；14.843s | 真实 L4 执行 2 次模型 / 3 次网页 fixture 后，第三次模型被原 2 次预算阻止，Run failed / MODEL_CALL_LIMIT；无 active 节点，评测禁用。没有修改限制。 |
| native-session-01 | exit 1；35.625s | 将 n04 第二轮最小窗用例中的 session.save.response 移植到第五轮故障图，该旧轮输入被真实 scope 正确禁用。改用第五轮实际开放的 session.nextTask.response，继续真正断线/重接；没有改变产品端口权限。失败发生在任何 Session Run 之前。 |

启动对比详见 `startup-comparison.json`、每次 `startup-*.json`、`native-startup-diagnostic-01.config.result.json` 和 `native/startup-diag/attempt-1793712790691/{stages,process-samples}.json`。两个未经 marker 的早期失败根因未完全确定。已成功的原包启动/重启和后续正式 fixture 宿主运行是各自独立证据。

只读诊断中出现过不存在旧路径/PowerShell rg glob 和错误 Node 路径等查询错误；它们没有执行测试或改动产品，不将这些 shell 命令当作通过结果。

| 后续执行 | 真实结果 | 原因和补验 |
| --- | --- | --- |
| native-session-02 | exit 1；118.937s | 最小窗真实端口重接、配置/undo、四 tab 三尺寸和 20 节点近景已通过；后续 helper 只接受旧 idle/paused 标签，实际 Run 已完成并持久化。按现有状态优先级接受已保存终态，保留真实 sessionRuns report 和 lease 屏障。 |
| native-session-03 --after-minimum | exit 0；306.125s | 续全部未通过的 A/B、活动教程、停止503、正常重启、崩溃和 HTTP 读取失败恢复；不重复 02 的最低窗口矩阵。服务代际计数单列，读取/重启不重发队列或重置预算。 |
| native-budget-01 | exit 1；2.718s | 先向全新 data-v2 拷入历史 fixture 导致正式宿主“本地证据验证密钥缺失”保护正确拒绝。未到业务界面；不是 ready 超时。保留该 profile，02 另建空 profile 正常启动/关闭初始化，再复制原 ca08 store 后重开。没有向已有证据目录补造或替换验签 key。 |

| 后续执行 | 真实结果 | 原因和补验 |
| --- | --- | --- |
| native-budget-02 | exit 0；111.140s | 全新空profile正常宿主初始化后复制旧store，22个真实UI动作通过，fixture model/tool/aborted与外部model/web/dns全0。 |
| native-legacy-ab-01 | exit 1；82.047s | 专用测试服务漏注册原 createSessionSubmissionService，交付503 SESSION_NOT_SAVED（未注册服务）。旧fingerprint预检/材料显示已到达，未修改产品。 |
| native-legacy-ab-02 | exit 1；69.562s | 新fixture服务注册正确，CDP获取大签名响应体时 inspector cache逐出。不能以HTTP头到达声称完整成功。 |
| native-legacy-ab-03 | exit 0；43.844s | 读取实际UI成功后已持久化sessionSubmissions的report/原scope/fingerprint/Run引用投影，避免依赖CDP整响应缓存。旧四Run材料交付passed、三尺寸、只读奖励展开、零模型/工具调用。 |
