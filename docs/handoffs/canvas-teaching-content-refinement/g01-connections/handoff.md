# g01-connections — 原生连接旅程施工交接

状态：**harness 已实现，静态检查通过；本 Owner 未执行 native，V03–V08 尚不能据此标记通过。**

输入为 `e149b3c12500240022f0da1673e5bb4e3e1ffa2c`，分支 `codex/canvas-teaching-g01-connections`，唯一写入树 `D:/CodexWorktrees/canvas-teaching-content-refinement/g01-connections`。该 base 的 `connections-server.ts` 来自 g01 Owner；本次仅补请求事实 `topP/thinking` 和安全日志注释。没有修改产品、课程、媒体、common.mjs、verify.mjs、计划或其他树。固定 Node 24.19.0；未安装或改动工具链，静态工具只读复用 g01 的既有 node_modules。

## 集成入口

- 新文件 `tests/integration/canvas-onboarding-native/connections.mjs`，复用 `createNative(bundle, 'connections')`。运行参数只有专用 fixture bundle 目录。
- g01 在正式候选包的**独立副本**中，将同目录 `connections-server.ts` 用现行 esbuild 配置编译到 `app/dist/server/index.js`，保持产品 renderer 与 EXE 不变。不要将 fixture server 装入交付 ZIP。
- g01 通过现有 `isolated_desktop.py` 外层启动 `node tests/integration/canvas-onboarding-native/connections.mjs <fixture-bundle>`。3210 属于该 bundle 的真实 native 私有管道后端，必须与其他 native harness 串行。本 Owner 没有申请/占用任何端口，也没有起 EXE、browser、服务或模型请求。
- 输出沿用 common：`D:/CodexTaskData/canvas-teaching-content-refinement/g01/native/connections/attempt-*`；新 profile 的 C: junction 指向 g01 的 D: profiles 子目录。无需、也不得向个人 profile 复制数据。
- 运行时 `steps.json` 逐段记实际 pass/fail，失败截图和 `fatal.json` 保留；只有全部段执行完才生成 `result.json: status=pass`。静态交付的 `static-evidence.json` 明确 `nativeExecuted=false`。

## 已编写的 20 段及证据

| 范围 | 实际动作与断言（等待 g01 执行） |
| --- | --- |
| V03 | 真实组件 header 双击，完整新连接表单，1366×768 基础字段和主保存按钮位置；A/B/C 均由产品保存产生动态 `saved-*` id，读取新隔离 profile 的 DPAPI 文件仅确认不含无效 fixture 秘密。 |
| V04 | UI 添加/接线两 LLM；实际 A/C、B/C、A/A、B/B 四次 Run。请求账本按真实 evidence.modelCalls 的 bindingId 对应配置，并以 `/canvas/connection-status` 的实际 generation 对照 POST Run.bindingRefs；不用“两个 generation 必须数值不同”的错误推断。原第一关两次调用仍评为 failure。 |
| V03/V05 | 正常详情关闭/重开不出现从未发生的取消导入文案，target/selectionVersion/binding 保持。真正 native 退出再启动共三次，精确恢复 A/C；解绑 A 关闭 autoRestore、同保存项另一 binding 保持，保存文件保留。 |
| V03/V05 | 只在新测试 profile 内，将 connections 目录 rename 到唯一 held 名，再创建同名普通文件让真实 DPAPI 写入失败；第一次绑定仍有效，重试仍失败；恢复目录后同一表单仅重试成功，“已记住连接”、无旧失败/重试按钮，target/ref 不变。阻断文件改名保留，不删除目录或旧数据。 |
| V05 | 产品导出 C 经真实 SaveFileDialog → A 实际 OpenFileDialog 待确认后取消 → A 再导入确认。取消不改 graph 或 A/B 引用；确认完成后正常关窗重开，产品导出成功。再用旧共享输入重复待确认取消，graph 不分离。 |
| V06 | 两 binding 都选 B，产品 forget 仅删除 B 的 `.dpapi`，当前两授权不变并实际完成 B/B Run；冷重启两者均不恢复被忘记项。随后产品重新创建 B 保存项供后续账户来源验证。 |
| V07 | 显式旧输入：共享 binding、singular A、history 中同参数 B、历史孤立 binding。读详情/真实拖动/打开关闭教学不改 graph/hash、原旧 Run/判定；primary 明确 A 不被历史 B 覆盖。首次明确保存只分离所编辑实例；已独立节点 A→B 不改 graph/hash。删除/undo 恢复同 id 但待绑定；清图仅保留原历史孤立项，undo 精确还原 graph；文件和原通过版保持。 |
| V08 | L4 恢复已有可信双模型初态（仅输入），UI 把 call 输出上限改为 1237 形成新方法，实际用 A/C 完成原两题并评测 success，固定 completion/methodHash/completedAt/精确映射。current A→B 未复评及同方法复评，都不重写不可变完成 A/C。 |
| V08 | 实际 L5 `内核编辑` → `[data-configure-model="call"]` / `review`，核对当前节点标题、bindingId、精确保存项 A/C、绑定状态、预算 6。连接 workspace 等于 desktop hello，而业务 IDB workspace 不同。最小原生可达尺寸下两入口同屏、底部返回可达，再用显式 160 字符 nodeId 输入核对换行/无横溢出/正确实例。 |

请求层证据是 `run-ledger.json`：Run 原始非秘密请求、前置真实 target/ref、fixture 安全 A/B/C 标签、endpoint/model/temperature/topP/thinking/messages/maxTokens、持久 Run evidence。wire messages 与产品 request 的比较去掉唯一的内部 `messageId`，没有更改请求。显式 Runs 预计合计 fixture model 18 / tool 7；这只是代码期望，**本次未运行，不能作为实际计数**。每服务代次的 `fixture-generation-N.json` 保留完整安全状态、重启前计数，非 Run 步骤严格要求计数不增长。真实外部模型/网页预计始终 0；common renderer 拦截外部 URL，backend 为封闭 fixture，这不是全 OS 断网声明。

最终 runtime result 含截图 SHA256；本次没有截图。预期主要捕获 `01-current-model-full-form`、`03-dpapi-write-failure`、`04-dpapi-retry-success`、`05-native-import-confirmation`、`08-legacy-shared-read-only`、`09/10-L5-call/review`、`11–15-L5-minimum-*`。CapturePreview 只证明 WebView2 renderer；桌面合成、OS DPI 比较仍由 g01 原生物理门禁负责。

## 安全文件路径与输入边界

`profilePath` 每次验证 `realpath(s.data) == realpath(s.mapped)`，`hello.profileRoot` 等于本次 C: junction 的 profile-v2；解析 child 绝对路径并拒绝逃逸、根本身和嵌套符号链接。`safeMove` 要求源存在、目标不存在，全部采用 Node fs APIs，未跨 shell 拼接文件操作。`finally` 恢复被暂存的 connections 目录。

`test.native-file` 必须使用 **C: s.data 的词法路径**，因为 `DesktopWindow.cs` 的测试 allowlist 以 settings.Root 校验；在发送前先按上述规则核对其真实 D: 目标。文件读写/move 用已经核对的 D: 绝对路径。导出明文文件只含指定的无效 fixture 凭据，保留在新 profile；报告只记录 A/B/C 标签、文件名/字节，不输出 key 或 key hash。不得读取个人 connections。

`input-fixtures.json` 记录两种明确的输入变形：旧共享草稿（原 Run/grade 不改）和 L5 长 ID（无进度/Run/完成注入）。初始可信课程 fixture 的通过版单独记 `trusted-initial-completions.json`；真正本轮 UI 产生的 L4 完成另记 `native-completion-source.json`，二者不混称。未写教程阅读数据库，教学通过实际可见入口阅读；本旅程不承担冷启动视频页自动播放证明。

## g01 仍需完成/不得借用的结论

- 本次只交付静态候选，g01 需集成后运行、修正实际定位/环境问题并保存首次失败证据；20 段未跑即不能标 V03–V08 通过。
- Session controller 的 A/B archive、活动 Run、queue、预算不重置、Stop/recovery/重启，由 g01 `session.mjs` 的实际产品旅程承担。本文件只验证 L4→L5 所有连接来源、不同 workspace 身份、预算显示和当前实例入口，不用 mock observer 冒充 native 证据。
- 真实 native picker 的待确认取消和确认完成后关闭/导出已编写；picker inflight、confirm-before/after 竞态、token 过期/篡改沿用 n02/n03 有明确边界的专项证据，未在本文件声称重新覆盖全部组合。
- 必要产品疑点交 Manager/原 Owner；本支持提交不改生产实现。common/verify 的最终 API、冷启动 More 实际主题页与媒体自动播放仍由 g01 维护。

## 本次实际静态命令

工作目录均为本支持树；Node 可执行文件固定为 `C:/Users/23985/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin/node.exe`。

1. `node --check tests/integration/canvas-onboarding-native/connections.mjs`：exit 0。
2. 限定 ESLint（g01 只读依赖及 config）第一次：exit 1，唯一错误是未使用局部 `selected` helper；删除该 helper 后复验 exit 0。首次输出原样存入工作产品 `initial-static-checks.json`。
3. `node docs/work-products/canvas-teaching-content-refinement/g01-connections/static-check.mjs`：exit 0。内部运行旅程 Node 语法、三个限定 JS/TS 文件 lint、server esbuild 纯编译、编译产物 Node 语法；四项全部 exit 0，0 warnings。**未执行编译产物**。
4. `git -c core.longpaths=true diff --check`：exit 0。

最终静态报告位于 `D:/CodexTaskData/canvas-teaching-content-refinement/g01-connections/static-evidence.json`，同内容入库工作产品。其 source hashes 为当前源字节（LF）；若集成 checkout 使用 CRLF，可比较相应 Git blob 的 SHA256。大编译产物和 metafile 保留数据目录，不入库。未运行 pnpm check、单元测试、服务、native、真实模型或网页工具。无服务 PID/端口需释放。
