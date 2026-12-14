# 整体整改前的只读事实

2026-11-02。基线4d724747b0407a8de47992ca59e1ff4e35a16d22，工作树C:/Users/23985/Documents/ChatGPT/.agent-learning-worktrees/canvas-onboarding-task。以下路径均相对该树。两个调查者均Astra xhigh，只读；未运行产品测试/服务或真实请求。

## 五关教材

| 关卡 | 真正新增组件/能力 | 建议入场编排 |
| --- | --- | --- |
| L1 | 本轮用户消息、LLM Call、实际输出 | 3组件页＋任务＋核心＝5页 |
| L2 | 历史消息、系统提示、消息组装 | 3组件页＋任务＋核心＝5页 |
| L3 | 工具定义、Tool Use | 2组件页＋任务＋核心＝4页 |
| L4 | 历史回传、是否有工具请求、循环历史；第1/2/3轮分别解锁 | 3组件页＋任务＋核心＝5页，介绍不代替逐轮解锁 |
| L5 | 会话保存、载入、读取运行中补充、下一任务；第2–5轮分别解锁 | 4组件页＋A/B会话功能页＋任务＋核心＝7页；A/B是按钮功能，不冒充可拖组件 |

前四关组件注册表packages/capabilities/src/teaching.ts:12；L4现行分轮apps/web/src/workspace/loop-teaching.tsx:19；L5packages/levels/src/session-control.ts:83。L5的session.control是通关后奖励，state.write属于继承循环，不列为入场新组件。建议共26页，具体总体计划尚未交付批准；停止/恢复留详细专题，不再增加一个必读功能页。

任务介绍须依据当前代码而非旧教学页：L1为1轮教学＋2题；L2为4轮真实问答手动累积历史＋3题（保留Python条件、覆盖时长/频率、迁移SQL，纯JSON）；L3为1轮＋2网页题，每题1次模型请求与1次网页执行，无二次总结；L4为3轮搭回传/分支/循环＋2/3页知识卡题，真实回边/来源/JSON；L5 A/B分别算术/条件分支共5轮，最终检查各自已有练习与最终自测卷组合1/1，不能再生成一遍交付。来源packages/levels/src/canvas-tasks.ts:21、compose-messages.ts:6、session-control.ts:147以及现行loop-teaching.tsx。

## 教程扩页与媒体

硬编码修复点：apps/web/src/tutorials/schema.ts:17的intro.length(3)；播放器“三步认识”、Gate“读完三页”；生成器introRevision:1；catalog测试固定[3,3,3,3,3]/64页；清单15/64/163计数；tests/integration/canvas-onboarding-gate/read-tutorial.mjs:11读取助手。

进度逻辑apps/web/src/tutorials/progress.ts:23已按数组长度工作；独立agent-learning-tutorial-progress-v1库按workspace/origin/level/introRevision隔离。新增必读版本可用revision2，旧记录保留，业务草稿/成绩/Run无需迁移清空。只改contentVersion不会重新必读。保持实际可见才记页、最后显式开始、隐藏停止、保存失败透明、L5活动/恢复/未保存时延后等已有边界。

现有6段WebM、7处视频使用、163素材、3,420,213字节。来源是浏览器CDP录制真实产品renderer，正式Windows包负责播放/截图验收；不得把原素材宣称为原生录制。无需无故扩大成必须全量重录原生窗口；按最终UI变化逐片判定重录范围，保留未改素材真实来源提交。

连接片必须重录：record-ui.mjs:40仍从外部共享设置进入，镜头X固定800；focus-recording.py:9裁640×360。新片需完整包含字段标签/值/key区/保存或绑定按钮；镜头按目标区域测量而非固定裁切。检查首帧、填写中、保存完成及窄窗口；poster从最终片取，离线播放/循环/隐藏停止/失败回退继续验证。make-manifest.mjs:20须保留各片准确来源与hash。

## 连接范围：两个方案的真实差别

共享方案：把CanvasCredentialPanel直接嵌到ComponentDetails，删除跳回关卡公共面板的步骤，保留现有一个controller/binding/凭据协议。应说明同绑定组件共同生效，不能假称每实例独立。

独立方案：现有CanvasGraph.bindings、SolutionSpec.bindings均支持数组；每个llm.call.config.bindingId独立指向非秘密endpoint/model/options。compiler.ts:153按节点binding查找；server credentials/index.ts:15的vault已按sessionId/bindingId管理generation/origin；canvas/service.ts:118 Run请求已支持多个bindingRefs。无需重写运行调用协议。

实际单连接假设集中在：

- CanvasWorkbench.tsx:177只持有一个controller、选择首个binding；:245为全部binding填同一generation。
- component-details/configuration.ts:19仅更新节点config，独立选择应原子提交实例bindingId与对应graph.bindings配置，保持锁与文档身份校验。
- application.ts:111/388每session一个selectedConnections；:551私有恢复用最近选择，desktop/bridge.ts:75及DesktopWindow.cs:159恢复不带目标bindingId。需端到端目标绑定身份，不能只增加下拉框。
- connection-controller.ts:111换地址/服务商、取消remember、revoke混合删除保存记录。独立复用后“当前组件解绑”和“忘记保存连接”必须分开，防止误删其他组件使用的记录。
- DesktopWindow.cs:31、208–248导入pendingImport/importedCredential单槽，多controller会使旧opaque token失效。要定义集中引用生命周期或按目标/token存储，不复制控制器后忽略此问题。
- canvas-session.ts:13、SessionConnection.tsx:29只继承/恢复首个连接；独立方案应继承每个binding非秘密映射。L5 preflight和后端本已逐binding核对凭据。

三种身份应分开：nodeId当前组件；bindingId当前图内模型参数与会话授权；DesktopConnection.id保存连接文件。现有canvas-connection-metadata.test.ts:4已确认文件id/provider可以不同于bindingId。加密文件DPAPI格式本身支持多连接，无需清空或改写个人密文。

## 数据保留与证据身份

packages/authoring/src/canvas.ts:142 methodHash包含完整graph.bindings、节点bindingId、参数、能力、limits等；key/generation/保存连接名称不进入hash。新增甚至未引用的binding也改变hash。不得在读取旧图时自动拆共享binding、重命名或清理未用binding；旧草稿、通过图、Run和成绩原样保留。独立方案可在用户首次改单个实例连接时再分离，属于新语义编辑；新实例使用稳定独立ID。非秘密保存项映射可增量补充，不替用户猜同参数的多个账户。

运行会要求图内全部bindings有有效refs，保存连接库不能塞进graph.bindings。按当前binding取得真实generation，不伪造持久迁移值；失效只影响对应绑定。旧成绩按方法保留，新方法读取自身成绩；L5configurationFingerprint同样包含solution/program bindings/limits，参数或binding改变需新材料，旧报告保留。

多LLM现有测试复制相同binding配置，不算多账户/并发恢复已验证。本次独立方案应覆盖同保存项不同目标binding、不同保存项相同参数、异步恢复乱序、撤销隔离、旧共享图与L4→L5多binding等反例。

连接范围已由用户明确选择“各组件独立选择连接，可复用已保存连接（推荐）”。整体计划采用独立方案；共享方案仅保留为现状对照，不是待选项。
