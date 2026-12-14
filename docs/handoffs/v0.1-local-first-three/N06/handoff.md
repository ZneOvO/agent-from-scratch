# N06 交接：浏览器工作区与凭据文件

状态：节点范围已完成，规定检查通过，待 Manager 验收。原生文件授权按节点卡明确留 R01 验收。

- 分支：`codex/v0.1-local-first-three-N06`
- 工作树：`C:/Users/23985/Documents/ChatGPT/.agent-learning-worktrees/v0.1-N06`
- 原 node_base_commit：`66a263ed8e34b4003ff97d57f444d9921f145cfc`
- 已安全同步 Manager 内容契约候选：`2e42b4fd027460b7e6116ff72b9f78c426419f92`
- result commit：`ab71c296a092ab8f415324970522e4ba576cdbfd`
- 本交接独立提交，仅增加交接并修正文档相对链接，不改变已测试产品源码。

## 交付

`apps/web/src/index.ts` 导出 WorkspaceApp/createBrowserWorkspace、HttpApiClient、IndexedWorkspace、DraftAutosave、RunObserver、CredentialFiles/CredentialSession、消息修订和编辑适配接口。正式main只使用同源API，没有课程/模型fixture、服务端能力、浏览器执行内核或假通关逻辑。

通用界面提供课程导航/解锁状态、教学及阅读位置、类型化声明槽位编辑、消息卡片、步骤视图、后端编译代码/错误位置、流式回复/用量/有效限制、停止/续接/轨迹回看、正式评测保存和恢复。实际请求模型从后端调用记录requestRef的固定binding读取，不用用户后来编辑的模型冒充；未知用量显示“服务未提供”。

IndexedDB包含drafts、draftConflicts、legacyDrafts、completionSnapshots、progress、conversationRevisions/Heads、teachingVisits、runs/events/reportSummaries、evaluationViews、credentialFileHandles。saveDraft约500ms串行合并，在真实事务中比较revision，冲突留两份，失败不报已保存。applyCompletion验证后端完整passed报告，以evaluationId去重，固定被测快照/进度/奖励同事务，不改后来草稿。openDraft优先已存本关，starter.imports仅导入兼容非敏感配置，不导入练习会话；旧关重玩不覆盖后关。合成旧版只通过注入迁移registry生成副本，原稿保留。

事件按eventId去重、seq排序，只有连续seq和明确gap推进持久化cursor；SSE断线续读不重跑。未知展示事件保留原文。大事件先识别`{contentRef,summary}`；getContent检查runId/contentId，UI核对固定ref。回看默认只读本地，用户主动读取大内容也只是读取后端已存结果。run.completed不会解锁。默认详细保留50次/单次5MiB，缩减留gap/摘要，不删草稿或通关快照。

凭据编辑值与作品完全分离，只显式save/read/import/export凭据文件；恢复句柄不自动读key。读后重新bind后端，记录非敏感generation。共享schema拒绝敏感字段，内存SecretGuard阻止当前/已绑定key出现在作品并过滤API响应已知值。权限取消/失效/文件丢失/兼容降级有明确界面状态，文件写入成功但句柄保存失败单独说明。

## 下游接入

- G01提供共享ApiClient对应真实路由，SSE data为ObservationResponse，`afterSeq`使用本地已提交连续cursor。`GET /api/v1/content/:contentId?runId=...`必须先检查session+run归属，映射N03/N04的内容库为ContentResponse；浏览器身份校验不能代替后端授权。
- N07/N08通过 `WorkspaceApp.renderLevel(context)` 和 `prepareInput(context)` 接专属教学/输入。第三关必须重建本关任务输入，排除第二关历史。节点卡禁止N06实现专属教学；通用默认输入只是一份system/history/currentInput。
- `appendCompletedPair`按runId/messageId去重且只接收完整文本；自动历史调用方固定发送时开关状态，不补旧回复。`restoreConversation`先await停止再generation+1，旧结果不能写新head；第二关通关后的开关解锁通过editDraft另写偏好，不改被测快照。
- 编辑slot有nodeId时path相对NodeSpec，否则相对SolutionSpec；配置导入需要兼容kind/version与对应可编辑字段路径。未完成JSON字段单独保留，修正前不能用旧配置冒充当前草稿编译。
- 生产不注册测试用合成0.0.0迁移。测试入口 `apps/web/tests/browser/` / `apps/web/tests/fixtures.ts` 独立于生产bundle，不要加入公开注册。

详细表结构/接口/恢复语义：[浏览器模块README](../../../../apps/web/README.md)。

## 检查与证据

| 检查 | 实际结果 |
| --- | --- |
| pnpm install --frozen-lockfile | 成功，根清单/锁不变 |
| pnpm check | lint/typecheck、181/181 tests（N06 26）、Vite/esbuild构建通过 |
| 新增公开导出barrel后typecheck/lint | 通过，产品主体未变 |
| 隔离headless Chromium UI | 8 passed、1明确skip原生OPFS探索 |
| 生产bundle/源码边界 | 未发现N06测试注册标记，不导入后端执行/编译能力 |
| git diff --cached --check | 通过，日志仅规范化尾部空白 |

[验证记录](../../../work-products/v0.1-local-first-three/N06/verification.md)链接全部截图和日志，包括未完成草稿刷新、多标签冲突、真实IDB事务abort故障注入、固定快照、重复奖励/后关保护、SSE重复乱序gap/零调用回看、伪key全表/代码/console扫描、评测刷新恢复及内容API。浏览器测试使用明确API fixture，真实模型/工具外部调用均为0；不把测试API启动计数或测试评测报告当作真实模型证据。

## 明确未验项

凭据权限状态机单元测试使用模拟File System Access接口与句柄存储spy；不能证明原生选择器、授权持久、原生句柄序列化。实际尝试OPFS后headless-shell退出；按Manager限定尝试一次完整Chromium headless，启动失败`spawn UNKNOWN`。两次失败日志保留，没有继续扩大矩阵或退回前台。

R01执行 [原生凭据人工验收脚本](../../../work-products/v0.1-local-first-three/N06/manual-credentials-checklist.md)，覆盖首次保存/取消、有效句柄、撤销权限/重新授权、文件移动/丢失、后端重启重新bind和兼容浏览器；当前逐项标“未验”。所有操作须在独立测试设备/隔离桌面/专用profile完成，不能抢占用户当前桌面。

所有N06自动化均在后台隔离上下文运行；没有用户桌面键鼠、前台窗口激活或显示/输入/辅助设置修改。未寻找个人/环境key，未发送付费模型请求。后续产品装配与真实三关验收按G01/G02/R01继续，Owner保留本分支返修上下文。

## 2026-09-09 有界补查：可运行的后台原生文件验证资产

- 调查基线：`6d47179aa7c7aad84541bc05f6d03cd3ab3bbb17`；验证资产 result：`d8507055cf702660d06e751d145eda77fa65aa3a`。本追加交接不改产品；本次仅新增测试脚本/证据及调整人工清单说明，不碰integration/master。
- 可复用命令：`node apps/web/tests/native/probe-native-files.mjs --browser=chrome --phase=launch` 或 `--phase=handles`。已安装Chrome **152.0.7977.84** 通过直接spawn（windowsHide:true、headless=new）、临时独立profile和loopback/CDP成功启动，不读取个人profile。最终handles探针约7.2秒，exit0；脚本targeted eslint通过，git staged diff检查通过。没有重新跑无关产品测试。
- 实际原生能力：浏览器通过自动化CDP drop得到**外部测试文件的真实FileSystemFileHandle**，读取明确伪key文件并写入真实IndexedDB；刷新/完全重启后仍恢复原生handle实例。不是OPFS/权限mock。该方式是自动化浏览器事件，**不是人类原生选择器授权的证据**，即使浏览器event.isTrusted为true也不能混同。
- 权限边界：drop当次read=granted/readwrite=prompt；刷新和重启后均为prompt，getFile实际拒绝NotAllowedError。新页面严格无gesture的showOpenFilePicker实际拒绝SecurityError；自动点击picker得到AbortError；对恢复句柄的requestPermission在4秒界限内未完成。未绕过权限、未伪造grant、未将超时改判成功。
- 旧CFT153的spawn UNKNOWN根因未声称已解决；此次交付的是已验证可运行的Chrome后台替代命令，未重装浏览器或扩大Edge矩阵。脚本生成的临时profile/文件已清理、HTTP服务已关闭；无前台窗口/桌面键鼠/系统设置操作，无真实凭据或付费调用。
- R01现在不需再把“原生handle能否被IDB序列化”当作完全未知，但仍必验：**真人原生选择及写入/取消；有效授权后的持久/撤销/重新授权；获授权后文件移动删除/重选；产品后端重新bind与兼容浏览器/隐私全流程。**此次未开展正式关卡/R01产品路径。

完整结果、命令、检查边界和最小未验清单：[后台补查记录](../../../work-products/v0.1-local-first-three/N06/native-followup.md)；[最终实际机制JSON](../../../work-products/v0.1-local-first-three/N06/native-followup-chrome-handles.json)。原始失败日志保留为历史事实，人工清单只补充基础能力证据，产品原生授权条目仍标未验。

## 2026-09-09 第二次有界补查：独立 desktop 能力预检

- repair_base：`05eb5f83ee1879897739355de0b5bf12f0c07f72`；本次最终 result：`5fd4dd1ffb3973025dbadc3d39411bd6bf051c09`（含证据提交 `2773eec55e893ed661d6388c84d6248885fd48a4` 和人工范围措辞修订）。本 handoff 另行提交，不改产品、不动 integration/master 或 Manager 执行记录。
- `@oai/sky` 成功初始化；唯一原生调用 `sky.list_windows()` 成功，输出窗口数量 5，不输出或保存窗口标题、应用标识、窗口句柄。不能将此结果描述为“原生工具禁用”或“审批拒绝”。
- 当前受支持 API 没有创建/选择独立 desktop 或确认窗口及瞬态对话框 desktop 归属的接口，文档明确 **“input methods activate their target window automatically.”**因此无法证明浏览器与对话框隔离，也不能把目标窗口/元素定向操作当成不激活前台的保证。已在初判时回报 Manager，按指示停止探索其他输入方式。
- 依据与原文引用见 [可行性报告](../../../work-products/v0.1-local-first-three/N06/native-desktop-feasibility.md)；实际只读结果与文档推断分开保存在 [预检 JSON](../../../work-products/v0.1-local-first-three/N06/native-desktop-preflight.json)。报告包含可复用的两段只读预检代码，不创建 desktop、不授权后续输入。停止理由是现有接口无法满足 Manager 的隔离前提，不是 Windows 技术上不支持独立 desktop，也不新增用户审批要求。
- 原生测试 desktop、浏览器、专用 profile、凭据文件和测试服务均未创建，无这些资源的遗留或清理动作。受支持 Computer Use 自有运行时留宿主管理，未终止共享 helper。窗口激活、桌面切换、键鼠输入、设置变更、权限允许/拒绝、真实凭据读取和模型请求均为 0；无费用。
- [人工清单](../../../work-products/v0.1-local-first-three/N06/manual-credentials-checklist.md)按真实界面收敛为 8 步：默认隔离，原生保存/重选/另存与取消，刷新/浏览器重启，原生权限生命周期，文件丢失/重选，后端重启/绑定，实际兼容降级，隐私与清理。用户可亲自在专用测试 profile 操作，无须额外准备独立设备或 desktop；隔离要求约束 Agent 自动化，Agent 仍不发送前台输入。
- 本次仅核验 JSON 解析、3 份文档的 15 个本地链接与 staged diff 空白检查，均通过；后续人工措辞修订及本附录再做 diff 检查。不重跑产品、headless 或全量测试，没有本次产品路径证据，也没有由本次验证发现的产品缺陷。
- **R01 原生凭据条目继续全部未验。**之前的真实 handle/IDB/headless 机制结果保持原有含义；本次调查完成不代表原生选择、写入、权限允许/拒绝或 R01 发布验收通过。R01 应在最终候选 SHA 执行清单并单独记录实际证据，完整学习路径与最终候选门禁不因本次收尾而免除。

## R01 极小展示返修：无可显示 delta 时的中性文案

- repair_base：`bf0f33656ab5f2574eaf3eeec7e5d3cc10018e4e`；result：`c631ef65fc3d09f4d49ef9218644d1432aed4f27`。本附录独立提交，原 node_base 不变。
- 唯一产品差异：`apps/web/src/components/RunPanel.tsx` 将空文本 delta 的 fallback 从“等待回复”改为“当前轨迹没有可显示的文本回复。”。已结束的工具调用轨迹不再声称等待，且不根据缺少 delta 推断模型从未产生文本。
- `pnpm typecheck`、单文件 ESLint、与 repair_base 的单字符串替换等值检查及 staged diff 检查通过。未新增测试或重跑全量/真实调用，未改运行、observer、成绩、SSE、工具或凭据逻辑。
- [简短验证记录](../../../work-products/v0.1-local-first-three/N06/response-fallback-repair.md)。没有浏览器/服务/前台输入、原生或 Firefox 调查，无密钥读取、费用或遗留测试资源。
- Manager 接受后由 R01 更新最终生产 bundle。历史原生机制调查的未验标记属于当时补查；最新 R01 整体状态以 Manager/R01 当前交接为准。本返修不复开已完成的真实三关验收，也不改变验收授权范围。
