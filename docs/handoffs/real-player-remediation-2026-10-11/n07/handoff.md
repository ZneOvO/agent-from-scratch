# n07 · 第五关教材、显式模板与真实作品阅读

Owner：原 n04/n02 Owner，沿用 gpt-6-astra/high。固定 base `cb3d61c8d76e774d01b27837fa17e246a5bd4d79`。批准计划摘要 `d450b99a1d683871c75feb158bdada97fad29713ff3c15f686390b1c46384499`。未改计划、Manager state/events、共享 parser、运行状态机、评分、根依赖或注册入口。真实模型/工具调用 0；浏览器使用独立 headless msedge 和 test adapters。

## 交付内容

- 五轮教材保留独立会话、完整保存、加载历史、当前补充、后继新 Run 的目标。第 3–5 轮依次说明学习目标、最小操作、观察点、局部接线与完整参考；A/B 格式可在运行前查看。函数名不再作为普通玩家操作步骤。
- 新 Run 模板表达学习意图，仍带完整公开格式约束；十组新旧全文、SHA、字符数见 `n07/prompt-diff.json`，五轮目标表见 `n07/learning-goals.md`。最长 initial 1270 code points，原 2000 上限不变。第 4 轮实际首请求不含后来提交的完整补充，第 5 轮后续任务仍真正开启新 Run。
- 输入初始为空。模板可编辑、原文预览、取消、显式应用到空草稿；已有文字时禁止覆盖。状态绑定会话、教学轮与输入种类，不写系统提示、内核图、历史、队列或模型请求。course 记录 18 次应用/编辑场景，模型与工具增量均 0，方案/系统提示不变。
- 实际请求来自保存的 request evidence，按真实 messages 角色和顺序显示；助手内容使用既有 ModelReply，其他原文使用 RawText。每条请求独立 LazyDetails，未展开不解析或挂载。完整配置/协议仍可经有界 JsonInspector 查阅；不从当前模板或草稿重建旧请求。
- 四类作品名按真实 topic+kind；会话名、Run 时间、配置指纹与 test/real 来源均取对应档案。缺会话名如实显示缺失，不用当前选择兜底。首选最终卷标记和交付弹窗的选中版本可核对。题号/选项 key 单层显示，不改变原始 JSON key/顺序。n06 公开 Python 题缩进精确投影保持。

## 不变量、兼容与集成

源码检查点 `2eac850fe71f9d1b58642fae0b6b486a50ef1061` 包含教材/模板/投影及相关测试；正式 11 个 E2E case 全部在该冻结源码运行，期间没有产品修改或 HMR 污染。Manager 已独立比较 7 项源码片段：公开题/schema/parser/compare、内核与 limits、SESSION_ROUNDS、sessionFixedInput、完整 sessionControlLevel、奖励与下游导入均与 base 一致。

`legacy-reading.json` 读取已提交 n02 的原档案：16 个真实捕获的旧请求、四类作品、来源、时间和原始内容摘要保持；原 completion SHA 为 `891c266a48598e14b786bc4340e39cb80816fd492bf5207638542d8091fbeb20`。不会将新提示回写旧档案或旧成绩。course 还验证新通关快照在删除 B 会话后原文保持。

g01 需要集中处理新内容版本及 resource dependency 摘要：session-control-guide、round-1…5、hint-1…4 和 sessionRoundInput 模板正文已变。本节点不改课程注册/历史签名，不据新版模板判旧提示不合法。

## 检查与原始日志

所有命令 cwd 为 n07 工作树，pnpm 前置指定工具链 PATH。Node 24.19.0 / pnpm 11.19.0。完整日志位于 `docs/work-products/real-player-remediation-2026-10-11/n07/logs/`。

| 命令/范围 | 结果与日志 |
|---|---|
| `pnpm install --frozen-lockfile` | exit 0，install.log |
| `pnpm exec vitest run --pool=threads --maxWorkers=1 packages/levels/tests/session-control.test.ts packages/contracts/tests/json-preservation.test.ts tests/integration/level05/frontend.test.ts apps/web/tests/model-reading.test.tsx apps/web/tests/session-teaching-presentation.test.tsx` | 初次 52 pass / 1 新测试失败，targeted-01.log exit 1；修复测试 API 后 presentation-02.log 4/4 exit 0；合计 53 个唯一用例通过，重复执行不累加 |
| HTTP 前端 “explicit input target” 定向复跑 | artifact-identity.log，1 pass / 7 skip，exit 0；加入所选 A 作品身份/时间取 A 档案而非当前 B 的断言 |
| `pnpm exec tsc --noEmit` | typecheck-01/03 exit 0；typecheck-02 exit 2 对应同一测试 API 误用 |
| `pnpm exec eslint` 精确受影响 TS/TSX 文件 | lint-01.log exit 0 |
| prompt diff / retained old reading 本地脚本 | prompt-diff.log、legacy-reading.log，exit 0 |
| Playwright formal config，grep `actual inherited five rounds` | course-browser-01.log，1 passed，exit 0 |
| 同 config，grep-invert `actual inherited five rounds`（新增只读 spec 前） | boundary-browser-01.log，10 passed，exit 0 |

没有运行全量 `pnpm check`。首次新单测使用不存在的 `fireEvent.toggle`，属于测试 API 错误；改用原生 toggle Event 后定向通过。1080p 首次脚本使用 click 后即时 count，没有等待原生 details toggle / React 挂载；保留失败日志与截图，改为 Playwright `toHaveCount(1)` 的等待断言，不改产品 LazyDetails。

## 正式 config 的 11 个独立 case

| Case | 实测结果 |
|---|---|
| actual inherited five rounds, explicit keyboard wires, durable history, cross-session ownership and formal A/B delivery | course 通过；三次交付依次 passed/not-passed/passed，旧成绩保持 |
| dispatched model can coexist with a temporarily disabled manual button until the start action settles | 通过 |
| browser enforces 3 supplements, 3 queued inputs, Unicode 2000 and three automatic successors without chain reset | 通过 |
| browser stops a two-tool batch after its first dispatched tool without saving a partial history group | 通过；仍先等 HTTP stop 接受，再放 gate |
| browser absent beyond the real reconnect grace interrupts the Run and leaves queue paused for manual continuation | 通过 |
| browser trace cleanup preserves complete history and tampered authentication remains readable but unverifiable after restore | 通过 |
| browser reconnect and stop win against an already claimed successor waiting at consumption acknowledgement | 通过；generation 2 stop 200 |
| n02 browser 3+1 rejection: refresh/remove has zero withdraw, rebind/preview continues only selected paused task | 通过 |
| n02 browser lost submission queries original command after refresh without delete or redispatch | 通过 |
| n02 browser generation rejection queries reserved start before opening an editable credential panel | 通过 |
| actual browser recovery, global lease, stopped queue and write-only save retry | 通过 |

## 证据与测量边界

`browser/course/teaching-templates.json` 包含 18 次模板操作与 22 次实际请求消息的角色/长度/SHA。第 3–5 轮普通、局部接线、高级参考、模板编辑、实际请求、四类作品、普通/全屏/窄屏、打印及确认交付截图都在同目录。该次 `round-3-ordinary-1920.png` 截于重连过渡态，只作为教材截图，不作稳定解锁证据；补充的 1080p 稳定态截图另存。

course 三次 HTTP 响应体分别为 49,925,867 / 60,543,235 / 71,390,657 bytes。headers/body/parsed/durable UI 为累计计时，见 capacity.json；第三次为 20,390 / 21,132 / 24,864 / 36,621 ms。这些包含服务端验证、传输、JSON 解析、落盘与界面，不是独立渲染性能测试；不能把 durable 总时长归因到渲染。最终 profile 压缩 24,409,940 bytes，采集约 60 秒属于测试仪器开销。n06 性能已有独立证据，g01 负责最终有界复验。

预交付与最终 IDB profile 已在本节点新目录封存；既有 n02/n06 证据未覆盖。1080p 旧 profile 只读检查通过编辑教学轮 fixture 选择第 3–5 轮展示，不宣称该动作等同真实接线；真实接线由完整 course 覆盖。未执行真实服务。

## 最后一次呈现修正与 1080p 结论

Manager 要求核对多份作品下的主按钮。旧 profile 中每主题有 2 份作品，实测 A 普通按钮 y=2908.8、全屏 y=2776.2，B 全屏 y=3279.4，键盘需跨过 9–13 个作品控件。按授权只把原按钮放到 `artifacts.map` 之前；同一 handler、disabled、选择逻辑和材料不变。这是正式 11 case 完成后唯一产品差异（单行 JSX 顺序变更）。不重复重型 course，以定向浏览器与静态检查覆盖该差异。

- `legacy1080-01.log` exit 1：原生 details toggle 的即时 count 断言；已在 before 目录保存截图/上下文。第 3–5 轮普通/高级截图当时已在稳定“已保存 / 暂停待办”状态取得。
- `legacy1080-02.log` exit 1：helper 在异步 session 查询完成前即时检查按钮，错过旧平台会话的“建立新会话”。首屏上下文封存；先等待按钮或工作区出现再判断，未延长期限，未修改产品。
- `legacy1080-03.log` exit 0：只读旧档案观察，记录修正前位置；其中 B 普通视图采集未等待选中标题，可能仍为 A 投影，该项不作 B 独立证据。最终版增加等待所选会话标题。
- `legacy1080-04.log` exit 0：最终固定源码，A/B 普通 y=510.546875、全屏 y=377.96875，4 种视图均首屏可见且从交付页签一次 Tab 聚焦。`legacy1080-final/observations.json` 的 7 个 store（16 groups、80 blobs、64 evidence、14 consumptions、14 inputs、10 runs、1 completion）的前后 SHA 全同，模型/工具增量均 0；未展开请求零挂载，展开一条仅挂载一条。模板编辑/预览/取消不改历史。
- `typecheck-final.log` 和 `lint-final.log` 均 exit 0；前者 tsc --noEmit，后者检查最后变化的 SessionWorkspace.tsx 与新 teaching-reading.spec.ts。额外 typecheck-04 也 exit 0。

新增只读 spec 需要显式 `LEVEL05_RESUME_SCENE=1` 与保留 profile/test signer；普通正式 config 无该条件会跳过，不依赖用户资料。复现：将已提交 n02 diagnostic-course 的 pre-delivery-storage.json.gz 放入本树 ignored `test-results/level05-scene/storage.json.gz`，把对应 test-only-session-authentication-v1.json 复制到新临时测试目录并写 signer-path.txt；设置 LEVEL05_RESUME_SCENE=1、LEVEL05_RETAIN_SCENE=1、LEVEL05_EVIDENCE_DIR 为新的证据目录，以正式 config grep `n07 retained`。LEVEL07_WORKS_ONLY=1 跳过已完成教学轮截图，LEVEL07_EXPECT_REACHABLE=1 断言首屏和单次 Tab。不执行模型或交付，不改全局超时。

## 清理与残余边界

自建 30905/30906 服务已结束，端口无监听；headless 测试上下文随 Playwright 退出。保留 n07 预交付/最终 profile、test-only signer 与旧档案读取证据，不删除用于重现的样本。未读真实 key 文件，无真实额度支出。只读 fixture 更改教学轮属于测试呈现选择；旧原文、来源、消费记录和成绩的 SHA 明确保留。课程内容版本及最终性能/真实服务复验仍由 g01 集成负责。

`n07/manifest.json` 记录最终 11 个源/测试文件的 LF SHA、证据文件工作树逐字节 SHA 与 Git blob SHA（区分 Git 自动换行转换）；包含失败与修复后的日志。提交 SHA 由提交后 Owner 回报给 Manager，避免自引用改变 manifest。产品/测试 diff whitespace 检查通过；全 staged diff 的 8 处尾空格全部来自原始 Playwright 失败日志/上下文，为保留原始采集字节未清理，不是产品格式错误。

## 真实门禁追加 repair-01

g01 的真实第五关首次正式交付 not_passed，四份实际产物的16处 options 都为对象。Manager 派回后核实：实际末条 user 与2380模板逐字一致，其“options 恰4个对象”遗漏数组容器。只修改 session-control.ts 的模板措辞与公开规范，二者共享明确数组句和四项 key/text 合法形状；questions/answers 数组本就是原 schema 契约。没有新增按钮或自动修改旧产物。

增量证据和操作说明见 `docs/work-products/real-player-remediation-2026-10-11/n07/repair-01/README.md`。四份原始回答及失败报告、实际末条 user/source SHA 已保存且不变。两条可复制的A/B通用修复文本为 initialExercise.txt（690 CP）、queuedSelfTest.txt（691 CP），通过已有模板编辑/预览/空草稿应用流程显式使用，保留全部原题/答案/字段，仅要求模型重发合规容器。

离线捕获核验、31项定向测试、tsc、eslint均exit0；新实际模板最长1455 CP，原上限2000不变。UI/schema/Artifact与2380整文件LF相同，复用既有零调用UI证据。旧冻结manifest不重写，本次增量manifest独立记录。没有启动服务或发起真实调用；真实修复和课程注册/资源摘要由Manager/g01在另行许可内执行，当前没有真实通过结论。

按Manager追加要求，在明确标记test-only的内存副本中仅映射16处options对象为保留原key/text的数组，4份通过原schema及确定性产物校验，2对通过前序练习/最终卷比较；恢复原options后其他字段全文一致。转换产物写盘0、真实profile/成绩未改；日志test-only-shape-verification.log exit0。此项排除被shape报错遮住的确定性产物缺陷，不能替代获批后的真实模型修复。
