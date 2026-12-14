# 箭头与第一关教学：预览阶段记录

2026-11-02。用户明确要求先完成箭头与第一关教学内容的可交互预览，再制定整体整改计划。第一版之后用户回复“可以，这版不错，但可以每个组件一个介绍页，对组件进行详细的说明。”，已认可视觉方向并要求拆分组件页。本文件是事实和预览边界记录；当前完整计划见plan-manifest.json及implementation-plan.md。用户随后明确批准整体v1.0.0，批准记录位于manifest；不改变上一任务的批准/交付状态。

## 最新基线

- 最新已交付候选：4d724747b0407a8de47992ca59e1ff4e35a16d22。
- 工作树：C:/Users/23985/Documents/ChatGPT/.agent-learning-worktrees/canvas-onboarding-task。
- 旧任务canvas-onboarding-refinement处于ready_for_user_merge_decision，master仍不是最新产品。后续计划重新核对HEAD与用户新增变更。
- 本轮未修改产品代码、运行产品服务、读取个人profile或调用真实模型/网页工具。

## 用户本轮明确纠正

1. 箭头仍不满意；预览应展示与端口配合的实际线条，而不是只给文字规范。
2. 模型连接配置应在LLM Call组件内部，不能要求学习者去独立关卡配置。
3. 连接教学的位置与内容应跟随此入口；演示不能裁掉配置区域。
4. 入场顺序仍是新增组件及功能、本关具体任务、核心思想；不能把详细操作塞进入场页，也不能只写空泛口号或过少的任务说明。
5. 本次先做第一关样例与接线预览，视觉/内容确认后才定整体整改计划。

## 只读核查结论

第一关是空画布，开放本轮用户消息、LLM Call、实际输出三类组件。教学1轮默认输入“用两句话解释什么是 Agent。”；先运行和评测，通过后开放2道验收题。固定输入分别是“用两句话向初学者解释什么是 Agent。”和“给初学者列出开始学习 Agent 的三个简短步骤。”。两题保持同一方法；检查可见接线、恰好一次完整模型调用、完整非空实际输出，不要求固定答案；停止、未完成及length截断不能通过。

来源：最新工作树apps/web/src/workspace/CanvasWorkbench.tsx:27；packages/levels/src/canvas-tasks.ts:21；apps/server/src/canvas/service.ts:107及240；packages/evaluation/src/canvas.ts:35及53及89。

当前LLM配置弹窗仅显示共享连接和“打开共享连接设置”按钮，仍跳回关卡公共面板。连接字段为服务商、地址、模型、key及保存/绑定状态；实例本身另有token和请求能力。当前bindingId/连接控制器共享，移动配置UI与允许各LLM独立服务/密钥是不同变更。预览确认入口归属，不偷偷确定后者；整体规划时结合用户期望明确实例与复用边界。

来源：apps/web/src/workspace/component-details/ComponentDetails.tsx:92；CanvasWorkbench.tsx:58、177、367；apps/web/src/components/CanvasCredentialPanel.tsx:23；apps/web/src/credentials/connection-controller.ts:111。当前官方预设代码为https://api.deepseek.com、deepseek-flash，来源packages/integrations/src/model-presets.ts:2；本轮没有重新做官方文档研究。

视频播放器已用object-fit:contain，但源素材相机脚本固定裁为640×360，编码也允许crop。连接演示第5秒现成截图确有上下截断，不能仅改播放器CSS。来源apps/web/src/tutorials/tutorials.css:20、scripts/tutorials/focus-recording.py:9、scripts/tutorials/encode-recording.mjs:7，以及docs/work-products/canvas-onboarding-refinement/g01/tutorials/attempt-1793613790983/l1-connection-fields-phase-5.png。

## 本次预览

主文件：C:/Users/23985/.codex/visualizations/2026/11/01/01a19570-11f6-75b0-a93a-d3e4cf93a110/lesson-one-refinement.html。

- 保持暖色工坊。小尺寸开口箭头在输入圆点前收尾，线从输出端口连续引出；端口嵌入实体边缘，标签位于组件内。
- 可拖动节点、拖弯连线、选择断开后重新拖接；新实例/真实运行图不在预览范围。预览给出接好线的示意，明确实际关卡仍从空画布开始。
- 第二版入场共五页：本轮用户消息、LLM Call、实际输出各自一页，然后是本关任务、核心思想。每个组件页包含放大的组件与数据示例、职责/输入输出/使用或配置说明，底部一句关键提醒。任务页明确教学先运行并评测，通过后再开放两道真实验收题。
- 双击LLM Call直接进入含完整模型连接表单的配置页，保留“本轮详情”。预览仅展示无效示例，不接收真实key、不绑定外部服务。
- 更多教学中的配置操作示意自动播放双击→完整表单→保存；字段与按钮同时可见，标明拟议界面操作示意，不冒充产品录像。正式成品视频需在获批实施后从最终UI重新录制。
- 交互状态只保存在预览宿主；不改真实草稿或成绩。

检查脚本与结果位于同一预览目录check-lesson-one.cjs和lesson-one-preview-check.json。检查覆盖实际浏览器渲染、节点和线条拖动、断开/重接、组件配置、自动演示、1024/736/390/320窗口的溢出检查。截图是预览验证，不声称已验证正式Windows产品或修复现有视频。

用户已认可整体预览方向，第二版落实每组件一页；未要求再次选择视觉风格。用户先前要求所有Owner及进一步委派Astra xhigh继续有效。本轮只有Astra xhigh只读事实调查，无执行Owner。

## 已补充确定的连接边界

用户已明确回答“各组件独立选择连接，可复用已保存连接（推荐）”。整体计划包含各LLM实例独立连接及保存连接复用，不是单纯搬动旧共享表单。

已知事实：图bindings/vault本已支持多binding，单连接限制在UI控制器编排、selectedConnections每session单槽、desktop restore缺目标bindingId、L5只取第一个binding恢复等。独立方案需逐binding引用/恢复，不能仅增加下拉框；saved connection文件ID与运行bindingId应分开，组件解绑不能误删其他组件复用的保存连接。methodHash包含bindingId/endpoint/model/options，key与generation及保存连接名不进入hash。汇总证据见investigation.md。

五关新增组件核查初步结果：L1=3、L2=3、L3=2、L4=3，按每组件一页加任务与核心应为5/5/4/5页；L5有session.save/load/takeSupplements/nextTask四类图能力，A/B新建切换属于界面功能、session.control为最终奖励，不可伪造为入场可拖组件。现有tutorial schema硬锁3页，整体计划须解除该假设并处理独立阅读版本；保留业务草稿和成绩。
