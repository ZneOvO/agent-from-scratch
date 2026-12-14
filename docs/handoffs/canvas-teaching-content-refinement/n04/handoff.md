# n04 handoff

节点 n04；批准计划 canvas-teaching-content-refinement 1.0.0，digest `3798b4d226f44d1544403ac302d8c7b716b4c95376cf7ed8c192934f91274c51`。工作分支 codex/canvas-teaching-n04，base `b7ad7b8ebdb9cdf6012814dcf086bce85e1386c3`。只写n04树；未修改批准计划、连接服务、执行器、评分、图schema、用户数据或Manager状态。

## 完成交付

26入场页=5/5/4/5/7；22稳定主题=57详细页，全部83页已真实渲染。L1沿冻结五页信息层次；每个新增组件单独职责/真实端口/数据示例/配置使用/提醒。L4分轮开放；L5四primitive全部enter/data/exits，A/B为按钮功能，session.control为最终奖励。图解复用n01 ComponentGraphic/nodeGeometry；L1–4 response类型仍为response，L5才为modelResponse。L4机制图已画分层、初始/更新/repeat回边、同messages分支及true/false出口。

22详细主题全部重写。连接入口对齐n03当前实例表单、独立选择/保存项复用、保存/绑定/加密保存阶段；toolCalls在当前LLM“实例参数与显示名称”。L5每个当前模型各自配置。完整作品格式、公开题、可见选项值、结构校验和未做完整语义评分已分三页。第五轮明确当前配置先跑exercise、运行时排队self-test，交付选择该轮同配置两Run且按钮不生成；队列3项为同时待处理上限。

schema/标题/页点/清单/生成器/阅读助手已去固定3页。introRevision=2五关补读一次，contentVersion=2.0.0独立；沿用原progress scope，旧revision/草稿/成绩保留。实际显示所有页再显式开始；支持左右键、主题键盘、重看、未读Esc回目录保留位置、保存失败透明重试。L5延后条件未改；未新增卸载controller、自动停止/恢复/队列消费动作。

## 证据与复现

索引目录：`docs/work-products/canvas-teaching-content-refinement/n04/`。入口README、checks、iterations、evidence-index；每页最终文案/图目的/ID/媒体为page-media-map；83页对照为content-audit；22主题为topic-coverage；所有镜头/selector/比例为recording-handoff。

大证据：`D:/CodexTaskData/canvas-teaching-content-refinement/n04/pages-reviewed`，83逐页PNG/11联系表，1440×900、1366×768、1024×662代表页与完整真实表单试放。修正前全页快照pages-final、八页定向修正pages-revision2保留；早期可变pages目录曾覆盖同名初稿，不能当初次失败原件，iterations如实记录。

已运行：受影响Vitest 3文件22测试；tsc --noEmit；定向eslint；真实顺序阅读9组、媒体生命周期6组；全83页和八页修正渲染零pageerror；210SVG文字边界；Vite web build；373媒体源/清单/dist字节一致。均最终exit0，具体命令及失败后修正见checks.md。web构建有大chunk提示，不是失败；未跑全量pnpm check。

## n05 接缝

8片录制注册 scripts/tutorials/recordings.json 全部pending：6旧片因当前外观/入口变更重录，另新增双LLM独立选择/复用与L5当前模型表单。旧163媒体保留来源，当前目录0视频placement；图解没有冒充录像。每关至少一段当前实录是n05成品条件。

配置三页layout=recording：l1-connection-fields/l1-connection-reuse/l5-model-instance。真实n03截图取身份至保存区域908×639；1440呈现939×660.8，1366呈现810×570且主字段/保存/状态同屏，1024×662约909×640且正常滚动、页脚固定。n05按实际片段比例复测，不硬套16:9。当前n03表单无需改动。旧record-ui.mjs仍有历史公共入口，需按recording-handoff稳定selector改动作再录；动态readTutorial已更新可复用，禁止直接写rev2完成标记。

新片用/tutorials/video/v2路径，不覆盖旧片。录制后填verified/src/poster/sourceCommit/playbackEvidence；生成器只注册具备最终hash、尺寸/时长、整循环与停止暂停证据的实片。再生成catalog/manifest和重跑播放检查。图解uiSourceCommit记录复用产品基线，图解生成实现以本节点提交为准；录像sourceCommit必须是真正录制源。

## 限制与后续Owner

实际产品模型/网页工具调用0；仅隔离fixture/profile和无效示例秘密。API公开官方来源核对日期2026-11-02；未登录个人账号，未核实登录后页面仅画流程图，未创建key/充值。

读取测试用实际生产Gate/store/catalog，但L5业务对象为长期挂载fixture，证明门禁未动其Run身份/队列/停止计数；不能代替真实controller/transport验收。正式Windows宿主、DPI、最小可达客户区、最小化以及最终全量pnpm check由g01。当前尺寸是后台Chromium renderer证据，1024×662保守模拟原生最小1024×700扣除装饰。

本节点不提前录制，也不把未录媒体计完成。提交SHA及最终clean/5187释放记录由交付消息给Manager；本树保留，之后仅按具体修复授权写入。
