# n04 · 第四关正式接入与恢复交接

## g01 配置事件返修（基于0c30b02）

修复正式UI选择6实际保存4：不再在排队updater内读取DOM事件。次数/checkbox同步捕获值；两文字框同步捕获每个字符并缓冲到保存队列清空，防止受控props回滚连续键入。未改后端、费用gate或真实配置继承。

新证据在 `docs/work-products/level-04-build-loop/n04/config-repair`（旧产物保留）。修复前UI反例已保存；修复后定向browser覆盖2/6持久化、Tab/刷新保持、endpoint/model逐字pressSequentially、autoHistory true/false同步到editorState及solution、实际POST值与编译rules一致。完整三轮用例UI选6，实际evaluation.fixedInput及冻结execution-profile.limits均为6。无真实模型调用或真实密钥读取；typecheck、受影响lint、build及两项正式browser验证，未重复全仓检查。详见该目录verification.md。

固定 base：`e68da1f6751b23a07b46f0615913c47ce71eb04b`。唯一工作树 `level04-n04`，没有真实供应商调用、密钥读取、生产第五关或后端执行器修改。所有测试使用明确的 deterministic fixture；正式供应商验收仍由 g01 完成。

## 正式路径

`WorkspaceApp` 在第三关通过后开放第四关，`LoopWorkspace` 常驻 controller，复用课程目录、功能面板、日志、全屏与奖励布局。详细图在功能面板，172px 左列仅作模块入口；1440 并排、全屏及420/390重排有实际 React 截图。第一轮仅显示所需4个组件，第二轮聚焦恢复消息/继续调用，可主动展开已有组件；第三轮完整图不显示无作用的展开控件。熟悉度选择使用 teachingVisit 持久化。

三轮使用公开 n02 helpers：第一轮保存实际工具批次；第二轮精确使用第一轮输出 history/sourceRunId；第三轮每次启动/重试创建新的任务修订。通过 `buildLoopRules(round, selected)` + actual fixedInput 编译预览，与执行选择的2–6次数一致。缺线草稿可保存，编译错误阻止启动，没有自动补线。普通自动历史不添加工具批次。

`loop-evidence.ts` 从受控 content API 读取每次 requestRef/resultRef，核对 run/content ID、digest、长度、MIME 并重新计算 SHA256，校验请求/响应、tool_call_id 和页面 callId。UI 显示逐次模型/逐项工具、content:null、原助手 tool_calls、回传完整 messages、最终 JSON及来自实际网页结果的可信标题。缺失或损坏证据明确报错，不伪造来源。

`loopActivities` 只处理当前活跃 live run 的真实 node.started/completed事件，按 nodeId/activationId提供 `LoopEditor.activities: Readonly<Record<string, readonly string[]>>`。终态、停止、恢复均清空。观察旧尝试期间传入其固定图，结束后恢复当前草稿；图标不另建调度。延迟的 model/tool HTTP 浏览器验证及截图见产物。

## 持久化与并发边界

- IndexedDB v2仅增加 loopAttempts 表；已含 draft/conversation/progress/snapshot 的 v1升级保存原字节。独立测试覆盖。
- `saveLoopHead` 单事务写 draft、conversation revision/head、可选 before attempt，双头 CAS及generation校验；任何失败保留全部旧头。attempt更新仅追加身份、证据、终态，before永不重写。
- controller串行队列保存函数式 patch。图差量按 inputs/config字段及控制出口合并；过时 props遇已改变的相同端口会拒绝并提示明确更换，不能静默占线。editorState也仅合并本次改变的呈现字段。
- start从首个await前建立准备barrier；已提交的存储头先同步再判断取消，以便restore使用正确CAS。启动API句柄、旧内容迟到finally都按promise身份清理。
- stop复用同一进行中promise，等待准备与handle→取消并等待run/evaluation终态。restore全程锁住编辑/启动，等待队列后单事务恢复完整solution/bindings/config/editorState/conversation，生成新revision/generation。失败不形成半图半历史。
- edit/advance/replay/请求/内容出口检查epoch及run身份。旧证据可补充旧attempt，但不覆盖恢复后的活跃视图。刷新不自动请求模型或读取key；可以手动重新绑定与重读旧记录。

## 通关与选择性导入

第三轮只用同次evaluation的passed报告调用现有applyCompletion，存储成功后才显示奖励，evaluationId去重。奖励图、绑定、配置来自实际完成快照；限制直接读冻结 dependencies/resource `execution-profile/build-loop` content.limits，缺失明确无法读取，不重建历史预算。

`importCompletedLoop(snapshot, targetManifest, draftId?)` 返回新draft和空conversation：使用实际通过solution创建tool.loop奖励，按目标自己的公开rules编译，保持绑定引用；不带原历史/知识卡/凭据。测试专用接收manifest的不同预算6证明继承边界；生产目录仍四关。

## 验证与交付边界

见 [验证索引](../../../work-products/level-04-build-loop/n04/verification.md)。完整要求的单测/集成84项通过；最后局部修复再次跑13项controller/持久化用例、typecheck和正式browser。n09旧第三关3项通过；旧workspace/layout10项通过，保留原有1项native OPFS预先skip（并非本节点新跳过）。早期夹具的course/product旧常量与base共享协议不兼容，已只改用VERSIONS，保留原机制断言。旧release验收脚本未修改。

无上游阻塞。已知限制：全图在窄屏纵向很长，提供逐轮聚焦和全屏；导出完整图截图仅供结构核对，首屏/关键节点截图另列。Vite仍给出大于500KB chunk提示，构建成功。既有native OPFS headless验证不在本次重新启用。

计数说明：84项完整套件包含上述13项，13是后续定向重跑，不能相加称97项。OPFS skip沿用原测试注释的历史原因：headless-shell访问原生handle退出，完整headless Chromium当时无法启动；本节点没有重测或确认该历史环境限制仍存在，也没有新增skip。

g01运行旧套件请显式设置 `WORKSPACE_EVIDENCE_DIR=docs/work-products/level-04-build-loop/g01/workspace`；n09用 `N03_EVIDENCE_DIR=docs/work-products/level-04-build-loop/g01`（实际输出其N09子目录）。本节点当前记录分别在 n04/regression/workspace、n04/regression/n09。正式level04用例默认写 n04/browser；g01请设置 `LEVEL04_EVIDENCE_DIR=docs/work-products/level-04-build-loop/g01/browser` 避免覆盖本节点证据。
