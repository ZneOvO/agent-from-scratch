# n02 输入与反馈验收矩阵

实现检查点：30e1ea069b4109b165cc5a7cb6da337c4ca4b05d。外部真实模型/网页请求为 0；以下调用均为 repository 明示 test-origin 适配器。

## 输入接受状态

| 状态 | 权威依据 | 允许的普通操作 | 禁止/约束 |
|---|---|---|---|
| 未发送本地草稿 | 新 StoredCommand.dispatch=unsent、无结果、submitInput | 编辑原文、本地移除、显式重提 | 发送前先原子标记 sent；崩溃窗口按未知处理 |
| 服务端明确拒绝 | 首次实际发送得到4xx、submit结果rejected且无remote input、sequence=0 | 编辑草稿、本地移除、显式重提 | 删除无withdraw；替换草稿使用新inputId/commandId，旧账本墓碑化 |
| 结果未知 | 已标记sent但无结果，或unknown；旧账本缺dispatch也按未知 | 查询原commandId | 禁本地删除/重提；同会话相同kind/text普通提交也拒绝，原查询不重新POST输入 |
| 远端存在待落盘 | awaitingPersistence，或已存在远端sequence但未完成接受确认 | 查询原命令并保存确认，远端CAS撤回 | 不作为本地草稿删除，不允许继续执行 |
| 已接受待处理/暂停 | 接受账本与acceptedAt，pending/paused | 远端CAS编辑/撤回；非supplement可预览并手动继续 | 三权限由controller；未完成保存时输入按钮全禁用 |
| 已消费/已生效 | consumed或effectiveCallId优先于未决旧命令 | 阅读权威状态与未应用文字 | 不显示编辑/撤回/重投；晚到回复不能降级消费或清除callId |
| 已撤回 | withdrawn | 只读 | 不显示再次撤回/继续 |

localDraft 与 dispatchCommand 共用 IndexedDB sessionCommands 读写串行事务：删除先获胜则 tombstone 阻止发送；发送先获胜则状态未知，不能本地删除。显式重提在单个事务内删除旧草稿、墓碑化旧命令、添加新草稿/命令。旧命令request/confirmation身份保持不可变。

## 出站 archive 选择规则（g01/n06 须保持）

仅恢复上传的 inputs 子集被筛选，本地完整 archive 不被覆盖：保留 acceptedAt 非空、consumed、withdrawn、effectiveCallId 非空，或被持久 consumption/history inputIds 引用的记录。history、consumptions、evidence、reports 字节内容不改。未发送/明确拒绝/未知本地原文保存在本地，不能让服务端 restore 将 pendingSubmit 提升为 paused。先读取并对账远端；若远端仍有 unknown/awaitingPersistence 对应的未决命令，暂不上传覆盖该远端 archive，保留原 command 查询/confirmation 索引。即使远端已接受但客户端丢失确认，也必须先查询原命令。retrySave 同样使用此选择规则，且不重新发送/启动任务。

## code → 原因与可执行行动

| 来源 | 普通中文解释 | 实际行动 |
|---|---|---|
| SESSION_QUEUE_FULL | 容量已满，草稿未接受 | 切到会话待办；可撤回已接受项释放槽位，再显式重提草稿 |
| SESSION_SCOPE | 对象/连接范围失效或已删除 | controller.recover 查询状态；不自动重投 |
| SESSION_SCOPE + credential generation changed | 模型凭据代次改变 | prepareCredentialRebind：若仍锁定先走既有recover/cancel原start，再检查canEdit，最后打开内核凭据入口 |
| SESSION_INPUT_UNCONFIRMED / COMMAND_CONFLICT | 接受结果尚未确认 | 打开待确认输入，查询原commandId |
| SESSION_INPUT_CONSUMED / REVISION_CONFLICT | 消费或并发修改已获胜 | 查看权威状态，保留未应用文字供复制 |
| SESSION_RUN_ENDED | 原运行已结束 | 既有recover收敛，保存后手动选择待办 |
| REQUEST_TIMEOUT（普通Error前缀）/ CONNECTION / LEASE / HTTP / network | 响应未知，远端可能已完成 | 查询会话/输入，不重复启动 |
| SAVE_FAILED / SAVE_TIMEOUT / SAVE_ACK / 任意hasUnsavedResults | 结果尚未保存，执行暂停 | 仅retrySave；不跳到重绑或启动 |
| SESSION_NOT_SAVED | 交付材料尚未保存完整 | 查看真实材料和待办 |
| SESSION_EVIDENCE_INVALID | 来源校验失败 | 保留历史，查看来源技术详情 |

state.error 也是完整中文原因/下一步，供 WorkspaceApp 顶层直接展示。结构化 errorFeedback 保留 code/status/commandId/安全诊断，SessionErrorNotice 默认折叠 details。所有判断仍来自controller，不由呈现层猜测权限。

## 对应可证伪场景

- session-control.test：拒绝后空闲recover不复活；刷新编辑/本地移除无HTTP；显式重提新身份；旧pendingSubmit保守未知；lost submit、lost confirm；CAS消费获胜并刷新保留未应用文字；晚到命令不覆盖call；恢复不筛掉签名来源；saveFailed拒绝新增/编辑/移除/重提/查询。
- session-http-join.test：真实本地HTTP 3+1容量，第4条删除后两次恢复不出现且withdraw=0；释放1槽再重提只增加1个POST；unknown远端存在及accepted确认丢失均原ID查询、无重复；原始start代次拒绝后，重绑行动先查询撤销reservation，三权限由原生命周期恢复，模型0/原文1。
- session-input-presentation.test.tsx：7状态 × 权限及按钮矩阵，CAS文本显示，保存失败禁用，9类中文反馈与折叠技术详情，structured generation及saveFailed行动覆盖。
- browser/boundaries/n02-rejection-refresh.json：3 accepted + 1 rejected，两次刷新后移除，withdraw=0；重绑预览前模型增量1，明确继续后增量2，剩余2暂停。
- browser/boundaries/n02-unknown.json：提交POST=1，所有query为同一command，模型0，输入1。
- browser/boundaries/n02-generation-rebind.json：受控代次拒绝，start=1，原reservation cancel=1，凭据面板可编辑，模型0，输入保留1。

## 兼容与边界

IndexedDB版本仍为3，StoredCommand仅可选增量字段dispatch/removed；旧无dispatch未决账本保守保留查询，绝不默认为可删。SessionController.edit/withdraw本地分支返回void，远端仍返回SessionCommandResult；现有调用者均已类型检查。成绩、completion snapshot、历史交付、签名来源、计划与版本注册均未改。

未知命令若服务端重启已丢失查询账本，仍保留原文并保持未知，不通过自动新ID推测重投。该保守边界避免重复执行，须交g01/n06保留。已接受待办重新执行仍需显式预览及当前绑定。
