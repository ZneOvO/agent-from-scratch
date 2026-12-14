# 本轮正式原生门禁

所有入口只能通过 `tests/integration/n06/perf/isolated_desktop.py` 在 `codex-real-player-...` 独立桌面运行；不能直接从用户桌面启动。Python 配置记录命令、桌面前后名称与真实退出码。测试使用随 ZIP 的 WinForms、Node 和 WebView2，不切换输入桌面、不改全局 DPI、网络或自动播放策略。

每个脚本创建全新 UUID profile。只为该不存在的 profile 建立 `%LOCALAPPDATA%/AgentLearningDesktop/tests/<uuid>` → `D:/CodexTaskData/workshop-runtime-guidance-polish/g01/profiles/<uuid>` junction；hello 核对原生实际 root。所有失败、解压副本和 profile 保留。

## 入口

- `verify.mjs <ZIP>`：新解压、未替换生产服务/renderer 的冷启动、194 个当前引用素材 GET/hash（全部随包资产另含保留历史版本）、未完成视频页重启和阅读负例。随后仅在测试副本换成本地 fixture 服务，保持 renderer hash，覆盖五关全部 26 入场页、更多教学、八片真实自然循环、两尺寸/最小客户区、真实最小化与媒体暂停、异常回退和阅读 flush。`--fixture-only` 仅用于第一轮已证明生产阶段后的定向续跑，不代表重新测试了未替换 ZIP。
- `pointer.mjs <已解压 fixture 副本>`：生产 renderer 中真实指针首帧、跨组件箱、drop/undo、取消、越界首帧起 RAF 轨迹、四档缩放端口/箭头及错误 socket。`--error-only` 是诊断态定向补验。初期发现的视窗边缘预览裁切必须用修复后的新包补验，不能凭 DOM 存在判通过。
- `pointer --after-preview` 只跳过已验证的 18 个首帧/drop 组合，仍执行取消、越界、四缩放重接、手动曲线、11 个近景和预检诊断；取消阶段实际滚动组件箱并验证 elementFromPoint 命中。`--geometry-only` 保留箭头/重接/近景与预检范围。
- `course.mjs <Canvas fixture 副本>`：直接调用现有 canvas-workbench/journey 与 canvas-loop/journey，覆盖前四关教学、9 题、运行/独立评测、停止、真实宿主关闭重启、恢复通过版和 L4→L5。不是 lifecycle fixture 的替代名字。
- `feedback.mjs <Canvas fixture 副本>`：实际最小客户区 L1 Run、旧 HTTP 快照与 SSE 终态先后差、503 读取故障、启动 POST 未确认、恢复/两次评测零新增调用及正确 workspace SSE。`--geometry-only` 只补运行/终态父布局、端口局部几何、节点/线/保存视口相等断言。
- `runtime.mjs <onboarding fixture 副本>`：真实 L4 direct/loop，全部可见 passed 边与 run.sourceMap / 消费者 sources / controlEdges 比较。`--failed-only` 使用实际 UI 的 2 次模型预算与三 URL，补真实 Run exhausted→failed 的终态，与预检/评测失败区分。
- `legacy-session.mjs <legacy fixture 副本>`：先通过 LEGACY_BOOTSTRAP_BUNDLE 正常启动/关闭全新空 profile，再复制 ca08 原始签名 archive/profile 到独立 fixture 路径。viewer 指向档案原 workspace（A/B 必须一致），真正检查旧 fingerprint 并从 UI 提交旧 A/B；后端 dispatcher 拒绝任何外部调用。大响应从已持久化 sessionSubmissions 读取有界 report/来源投影，不卡在 CDP 响应缓存；补三尺寸只读模型卡 header/ports 近景。`legacy-session-server.ts` 只属于测试副本。
- `startup-diagnostic.mjs`：仅修改新建诊断副本的入口 wrapper，记录依赖求值/已接收 bootstrap/应用创建/listen 阶段与 CPU/IO；不记录消息内容，不改产品超时，不计产品通过。
- `session-course.config.ts`：运行现有 level05/e2e/course.spec.ts 的 2 个完整应用测试；3196 前端、3197 fixture、输出由 LEVEL05_EVIDENCE_DIR 指向本轮 D 盘目录。只能在 native 3210 已释放后启动；该 headless 五轮课程结果与原生 Session 故障/布局补验分别报告。
- `faults.mjs <fixture 副本>`：原生缺媒体/坏编码/play 拒绝、减少动态效果、真实阅读 IDB 事务失败和宿主关闭拒绝/重试。故障只注入到该隔离实例。
- `persistence.mjs <fixture 副本>`：真实九题旧通过记录、四关草稿、逐页补读、显式清图/恢复及重启的深等比较。
- `session.mjs <fixture 副本>`：真实 A/B、活动 Run、更多教学、读取升级、Stop、暂停队列和宿主重启。已有 `sessionRoundReference` 仅建立第五轮故障测试图；不写通关、Run 或阅读完成。崩溃后的未知恢复用明确 GET 503 故障保持，清故障后恢复真实 archive，不伪造 UI 状态。
- `hide-probe.mjs <fixture 副本>`：最初宿主最小化缺陷的可复跑诊断，记录实际 IsIconic 和视频时钟，不以该诊断入口自动宣称通过。

`common.mjs` 的 CapturePreview 证明 WebView 渲染。`canvas-g01/dpi.py` 记录实际 OS、窗口 DPI awareness、逻辑/物理客户区及 150% 系统缩放；PrintWindow 图仅为物理诊断，不代替字体合成质量证明。宿主最小客户区实际为 1008×661（外窗最小 1024×700），另验 1440×900 和 1366×768。未更改/实测 100% 或 125% 系统缩放。

## 请求与证据边界

renderer 的外部请求由本测试 context route 拒绝，localhost 保留；后端 fixture 通过封闭 deterministic dispatcher 提供模型/网页结果。没有声称对后台 Node 或整个 OS 做全网络拦截。真实外部模型与网页工具调用为 0；fixture 调用数与重启前后统计分开记录。

正式 `pnpm test:desktop <ZIP> --integrated` 也必须通过独立桌面助手。其开头使用未替换生产 renderer/backend 验证启动、flush 和重启；后续会换成生命周期 server/page fixture，后者不能证明教材功能。verify.mjs 同样在替换后端前完成实际产品关闭/重启及非首页自然播放。

固定 Node 24.19.0 / pnpm 11.19.0。PATH 最前放本任务固定 toolchain/bin，TEMP/TMP 指向 D。native 端口 3210 串行独占。快速反复 reload 会触发既有 20/min 会话创建限制，因此 pointer 用真实 61 秒空闲窗口；不放宽业务限制。完整 L5 的 `LEVEL05_TEST_TIMEOUT_MS` 只调整总测试预算，不改原单步断言或生产运行预算。

最终通过状态、精确源码提交与 ZIP 来源以 `docs/handoffs/workshop-runtime-guidance-polish/g01/handoff.md` 和本轮逐 V 报告为准；旧 attempt 的 pass 子步骤不是整个 attempt 退出成功。

本轮 WORKSHOP_G01_ROOT 默认为上述 g01 新根，也可显式设置到独立测试输出；不得复用旧轮证据路径。当前 contentVersion 2.1.0 / introRevision 2，83 页、22 主题，8 段 v3 录像。普通 More/主动重看/定向帮助/切主题均归对应首页；首次未完成自动恢复续读。长表单在内容区滚动，标题、tabs、关闭和翻页保持可达。最终完整检查必须提供 BUDGET_BASELINE_FIXTURE=D:/CodexTaskData/workshop-runtime-guidance-polish/n01/baseline-v2，不能新造旧签名样本。
