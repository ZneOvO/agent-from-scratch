# n03 内容与画面对照

64 页均使用同一个生产 TutorialPlayer 渲染；见 rendered-pages/ 的逐页全幅图和 contact-sheets/pages-1.jpg 至 pages-6.jpg。1440×900 全覆盖；1366×768 与 900×650 对最长文案、复杂回边、长端口名及 footer 复核。small-media/ 另外覆盖六种最终视频在 1366×768 的实际解码画面，最小画面缩放 0.8669。

Owner 按页核对目标、中央画面和可读步骤；owner_n02 只读复核全部正文、完整联系表和重点全幅图。两项内容返修（toolCalls 开关位置、append.messages 的上游）与两项视觉返修（英文 token 硬拆、图标语义）均已修复并获 Manager 复看接受。L4 录制又按现有真实按钮行为澄清：切到“执行”会自动显示控制端口，返回“全部”仍保留勾选。没有修改产品行为。

- L1：官方文档到 API keys 的登录后步骤明确为流程示意；无登录后伪截图。模型 ID/地址/关闭思考与现行预设一致；绑定不验证可用性；教学后两题、明确删除与撤销。
- L2：四轮真实历史和三题预设历史分开；system/history/current 顺序；第四轮纯 JSON 与数字/三活动类型；不把题面历史当自己的旧回复。
- L3：声明/请求/执行分别表示；工具请求与结果共享身份；最终录制展开实际请求 JSON、tool_call_id、requestedUrl/finalUrl。一次模型＋一次工具，图和文案均不添加二次总结。
- L4：三轮逐步开放，第一轮完整消息组，第二轮原来源续问且零工具，第三轮 initial/update/repeat 与 true/false 分开；结束状态与预算不混为固定轮次。
- L5：第一轮 A/B 准备输入不启动；save/load/supplement/nextTask 按2–5轮；补充留在原Run，后续任务属于新Run；已有双作品交付零新生成。预算以当前代码2–8/default6、工具4为准；批准catalog中未定义的“5/4”不解释成固定调用预算。

视频关键帧在 contact-sheets/video-*.jpg。正常模式每段在新浏览器 context 中无点击自动播放、完整自然循环一次，每130ms读取currentTime、约2秒截图；随后实际翻页检查旧video paused且src已移除。video-process/ 保存真实指针的首态/动作/结果截图和CDP帧索引；原始帧在每条过程JSON的D盘路径。旧全窗口/中间版本仅在D盘保留，最终播放器数据以 playback/verification.json 中的SHA256与public manifest对应为准。

## 逐页对照索引

| 页 ID | 目标 | 中央媒体 | 实际渲染 |
| --- | --- | --- | --- |
| l1-intro-components | 让三个组件接起来 | video / flow | [全幅](rendered-pages/l1-intro-components-1440.png) |
| l1-intro-task | 先教学，再完成两题 | motion / tasks | [全幅](rendered-pages/l1-intro-task-1440.png) |
| l1-intro-idea | 连接服务，追踪消息 | motion / flow | [全幅](rendered-pages/l1-intro-idea-1440.png) |
| l1-key-route | 从官方入口开始 | motion / flow | [全幅](rendered-pages/l1-key-route-1440.png) |
| l1-key-secret | 把 key 当作自己的钥匙 | illustration / compare | [全幅](rendered-pages/l1-key-secret-1440.png) |
| l1-key-balance | key 与余额是两回事 | illustration / compare | [全幅](rendered-pages/l1-key-balance-1440.png) |
| l1-connection-fields | 配置后再绑定 | video / form | [全幅](rendered-pages/l1-connection-fields-1440.png) |
| l1-connection-preset | 认准 API ID | illustration / form | [全幅](rendered-pages/l1-connection-preset-1440.png) |
| l1-connection-storage | 记住与导入的边界 | illustration / compare | [全幅](rendered-pages/l1-connection-storage-1440.png) |
| l1-canvas-drag | 拖出就看见，放下才创建 | video / flow | [全幅](rendered-pages/l1-canvas-drag-1440.png) |
| l1-canvas-ports | 同类型端口相接 | illustration / flow | [全幅](rendered-pages/l1-canvas-ports-1440.png) |
| l1-canvas-delete | 明确删除，一步撤销 | illustration / compare | [全幅](rendered-pages/l1-canvas-delete-1440.png) |
| l1-run-stages | 三个状态，三种含义 | motion / flow | [全幅](rendered-pages/l1-run-stages-1440.png) |
| l1-run-details | 沿本次证据回看 | illustration / flow | [全幅](rendered-pages/l1-run-details-1440.png) |
| l2-intro-components | 让不同角色进入消息组 | motion / roles | [全幅](rendered-pages/l2-intro-components-1440.png) |
| l2-intro-task | 四轮积累，再验证三题 | motion / tasks | [全幅](rendered-pages/l2-intro-task-1440.png) |
| l2-intro-idea | 模型只看到这次送入的消息 | motion / roles | [全幅](rendered-pages/l2-intro-idea-1440.png) |
| l2-roles-wires | 三种来源，一份有序消息 | motion / roles | [全幅](rendered-pages/l2-roles-wires-1440.png) |
| l2-roles-history | 历史不是一段改写摘要 | illustration / history | [全幅](rendered-pages/l2-roles-history-1440.png) |
| l2-history-action | 通过后，把这一问一答留下 | video / history | [全幅](rendered-pages/l2-history-action-1440.png) |
| l2-history-sources | 教学历史与题面历史分开看 | illustration / compare | [全幅](rendered-pages/l2-history-sources-1440.png) |
| l2-json-structure | 把格式规则写进 system | motion / compare | [全幅](rendered-pages/l2-json-structure-1440.png) |
| l2-json-fence | 代码围栏也算多余内容 | illustration / json | [全幅](rendered-pages/l2-json-fence-1440.png) |
| l2-input-source | 条件从哪里来？ | motion / tasks | [全幅](rendered-pages/l2-input-source-1440.png) |
| l2-input-general | 通用规则，不写死每题答案 | illustration / compare | [全幅](rendered-pages/l2-input-general-1440.png) |
| l3-intro-components | 声明与执行分工 | motion / request | [全幅](rendered-pages/l3-intro-components-1440.png) |
| l3-intro-task | 一次模型，一次工具 | motion / tasks | [全幅](rendered-pages/l3-intro-task-1440.png) |
| l3-intro-idea | 提出请求，不等于执行 | motion / flow | [全幅](rendered-pages/l3-intro-idea-1440.png) |
| l3-tool-schema | 告诉模型何时用、怎么用 | motion / form | [全幅](rendered-pages/l3-tool-schema-1440.png) |
| l3-tool-declaration | 工具声明只是说明书 | illustration / compare | [全幅](rendered-pages/l3-tool-declaration-1440.png) |
| l3-tool-ports | 沿专用端口走完整链路 | motion / flow | [全幅](rendered-pages/l3-tool-ports-1440.png) |
| l3-tool-request | 请求内已有名称、参数和 ID | illustration / request | [全幅](rendered-pages/l3-tool-request-1440.png) |
| l3-result-details | 把真实结果接到实际输出 | video / request | [全幅](rendered-pages/l3-result-details-1440.png) |
| l3-result-proof | URL 文本不是网页证据 | illustration / compare | [全幅](rendered-pages/l3-result-proof-1440.png) |
| l3-two-pages | 同一工具链，两个网址 | motion / tasks | [全幅](rendered-pages/l3-two-pages-1440.png) |
| l3-stop-at-result | 在工具结果处结束本关 | illustration / flow | [全幅](rendered-pages/l3-stop-at-result-1440.png) |
| l4-intro-components | 新能力按轮次开放 | motion / unlock | [全幅](rendered-pages/l4-intro-components-1440.png) |
| l4-intro-task | 同一回路，适应不同页数 | motion / tasks | [全幅](rendered-pages/l4-intro-task-1440.png) |
| l4-intro-idea | 数据与执行，是两条线 | motion / loop | [全幅](rendered-pages/l4-intro-idea-1440.png) |
| l4-layers | 分别查看“数据”和“执行” | video / loop | [全幅](rendered-pages/l4-layers-1440.png) |
| l4-two-kinds | 有数据，还要轮到它执行 | illustration / compare | [全幅](rendered-pages/l4-two-kinds-1440.png) |
| l4-append-inputs | 保留完整响应与工具身份 | motion / history | [全幅](rendered-pages/l4-append-inputs-1440.png) |
| l4-round-one-end | 第一轮结束在消息组 | illustration / flow | [全幅](rendered-pages/l4-round-one-end-1440.png) |
| l4-round-two | 第二轮继续原消息，不重读网页 | motion / flow | [全幅](rendered-pages/l4-round-two-1440.png) |
| l4-round-three | 第三轮接上真正的回边 | motion / loop | [全幅](rendered-pages/l4-round-three-1440.png) |
| l4-live-loop | 一次节点可以执行多次 | illustration / history | [全幅](rendered-pages/l4-live-loop-1440.png) |
| l4-exit | 无请求出口才是正常结束 | motion / loop | [全幅](rendered-pages/l4-exit-1440.png) |
| l4-budget | 预算是护栏，不是循环次数 | illustration / compare | [全幅](rendered-pages/l4-budget-1440.png) |
| l4-variable-pages | 页数变化，回路保持 | motion / tasks | [全幅](rendered-pages/l4-variable-pages-1440.png) |
| l4-card-shape | 卡片保留本次来源与类型 | illustration / json | [全幅](rendered-pages/l4-card-shape-1440.png) |
| l5-intro-components | 能力随五轮逐步接入 | motion / unlock | [全幅](rendered-pages/l5-intro-components-1440.png) |
| l5-intro-task | 交付 A/B 已有双作品 | motion / sessions | [全幅](rendered-pages/l5-intro-task-1440.png) |
| l5-intro-idea | Session 容纳多个 Run | motion / sessions | [全幅](rendered-pages/l5-intro-idea-1440.png) |
| l5-create-ab | 先准备两个独立会话 | video / sessions | [全幅](rendered-pages/l5-create-ab-1440.png) |
| l5-session-run | 切换查看，不等于停止 | illustration / sessions | [全幅](rendered-pages/l5-session-run-1440.png) |
| l5-save | 第二轮保存完整消息 | motion / history | [全幅](rendered-pages/l5-save-1440.png) |
| l5-load | 第三轮把历史送进实际请求 | illustration / flow | [全幅](rendered-pages/l5-load-1440.png) |
| l5-supplement-timing | 补充在当前 Run 的边界生效 | motion / history | [全幅](rendered-pages/l5-supplement-timing-1440.png) |
| l5-supplement-proof | 待处理与已生效分开看 | illustration / compare | [全幅](rendered-pages/l5-supplement-proof-1440.png) |
| l5-queue-boundary | 下一任务进入新的 Run | motion / sessions | [全幅](rendered-pages/l5-queue-boundary-1440.png) |
| l5-queue-explicit | 模板不自动提交，排队不立即执行 | illustration / compare | [全幅](rendered-pages/l5-queue-explicit-1440.png) |
| l5-recovery | 接回原 Run，与手动新 Run 不同 | motion / compare | [全幅](rendered-pages/l5-recovery-1440.png) |
| l5-budgets | 每个 Run 都有自己的预算 | illustration / compare | [全幅](rendered-pages/l5-budgets-1440.png) |
| l5-deliver | 只确认已有作品，不再生成 | illustration / sessions | [全幅](rendered-pages/l5-deliver-1440.png) |
