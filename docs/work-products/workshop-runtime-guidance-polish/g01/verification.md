# g01 验收矩阵

生产源检查点 `17d4b3a883d9150d20579d4691e57a9b1e66593a`；大证据根 `D:/CodexTaskData/workshop-runtime-guidance-polish/g01`。下表路径相对该根。原生均为未变 ZIP 的正式 renderer/host 在 CreateDesktop 隔离桌面运行，业务场景使用独立提取副本中的闭合 fixture 服务。产品原包启动/重启证据另列 V14，不能混为一谈。真实模型、网页和 DNS 请求均为 0。

| 项 | 本轮实际证明 | 引用、反例和边界 |
| --- | --- | --- |
| V01 | `native/pointer/attempt-1793713988810` 全部 11 类共享组件近景及 1440/1366 总图；`native/session/attempt-1793714668243` 实际继承内核 20 节点 header/ports、4 tab × 3 尺寸。 | 对照冻结样例及 n03 的11类共享组件、16个legacy内核节点及20个继承内核节点清单；高卡端口在固定内部滚动区依次可达，非488px整卡同时可见。本轮旧交付只读展开19个实例，readonly04三尺寸真实LLM header/ports近景见下文。 |
| V02 | pointer01 已过18组首帧/drop；pointer02续过16组取消/越界750ms/四档zoom/24px命中/箭头2px间隔/手工调线/双端重接/异类型拒绝/delete/undo。`native/feedback/attempt-1793713071787` 运行/终态卡片与相对socket严格相等、路径/保存viewport不变。 | pointer01 整体 exit1 保留，不能写成整次通过。全局端口统一下移25.1875px来自新增19.1875px观察说明+6gap；顶栏rect不变，非动画移动。基线与新性能/几何对照引用 n03 handoff 的同环境11/20、30/60、128/512，未新增压力门禁。 |
| V03 | `native/runtime/attempt-1793713395840/runtime-evidence.json` 两条 L4 direct/loop；独立以 sourceMap、consumer.sources、producer activation/output 和 controlEdges 比较全部可见passed边。未走分支、未消费扇出保持中性。Session03活动A真实node.started→running，查看B无A状态、所有L5线中性并明确证据缺失。 | n03 projection/observer单测补重复/gap/迟到/1024delta/跨Run/失败nodeId反例，本轮完整check实际重跑。L5公开API无精确路径证据，按批准fallback，不从completed.exit推测边。 |
| V04 | feedback04：SSE终态先于durable reader→完成未保存、锁/评测屏障保留；HTTP503、显式恢复、启动未知、输入修改旧Run隔离、events200正确workspace/wrong403；每次eval前后计数相等。native course真实 cancelled/interrupted；runtime-failed01真实 MODEL_CALL_LIMIT failed且无active。Session03停止503仍活动、正常/崩溃恢复和保存故障。 | feedback04整个分段含一次明确新Run，分段总计数变化不能冒称评测增加调用。原生minimize关闭装饰、后台业务完成、恢复终态无active；reduced-motion静态。n04来源/保存竞态20tests及n03终态测试本轮全量再运行。 |
| V05 | native-course01 完整四关教学及9题，原result记录26条steps/checkpoints、43次尺寸记录；完成/继承代表截图覆盖三尺寸；Session02 四tab三尺寸右卡固定，Session03 A/B归属；L5 course01两例exit0，第一轮建名/准备不启动，2–5轮A/B真实执行、轮次/模板/三尺寸记录。 | n04 原44来源映射与实际catalog输入/要求、L2真实saved通过追加、L4 sourceRunId、多B Run createdAt乱序反例保持；生产源码无变更。 |
| V06 | native course 真实输入/工具绑定确认/换轮/详情/恢复/评测；feedback1008真3节点接线/配置/运行/停止/评测；Session02最小窗nextTask.response重接和LLM8192→8191应用+原子undo，Session03跨tab controller/selectedB-activeA不混。 | L5配置/详情为真实入口，不存在隐藏旧details或旧模型输入来满足测试；n04受影响测试在check03覆盖。 |
| V07 | native-tutorials02：五关More/重看/定向/切topic首页，26入场页、首次未完成冷重启续读、完成事实、保存失败/关闭保护/重试；原始导航及fixture计数JSON。 | n02游标/完成事实、visited/completedAt/introRevision、顺序阅读及迟到保存单测，本轮check03重跑。没有脚本写阅读完成来冒充正常教程旅程。 |
| V08 | native-tutorials02 八片完整自然循环；L1配置/L2历史/L5模型长片1440/1366/1008，其余代表1366；导航固定、内容上下滚动及真实控件可达、普通/分栏/长文、坏媒体/解码/播放拒绝、隐藏/最小化/手动暂停/reduced-motion。 | n05最终83页清单、8×5窗口(含1099/1101断点)=40媒体检查、8×3=24上下控件检查；n02全部83初次渲染。真正非首页自动播放用合法按钮翻页、raw CDP userGesture=false且renderer activation=false，无强制play/seek。 |
| V09 | 包内8个v3 WebM及194活动/240保留媒体逐hash匹配；原生最终8片真实解码完整循环。 | n05最终188b407a，83页28更新/55保留，389旧资产原字节+45新资产；实际录像源0e567、8片最终编码/抽帧/全时轴及4L5 PNG差量详见n05 verification/asset索引。不得将所有素材源改写为本轮HEAD。 |
| V10 | 原ca08 baseline固定env下check03 4项关键旧资料回归实际运行，budget-compat-final.json含原hash/limits/实际出站。`native-budget-02/browser-evidence.json` 的22个实际UI动作exit0/111.140s，零fixture调用。 | 新8192/8193和legacy512/513、L4旧2048边界断言保持；复制原值、采用仅当前实例、graph+policy事务undo/失败回滚；未重生成旧样本。 |
| V11 | check03原签名资料跨升级验证；native-course该旅程先前生成的未评测Run重启后评测零额外调用、最后通过版strict恢复、旧L4继承L5；`native/legacy-ab/attempt-1793715999242` 原旧四Run交付passed/原fingerprint/三原件hash相同，exit0/43.844s，零模型/工具调用。 | 原legacy Gitblob SHA256 `06f12c4d7aadc2d147a4509c482161ae00b910c6a70d343a425faafb77710e59`；旧fingerprint `b903b05598a6aabd56e7d0990a8349b9b7cb5f82142c4e12b5beec01559ede6b`。旧archive/envelope/profile按原字节复制，viewer指向其原scope，不改历史身份/重签。 |
| V12 | check03含n01预算策略/unknown/任意limits/8193/签名scope失配/混A-B拒绝，以及n01-restore-fix19tests每Run严格鉴权。native runtimefailed01在原2次模型cap拒绝第三调用。 | 旧签名、hash和评分不排除limits，不提高调用次数/timeout，不将length截断判通过；预调度失败零adapter调用保留。 |
| V13 | check03 exit0：lint/boundaries/tsc/112files1128tests/build。native-course01 exit0 302.656s，原canvas-workbench/journey+canvas-loop/journey四关9题。现有L5 course.spec两例全部passed/整体exit0（9.8m+1.2m，共11.0m）。所有原生3客户区/DPI/raw采集值独立记录。 | 1128为Vitest计数，lifecycle不是课程。native-course数组16+7 Run、16+6eval不含独立取消/Session段；适用入口与计数见commands。 |
| V14 | package01 exit0；最终ZIP408,051,302bytes，SHA256 `df8f1d6ae7dbc679ac7132cab053529c85f8a278975da8e1f58e040d6c0dd9a1`。lifecycle01 exit0 85.906s：干净解压原包/新profile首次启动关闭重启，再在独立副本进入生命周期fixture。 | source/dist/ZIP/8421文件/434媒体对应见release-map和外置逐文件清单；无个人资料/测试DB/fixture默认/默认debug口。外网控制是renderer route阻断+后端闭合fixture，非OS防火墙。 |

## 实测边界

OS实际缩放150%，窗口DPI96/unaware，renderer DPR1；1366逻辑客户区对应2049物理像素。CapturePreview只证明renderer，不证明Windows最终合成字体。100/125%未实测。两个早期原生ready超时保留：独立marker诊断显示该次主要耗时在依赖求值，但不足以归因前两次；产品60秒阈值未改。完整失败、补验范围和真实exit见failures与native-command-results。

## 完整 L5 课程

`logs/session-course-01.log`、`session-course-01-command.json`：实际命令 `node node_modules/@playwright/test/cli.js test --config tests/integration/canvas-onboarding-native/session-course.config.ts`，2 passed，exit0，2026-11-03T14:28:36.499Z→14:39:40.705Z。第一例9.8m：第一轮独立会话/模板/准备不启动，2–5轮A/B真实接线执行、保存/补充/下一任务、交付passed→坏A not_passed→修复passed、原B不改、打印/旧配置拒绝/实际请求详情；第二例1.2m：同Run恢复、跨tab A活动看B、全局锁、保存失败仅重试、暂停队列、停止与换测试signer后的来源不可验证。

3196为Vite前端，3197为fixture API（同自有PID52624），源码/环境实值确认。主体fixture模型调用22，恢复例22→26；writeRetryDispatches/stopDispatches均0。`capacity.json`保存三次真实交付状态和解析/持久化耗时；`barriers.json`、`teaching-templates.json`、`recovery.json`与三尺寸PNG保存真实过程。服务最后一代计数0不代表全程0；`session-course-01-fixture-counts.json`明确累计26/末代0。所有调用是闭合fixture，外部模型/网页0。

## 只读近景与最终索引

`native-legacy-readonly-04` exit0/48.562s，`native/legacy-ab/attempt-1793716825960/readonly-cards.json` 记录展开19个实际实例；`legacy-readonly-call-{header,ports}-{1440,1366,1008}.png` 是正式宿主真实滚动到卡片上下部的6幅近景。右卡/内容区几何独立记录。它不与共享11种组件、继承内核20实例或n03旧16节点混用计数。

最终外置逐文件长度/SHA256索引为同目录 `artifact-sha256.json`；`native-command-results.json` 逐次保留全部原生配置、真实退出码和桌面不切换证据。`services-stopped.json` 记录自有3196/3197/3210释放。以上 V01–V14 必需项均有通过证据；早期失败及未测非必需DPI边界继续保留。
