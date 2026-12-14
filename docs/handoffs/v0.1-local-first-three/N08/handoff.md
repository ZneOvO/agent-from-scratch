# N08 交接：第二关四轮消息教学

状态：节点规定实现与自验已完成，待 Manager 验收。

分支：codex/v0.1-local-first-three-N08。

工作树：C:/Users/23985/Documents/ChatGPT/.agent-learning-worktrees/v0.1-N08。

node_base_commit：5fc8727460da4113f979ac3a94964a6b2df15d5e。

result / 实际被测 SHA：70686ccae94065b62a14975c63a989871051cea7。其后仅提交交接与证据，不改被测实现。

## 交付

正式 compose-messages 公开关卡包、教学与三级提示、私有 Judge、课程注册和页面均接入同一个 N02/N03/N04/N05/G01 调用链。首次模型配置来自首关实际通关快照，初始 system/history 为空，第一轮真实调用建立历史。界面有角色选择、手动追加、历史编辑排序、完整消息预览、正式代码/SourceMap入口、四轮操作、任意尝试恢复、计划卡片与原始回复、通关奖励和自动历史开关。

第 1–3 轮只能 teaching，完整非空文本允许继续，永不产生通关成绩。第 4 轮直接一次 evaluation，服务端 Judge使用该次唯一完整模型回复，无重复生成、评分模型或 existingRunId 公共字段。判定共用公开 LearningPlanSchema：goal trim 后忽略 ASCII 大小写等于 Python，数字 3/30 不强转，activities 恰好三项 trim 非空字符串，额外字段忽略；整段 trim 后直接 JSON.parse，围栏/补全/修复均不支持。

system 与新 user 各 2000、总内容 24000 Unicode 字符、1024 tokens、60000 ms 均实际生效。task 仅含 prompt 与数字 round，避免重复放 system 而侵占 maxInputCodePoints；实际 messages 与 ConversationRevision 保留完整 system/history/currentInput。

## 历史与取消边界

- 当前历史仍在 N06 IndexedWorkspace 的 ConversationRevision；每次发送前的版本、角色、非敏感 bindings、runId 与发起时 auto 值在第二关 draft.editorState.fieldValues.composeState.attempts 留档，不写入 SolutionSpec。
- 手动/自动均复用 appendCompletedPair，runId + 消息 ID 去重；默认消息 ID 为 runId-user / runId-assistant。只有完整非空文本对可入历史，完整错误 JSON 也可入。部分回复留运行轨迹，不能推进教学或进入历史。切换开关不回填旧记录、不自动调用。
- restoreConversation 先调用 stop，再从当前 generation + 1 写新版本，恢复所选尝试的发送前 system/history/currentInput 和角色。旧记录保留；旧 generation 的迟到追加由相同 CAS 边界拒绝。
- HTTP start handle 尚未返回时，stop 标记 launch generation，等待该真实 handle 返回并取消后才允许恢复。已有 evaluationId 但首个 GET 尚未让页面看见 runId 时，stop 按 evaluationId 取消，并从取消报告保存真实 run 记录。刷新恢复的活动非评分 run 同样登记 activeRun 引用。取消失败会提示且不假称已恢复。取消后的报告/部分轨迹沿原 RunObserver 保存。
- 通关后才一次解锁 autoHistory 并默认开启，写之后草稿的 messages.config.autoHistory 与 editorState.autoHistoryEnabled。原被测快照保留第四轮提交时的 false；不把刚通过的旧回复补入。每次 attempt.auto 固定于发起时，运行中改开关仅影响未来请求。

## N09 接缝

新增 call-tools 的公开/后端包，并加入 publishedPackages、默认 createCourseRegistration 和对应受信 view。模型 bindingId 仍为 model；第二关奖励是 messages.build@1.0.0。

starter.imports 从 compose-messages 分别选择 modelBindings、messageStructure（capabilityRefs=[]）；模板保留第三关自己的工具骨架与限额。N06 导入器仅拷贝允许配置槽并排除 system/history/messages/currentInput/prompt 等练习内容；不得拷贝 composeState、ConversationRevision 或 Python 历史。

第二关原通过快照的 autoHistory 可能仍为 false，第三关应根据“该能力已解锁，但本关每次构造自身固定工具任务”的设计初始化其后续偏好，不能伪改第二关快照。按契约 §8，第三关不把该偏好解释成自动带上前关对话或自动工具回传。

WorkspaceApp 提供可选 runAction、onRunStarted、hiddenSlots 与上下文 view/stop/flushConversation/adoptConversation；继续复用同一存档、凭据和观察器。course.tsx 是课程专属入口。packages/levels/README.md 记录完整接口。

## 验证与范围

固定结果上标准 pnpm check：267/267，lint/typecheck/build 通过。第二关新增 12 项正式模块执行和判定检查，包括 2000/2000/24000 精确边界不裁剪、超限零调用、第四轮一次请求与不可变快照。隔离浏览器为两个完整场景，覆盖四轮、手动/自动去重、开关只影响未来、完整错答案、partial、任意旧轮恢复、两种 pending-start 窗口、刷新和窄屏。真实生产 host/课程/教学/前后端边界另有本地探针。

详见 [verification.md](../../../work-products/v0.1-local-first-three/N08/verification.md) 与相邻日志/截图/JSON。确定性 wire 在 tests/fixtures/n08，未进入生产 bundle。

真实模型请求 0、费用 0，未读取用户 key；按节点卡将真实完整四轮留 R01，不能宣称已验收。没有修改根依赖/锁文件、共享 contracts、内核或真实模型适配语义。N06 原生文件权限清单不重复不豁免。
