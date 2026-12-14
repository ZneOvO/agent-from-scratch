# 22 主题覆盖

全部 26 入场 + 57 详细页的最终文案、图目的、真实端口、分轮开放、任务对照和截图路径见 content-audit.json / page-media-map.json。83 页均实际渲染，11 张联系表见外部 pages-reviewed 目录。

| 主题 ID | 页 ID | 对照结论 |
| --- | --- | --- |
| get-api-key | l1-key-route, l1-key-secret, l1-key-balance | 仅官方公开资料；登录后未核实画面明确标为流程示意。401/402/429不混同；不承诺免费额度。 |
| model-connection | l1-connection-fields, l1-connection-preset, l1-connection-storage, l1-connection-reuse, l1-connection-status | 当前 LLM 实例内已保存/新连接；四字段、独立复用、记住/导入/解绑、配置/绑定/文件保存阶段分清。保存不调用模型。 |
| canvas-connect | l1-canvas-drag, l1-canvas-ports, l1-canvas-delete | 拖出预览尚未创建；画布内放下才创建；类型相同 socket 接线，明确删除与一步撤销。 |
| run-read-evaluate | l1-run-stages, l1-run-details | 完整回复接到实际输出；本次 Run 的详情和评测，同方法两题2/2；不加精确句数/文风评分。 |
| roles-and-assembly | l2-roles-wires, l2-roles-history | system:text、history:messages、currentInput:text → messages；保留真实角色顺序；移除旧 text 直连。 |
| append-real-history | l2-history-action, l2-history-sources | 前三轮通过后明确追加真实 user/assistant；教学累积历史与正式题预设历史分清。 |
| system-json | l2-json-structure, l2-json-fence | goal、数字频率/时长、恰三项非空 activities；纯 JSON 无围栏，system 写通用规则。 |
| same-method-new-input | l2-input-source, l2-input-general | Python 3/30 → Python 4/20 → SQL 5/25，同图同通用规则3/3。 |
| tool-description | l3-tool-schema, l3-tool-declaration | read_webpage 用途与必填 url:string；声明不执行请求，确认声明不联网。 |
| tool-wiring | l3-tool-ports, l3-tool-request | define.tools → llm.tools；能力在当前 LLM 的实例参数与显示名称；toolRequests 进入执行器，不用 text 代替。 |
| tool-results | l3-result-details, l3-result-proof | results → output.toolResults；URL、原请求 ID、本轮详情与来源相符，文字网址不充当网页证据。 |
| tool-new-page | l3-two-pages, l3-stop-at-result | 两个正式 URL，每题一次完整模型请求和一次成功工具读取；本关止于工具结果。 |
| data-and-control | l4-layers, l4-two-kinds | 真实圆口数据与方口执行分层；视图切换不改图；箭头通过 socket。 |
| append-tool-messages | l4-append-inputs, l4-round-one-end | 原 messages、完整 response、真实 results 三者合并；L1–4 response 类型确为 response，非 L5 modelResponse。 |
| branch-and-memory | l4-round-two, l4-round-three, l4-live-loop | 第2轮用第1轮真实完整消息且不重读；第3轮 initial/update/repeat 和同源 messages 分支，repeat 真回边。 |
| finish-and-stop | l4-exit, l4-budget | true 到工具，false 到输出控制口；最终文本来自 LLM；预算和停止不等于完成。 |
| loop-two-three-pages | l4-variable-pages, l4-card-shape | 同回路两页/三页；cards 唯一主题、非空标题/内容、实际来源和严格数字/布尔项。 |
| session-ab | l5-create-ab, l5-session-run, l5-model-instance | 第一轮仅准备不运行；切到 B 不停 A；每个当前 LLM 有自己的配置表单。 |
| session-save-load | l5-save, l5-load | 第二轮保存完整工具组/普通回复，第三轮显式 load.history 进入本次请求；A/B 分离。 |
| session-supplements | l5-supplement-timing, l5-supplement-proof | 完整响应/工具批次后消费；原 Run 原预算，effectiveCallId 和实际 messages 可核对；提交不等于消费。 |
| session-next-task | l5-queue-boundary, l5-queue-explicit, l5-queue-paused | 第五轮当前配置先跑 exercise，运行时排队 self-test；同会话正常结束后新 Run。异常/刷新暂停，预览模板不提交。 |
| session-stop-recover-deliver | l5-recovery, l5-budgets, l5-artifact-shape, l5-question-answer, l5-public-questions, l5-artifact-limits, l5-deliver | 恢复接原 Run，手动继续新 Run；同时待处理上限非终身额度。完整4题结构/公开题/字段边界分开；第五轮同配置前序+最终双作品确认不生成。 |
