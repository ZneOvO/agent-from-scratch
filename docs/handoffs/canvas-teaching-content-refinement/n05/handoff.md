# n05 handoff — 完整操作演示与离线素材

状态：节点生产内容、实录成片、受影响自验与证据齐全。全量pnpm check、正式Windows宿主/ZIP/冷启动零激活/最小化/DPI由g01执行，不在本节点宣称通过。

## 交付与范围

8段VP8/WebM静音本地成片及8张最终编码关键帧poster，全部注册verified。26入场+57详细页=83，22稳定主题；34过程图解页、41静态图页、8视频页。活动资产194，历史保留195，合计389媒体文件；活动媒体8,530,663 bytes，全部随包媒体12,020,267 bytes。清单为 `apps/web/public/tutorials/media-manifest.json`，status=media-ready，pendingRecordings=[]。旧6片及旧163媒体和被替换的32张n04图解原字节/原来源保留，没有覆盖删除。

复用已验收的recording布局到l1-canvas-drag、l2-history-action、l3-result-details、l4-layers、l5-create-ab，其余3个配置页原有recording布局。无新增CSS。目录正文/标题/notice/introRevision与41705fb逐项深等；不改变课程、评分、连接语义、Gate/阅读规则或controller。临时videoTrial标签不进入正常教材；正常媒体文案标明隔离示例，回退说明与实际录制动作对应。

## 成片与真实来源

| ID / 最终目录 | 实际sourceCommit | 编码尺寸 / 时长 / bytes | 页面 / 主题内页 |
| --- | --- | --- | --- |
| l1-connection / record-v9 | e936ded13f5447f886ddc6bee073fb068c75b6bd | 960×680 / 33.72s / 798095 | l1-connection-fields / model-connection 第1页 |
| l1-connection-independent / record-v13 | e936ded13f5447f886ddc6bee073fb068c75b6bd | 960×680 / 42.52s / 1167867 | l1-connection-reuse / model-connection 第4页 |
| l1-connect / record-v4 | bffb839debe1ac926a90cbd5f2418405b3023f94 | 1120×520 / 16.88s / 612292 | l1-canvas-drag / canvas-connect 第1页 |
| l2-history / record-v9 | e936ded13f5447f886ddc6bee073fb068c75b6bd | 1120×520 / 20.44s / 628807 | l2-history-action / append-real-history 第1页 |
| l3-results / record-v12 | e936ded13f5447f886ddc6bee073fb068c75b6bd | 1120×520 / 28.64s / 916937 | l3-result-details / tool-results 第1页 |
| l4-layers / record-v6 | bffb839debe1ac926a90cbd5f2418405b3023f94 | 1120×520 / 12.32s / 332417 | l4-layers / data-and-control 第1页 |
| l5-sessions / record-v9 | e936ded13f5447f886ddc6bee073fb068c75b6bd | 1120×520 / 36.36s / 1142829 | l5-create-ab / session-ab 第1页 |
| l5-model-connection / record-v15 | 41705fb1c24f78e90dd436d065861a43c3127887 | 960×680 / 36.12s / 982998 | l5-model-instance / session-ab 第3页 |

每片完整SHA256、poster阶段与SHA、原始JPEG序列尺寸/数量/bytes/逐帧hash、DOM镜头矩形与目标边界、编码参数/exitCode在work-products/n05/media-audit.json。所有poster、起/中/终及逐秒联系表均从最终编码文件提取，未用原屏幕截图代替。时长为最终容器播放时长；recording.json采样时间可能差一个25fps步长。

原6片均因当前外观/入口影响重录，理由见review.md；旧l1-connect来源cb2fce76fd2b93fbdfe24cc1ba788217112271c4，其余旧片来源245dbf691023fa0ef7fab14778846e95bb569a33，准确逐片hash保存在历史清单。当前宽片v4/v6不经过后续修复的连接状态或L5入口，所以保留bff来源。e936片使用已修复的连接状态；L5model新构建含dac1102入口样式修复。sourceCommit指冻结的实际画布/配置/内核源码；录制工作树同时含n05教材媒体引用工作改动，source guard排除catalog，录制画面从教材关闭后开始，未冒称整树无差异。

## 真实动作、审阅与限制

录制是headless Chromium实际产品renderer，真实UI动作进入表单/填写/选择/保存，经真实credential registry和desktopBackend完成授权；host保存项文件store是隔离内存替身，**不是DPAPI/原生凭据证明**。没有直接写绑定成功标记。课前fixture准备通过真实课程执行/评测建立先修成果，浏览器用动态readTutorial逐页阅读后显式开始；没有直接写rev2完成标记。

L1完整片含仅加密保存失败重试和配置已保存但绑定失败重试；两个实例片按A alpha→B beta→A保持→B复用alpha→重开A/B，独立binding和beta保存项未被改写。L5片初始call/review已由真实UI分别授权alpha/beta，录制展示各保存项、切新连接、完整四字段、新无效key保存和两次返回同内核；配置前后fixture调用计数/请求不变。

Fixture课程、fixture-tool、示例网页正文均来自隔离流，不是实际模型/网页结果。所有真实模型与网页工具请求0；无个人凭据/profile、账号登录/充值或用户桌面操作。原始录制使用1366×768（L5sessions为1024×768）；编码25fps VP8/yuv420p无音轨。画面只添加随真实pointer事件移动的光标，不重建字段、不剪掉关键保存/返回动作。

全8片逐段审阅已完成：每个整数秒+全部关键阶段的最终编码帧，涵盖全片起点/动作/结果；另实际播放器自然整循环。逐片分段结论、所有拒收尝试见review.md。v14 L5漏开场/返回取景已拒收保留，由v15替换；旧状态缺陷由Manager返n03修复后重录，未藏掉错误。

## 播放器与页面

生产catalog实际1366×768/1024×662截图在外部player-final；全83页1440×900及11联系表在pages-final。8片所有关键阶段正常布局均可读。1366配置片约805×570、宽片约939×436；1024配置片约904×640、宽片约944×438，允许正常纵向滚动，固定footer始终可达。1024×662为最小外框1024×700扣装饰的保守renderer模拟，不是实际Windows尺寸/DPI。

播放证据work-products/n05/playback-evidence.json精确对应最终video SHA：7片playback-v2+L5playback-v3。均未点播放或seek即自然播完首循环，静音/volume0；暂停、重播、hostVisible=false停止、切页卸载、减少动态完整步骤、坏媒体回退与重试通过。headless hostVisible prop不等于实际Windows最小化；浏览器并行context也不证明窗口零激活。g01需实际证明原生项目。

## g01 正常入口与冷恢复

先真实读完对应入场全部页并在末页显式开始。工作台点击“更多教学”；L5用工作区顶部“更多教学”。选择主题：第一关“配置模型连接”或“拖入并连接 LLM Call”；第二关“把真实问答加入历史”；第三关“查看真实工具结果”；第四关“读数据线和执行顺序”；第五关“创建与切换 A/B 会话”。页ID/页数见上表。

视频页使用折叠“切换教学主题”；必要时先打开summary，再点对应role=tab。页面根 `[data-page-id]`，媒体 `video`，暂停/重播按钮按可访问名称；末页“完成阅读”只是关闭更多教学。native harness须动态翻26页，不能沿用3页/163资产/6片/l1-intro-components。

**optional面板不跨重启自动弹出。** Gate的optional状态是React state；topicPageIds保存的是每主题内页。真实冷恢复步骤：进入目标视频页→等待阅读位置已保存→正常关闭程序→隔离宿主冷启动→正常打开更多教学并选择同主题，恢复已保存页→不点播放观察currentTime。不能称“启动即自动弹视频”。若需零激活证明，g01可在未激活隔离宿主内通过真实按钮合成DOM click进入主题（不改React/进度/媒体状态），分别断言navigator.userActivation.hasBeenActive/isActive仍false且未主动调用play、未激活窗口，再看时间推进；具体可行性待g01实测。原生最小化暂停/冷启动/最终ZIP离线资产同样由g01。

## 检查、证据与端口

work-products/n05/README.md为入口。checks.md列实际命令/退出码和失败后修正；19相关Vitest、tsc、局部eslint、最终Vite build、83页面、8片生命周期、389资产与397dist文件一致性均最终通过。原record-v6批次因后续L5超时退出1，L4子任务已成功编码0并经独立最终验证，不虚记整个批次0。未运行完整pnpm check。

evidence-index.json列稳定外部文件大小/SHA；各raw-frame-index.json另逐帧索引源JPEG。每页最终文案/图目的/媒体ID为page-media-map.json。官方公开来源日期仍为n04核对的2026-11-02，n05未改第三方流程或冒录登录后页面。

3196/5187均按本节点PID/命令行确认停止，ports-released.json记录无剩余监听。旧树、旧包、所有raw/失败尝试/profile保留。工作树最终提交SHA与clean状态由交付消息提供；不master/push/publish，不写Manager状态。
