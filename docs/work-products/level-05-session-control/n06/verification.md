# n06 验证记录

基线：`496980bae91ad9637277b451feacfbfd1da6f388`；Manager 串行同步真实 preflight 至 `93704aa39397a8aceb71bbef723b203214fefcbb`，同步 n04 格式/半成品参考修复至 `227bce7c5be218d300e2c372df68020120c5f499`。

只使用隔离临时签名目录、显式 test-origin 确定性 external wire。没有读取用户凭据，没有外网或付费模型调用。浏览器为 headless Edge，未发送桌面输入。

## 已发现并复现的问题

1. 测试 Vite 代理最初改写 Host，真实同源 guard 返回 403。测试代理改为保留外部 `127.0.0.1:30905` Host；未放宽生产 guard。
2. 原 `HttpSessionApiClient` 把原生 fetch 当作对象方法调用，Edge 返回 `Illegal invocation`，首次 recover 保守锁住页面。适配为 `.call(globalThis, …)`，与既有 ApiClient 相同。后续浏览器可正常恢复、创建、提交和运行。
3. n04 `sessionRoundReference(advanceSessionSolution(actual,2),2)` 原样返回半成品。交 Manager 退 n04，修复已在 `227bce7c` 同步。浏览器每轮验证当前半成品的只读参考，确认查看参考没有改草稿，再逐端口键盘连接。
4. 真实 HTTP 归档读取阻塞使原控制器心跳饥饿。`frontend.test.ts` 的 `blocked archive` 反例在相同时钟轨迹下，修前 `{beats:0,generation:1,calls:1,paused:true}`；修后 `{beats:1,generation:1,calls:1,paused:false}`，执行锁仍持有。心跳现在独立 single-flight，以真实 workspace active 的 owner/session/chain/fence/generation 校验身份；不确认保存或消费、不释放锁、不恢复暂停队列。同步与 IDB 写入仍串行。
5. 更正此前 n03 “真实 socket SSE”证据：旧测试用 Node fetch 连随机端口并自带 Host，原生 fetch 未保留该 Host，SSE 被同源 guard 403 拒绝；旧用例实际上靠轮询完成。现在专用测试传输使用 `node:http` 保留明确的 fixture Host/origin/cookie，传输真实 SSE socket 字节，并强制断言 200/event-stream；SSE 测试新增收到真实 frame 的断言，不再只看最终状态。

## 已执行命令

当前进程 PATH 首项为 `C:/Users/23985/Documents/ChatGPT/.agent-learning-worktrees/.level05-manager`，pnpm 11.19.0 / Node 24.19.0；`pnpm install --frozen-lockfile --offline` 成功，未升级依赖或锁。

- `pnpm exec vitest run tests/integration/level05/frontend.test.ts apps/web/tests/session-http-join.test.ts apps/web/tests/session-control.test.ts`：53/53 通过（2026-10-02，33.92s），含修前失败的归档阻塞反例。
- `node node_modules/typescript/bin/tsc --noEmit`：通过。
- 定向 ESLint（全部 n06 修改前端与新测试）：通过；最终仍须按交付候选重验。
- 正式浏览器命令：`pnpm exec playwright test -c tests/integration/level05/e2e/playwright.config.ts`。早期运行曾失败，最终通过结果见下方固定候选记录。

浏览器真实第四关来源固定为 `completion-a2bba8db-bc25-422c-a5d1-a50abc809135`，来自既有 `g01/real/completion-proof.json`。第五成绩只允许真实后端纯提交/检查结果经 applyCompletion 保存；测试没有直接写第五成绩。

## 收敛后的固定实现

受测实现/测试提交：`12dfa5a`。冻结前 Node24.19.0 / pnpm11.19.0：
- `pnpm exec vitest run apps/web/tests tests/integration/level04/frontend.test.ts tests/integration/level05/frontend.test.ts`：8 files / 108 tests passed，33.48s。
- `pnpm typecheck`：passed。
- `pnpm lint`：passed，包含 shared contracts dependency boundary。
- `pnpm build`：passed，web JS 677.21kB（gzip204.75kB），500kB chunk提示非阻断。
- `git diff --cached --check`：passed。

启动目标适配曾发生一次编辑替换误中同形代码，相关回归发现changeInput未定义变量及start仍读当前查看B；3项失败明确复现，立即停止当时fresh浏览器（到R5A，不计通过）。精确修复changeInput在await前捕获base、start读显式目标后，上述108项全部通过。最终fresh只使用冻结提交，不混用修改中的代码。

定向现场（非fresh五轮）主流程后段：1 passed / 4.1m，真实passed→A not_passed/B不变→A修复passed，改配置拒绝旧双方、实际请求定位、打印两份独立PDF、删除保留原完整通关材料。故障用例：1 passed / 53.7s（用例38.0s），实际调用0→4；原Run刷新恢复/队列暂停，save retry 0额外调用，stop 0额外调用，同/新签名根重启符合预期。

修复实际视觉问题：移动交付select溢出→field minmax(0,1fr)、select width/min-width及完整来源独立换行；共享nav button的28px网格污染Session tabs→Session专属display:block/width:auto/min-width:0，不改旧课程导航规则。修前截图不作为最终通过材料；最终fresh重拍后实际查看。

容量已有实际三次HTTP响应52,597,021 / 63,676,859 / 74,971,359 bytes；第一轮14s左右parse，第三轮22.267s。交付等待按HTTP/body/parse/本地durable完成分段，不能拿15s标题断言误判后端纯judge结果。Run链等待按真实checkpoint/consumption/revision/owner变化每步30s，未改生产Run预算/heartbeat/保存期限。定向18次浏览器观察间隔最大7,437ms、最终owner=null、全部Run completed；此值含轮询IDB读取，不是服务端精确ack耗时。

默认完整浏览器输出为 `docs/work-products/level-05-session-control/n06/browser`；g01可设置 `LEVEL05_EVIDENCE_DIR` 到自己的目录。截图、完整gzip成绩、观察、barriers、逐交付capacity都随此目录。静态 `capacity-observation.json` 是本次真实R1–R5现场的结构分解，不由测试覆盖。每次复验用例不需要恢复场景、签名目录或环境变量；临时现场只在ignored test-results/临时目录。

旧第四关浏览器回归（同一固定实现）：
```powershell
$env:LEVEL04_EVIDENCE_DIR='docs/work-products/level-05-session-control/n06/legacy/level04'
pnpm exec playwright test -c tests/integration/level04/e2e/playwright.config.ts course.spec.ts
```
2 passed / 31.0s：configuration events 8.2s；formal React course三轮/真实fixture来源/奖励保存/restore/refresh 10.2s。没有改旧测试逻辑或覆盖旧发布证据。早期第一至三关全套页面回归仍由g01统一执行；活动第五关切第一关的禁编辑/禁启动已由本次fault浏览器验证。

## 固定候选的完整fresh结果

`12dfa5a` 下不设置任何LEVEL05恢复变量执行完整命令：**2 passed / 6.3m**。主流程5.4m，故障46.3s。没有直接注入第五Run/证据/成绩；R1–R5全部实际页面构图/操作，主流程22次真实fixture模型派发。三次交付完整结果为passed → A not_passed/B保持原Run → A修复passed；最后独立打印A/B各2页，实际奖励展开、配置变化双侧旧作品拒绝、删除后原完整快照SHA256一致。

`final-verification.json` 和 browser/observations.json记录本次fresh材料与完整gzip哈希；browser/capacity.json记录三次HTTP字节/时间；browser/barriers.json记录54次实际checkpoint/消费/revision/owner变化，最大观察间隔7,910ms，最后Run completed、owner=null。生产30秒保存期限未改。第三次交付整体durable UI 35.061s属于无活动Run的纯检查+完整报告落盘，不是Run持久屏障35秒。

完整fresh中的stop场景有一条新排队提交与第二标签reconnect交错收到SESSION_CONNECTION_STALE。页面保留原文，stop仍0新增调用，但原断言没先等该输入accepted，不能将这一次结果宣称“已接受队列被停止”。按Manager要求独立强化测试提交 `1de1cd7`：先查真实SessionInput acceptedAt/state=pending/无effectiveCallId，然后第二标签重连、停止，查同inputId paused且仍无callId。该提交只有测试，不改12dfa5a生产或五轮主流程；最终故障定向结果另列。

强化测试候选 `1de1cd7` 定向故障：1 passed / 51.3s，用例41.5s。真实输入先accepted/pending/no callId，再另标签reconnect与stop，最终同inputId paused，调用0→4。

实际截图进一步发现继续对话框关闭后共用previewInput会展开之前编辑文本。修复提交 `14848ec` 把editDraft（inputId+text）与继续预览/会话名称分离；继续成功清预览，已不能编辑时保留原文并禁保存。全仓typecheck、两文件eslint、diff-check通过；故障用例新增“继续后没有编辑框”断言并在14848ec重跑：**1 passed / 49.3s**，用例40.2s，已接受的停止输入仍paused/no callId、重写及stop均0新增派发。主流程代码和运行/协议未变，不再重复五轮；g01完整运行最终套件。

这次双标签交换owner时还出现一次旧heartbeat的真实409 SESSION_CONNECTION_STALE，UI仍可恢复到generation3、停止并释放，未重复调用或锁死。它不是输入提交失败，accepted停止输入断言已满足。该非致命旧提示已在下述0472eeb中修复。

最终heartbeat修复候选 `0472eeb`：旧owner/代次的迟到失败不再污染当前提示。失败路径先核对本地lease，读取实际workspaceStatus，最后再次核对本地owner/agentSession/chain/fence/generation与epoch；当前owner的真实传输错误仍报告。不确认保存/消费、不续租、不释放锁、不扩大期限。精确真实HTTP对照两例：另一controller接管generation2后旧heartbeat实际409但旧controller.error仍null；未接管时显式真实传输故障仍显示。原blocked archive和本标签epoch切换用例保留。

`pnpm exec vitest run tests/integration/level05/frontend.test.ts apps/web/tests/session-http-join.test.ts apps/web/tests/session-control.test.ts`：**3 files / 57 tests passed，35.18s**。全仓typecheck、两文件ESLint和cached diff check通过。最后只复验受影响故障浏览器，不重复无变化的五轮主流程。


最终0472eeb定向故障：**1 passed /48.8s**（用例39.0s），真实accepted输入停止后paused/no callId，调用0→4；最后停止390截图实际查看无旧STALE提示。最终build passed，web JS677.99kB/gzip204.93kB，非阻断chunk提示。至此n06范围完成，未扩大到g01真实模型/长失联/边界验收。
