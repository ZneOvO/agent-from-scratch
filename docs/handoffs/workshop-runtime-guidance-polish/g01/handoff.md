# g01 最终原生与 Windows 交付门禁

本节点只修改必要发布说明、测试 runner/旧断言和最终 harness/报告；没有修改预算、课程、评分、协议或运行控制器。g01 起点 `9549f375f0027f083054df390dcdbb9adf8ab445`，生产源检查点 `17d4b3a883d9150d20579d4691e57a9b1e66593a` 已在打包前提交。之后所有修改只涉及测试与证据。批准计划25文件和原digest保持；未使用long-task-manager、未写Manager状态、未合master/push/发布。

## 最终结果与索引

最终 V01–V14 逐项证据在 `docs/work-products/workshop-runtime-guidance-polish/g01/verification.md`，区分本轮原生、既有充分认证反例、失败和未测范围。`commands.md`/`native-command-results.json` 给出真实命令和exit，`failures.md`保留全部失败原因及续跑范围，`artifact-sha256.json`给出外置工件长度/hash。大证据根 `D:/CodexTaskData/workshop-runtime-guidance-polish/g01`，旧尝试、包、提取副本、profile与临时数据全部保留。

- 最终完整check03 exit0：lint/工程边界/tsc/112files1128tests/build。显式 BUDGET_BASELINE_FIXTURE 指向n01原ca08签名向量，四项重要旧资料回归实际执行。check01/02真实exit1未覆盖。
- 原生lifecycle01 exit0，原包干净解压/新profile启动关闭重启通过；后续生命周期fixture与产品阶段分开。
- 原生tutorials02 exit0：五关导航/冷恢复、八片最终v3完整自然循环、长表单三客户区、坏媒体/减少动态/真实宿主最小化/保存故障；外网renderer route阻断而localhost可用。
- 原生course01 exit0：直接运行现有canvas-workbench/journey+canvas-loop/journey，四关教学及全部9题、停止、未评测结果重启、恢复通过版和L4→L5。
- 原生runtime01与failed01、feedback04与geometry02 exit0：L4真执行源/消费者/分支逐边比较，完成未保存/读取恢复/启动未知/实际执行失败，终态无active及评测零新增调用。
- 原生pointer01前18组通过后失败，pointer02续16组全部通过。首帧、四zoom、双端重接、错误类型、越界750ms、取消/delete/undo及11类近景完整覆盖；不将pointer01整体写成通过。
- 原生Session02最小窗与20卡片/三尺寸通过后helper旧状态断言失败；Session03续A/B/停止503/保存/崩溃/读取恢复全部通过。永久controller和活动A/查看B分离，原预算/队列不重置。
- 原生budget02 exit0：22个真实操作，原四关旧cap、复制、添加/显式采用8192、取消/undo/失败回滚/重开/恢复，旧L4→L5及旧L5仅当前实例采用；全部fixture模型/工具0。
- 原生legacy03 exit0：原ca08 A/B四Run签名资料、三JSON原字节hash和原scope保留，旧fingerprint `b903b05598a6aabd56e7d0990a8349b9b7cb5f82142c4e12b5beec01559ede6b` 真UI交付passed，0模型/工具。

现有L5 `course.spec.ts` 两用例完整passed、整体exit0（9.8m+1.2m，共11.0m）：第一轮独立会话/准备不启动，2–5轮A/B真实接线执行，正式交付/坏A/修复/旧配置/打印，第二例全局锁/保存失败仅重试/停止/恢复。累计26个fixture模型调用（主体22、恢复新增4），保存重试和停止新增0；外部模型/网页0。原生course的26条steps/checkpoints、43次尺寸记录，与16+7 Run数组口径分别列出。

只读近景native-legacy-readonly-04 exit0/48.562s：19个展开实例，三尺寸实际LLM header/ports近景已逐看；与共享11种组件及继承20实例分开记录。V01–V14全部必需项通过，节点可交Manager核验及用户合入决定。

## 用户可运行产物

`D:/CodexWorktrees/workshop-runtime-guidance-polish/g01/release/AgentLearning-0.3.0-windows-x64-20261103T130734Z.zip`

大小 **408,051,302 bytes**；SHA256 **df8f1d6ae7dbc679ac7132cab053529c85f8a278975da8e1f58e040d6c0dd9a1**。8,421文件、444dist文件和434媒体逐hash相符。`release-map.md`及外置production-source-map/dist-map/package-inventory/package-media-map给出精确对应。包不含个人资料、测试数据库、默认fixture服务或默认debug口。8片原始录制源与n05清单保持，不能将视频来源一概标为生产checkpoint。

## 已知边界

- 全部真实模型/网页/DNS调用0；读取的旧资料仅n01隔离fixture。没有运行旧secret-audit/real脚本，没有读取个人key。只审计包/源模式，不声称全OS秘密扫描或防火墙。
- 原生使用CreateDesktop后台隔离，没有切换输入桌面或给用户桌面发键鼠。客户区1440×900、1366×768、1008×661；OS实际150%、windowDPI96/unaware、DPR1，1366逻辑对应2049物理。CapturePreview证明renderer，100/125%和系统合成字体未实测。
- 1008最小窗口高端口卡在固定内部滚动区依次可达，不声称488px整卡同时可见。运行前后socket相对卡片、卡片尺寸和图中路径/viewport不动；新增恢复说明造成统一父布局下移有raw rect证据。
- L5公开记录没有精确sources/controlEdges，按批准fallback：真实事件节点，所有线中性且明确说明；无猜测边、无新增证据endpoint。
- 两次早期原生ready超时保留。独立marker诊断该次依赖求值38.795s、bootstrap22ms、应用4.476s，不足以确定前两次根因；未改60秒产品阈值。后续成功不覆盖失败。
- 性能引用n03同环境基线/新版11/20、30/60和schema上限对照；上限图两版均迟滞，未称全面性能优化。

最终交付树将以干净提交冻结，等待Manager核验及用户合入决定；不会自行合master、push或发布。

封存索引含 **1010 个外置工件、199,556,174 字节**，包括全部失败日志及任务profile原生事件日志；索引自身 195,379 字节，SHA256 `b3fb88df34b4c3bf642e1e649e0d6943f72629f2481060a730a9c506afd9d708`。work-products/g01 目录局部 `.gitattributes` 对两份JSON设 `-text`，该hash为工作树原字节，提交时同时核对Git blob相同。索引生成还逐文件确认生产source-map和交付ZIP hash均未变。`services-stopped.json`确认3196/3197/3210无监听、任务包原生进程为空。
