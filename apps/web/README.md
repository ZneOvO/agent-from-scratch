# 浏览器工作区（N06）

正式入口 `src/main.tsx` 仅创建 `HttpApiClient`、浏览器 IndexedDB 和通用界面。没有课程 fixture、测试模型、能力执行器或另一份手写标准方案。`src/index.ts` 是模块装配入口；正式课程、后端路由与课程专属教学由 G01/N07/N08 接入。

## 接入界面

`createBrowserWorkspace()` 共享一份内存 SecretGuard 给 API、作品存储和凭据模块；密钥编辑值存在 CredentialSession 的私有 Map。`WorkspaceApp({services,renderLevel?,prepareInput?,migrations?})` 展示公开课程/关卡、受声明路径约束的参数与步骤、待发送消息、教学、编译诊断/SourceMap/代码、运行/评测、凭据和历史。

- `renderLevel(context)` 注入受信任的关卡专属编辑器。context 包含 level/draft/conversation、editDraft/editConversation 与 services；没有服务端能力。第二关完整教学轮/自动历史解锁、第三关每次重建输入应在专属模块实施。
- `prepareInput(context)` 固定本次输入。默认通用输入是 `{task:{prompt:currentInput}, messages:[system?,...history,user]}`。第三关必须覆盖此方法，不能携带第二关练习历史。启动传严格 SolutionSpec、binding generation refs 和固定 ConversationRevision 身份；Program/规则/判定只由后端选定。
- `SolutionEditor` / `editSlot` 按 `editableSlots` 编辑。带 nodeId 的 path 相对该 NodeSpec，否则相对 solution。中间 JSON 未写完或字段结构不合法时，原始编辑文本放 `editorState.fieldValues[slotId]`，刷新恢复；修正前不能编译旧配置冒充当前编辑。
- 代码与定位全部采用同一次 `api.compile` 返回的 code/sourceMap/diagnostics，编辑方案后代码失效，切换视图/节点选择不让代码失效。未知执行版本不能通过严格启动 schema。
- 通用消息卡片可编辑 user/assistant 历史和当前输入。`appendCompletedPair` 仅接受完整文本并按 runId/messageId 去重；调用方必须固定“发送时是否启用自动历史”，不补旧回复。`restoreConversation` 先 await stop，再生成新 generation；CAS 防止旧完成回调写入新历史。
- 通用 UI 只根据正式 EvaluationReport 调用 applyCompletion；run.completed 不解锁。评测过程中继续编辑不会影响已提交方案。第二关解锁自动历史偏好应在通过后另行 editDraft，不改 CompletionSnapshot。
- 教学使用安全文本 Markdown 子集、同源静态图片，支持标题/行内链接/代码/粗体与代码块；原始 HTML 不执行。教学访问/滚动位置独立保存。

## 同源 API

`HttpApiClient` 实现共享 ApiClient；GET/POST 不自动重试启动或凭据变更。fetch 保持 Window 接收者；cookies 使用 `same-origin`。DTO 按共享 Zod schema 校验，网络/协议错误不反射原始响应。SSE 每个 data 帧是 `ObservationResponse`，允许任意字节切分/CRLF/注释；请求带 `afterSeq`，调用方用已经提交的连续 cursor。

`getContent(runId,contentId)` 使用 `GET /api/v1/content/:contentId?runId=...`，检查响应 runId/contentId，内容按钮再核对 digest/byteLength/mediaType。G01 必须先查 session+run 归属，再把 N03/N04 内容库映射到 ContentResponse；浏览器校验不替代授权。UI先识别 `{contentRef,summary}` 大事件包装，再决定展示；调用记录的 requestRef/resultRef 也有只读读取入口。实际请求模型来自调用记录 requestRef 中的固定 binding，存入本地摘要；没有记录时显示未取得，不用当前编辑模型冒充。供应商未返回 token 用量时显示“服务未提供”。

断线后“查询并续接”先 getRun，再从本地 cursor 读取；不 startRun。页面恢复查询会话 activeRuns/activeEvaluations，已保存的 pending evaluation ID 也只重新查询。会话过期提示未完成和重新绑定，保留作品/旧成绩。停止立即结束 UI 等待并请求取消；迟到查询不得覆盖新回看视图。评测结果保存失败时保留编号，可“重新读取评测结果”再次事务保存。

## IndexedDB

数据库默认为 `agent-learning-workspace`，DB version 1，内容 storageVersion 为 1.0.0。不存在旧产品数据库假设。表：

| 表 | key / 行为 |
| --- | --- |
| drafts | draftId；复合索引 `[levelId,levelVersion]`，各关独立 |
| draftConflicts | conflictId；保存 local/stored 两份，可在刷新后恢复 |
| legacyDrafts | draftId；迁移原稿保留，原 drafts 行也不覆盖 |
| completionSnapshots | snapshotId；evaluationId 唯一索引，不可变 |
| progress | levelId；acceptedEvaluationIds 与奖励同事务去重 |
| conversationRevisions / conversationHeads | revisionId / draftId；不可变历史修订与 CAS head |
| teachingVisits | draftId/contentId；滚动位置 |
| runs | runId；状态、关联关卡及时间 |
| events | runId；eventId 去重、seq 排序、cursor、gaps |
| reportSummaries | runId；状态、预算、用量、实际请求模型、诊断摘要 |
| evaluationViews | evaluationId；关卡与 pending/completed/incomplete 恢复状态，无本地拼分 |
| credentialFileHandles | current；仅原生 FileSystemFileHandle，不含凭据配置 |

`openDraft` 优先当前版本已有草稿；首次按 starter 模板与显式 imports 创建。modelBindings 只拷贝同 bindingId/kind 的 endpoint/model/options；消息/能力配置只写入兼容 kind/version、可编辑且匹配规则的 starter 节点，排除练习 system/history/messages/currentInput/prompt。不拷贝前关实际 ConversationRevision，不追加节点/控制边。既有下一关草稿永远优先于后来的旧关重玩快照。

`saveDraft` 在一个 readwrite 事务比较 expectedRevision，成功后才 BroadcastChannel 通知。“已保存”来自事务完成；约 500ms 合并、串行写入，写入期间的新编辑保留。冲突/失败暂停自动写入，保留本地内容并提供恢复或重试；离页尽力 flush，未完成内容不能承诺强退后恢复。

`applyCompletion` 验证完整 passed 报告，以后端固定 EvaluationSnapshot 创建不可变 CompletionSnapshot，同时更新 progress/奖励；重复 evaluationId 返回原快照。事务失败不留下半套进度。

事件只推进连续 seq 或显式 gap，冲突标识拒绝覆盖，未知展示版本原文保留。每次详细事件至多5 MiB，最多最近50次；裁剪/清理保留缺口、报告摘要、草稿及通关证据。`RunObserver.replay` 只读本地，无 API/模型/工具调用；用户主动点击大内容按钮才读取已保存服务内容。

迁移由 `MigrationRegistry<Draft>` 注入，产生 `${oldDraftId}-copy-1.0.0`，重复迁移返回同副本；原稿保留。生产不注册测试用0.0.0迁移，G02 使用 tests harness 的合成迁移验证路径。

## 凭据文件

CredentialSession 的编辑值不进入 Draft、消息、快照、事件、代码或本地存储。SecretGuard 拒绝当前/已绑定凭据值进入作品，并在 API 响应显示前过滤已知值；共享 schema 另拒绝敏感字段名。它不宣称能从任意未登记的字符串推断秘密。

CredentialFiles 只有显式 `saveConfig/readConfig/importConfig/exportConfig` 操作处理配置。`restoreHandle` 仅恢复句柄，不读 key、不弹权限提示。readConfig 先 queryPermission，只有用户“重新授权读取”才 requestPermission；丢失文件提示重选，取消不动草稿。读取配置后 CredentialSession.loadAndBind 对后端重新绑定；非敏感连接配置另经 editDraft 保存。

无 File System Access 时 UI 提供凭据 JSON 文件导入/导出，不提供作品导入/导出。文件写入成功但句柄存储失败有独立提示。原生文件选取/持久权限由真实浏览器实现；测试替代不能证明这些系统权限。

## 检查与测试入口

`pnpm check`；`pnpm exec playwright test --config apps/web/tests/e2e/playwright.config.ts`。浏览器配置强制 headless、单 worker、独立上下文、独立 loopback Vite 测试入口 `/tests/browser/`；测试文件从不进入 `dist/web`。所有 API 由 Playwright context route 提供明确 fixture，运行启动数是测试 API 计数，不是真实供应商调用。

`tests/store.test.ts` 使用 fake-indexeddb 测事务/CAS/裁剪/迁移；`tests/credentials.test.ts` 明确模拟权限与句柄存储，不冒充原生授权。浏览器8项场景验证真实 IndexedDB、多标签 BroadcastChannel、原生事务 abort 故障注入、UI、刷新恢复/伪key扫描和内容API。另一个原生 OPFS 句柄探索在当前环境失败，已标 skip 并保留失败日志。详见 N06 verification 与 R01 manual-credentials-checklist。
