# g01 最终门禁证据

计划 `canvas-teaching-content-refinement` v1.0.0，批准计划未改。原生测试使用真实已打包 EXE/WebView2/产品 renderer、隔离测试 profile 和 CreateDesktop，未 SwitchDesktop、未读个人凭据。最后发现的 L5 空占位布局缺陷已由原 n04 Owner 最小修复；package03 影响复验和最终完整 check05 均通过，全部 V01–V14 必需范围完成，交付为本地待 Manager 验收候选。

## 交付与源码对应

- 正式 ZIP：`D:/CodexWorktrees/canvas-teaching-content-refinement/g01/release/AgentLearning-0.3.0-windows-x64-20261102T234731Z.zip`
- **399,808,920 bytes；SHA256 `84d46033b3fcff8ce87b0d9b55bb199108fa6692300b5f6ecfc8650c50e2cf5c`**。
- package03 来源提交：`447ec4c17cc945bb506aea83c67299e27ebee7bf`；包含 native root 就绪纯读取 `userGesture:false` 和最后一行 gate.css 选择器修复。原 package01、02、失败诊断副本和 profile 全部保留。
- ZIP 有 8,376 文件；生产 dist 为 399 文件（397 web + 2 server）。Manager 已逐文件解压流核对 SHA/bytes；本轮 `source-package-map.json` 再核当前全部 dist 与包清单、源码/构建输入无变化、默认 production/debug 边界。最终源码冻结提交写入该映射，check05后收尾只有Markdown/JSON和L5 E2E脚本第195、209两行行尾空格清理，忽略行尾空格对比e1b41e6无差异，不改生产/构建输入或可执行语义。
- Node 24.19.0，pnpm 11.19.0；WebView2 SDK 1.0.4314.35 / Fixed Runtime 156.0.4314.58。EXE SHA256 `1532a5f9c13d843f09d4170306a063c033d425825642182f3fe6a50205b307ee`。Node 与官方锁定 hash 相符。
- 正式生产默认 profile=production、debugPort=0、DevTools=false；测试 profile/CDP 需显式参数且宿主验证非输入桌面。ZIP 没有测试 profile、DPAPI 文件、fixture 后端默认入口或默认调试端口。实际验证始终用新隔离 profile，不接触个人 production 存储。

`evidence-index.json` 索引外部日志/截图/轨迹/结果的绝对路径、大小和 SHA256；不遍历 profile、导出的示例秘密或整个 runtime。`command-results.json` 保留每个正式测试 attempt 的实际退出码，包括失败。`collect-evidence.mjs` 可在该树重建映射和索引，不执行产品、请求外网或读取凭据。

最终 collector exit0：1,215 外部工件、178,222,657 bytes，804 生产/构建输入、399 dist，67 条实际命令记录（32 次 exit0、35 次非0）。Manager 已逐文件独立核验；非0尝试的已过步骤与失败原因严格分列，不把重试成功覆盖原失败。

package02→03 的生产源差异仅 gate.css 第二选择器从所有 `.legacy-session-lock` 收窄至 `.graphical-workspace > .legacy-session-lock`。Manager 独立逐字比较两个 ZIP 的 1,264,925-byte 主 JS，内容完全相同；CSS 仅该 selector 变化，后端/媒体资源字节不变。原连接、课程、Run、媒体逻辑证据依此复用；L5 普通流首屏、L1–4 满高链、严格冷播放及桌面生命周期在新包补验。两条 L5 片录制前已全屏，原 n04/n05 Owner 已核三组全屏几何及两片 hash 不变。

新包布局证据由两个实际范围组成：layout-gate02 的 9 组 L5 状态几何已通过，但在后续 L1 的无依据 219 px 阈值处退出，**没有执行其末尾旧 4 Run/输入深比较**。layout-canvas03 使用其已关闭测试资料的独立副本，实际比较的是启动后冻结的 **5 个既有 Run** request/report 和输入账本，导航/尺寸检查后深等且零新调用。Session01 原非空历史/队列/旧报告行为证据仍保留其原范围，不用这两个几何尝试替代。

## V01–V14

所有外部相对路径以下述目录为根：`D:/CodexTaskData/canvas-teaching-content-refinement/g01/`。表中仅将真正通过的步骤复用；总体 exit 1 的尝试不会改记为 exit 0。

| V | 结果与证据 |
| --- | --- |
| V01 | 通过。`native/pointer/attempt-1793660157650`（pointer09，exit 0）：11 实体与复杂 L4；四档 zoom 0.8/1/1.5/2，正常/选中 data/control/hover/snap/展开标签和实际编译错误。72 常规测量，输入开口箭头描边外缘 gap 约 2 屏幕 px；24 px 命中、逻辑重接中心和 source gap 一致。原生近景与 n01 冻结结构相符。 |
| V02 | 通过。pointer07 `native/pointer/attempt-1793659289292` 中 12 组首个有效 move 首绘帧/落点/一次撤销，5 种预览取消、outside 48 帧跨 ≥500 ms、回入/布局回滚/显式删除撤销均过；其后 offscreen snap harness 失败保留。pointer09 以 geometry-only 补完异型拒绝、手动折点起中终、双端重接、preview=committed、控制点保留及撤销。初始恢复资格明确，首帧断言未放宽。 |
| V03 | 通过。connections02 `native/connections/attempt-1793660581580`：实际新增两个独立 LLM、当前节点详情和保存项选择、完整配置/状态/返回。真实 DPAPI 写失败、失败重试、同一表单成功后旧失败消失。原首张图有残留滚动位置，另以 `native/form-shot/attempt-1793660978592`（exit 0）实际 wheel 回顶补 1366/1440 保存前后 4 图，6 控件/标签完整处于 detail-body clip 内。 |
| V04 | 通过。connections02 实际 UI Runs 为 A/C、同 metadata 异账户 B/C、不同 binding 复用 A/A、忘记后现会话 B/B；对真实 POST bindingRefs、各 binding 实际 generation、Run evidence、dispatcher 账户/endpoint/model/options/messages/maxTokens 逐项核对。原 L1 两次调用仍被原恰一次调用评分判失败。n02/n03 反序/不同 generation/跨 scope 专项按其 handoff 复用。 |
| V05 | 通过。connections02 实际 native picker 的待确认取消、确认后普通关闭/重开仍可 export、A 取消不改 B；重启精确恢复动态 saved-* 身份。当前确认/文件生命周期经实际 private pipe/DPAPI；在途 picker/confirm、过期、迟到响应和旧文件兼容复用 n02/n03 已验收专项，边界见 failures-and-limits。 |
| V06 | 通过。connections02 比较 saved 文件清单、两个当前 refs、冷重启：unbind 关闭本组件 autoRestore、保存项与 peer 保留；forget 只删 B 文件、现有两个授权继续真实运行，冷启动 B 不再恢复。删除/清图/撤销保留稳定 IDs，只清失去最后引用的 binding，历史孤立项不误删。 |
| V07 | 通过。connections02 legacy shared 图只读/拖动/详情/教学不改 graph/hash/旧成绩与 Run；真实明确保存才分离单实例，共享导入取消零图变更，独立账户轮换不改方法。persistence02 `native/persistence/attempt-1793661515469`：9 个实际旧 Run/grade/receipt/完整 evidence 及全部 last-passed 在四关阅读、清图、恢复、重启后深等；原输入图无动作逐字不变，显式 restore 与冻结 canonicalSolution 对齐。 |
| V08 | 通过。connections02 的 L4 原两题实际完成并评测 A/C，当前切 B 和同方法复评均不改原 completion 的 A/C；L5 两当前组件入口按 savedID 精确继承，业务 workspace 与连接 workspace 不混同。实际 minimum 1008×661 和 160 字符 ID 的入口/返回可达。Session01 `native/session/attempt-1793661614843`（exit 0）：两次真实 UI Run 产生 A/B 非空历史与完整 report；held A/B选择/More/当前模型只读/导航保持原 Run/request/fingerprint、已耗 modelCalls=1、controller和队列归属；实际 recover/Stop、正常重启、crash/两次503/恢复成功后同一暂停待办和旧历史/report保留，重启代次不自动调用。Session01 两张空白截图不作可见性证据，后续发现并修复空 fieldset 占位。新包 layout-gate02 `native/layout-gate/attempt-1793663657218` 的 normal/active-unread/unknown ×3 尺寸共9组通过，scrollY=0、空 fieldset 高度0、status完整在首屏；layout-canvas03 `native/layout-canvas/attempt-1793664001913` exit0，补完L1–4×3尺寸满高/底栏及5个既有Run/输入账本保持，零新调用。02的整体exit1仍保留，详见失败表。 |
| V09 | 通过。n04/n05 已验收目录：26 入场（5/5/4/5/7）、22 主题/57 详细页，总 83；34 过程图、41 静态图、8 视频页。n05 全页/联系表/逐段内容核对复用；tutorials06 `native/tutorials/attempt-1793657675237` 实际五关顺序读完并开始、每关 More、最长复杂图可读。 |
| V10 | 通过。tutorials05 的未读锁/不可跳未见页/未读退出/全见未 Start，06 的五关阅读/重启；media-faults01 `native/media-faults/attempt-1793658167077`（exit 0）真实 IDB 写失败→native 关闭拒绝→重试持久→重启；persistence02 已有 9 题业务资料也实际补读且无损。Session01 实际未读故障在 active Run/unknown 恢复时不弹遮挡教学，Stop/恢复仍可达，真实稳定后才补读；revision1→2 迁移复用 n04 专项，不把清库故障称作版本迁移。 |
| V11 | 通过。n05 最终 8 片逐段审阅、最终编码 poster/联系表及真实 sourceCommit 已验收。本轮正式 WebView2 自然整循环全部通过；`native/config-media-shots/attempt-1793658723577`（exit 0）真实 summary 收起后补 9 张字段/结果图，保留原遮挡截图。原片、来源、389 媒体 hash 未改。 |
| V12 | 通过。tutorials05 正式 ZIP 的 194 活动资产 HTTP bytes/hash、非默认 `l1-connection-reuse` 冷恢复经真实 More/主题入口自然播放：0.0972→1.0503 秒，前中后 activation 均 false/false；raw 发包留存，未 play/seek。tutorials06 八个 VP8 首循环及下一循环、切页卸载暂停/清 src、实际 native minimize/restore、手动暂停/replay、reduced、404/codec/rejected-play 回退/重试通过；faults01 补齐独立故障旅程。package03 `native/cold-resume/attempt-1793664044721`（cold-final01，exit0）重新以未改生产后端/renderer验证非默认页冷恢复，0.0995→1.1109秒、全部activation false/false；冷端raw Fetch仍阻断外部请求，未play/seek。 |
| V13 | 通过。最终 check05 对应源码 e1b41e6b7cce0ad1fa4d2be65ed4d5fd878c078e，106 files / 1056 tests全过（318.23秒），lint/boundary/typecheck/build均exit0；check03/04历史结果也保留。canvas-loop 实际 1 用例（原前四关9题+分轮）exit 0；L5 实际 inherited-five-rounds 1 用例 exit 0（五轮、第五轮同 config exercise→排队 selftest、双作品交付、交付零新增调用和 invalid-JSON 反例）。正式 `pnpm test:desktop <ZIP> --integrated` package02、03 各19项exit0；最终03为native-desktop02，71.344秒。 |
| V14 | 通过。最终生产/构建输入、dist、包对应见source-package-map.json，当前源码冻结为e1b41e6，check05后仅Markdown/JSON及上述两行测试空白清理，不改变产品输入或可执行语义。package03已由Manager逐文件独立核验，并经cold-final01与desktop02实际通过。package03 与独立干净解压、新 UUID profile、生产启动/flush/正常关闭、重启/移动包/崩溃/端口冲突测试均通过。8,376 ZIP 文件和当前 399 dist 文件对应，生产输入未在打包后修改，fixture 包不交付。 |

## 命令和真实调用边界

- Node 与 pnpm 固定到批准路径。首次依赖安装只在 g01，exit 0；不改旧缓存/旧树/global PATH。
- `pnpm check`：check01 环境失败 1；check02 旧测试假设失败 1；check03、check04、check05均exit0，106文件/1056 tests、lint/tsc/build通过；check04对应b426，晚发现的CSS修复后最终check05对应e1b41e6，318.23秒。每次原日志保留。
- `pnpm exec playwright test --config tests/integration/canvas-loop/playwright.config.ts`：01–04 exit 1，05 exit 0（1 实际 journey）。
- `pnpm exec playwright test --config tests/integration/level05/e2e/playwright.config.ts --grep 'actual inherited five rounds'`：exit 0，1 实际 journey，约 10.3 分钟。
- `pnpm package:windows`：01、02、03 均 exit 0。仅03为当前交付；01保留作root-read因果红样，02保留作L5布局反例。
- `pnpm test:desktop <package03 ZIP> --integrated`：exit 0，19 项，CreateDesktop 内71.344秒；旧package02对应desktop01也exit0，75.1秒；其第一段确为未替换的生产 renderer/backend，后续生命周期 fixture 的边界在报告中明确。
- 当前通过的专项：pointer09、connections02、media-faults01、config-shots01、form-shot03、persistence02、Session01、layout-canvas03、cold-final01、desktop02；tutorials05/06 和 pointer07 按具体已通过步骤复用，整体 exit 1 不改写。详情见 command-results 与保留失败文档。
- connections02 为 18 fixture model、7 fixture tool，按四个服务代次计数；其余阅读/选择/保存/恢复不得增量。所有真实模型/网页工具请求为 0。示例凭据均无效，只在本任务隔离 profile 创建，不读取个人凭据。Session01为4 fixture model/0 tool；layout-gate01、02各1 held fixture model（共2），canvas-only续验0；均不计为真实请求。

## 关键限制与后续

完整失败分类和未决观察见 `failures-and-limits.md`。三次旧 private-ready 60 秒超时根因仍未知；pointer01–03 的早期资格/取消原因不能倒推为已解决。实际 OS scale=150%、DPR1；100/125% 未测。n01 的 128/512 最大阶段帧 142.3 ms / 稳定 22.4 ms 保留，不包装为纯 routing 耗时或上限流畅保证。

本节点必需原生、课程、最终检查和源/包映射均已完成，状态 READY，等待 Manager 对最终提交独立验收。只交付本地候选和 ZIP；未合 master、push、发布或清理旧数据。
