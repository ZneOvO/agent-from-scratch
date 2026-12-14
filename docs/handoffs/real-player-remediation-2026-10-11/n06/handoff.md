# n06 handoff — UX-09 / UI-01 / UI-02 / PERF-01

## 身份与结论

- 固定 base：`b7fc9b8ec02bb0c55223df4ac3dc452892d885d7`；分支 `codex/real-player-remediation-n06`。
- 实现/测试源码提交：`3da87a9fd06b76282443311567305fe1036697f9`。最终叶子修复提交 `c25a311046420f9a384c28478b214716713686d5`；本 handoff 与原始证据随后的独立 evidence commit 交付。
- 计划 v1.1.0 digest：`d450b99a1d683871c75feb158bdada97fad29713ff3c15f686390b1c46384499`；未改计划或 Manager state/events。未合并、push、开 PR。
- 九个阅读入口已接入同一安全 React AST Markdown；长历史、长网页局部滚动；快照由巨型 pre 改为按路径读取和本地完整下载。
- 54 个不同定向单元/集成用例通过（41 既有 + 13 新组件），30 个不同浏览器用例通过，另 1 个原有 native OPFS 条件跳过。分批失败/修订/复测见下文，不按重复执行相加。
- 代表与较大样本均满足摘要 ≤1s、开合/返回 ≤500ms，完整导出字节/SHA 相同。原报告持续卡死/疑似 OOM 未复现，归因仍 unknown；本次巨大文本布局慢已复现并修复。这两个结论分开成立。
- 真实模型/网页供应商调用 **0**；所有执行为明确 test-origin 本地适配器。没有读取真实凭据，也没有自动探测模型。没有使用条件 xhigh 升档。

证据根目录：`docs/work-products/real-player-remediation-2026-10-11/n06/`（下文路径相对此处）。性能测量对应 `3da87a9`，原始 `perf/candidate/source-freeze.json`、`perf/build-and-source-proof.json` 保留。最终 `c25a311` 只追加 Artifact 公开 Python 题的叶子呈现修复及测试、perf build 脚本 EOF 清理；`final-source-proof.json` 逐文件列出旧/新哈希，不能把旧性能测量宣称为完全相同最终源码。SessionWorkspace/ReadContent/ModelReply/样式的快照检查器分支未变，按 Manager 指示不重复性能，g01 最终候选有界复验。Node 24.19.0 / pnpm 11.19.0；只运行受影响检查，未运行全量 `pnpm check`。

## 九入口覆盖

| 入口 | 实现与原文边界 | 可复核证据 |
|---|---|---|
| RunPanel 实时/历史 | `ModelCalls` 用 runId/activationId/callId 隔离文档；timeline/EventContent 仍是协议 | model-reading 调用边界/半截语法测试；`browser/reading/call-boundaries.png`；workspace stream-gap 回放零新增调用 |
| 通用实际回复与结果 | WorkspaceApp 的 reply Tab 使用 ModelCalls | workspace E2E、n09 从第一关实际回复至第三关完整路径；原始事件保持 |
| 第二关当前/旧尝试/assistant 历史 | 当前 reply ModelReply；历史默认身份/角色/90字符摘要，展开阅读和原 textarea；旧尝试发送消息 JsonInspector | n08 3/3，原请求长度 2/4/6/8、旧成绩/回退身份不变；`browser/1080p/history-*.png` |
| fallback assistant 历史 | WorkspaceApp fallback 的 assistant 阅读使用 ModelReply，所有 textarea 值不变 | workspace 持久化/冲突/固定快照/回放套件；源码 fallback 分支复核 |
| 第三关模型普通文字 | ModelReply；tool_calls/arguments 与已解析 webpage blocks 仍分开 | n09 3/3；`browser/1080p/webpage-*.png`；工具代码缩进精确断言 |
| 第四关最终回答/notes | AttemptEvidence 的模型响应/最终文本 ModelReply，notes MarkdownText；请求、消息、答案用 JsonInspector | level04 frontend 定向全部通过；共享 parser/原文测试；源码响应、最终回答、notes 三条路径复核 |
| 第五关保存 assistant/实时 | assistant content ModelReply；实时 ModelCalls；非 assistant 原文 RawText，含工具调用独立协议 | level05 全部 11 用例覆盖，五轮保存/刷新/跨会话/旧记录和权限保留；`browser/level05-final/` |
| 第五关题干/选项/解释/错误 | 题干/解释/错误 block，选项 inline；原 JSON RawText；key/答案/来源映射不改（双字母样式留 n07） | 新 artifact 单元断言；`browser/reading/artifact-block-inline-raw.png`、`proof.json`；真实本地五轮交付 suffix |
| EventContent 原始结果 | string RawText、结构化值 JsonInspector，明确原始协议，不把任意 JSON 当 Markdown | workspace large-content API/过期/脚本字符串测试通过，零新执行 |

## 安全、原文与布局

`react-markdown@10.1.0` + `remark-gfm@4.0.1` 精确锁定；使用库 AST -> React 元素，不使用 dangerouslySetInnerHTML、rehype-raw、自制 HTML、公式或代码执行器。官方依据：[react-markdown README](https://github.com/remarkjs/react-markdown/blob/main/readme.md)、[remark-gfm README](https://github.com/remarkjs/remark-gfm/blob/main/readme.md)，2026-10-11 执行时阅读。前者的 skipHtml/components/urlTransform 支持所需边界，后者提供 GFM 表格/删除线等语法。依赖安装日志 `logs/markdown-dependencies.log`；根 engines 值未改（pnpm 仅重排其格式）。

安全 URL 仅接受绝对 http/https 且无 userinfo；javascript/data/vbscript、相对危险入口不成为链接。远图仅说明 + 用户显式链接，不挂载 img。HTML/script/iframe/event 属性不执行。围栏语言 class 与代码缩进保留，代码和表格局部滚动。流式半截围栏/列表/链接/表格不崩溃；不同调用不能互相闭合围栏。

`RawText` 每页 12,000 UTF-16 code units（边界不切断 surrogate pair），复制总是完整原始字符串；没有修改输入的 Unicode codepoints 限制。浏览器复制用隔离的 clipboard stub 证明传递字符串精确，不接触用户 OS 剪贴板。`browser/reading/proof.json` 记录恶意内容、两次精确复制、双调用终态和 0 新模型/工具请求。JSON 评分原文不会剥围栏或自动修复；第 5 关完整路径仍正确拒绝 fenced JSON，并保留此前成绩。

`browser/1080p/observations.json`：1920×1080，正式 production WorkspaceApp 路径，8 条长历史，每条约 1,500 字符；网页 textContent 18,750 字符、连同代码可见内容 18,792 字符。阅读阶段请求增量 0；准备路径本地 test adapter 共 6 model / 1 webpage，真实供应商 0。布局用显式标记的 test-origin 长内容覆盖既有保存值，不是新的认证成绩，不能把此布局夹具的摘要当可信内容签名；真实性/完整性另由未改动性能样本和既有端到端断言验证。

普通视图日志开/关分别检查；每次进入全屏前先设对应日志状态。全屏统一隐藏日志，退出后恢复该状态有断言。保存历史 focus 时页面 scrollY 254，自动历史普通视图 664、全屏 0；下一关 1606，均有 viewport 内 rect。保存、自动历史、下一关不要求同时同屏，均通过聚焦和滚动进入，未被长历史撑到数屏之后。短“工具”在 inline-block 中保持完整，技术名允许合理折行，有矩形边界断言与截图。截图已人工查看，没有全页横向溢出。

## PERF-01 测量与完整性

基线精确 `74d94bfb650c5fed8e2bb2d1db8919d80d8a6657`，独立 baseline worktree 产品只读。实际入口为 `apps/web/src/levels/session/SessionWorkspace.tsx` 的 `LazyDetails title="不可变交付快照与来源"`（候选第 183 行），对应 source-report.txt 325–337；不是 CompletionReward 的另一个 JSON。

`tests/integration/n06/perf/entry.jsx` 导入该真实组件、真实 artifacts/奖励/编辑器及样式；只注入只读测试 controller、完整 SessionSubmissionResponse，所有 mutation/API 方法抛错。没有外层 WorkspaceApp、session 恢复/网络/验签开销，不能作为这些成本的改善证明。fixture 解压、HTTP 取样、首次 JSON.parse 在计时前；摘要从用户点击“作品与交付”开始，到两次 RAF；baseline/candidate 完全相同口径。冷开/关/再开/返回均从 DOM 用户操作起计，CDP Layout/RecalcStyle/JS heap、React production Profiler、stringify、longtask/eventloop 原始数据保留。DOM 指标是 element 数量，不是巨型文本字符数。

同机 msedge Chromium 154.0.4258.53，headless=false，1920×1080 scale 1、visibility visible。`isolated_desktop.py` 使用 CreateDesktopW 与 CreateProcessW.lpDesktop，在非输入桌面运行；每次报告 Default 输入桌面未切换。无 SwitchDesktop/SendInput，无用户桌面键鼠；每次外部 watchdog 30s，只终止自己的 PID 树。

| 样本 | 完整 response 紧凑 UTF-8 字节 | snapshot 字节 | 不同实际 Run / envelope | 历史组 A/B |
|---|---:|---:|---:|---:|
| small（合成缩小，只测 UI） | 1,085,309 | 324,372 | 4 引用 / 0 | 0/0 |
| representative | 22,915,055 | 11,239,245 | 4 / 24 | 3/3 |
| larger | 53,516,225 | 26,539,830 | 10 / 64 | 8/8 |

完整来源、schema、runId 与 SHA 见 `perf/samples.json`。代表取 n01 baseline-ab-passed-storage，较大取 n02 repair-02-suffix 最小完整 sessionSubmissions，字节比 2.3354，不以空白扩容；均既有 test-origin 实际本地运行材料。原报告真实浏览器 profile 缺失，因此只能说明与原报告 4 来源 Run 同类规模，不能冒充原报告 profile。small 删除历史/证据，仅为合成 UI 样本，非有效认证通过。

主测量（ms，完整原始记录 `perf/summary.json`）：

| 样本/版本 | 摘要 | 冷展开 | 收起 | 再展开 | 返回 |
|---|---:|---:|---:|---:|---:|
| small baseline | 105.2 | 519.4 | 5.0 | 383.2 | 8.0 |
| small candidate | 101.4 | 15.6 | 14.7 | 18.9 | 19.9 |
| representative baseline | 122.8 | 10,911.9 | 35.0 | 10,713.2 | 38.8 |
| representative candidate | 134.7 | 20.0 | 5.9 | 17.2 | 15.0 |
| larger baseline | 108.6 | 26,202.2 | 85.2 | watchdog 未完成 | 未执行 |
| larger candidate | 126.7 | 16.4 | 18.7 | 17.3 | 13.1 |

第二次候选（integrity）：代表摘要129.6、开16.2、关5.2、再开19.5、返回18.0；较大98.2/13.8/8.0/27.3/7.7。均达强制门槛，所有候选退出 0。

初始基线诊断约 08:57:52–09:00:20 UTC，<15min。小样本 2 次（首次错误 tab locator，在 setup 超时无测量；第 2 次有效）；代表 2 次（minimal + capture-control）；较大 1 次。候选 small 1 次、代表 2 次、较大 2 次。均≤3/样本。代表两次完整动作已采完但在 teardown 时 watchdog exit124；大样本在再展开期间 exit124。原始 JSON 曾在动作结束设置 exit_code=0，而隔离器实际 exit124，最终以 `*-isolation.result.json` 为权威，summary 已纠正；候选脚本把 measurementComplete 与进程退出分开。

可复现瓶颈：代表/较大冷展开布局分别 9,365.6 / 21,822.5ms；stringify 159.9 / 429.5ms，巨型 pretty JSON 文本分别54,812,082 / 128,143,096字符。大样本 longtask 25,170ms，冷展开 JS heap 83.3→339.6MB。候选布局3.015 / 3.454ms，冷展开 heap 60.25→60.33 / 88.23→88.32MB；DOM element 143→167，却避免挂载巨型文本。不能仅凭这些 heap 趋势宣称 OOM。

原类最小采集对照：代表 capture-control 冷展开10,510.6ms，viewport screenshot（正常字体等待）168ms、body.outerHTML 54,819,190字符读取218ms，再开10,295.6ms。无需截图/DOM收集即可复现慢布局；本次并未复现原报告持续字体等待/DOM无返回。原报告故障根因仍 unknown；修复针对本次已证实的布局成本，已有 LazyDetails 保留，未用“再加 details”冒充根因修复。

完整导出按原对象后台 JSON.stringify + Blob SHA-256，取消 worker 可终止。代表导出861ms、较大1452ms；最大主线程 eventloop 延迟75.8 / 182.5ms（postMessage structured clone 仍有短暂成本，非完全零成本），没有数秒冻结。两者取消断言均通过；导出字节分别22,915,055 / 53,516,225，SHA：

- representative：`8bb0ffdf74eec04a5dcf366c2bf46309a5eedc58a37e563802c2ef9cea1fefa5`
- larger：`e0c7f4c9d152fc1be66b206469f3b4c3a166b3b65aafe2b00016f2e71cf14e5b`

与 fixture 逐字节相等，因此包括配置指纹、来源摘要、全部字段与原文未缺失。gzip 存档为 `perf/candidate/*-download.json.gz`。读取/下载均无网络、模型或工具调用。

**独立成本仍在**：n02 既有大交付 fetch/解析/持久化累计34.3s不属此读取 benchmark；本次正式第3次交付76,301,965B的headers16.080s、parsed20.279s、durableUi32.307s仍在 `logs/level05-e2e-03.log`。这些累计数字不能叫渲染耗时，更不能宣称本节点已修复。生产 bundle 有既有 Vite >500kB 提示，最终 JS gzip261.70kB；未扩大为代码分包任务。

## 检查命令、失败归因与退出码

所有命令 cwd 为 n06 worktree，每次 PowerShell 前置：

```powershell
$env:PATH='C:\Users\23985\Documents\Codex\2026-10-11\new-chat\work\toolchain\node_modules\.bin;' + $env:PATH
```

- `pnpm install --frozen-lockfile` → `logs/install.log` exit0。
- `pnpm add -E react-markdown@10.1.0 remark-gfm@4.0.1` → `logs/markdown-dependencies.log` exit0。
- `pnpm exec vitest run apps/web/tests/model-reading.test.tsx apps/web/tests/run-presentation.test.ts packages/contracts/tests/json-preservation.test.ts tests/integration/level04/frontend.test.ts tests/integration/level05/frontend.test.ts --pool=threads --maxWorkers=1` → `targeted-01.log` exit1：49过/1新按钮空格定位失败；既有41项全过。
- `pnpm exec vitest run apps/web/tests/model-reading.test.tsx --pool=threads --maxWorkers=1` → `reading-02.log` exit0（9项）；`reading-03.log` exit1（测试误改固定公开题题干），改为自由题后 `reading-04.log` exit0（10项）。没有放宽协议/评分。
- `pnpm exec tsc --noEmit` → `typecheck-01.log` exit2（漏留既有 describeEvent import），修复后02/03/04/final全部exit0。
- 受影响文件 `pnpm exec eslint ...` → `lint-01.log` exit1仅performance harness浏览器 globals；02/final exit0。最终精确受影响文件列表见 `commands.json` 和 `lint-delivery.log`；exit0，两个测试 JSX fixture 因仓库 ESLint 未配置 JSX 而警告 ignored（它们分别经过浏览器 esbuild 编译/执行）。
- `pnpm build` → `build.log` exit0；生产冻结 SHA 见 source-freeze。
- `pnpm exec playwright test --config apps/web/tests/e2e/playwright.config.ts`，`WORKSPACE_EVIDENCE_DIR=.../n06/browser/workspace` → `workspace-e2e-01.log`：7过/3败/1原有skip。三败是旧 fixture 首关空输入被 n03 拦截；仅填写正常 test input。02 large-content通过，两个replacement最初未命中 CRLF/第二处而仍失败，03同；04 `--grep 'stream gaps|refresh resumes'` exit0 2过。不同最终用例共10过+1 skip，原本断言未放宽。
- `pnpm exec playwright test --config tests/integration/n08/e2e/playwright.config.ts`，`N02_EVIDENCE_DIR=.../n06/browser` → `n08-e2e-01.log` exit0 3过。
- `pnpm exec playwright test --config tests/integration/n09/e2e/playwright.config.ts`，同证据环境变量 → `n09-e2e-01.log` exit0 3过。两者仅首访改等待自动初始化后的打开目录。
- `pnpm exec playwright test --config tests/integration/level05/e2e/playwright.config.ts`，`LEVEL05_EVIDENCE_DIR=.../n06/browser/level05` → `level05-e2e-01.log` exit1，8过/3败：两处旧首访按钮假设；双工具停止测试在服务器接受前提前release。
- 同配置 `--grep 'two-tool batch|actual inherited|actual browser recovery'` →02 exit1：我错误要求 stop 响应必须cancelled（合法为stopping），断言提前失败漏release，污染后续等待并出现429。保留日志，不能当产品429回归。拟终止自建测试树时进程已自然退出，taskkill PID不存在、没有实际杀进程，日志追加了更正。
- 同三例干净服务03 exit0（3过，完整course5.4min/recovery40.9s）。stop 响应只代表取消标志权威接受、不等于cleanup；按 `coordinator.ts:279` 允许 stopping/cancelled，并finally释放当前工具。`browser/level05-final/boundaries/partial-tool-stop-timeline.json`记录click→request→accepted→release，最终 tools1/groups0原断言保留。没有改上游生命周期。
- `pnpm exec playwright test --config tests/integration/n06/e2e/playwright.config.ts` →1080p-01 exit1 cwd配置；02 exit1刷新后未重绑test key；03 exit1使用不具verified toolCalls的测试model名称，换既有fixture指定模型；04 exit0长内容。补日志恢复/工具短标签断言后 `1080p-reading-final.log` 长内容仍过、reading因共享fixture累计6次调用误断总数0失败；改断前后增量，同配置 `--grep 'real browser parsing'` → `reading-browser-final.log` exit0。此前 reading-browser-01 是 strict locator 两个strong，收窄到题干。未改产品以迁就测试。

PERF 可复制最小命令（不要覆盖本次原始证据，使用新label；基线只读树路径由Manager提供）：

```powershell
pnpm exec tsx tests/integration/n06/perf/prepare.ts
node tests/integration/n06/perf/build.mjs . review-candidate
./tests/integration/n06/perf/run.ps1 -Label review-candidate -Sample representative -Mode minimal
./tests/integration/n06/perf/run.ps1 -Label review-candidate -Sample larger -Mode integrity
```

prepare 的首次两份失败日志因合成small未同步schema的history/messages/嵌套snapshot，accepted exit0后才测量。build baseline/candidate均exit0。每个隔离run完整argv/cwd/desktop/exit在 `perf/<label>/*-isolation*.json`，partial输出同目录保留。临时编译bundle和未压缩重复下载归档到 ignored `test-results/n06-perf`，已记录其SHA；后续build/measure也使用此临时目录。提交包含gzip原始样本/下载、metrics、截图和脚本；不提交生成JS/sourcemap。

## 交付前公开题回归修正

Manager 复核发现 conditionals 两道既有公开题没有 Markdown 围栏，通用 Markdown 会把 Python 缩进作为段落语法吃掉。保留此发现并追加 `artifact-conditionals-red.log`（3反例失败/10既有通过）和 green（13/13）。只在 ArtifactPrompt 叶子对 id + 完整公开 prompt（仅规范化 CRLF/CR→LF 匹配）做文字/已知 Python code 的呈现投射；不猜任意代码，不改公开常量、raw、schema 或评分。三种换行、两道真实题的 code.textContent、原始 JSON 复制均验证。

`artifact-conditionals-browser.log` exit0；`browser/reading/conditionals-repair/` 的截图已查看，两个代码块的四空格缩进清楚，computed white-space=pre，LF/CRLF raw 复制精确且调用增量0。最终 typecheck-artifact-final/lint-artifact-final/lint-delivery 均exit0。没有重跑不受影响的生命周期/性能。源码修复提交 c25a311 与原性能 3da87a9 区别见 final-source-proof；原性能 freeze 未改写。

## n07 接口与不能破坏的契约

```tsx
<MarkdownText text={question.prompt} />             // block，不嵌入 p/h5
<MarkdownText text={option.text} mode="inline" />  // 可放入 li/span
<ModelReply text={reply} identity={runId} streaming={active} />
<ModelCalls events={trace.events} streaming={active} />
<RawText text={exactSource} label="原始完整回复" />
<JsonInspector value={completeSnapshot} label="完整原始 JSON" />
```

- `MarkdownText` 是纯展示；需要可复制原文入口的自由文本用 `ModelReply`。原文复制/分页来自 props，绝不从渲染 DOM 反推。
- `BoundedContent` 是带可聚焦 region 的局部滚动容器；传明确 label。`JsonInspector` 只挂载当前路径的40字段/原文页；不要再把大对象 JSON.stringify 放入其周围的 render/hidden details。
- source text、题目key/optionKey、评分、请求、历史落盘、来源摘要、版本/签名保持原数据；不解析/修复JSON来帮助过关。
- 状态权限仍由 n01/n02 controller 提供，阅读器不决定 canEdit/canStart/canDeliver。unknown 只查原命令、n02墓碑与CAS原文保留；stop终态不等于preparation drain，n05取消清理契约不变；n04 currentComposeAttempt身份不变。
- Artifact 内部 ArtifactPrompt 保留两道已知公开 Python 题的隐式代码契约，n07 不要用通用 MarkdownText 替回；其余自由题照常 Markdown。
- 教材接入可复用block/inline，但不要为阅读放宽HTML/URL策略。选项重复字母、知识点教学排版由 n07 处理，n06没有修改key/答案。

交付时产品工作树干净；本节点自建浏览器/服务均关闭，30905/30906/3196/3198/3199/5174无监听。全量check与真实外部调用留给g01。n06后续不自行合入候选。
