# g01 · 固定验收与本地交付

状态：**g01 完成，R01–R14 已满足；交给 Manager 合入任务候选并提交用户最终本地合入决定。** 没有 master 合入、远端推送或部署授权，也没有执行这些操作。成功后已停止全部模型调用；Owner 完成本 handoff 的独立文档提交后停止写入。

## 固定提交与范围

- 批准计划 `level-04-build-loop@1.0.0`；digest `90364e2bc75456836c64af6052bcc45e1def963ddfe28e6cc0b1ee7975378707` 未变。
- 唯一工作树 `C:/Users/23985/Documents/ChatGPT/.agent-learning-worktrees/level04-g01`，分支 `codex/level-04-build-loop-g01`。
- 输入候选 `966c31361571b5735dd1e6bac3f3db998abfe268`，包含全部已接受实现。
- g01 首批验收资产 `e2078276271b97049e60cd3efd6642c2605ef1aa`；逐预约候选标识补充 `d384dce`。
- g01 发现配置事件异步读取旧值，退原 n04 修复；仅机械合入已接受 Owner 提交 `8b5c40db4c6ff49f6142ea84fec9507dc0a5e206`，固定产品候选 `279b1d13390414608921a4a9e0e9fcbd78d416b5`。
- 修复验收脚本/隔离演练 `9a26cb20c268b67fbd3703dbae0c1de936684bd0`；最终脚本及完整真实验收候选 `d6739aacc7952d4bd8bb6671226ca00faa4178ca`，产品与279b1d一致。
- **证据和发布说明交付提交 `d8fa6ce3cf0e66f34266753f727c7ace52e9557c`**；本 handoff 跟随为独立文档提交，最终 clean HEAD 由 Owner 最终回报固定。后两者没有产品/测试逻辑修改。

Owner 只新增验收资产、g01证据、0.2.0发布说明和本handoff；没有改Manager state/events/输入决策、旧0.1.0验收断言、生产控制器/规则/transport/evidence。n04产品修复由其Owner交付并按Manager指令合入。所有旧历史和n01–n04证据保留。

## 可直接运行的交付

**已构建并核对哈希的 dist 位于 level04-g01 工作树。** 请从该目录运行，不能假设 level04-task 目录已有相同dist：

```powershell
Set-Location 'C:/Users/23985/Documents/ChatGPT/.agent-learning-worktrees/level04-g01'
$env:PATH='C:/Users/23985/Documents/ChatGPT/.agent-learning-worktrees/.level04-manager;' + $env:PATH
pnpm start
```

访问 `http://127.0.0.1:3000`。任务候选合入后，其他工作树需使用同版本Node24.19.0/pnpm11.19.0先 `pnpm build` 再 `pnpm start`。依赖可用 `pnpm install --frozen-lockfile --offline` 安装。新会话由用户重新绑定自己的凭据，不会自动重跑本验收。

[0.2.0完整发布说明](../../../release/0.2.0/release-notes.md)含版本、启动步骤、产物哈希与剩余限制。[build-hashes.json](../../../work-products/level-04-build-loop/g01/production/build-hashes.json)对应最终产品：server SHA256 `4913c7d7c61797fa452172cdccd61d94238c7ef2e5447f06fde382d3b4b82692`，web JS SHA256 `76c7fe8fa08425579bda75e286df82f618193b816367449c6ecd4c64533f38ee`。

## 门禁与证据

[verification.md](../../../work-products/level-04-build-loop/g01/verification.md)是完整命令及R01–R14索引，真实列已填写具体产物与完成结果。

- 固定初始候选 `pnpm check`：lint/边界/typecheck、42 files / 498 tests、web/server build通过。
- 五指定Playwright配置顺序通过：workspace10+原1skip，n07 6，n08 3，n09 3，原level04完整三轮1。目录变量均写g01，没有覆盖原产物。
- 产品定向修复后仅重跑受影响level04全部3例（配置、完整三轮、g01复现）和build/生产dist冒烟，均通过；不把重叠用例相加。
- dist四关API均200、未发布入口404、没有测试包泄漏、默认连接绑定零启动请求。
- 全部历史实际导出行v1→v2后不变；3旧完成快照可读，5项其引用旧能力定义一致；从原第三关快照继承绑定且不带历史。
- 1440/420/390正式组件截图、键盘连接/断开、全屏/Escape焦点、日志折叠、按需教学、长消息滚动、reduced motion、迟到/停止/恢复/刷新均有本候选自动或明确视觉证据。
- 同一真实runner另用隔离fixture验证正常三轮、启动后观察异常的只读采集、404后修正通关，均标test、外部模型0、真实凭据读取0。脚本typecheck/ESLint/default-disabled通过。

## 真实结果与准确额度

继承实际第三关snapshot `completion-cac577da-90ef-4e82-a690-0181b6fe637d`，JSON.stringify SHA256 `9e186164116b06995c19376d36f6adb17a7706eae0c7e7af1c9034db126b68de`。保留原 `https://api.deepseek.com` / `deepseek-v4-flash` / `options={}`；未收费重跑前三关。生产createProductionApplication/adapter/transport/evidence均未改、未包装，原公网地址校验保留。

真实第三轮第一次正式尝试同次evaluation `a2bba8db-bc25-422c-a5d1-a50abc809135` passed；run `run-1fbeec72-d8aa-4193-bb3f-14801516892d`，已保存snapshot `completion-a2bba8db-bc25-422c-a5d1-a50abc809135`。该轮一个响应请求两页，工具顺序执行，再一个响应正常结束。真实两页正文16039/35642 code points，全文三字段回传无blocks；两卡四答案正确、来源/标题来自可信页面；旧第三关快照不变。实际通过图可只读转换并按测试目标限制2编译，历史/知识卡/凭据未带入新对话，未注册或收费运行第五关。

| 成功路径 | confirmed model sent | input / output / total tokens |
| --- | ---: | ---: |
| round1 | 1 | 350 / 51 / 401 |
| round2 | 1 | 4857 / 400 / 5257 |
| round3 | 2 | 15216 / 236 / 15452 |
| 已知合计 | **4** | **20423 / 687 / 21110** |

此外保留 **1次旧不确定模型预约**，actual sent和usage未知，永久按已消耗1扣减。当前保守总预约 **9/14**（旧unknown1、新教学1+1、final6），第三轮尝试 **1/2**，凭据文件读取共 **3次**。成功后ledger.success=true阻止新调用。上述已知usage不含未知调用；不声称供应商账单货币硬封顶，不从历史人民币额度推算费用。

[真实总结](../../../work-products/level-04-build-loop/g01/real/summary.json)、[预算账本](../../../work-products/level-04-build-loop/g01/real/budget-ledger.json)、[同次评测](../../../work-products/level-04-build-loop/g01/real/evaluation-4.json)、[completion证明](../../../work-products/level-04-build-loop/g01/real/completion-proof.json)、[真实继承](../../../work-products/level-04-build-loop/g01/real/actual-reward-inheritance.json)和完整report/contents/stores可重读。Manager独立核对14份content refs长度/摘要、调用关联、相同evaluation/snapshot、冻结6/2048/197632及真实两卡截图通过。

## 失败修复与限制

第一次启用因产品选择6保存4被预派发门禁拦住，预约0；原n04已修复。之后一次真实第一轮启动后，验收脚本GET报告漏Origin，进程关闭导致报告不可恢复；该unknown1原件在 `real/report-read-failure`，绝未清零或推定未发送。Manager基于原manifest14总上限，在task commit `34051ed`、`g01-inputs.json.manualRecoveryDecision` 明确允许一次保守扣减后的人工教学恢复。脚本先修复全GET Origin、无費预检、句柄/计数优先落盘、异常时只读收集原run再close，完成三种隔离演练并固定review后执行。恢复路径无自动重试且首次final成功。`real/failure.json`是保留历史失败，最终状态以summary/ledger为准。

凭据仅在Node内存使用：UI填无敏感占位符，Node向同一真实生产session绑定并转交真实HTTP结果；不合成generation，不替换运行/评测/content响应。无实际key进入日志/截图/证据/提交；browser-state排除cookies，进程已关闭。

剩余限制：既有native OPFS 1项skip未重新检验历史headless问题；Vite >500 KB chunk提示仍在且build成功；窄屏全图较长但可纵向滚动/逐轮聚焦/全屏；旧unknown调用的实际发送和usage不能恢复。没有缺失的核心场景或新增skip，也没有把fixture当真实供应商证据。
