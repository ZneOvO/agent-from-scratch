# n04-session-layout handoff

基线 `0abec2d81ed88aeb3765e7b0dfc732e834a0f165`，分支 `codex/canvas-teaching-n04-session-layout`。生产仅 gate.css 第二 selector 一行收窄，保留图形工作台的满高 fieldset，排除 L5 的空 fieldset；无 JS/controller/Session/data/media/计划改动。最终 commit 与 clean 状态见交付消息。

真实 headless renderer 15 组通过：1440×900、1366×768、1008×661；L5 空 fieldset 高度由旧 CSS 的987.797变为0，工作区 top211.984、状态 bottom372.813，scrollY=0 即可见。L1–4 四个关键容器旧新矩形完全一致，底栏均在首屏。旧 CSS 用基线文件的临时 stylesheet 在同一产品 renderer 上重现，随后移除；不是伪装的独立旧构建或原生截图。

作为 n05 原 Owner 已核两条 L5 视频：录前均真实点击全屏，fixed/inset:0 的内部布局不受外部空兄弟占位影响。实际 Session/内核入口/模型表单三组全屏旧新矩形深等，视频 SHA256 与基线及 manifest 一致。因此无需重录，不改其真实旧来源或 verified 记录。

构建、15组renderer、7相关测试、局部lint、diff check全部 exit0。可复现脚本、命令、source/hash及限制入口：`docs/work-products/canvas-teaching-content-refinement/n04-session-layout/README.md`；索引 `evidence-index.json`。大证据 `D:/CodexTaskData/canvas-teaching-content-refinement/n04-session-layout/`。先修fixture经实际执行/评测；全部26页通过UI真实阅读；未伪造Run或完成阅读标记；真实模型/网页0。

3197已按本节点PID/命令行停止、无监听。未跑full check/native/package，不触3210。g01需合入后重新构建正式ZIP并复验受影响的L5普通流首屏与L1–4/全屏边界；既有不受影响的原生媒体/DPAPI证据可保持。提交clean后本树冻结停止写入。
