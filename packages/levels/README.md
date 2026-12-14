# 正式课程与关卡包

公开入口 `src/index.ts` 提供 `getCourse/getLevel/getTeaching/getHint` 与 `createLevelCatalog(packages, metadata)`，只包含公开数据。当前产品0.4.0、课程1.2.0，旧level/view/resource版本保持。生产集合为connect-model、compose-messages、call-tools、build-loop和session-control；第六至九关不注册空壳。

后端入口 `server/index.ts` 提供 `getExecutionProfile/validatePackage/createCourseRegistration`。不得从浏览器导入此入口。Judge 函数只保存在后端注册；快照保存公开规则与真实案例/依赖内容，不存 Judge 源码或隐藏答案。内容的 SHA-256 指向随快照携带的实际资料。

`BackendLevelPackage` 将 public、profile、environment、judge 与 resolveCases 组合。`createCourseRegistration({packages, capabilities, views, tools, metadata})` 始终执行正式内容验证，支持 G02 在测试文件内注入完整局部包、注册能力/工具/环境/判定；测试来源仅由局部 profile 和测试应用装配指定，不能通过生产 HTTP 参数改变。生产使用默认工厂，不读取测试入口。

第一关的模板是严格 SolutionSpec，两个结构占位符只为满足共享 manifest 的严格 schema。正式 main 在打开初次草稿时经 initializeCourseDraft 把它们变成实际空字符串，先保存成功再显示；不会把默认可调用地址/型号藏在视觉空字段背后。草稿可以不完整，执行前必须通过三项配置校验及严格编译。思考开关不开放：N04 对正式 DeepSeek Flash 在传输时固定关闭，第一关通用 binding.options 保持空对象，因此兼容服务不会附带未经验证的供应商参数。

首关 input 必须是 task.prompt 与单条相同 user 消息；不能夹带 system、历史或额外 task 字段。服务端按 Unicode code points 检查 2,000 上限，可信骨架固定单次模型/512 tokens/60 秒，允许 purpose 只有 evaluation。每次点击直接进入 1/1 评测，不发探测或另一条判定请求。

首关 Judge 将完整、同一次、唯一模型调用的非空回复判为 success，length 同样成功并给出提示；空文本为 failure，运行中/停止/超时/断连为 inconclusive。证据来源真实性、原始 runner receipt 及快照同次编译由既有 N04/N05/G01 边界保证，关卡不另建内核。

## 下一关接口

N08 已提供自己的 PublicLevelPackage 与 BackendLevelPackage，并加入公开 publishedPackages 与后端默认 packages 列表；只注册真正发布的包。`compose-messages` 的先修为 connect-model，`starter.imports` 用 `{fromLevelId:'connect-model', select:'modelBindings', capabilityRefs:[]}` 导入非敏感已通过配置；可用能力/奖励以版本 ref 明示。model binding ID 为 `model`，llm.call@1.0.0 为首关奖励。后关保留自己的骨架和能力上限；独立 CredentialSession 管理 key，不从前关快照读取 key。

N06 已有 import 兼容与草稿优先策略：旧关重玩不覆写后关。N08 已按本关卡片扩展 `apps/web/src/levels/course.tsx` 的初始化、渲染、发送准备及可信 resolveCases；前三轮 teaching、第4轮 evaluation 的同次响应边界仍按 G01/N05。首关 navigation 仅在实际下一关存在时提供入口。

`WorkspaceApp` 新增 initializeDraft、initializeConversation、validateStart 可选扩展，继续复用同一个 IndexedWorkspace/CredentialSession/RunObserver。配置教学展开不会卸载字段；通过后的快照/进度/奖励仍由 N06 的 applyCompletion 一次事务处理。

## 验证

`pnpm exec vitest run packages/levels` 覆盖正式注册引用、版本、先修环、投影、purpose/input 与应用组合判定；`pnpm build` 后 `pnpm exec playwright test --config tests/integration/n07/e2e/playwright.config.ts` 使用独立 headless 浏览器、生产 bundle 与真实本地 HTTP/SSE，只有外部 wire 为明确 test。`node tests/fixtures/n07/check-production.mjs` 核实正式生产路由/图片与前后端代码边界。所有测试入口均未被生产模块导入。

## 第二关与 N09 接缝

`createComposeMessagesPackage()` 提供正式第二关。前三轮只允许 teaching，第 4 轮只允许 evaluation；一次点击走同一模型/内核/TaskAttemptRunner，判定不额外调用。`LearningPlanSchema/parseLearningPlan` 为卡片与后端 Judge 共用的公开结果规则，Judge 函数仅在 server 入口。消息按 input.messages 原样进入 messages.build 的 provided 模式；结构与角色是教学引导，不是额外硬评分。

`task` 只保存 prompt 与 round；system 已在 messages 中，不能重复放入 task（内核的 maxInputCodePoints 计算任务字符串总量）。system/user 各 2000、总内容 24000 Unicode code points、1024 tokens/60 秒由可信 profile 与内核实际执行；超限零调用且不裁历史。

`apps/web/src/levels/compose.tsx` 在本关 `editorState.fieldValues.composeState` 保存可恢复尝试记录（发送前 ConversationRevision、角色、runId、发起时 auto 值、已确认完整回复及 applied 标记）。当前可变对话仍用同一 IndexedWorkspace.conversation 与 revision/generation CAS，不把历史写入 SolutionSpec。追加复用 appendCompletedPair，runId 与 `${runId}-user/assistant` 去重；恢复复用 restoreConversation，先 stop 再递增 generation。

WorkspaceApp 的可选 `onRunStarted/runAction/hiddenSlots` 及扩展上下文是课程 UI 接缝；本关仍只有一个 RunObserver/存档/凭据实例。stop 在 HTTP handle 等待窗口用 launch generation 取消返回的真实 handle；评测 handle 已有而 runId 未公开时按 evaluationId 取消，从返回报告保留 run 记录。后续迟到结果只属于原尝试。

第二关通关后一次性解锁 autoHistory，更新后续草稿的 messages.config.autoHistory 与 editorState.autoHistoryEnabled；第四轮原被测快照仍保留 false，不回填该次回复。开关变化只影响之后启动的请求，完整错误答案可入，partial 不入，不补旧、不自动运行。

N09 增加 call-tools 包并注册自己的 view。starter.imports 可分别指定来自 compose-messages 的 modelBindings 和 messageStructure（capabilityRefs=[]）；保持自己的工具骨架和固定任务，不复制 composeState、ConversationRevision、Python system/history/currentInput。消息能力奖励是 messages.build@1.0.0，model bindingId 仍为 model。N06 的 messageStructure 导入只复制匹配消息节点的已允许配置槽，排除练习内容；原通过快照的 autoHistory 可能为 false，因此第三关应按“能力已解锁、本关固定输入模式”的语义初始化其后续偏好，不能假称快照原配置为 true。

第二关验证：`pnpm exec vitest run packages/levels/tests/compose.test.ts`；生产 bundle + 真实后端隔离浏览器：`pnpm exec playwright test --config tests/integration/n08/e2e/playwright.config.ts`。确定性 wire 只在 tests/fixtures/n08，真实完整四轮留 R01。

## 第三关与后续版本接口

`createCallToolsPackage()` 在同一正式注册中提供 call-tools。`callToolsInput` 每次只构造第三关 system/user，不传 ConversationRevision 或此前工具对话。`starter.imports` 从 compose-messages 选择 modelBindings 与 messageStructure；消息节点 `mode` 是允许导入的配置槽，本关仍使用自身 messages → llm.call → tools.requests → tools.execute → finish 骨架。自动历史能力偏好为已解锁，本次输入模式始终独立。

工具名 read_webpage、url:string、required:[url] 为工具执行契约。页面从空用途/空参数说明开始，让学习者填写并亲手选择类型/确认必填；确认状态保存在本关 toolState。用途、参数说明同步进模型声明、工具绑定与执行预检配置，schema 不含任务 URL 实际值。第一次选择不发请求。URL 由模型生成的 arguments 提供，程序不补齐、修复或覆盖。完整模型响应后，共享 tools.execute 对整批请求预检，多调用全部零执行。

私有判定使用同次模型/工具来源与 callId、tool_call_id，校验 requestedUrl 与课程固定 URL（不丢 path/query），允许受控重定向且标题/正文非空。普通模型文字单独呈现，不参与来源证明。模型因 length 结束、时间或体积超限为 failure；明确外部中断或主动停止为 inconclusive。N03/N04 的终态锁存和 N05 的证据真实性边界不在关卡实现内重写。

`apps/web/src/levels/tools.tsx` 使用原 LevelEditorContext、存档与 RunObserver；不另建运行器。实际声明与输入、完整模型响应、网页结果按 runId 留在本关草稿 toolState.attempts，内容从后端固定引用读取并核对 digest/身份；失败与迟到结果不写入历史或旧通关快照。回看选中的原 run 显示其原定义和结果；刷新可读本地已存结果。通过后仍由 N06 的同一事务保存实际 EvaluationSnapshot，包含定义、非敏感绑定、消息结构与来源证据，并解锁 tools.requests、tools.execute。没有追加 tool 消息或返回模型的控制边，因而没有总结调用。

本版本结束页有继续尝试、回看记录、返回课程；没有第四关或自由运行入口。正式独立验证资产在 `tests/fixtures/n09`、`tests/integration/n09/e2e` 与 `packages/levels/tests/tools.test.ts`。真实付费探针必须明确传凭据绝对路径与本节点预算，并先使用 `--preflight`；它只用生产工厂和 deepseek-flash，一次有界请求、无自动重试，`--max-cny` 是任务授权记录而不是服务商账单硬封顶。
