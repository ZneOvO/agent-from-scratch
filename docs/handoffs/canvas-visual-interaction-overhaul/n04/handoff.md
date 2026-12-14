# n04 handoff — 正式暖色工坊与课程整合

已完成。生产源码与核心验证实现：`6ffb90959dcaedd8546602c2853afa50b4b5de8f`；本 handoff/产物/补充只读截图脚本在其后的证据提交。基线 `c421bdf8d351667ff7288f5e31cdd58c67000d14`，分支 `codex/canvas-visual-n04`。唯一施工树 `C:/Users/23985/Documents/ChatGPT/.agent-learning-worktrees/canvas-visual-n04`。未合 master、push、发布或制作ZIP；旧n03树停止写入。

## 已交付

正式 CanvasWorkbench 采用轻量关卡/当前任务/运行停止评测/进度栏，画布成为主体。长题面、教学历史、共享连接/额度、工具声明和诊断按需打开，实际输出可完整结构化阅读。保留第一关空图、后关首次只复制前关最后完整通过图/布局一次、独立草稿、换教学轮不清图、9题同方法评分、最后通过版与第五关会话机制。共享工具声明仍按原流程确认；单实例 Tool Use maxRequests 不再被共享声明编辑重置。共享表单字段从当前 graph 的声明读取，undo 恢复图后不会被旧 tool 表单元数据覆盖。

全部节点双击/按钮/键盘进入 ComponentDetails；当前配置、冻结详情及明确旧记录入口分开。清空图后仍可阅读已删除实例的真实旧快照，当前配置显示不可用并不可提交。控制入口仅第四关开放，前三关隐藏且提交端拒绝越界入口变更。

## 固定事务与 scope 边界

- 新导出 `CanvasTransactionHandle.commit(transform: (current: CanvasDocument) => CanvasDocument, change: CanvasChange): void`；TeachingCanvas 的可选 `transactionRef` 接收它。同步执行既有 emit/CanvasHistory/onChange，不创建第二份history或执行图。transform读最新document，语义锁拒绝后不记录历史。
- 详情保存使用 `applyConfigurationCommit(detailKey, latest, request, latestLocked)` 与 `configurationCommitIsSemantic(request)`；detailKey包含 workspace/origin/level/round-or-case/文档generation，核验node/name/entry基线。一次事务写graph/editorState并由正式CanvasWorkspaceStore保存。displayName、布局、路线、视口、图层不改变方法；config/entry变化才使当前编译/方法进度失效。
- Canvas的documentKey仅workspace/level/generation（加载或恢复才换），教学轮/题目切换不另起history。详情scope则严格workspace+origin+level+teaching round或case taskSetVersion/caseId。`CanvasTeachingPlugin.target`现在只接收 `Pick<CanvasTeachingContext,'draft'>`，不依赖被阅读的旧Run。
- 唯一 RunDetailReader 负责最新已启动尝试/evidence/content；工作台不再调用旧 latest-run。currentAttempt + AttemptSelection 的 checking/not-started/unknown/current屏障独立控制本轮输出、默认详情及评测选择。预检拒绝显示「未启动，未产生本轮证据」，旧记录只经明确入口阅读，恢复图也不会悄悄恢复旧评测目标。
- 新Run handle接受立即切到该ID，reader期待该ID且不回退。scope变化立即隐藏旧Run；draftLevel阻止切关瞬间向新关发旧case请求。revision/scope/reader epoch拒绝晚返回的编译、读取、开始及评测结果。
- 评测点击重新读取latest并重新compile，必须仍是所选最新Run、completed、durable、evidence匹配、methodHash/input相同、原eligibility允许。failed/cancelled/interrupted/partial无回退；原服务端evaluate身份规则未修改。教学加入历史/推进轮次也只得到当前身份匹配的teaching Run，旧可读attempt不能推进改过输入的方法。
- 完成、单题通过N/N、整关完成分开显示；撤销回已通过hash会更新临时方法修改notice。首次完成保存seenCompletion并弹当前视野modal；重评同响应、无重复弹窗或外部调用。

`ComponentDetails`新增可选 `allowEntryEditing`（正式接入显式number===4）及 `readContext`（旧记录解释）。没有新增服务API、storage/schema迁移、评分/供应商/runtime协议变更。

## 检查与数据来源

详见 [报告](../../../work-products/canvas-visual-interaction-overhaul/n04/report.md) 与 [实际结果](../../../work-products/canvas-visual-interaction-overhaul/n04/verification-results.json)。最终typecheck、受影响ESLint、boundaries、build、两指定Playwright配置、11组正式工作台负例、独立首次完成/重评检查均exit0。首轮受影响23文件152测试有1个旧输出上限提示失败，已修复；最终聚焦5文件23测试全过。去重覆盖23文件153测试，无未关闭失败；没有把原失败命令标绿。

旧v2草稿通过 Git 固定旧store blob `164dde61f09627f191addf3f3919b7814da85063` 执行生成；Canvas schema blob `f65d8ff33e28376dc71deb19555b78b43d838ac2`。两者与本候选生产文件仍字节一致。legacy-fixture仅将UI barrel导入指向同一pure state导出以避免Node加载CSS，不改变store方法；使用fake-indexeddb创建全新旧格式资料，再导入正式浏览器IDB读取。历史Run/通过版由未改变的v2正式compile/start/evaluate/持久化链生成，服务关闭再打开；没有旧个人profile或手工passed注入。9历史Run和4通过版逐项保持，浏览器关闭重开后graph/route/name/viewport保持。

账本：独立前三关18模型/3工具；完整9题+第五关最终32/15；3199负例seed22/11，UI success/failed/stop共5/3；通关截图seed19/8（8题），最后一题UI3/3，评测与重评0/0。均为fixture替身，真实模型/网页总计0。详情、配置、布局、纯读取与重开均不增加调用。对应JSON保留每个Run及判断，不混加不同profile为一次旅程。

## g01复现

每条shell显式使用本候选工作树。PATH首位设为 `C:/Users/23985/Documents/ChatGPT/从零开始的agent学习/docs/execution/canvas-visual-interaction-overhaul/toolchain/bin`，Node24.19.0/pnpm11.19.0；先offline frozen install。

1. `pnpm exec vite build`。正式renderer仍 `apps/web/src/main.tsx`，未使用替换页面。
2. 两条正式课程 `pnpm exec playwright test --config tests/integration/canvas-workbench/playwright.config.ts` 和 `...canvas-loop/playwright.config.ts` **共用3196，必须串行**。loop包含完整前三关，按原20/min启动限流等待；checkpoint已等待真实modal可见。默认各自新fixture资料。
3. `node node_modules/tsx/dist/cli.mjs tests/integration/canvas-workshop/server.ts` 在3199自动生成新 `canvas-workshop-n04-*` profile，真实教学+9题seed、固定旧store生成草稿、关闭服务存储后重开。另一终端 `node tests/integration/canvas-workshop/verify.mjs`：新的持久浏览器profile，11组负例/两尺寸截图/真实浏览器关闭重开。快速重载矩阵跨原60秒读取限流窗口等待，未放宽生产限制。
4. 停掉属于此脚本的3199进程。新启动时设 `N04_WORKSHOP_MODE=completion`，同server生成另一全新profile（教学+前8题）；运行 `node tests/integration/canvas-workshop/completion.mjs`，正式页面真实运行并评测第9题，得到首次完成两尺寸截图及重评幂等证据。随后 `node tests/integration/canvas-workshop/reads.mjs` 补L1完整输出、L3声明/真实工具I/O、L4选中相关线，计数不变。清除环境变量后下次恢复默认九题seed。
5. 不使用已有个人profile。测试浏览器均headless，不向用户桌面发键鼠。g01原生脚本应在**完成resize/布局稳定后，显式点击全图概览并核验所有节点四边在画布surface内**再截图。resize本身保持保存viewport；不得把1440的viewport直接缩窗后的截断视图标为1366全图概览。

主证据在 `workshop/l4-overview-*`、`configuration-*`、`latest-loop-*`、`completed-feedback-*`；其他在canvas-loop与workshop目录。概览边界与dialog/footer几何见workshop/verification.json。L4 fixture是11/24，不替代n02参考11/20门禁。所有客户区为CSS1440×900/1366×768、DPR1，未声称原生Windows DPI通过。

## 剩余门禁

没有已知未修复n04功能finding。g01仍需最终根pnpm check、Windows原生隔离WebView2指针/DPI/保存门禁、ZIP与冷启动/重启；冻结计划两个preview脚本26个rooteslint错误由Manager约定的精确路径ignore处理，未修改批准计划/全局lint。构建有原有约1.11MB单JS chunk advisory，无构建失败。第五关未重新设计或改协议；日志中的停止抢先完成交接 SESSION_RUN_ENDED 属已处理终态，未伪算模型调用。
