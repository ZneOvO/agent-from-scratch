# g01 集成验收记录

计划 `level-04-build-loop@1.0.0`，digest `90364e2bc75456836c64af6052bcc45e1def963ddfe28e6cc0b1ee7975378707`。起始候选 `966c31361571b5735dd1e6bac3f3db998abfe268`；接受 n04 配置事件修复后固定产品候选 `279b1d13390414608921a4a9e0e9fcbd78d416b5`。真实三轮验收固定候选 `d6739aacc7952d4bd8bb6671226ca00faa4178ca` 与该产品相同，只新增验收资产。所有命令使用 Node 24.19.0 / pnpm 11.19.0，Windows / 后台 headless Edge154.0.4258.48。**R01–R14 当前门禁均满足，真实第三轮首次正式尝试已通关并保存，成功后停止模型调用。**

## 集中门禁

| 命令 | 结果 | 本次证据 |
| --- | --- | --- |
| `pnpm install --frozen-lockfile --offline` | 通过，没有变更依赖/锁文件 | 运行工具输出 |
| `pnpm check` | lint、边界、typecheck、42 files / 498 tests、web/server build 通过 | [check.log](check.log) |
| `pnpm exec playwright test --config apps/web/tests/e2e/playwright.config.ts` | 10 pass，1 原有 skip | [e2e-workspace.log](e2e-workspace.log)、[workspace](workspace/) |
| `pnpm exec playwright test --config tests/integration/n07/e2e/playwright.config.ts` | 6 pass | [e2e-n07.log](e2e-n07.log)、[N07](N07/) |
| `pnpm exec playwright test --config tests/integration/n08/e2e/playwright.config.ts` | 3 pass | [e2e-n08.log](e2e-n08.log)、[N08](N08/) |
| `pnpm exec playwright test --config tests/integration/n09/e2e/playwright.config.ts` | 3 pass | [e2e-n09.log](e2e-n09.log)、[N09](N09/) |
| `pnpm exec playwright test --config tests/integration/level04/e2e/playwright.config.ts` | 原完整三轮用例 1 pass | [e2e-level04.log](e2e-level04.log)、[browser](browser/) |
| `node tests/fixtures/level04/check-production.mjs` | 实际 dist 四关API、绑定0起跑、无测试代码、哈希通过 | [production](production/) |
| `pnpm exec tsx tests/fixtures/level04/check-legacy.ts` | 所有历史导出行升级后不变，3旧快照与5项其依赖能力定义一致 | [legacy-regression.json](legacy-regression.json) |
| 修复后 `pnpm build` + level04完整配置 + 生产冒烟 | 3个第四关用例全部通过；构建/生产通过 | [repaired-level04.log](repaired-level04.log)、[repaired-build.log](repaired-build.log)、[repaired-browser](repaired-browser/)、[production](production/) |
| 同runner隔离演练：正常三轮 / 启动后观察异常 / 404后修正 | 三种均通过；外部模型0，真实凭据读取0 | [正常](runner-fixture-success-1790800720437/summary.json)、[异常采集](runner-fixture-failure-1790800752866/exception-collection.json)、[404修正](runner-fixture-recoverable-1790800960438/summary.json) |
| 显式一次恢复真实三轮 | 两教学completed，第三轮同次evaluation passed且snapshot持久化；script exit0 | [real-recovery-run.log](real-recovery-run.log)、[real/summary.json](real/summary.json) |

五个浏览器配置顺序运行，不争用服务端口；workspace/N02/N03/LEVEL04 目录变量均指向 g01，未覆盖此前版本或节点产物。测试计数有重叠，不相加为一个新的总测试数。`pnpm check` 在运行新增验收资产前完成，新增资产另做 typecheck/ESLint。

既有 OPFS skip 来自历史测试注释：当时 headless-shell 获取原生文件句柄退出，完整 headless Chromium 当时无法启动。本次没有重新测试该历史环境问题，也没有新增 skip。不得把它说成当前 Edge 已验证的不支持。Vite 保留大于 500 KB chunk 的构建提示；实际构建成功。

## 当前发现与返修

1. 真实脚本第一次启用被请求前门禁拒绝：UI 选择6后异步保存读取旧值4；没有预约或模型请求，读取明确授权凭据1次。原结果保留在 [real/pre-dispatch-limit-failure](real/pre-dispatch-limit-failure/)。[g01-limit.spec.ts](../../../../tests/integration/level04/e2e/g01-limit.spec.ts) 无付费复现，日志 [limit-repro.log](limit-repro.log) 显示 `Expected 6 / Received 4`。产品修复退 n04，其 `8b5c40db4c6ff49f6142ea84fec9507dc0a5e206` 已接受并机械合入；g01未自行改产品。后续真实脚本在读密钥前同时核验UI和IDB已保存6。
2. 新生产冒烟脚本最初误把首关空初稿当成已配置默认模型、未展开配置模块；已修正验收资产，先核验空初稿，再显式填写默认连接并绑定。历史断言错误保存在 [production/initial-script-assertion.log](production/initial-script-assertion.log)，不是产品缺陷。旧0.1.0发布脚本保持不变。
3. 修复后首个真实启动已预约1，验收脚本的Node报告GET漏Origin，收到error对象后失败并关闭非持久浏览器/生产app，原run报告不可恢复。见 [real/report-read-failure](real/report-read-failure/)。这1次actual sent和usage仍未知，永久保守扣1；没有清零，也没有由截图的预算1推断实际发送。Manager依据原manifest总14硬上限，在task commit `34051ed` 的 `g01-inputs.json.manualRecoveryDecision` 明确允许一次修复后的人工教学重启，最终尝试仍最多2。修复统一Origin读取、付费前预检、先保存启动句柄、任何异常先采集既有run/report/content/stores再关闭；隔离异常演练证明不重派发。正常演练还发现键盘源选择后缺少等待，补为与既有正式e2e一致的aria-pressed断言，之后完整演练通过。
4. 最终真实恢复无失败或自动重试。**已确认4模型请求**，usage input20423/output687/total21110；另旧unknown1不包含在这些已知数内。总保守预约 **9/14**，第三轮尝试 **1/2**，凭据读取总3。`real/failure.json` 是保留的历史失败，不代表最终状态；最终状态看 `real/summary.json` 和账本success=true。

## 视觉观察

已直接查看本候选截图：1440宽接线页保留左组件入口、中功能面板、右日志；390宽自然纵排，焦点外框可见；知识卡两列标题/来源/答案清楚。完整图在窄屏很长，首屏不可能展示全部节点；全屏与逐轮聚焦仍可用，没有页面横向溢出。截图和自动断言分别作为视觉与交互证据，不把截图视为供应商证据。

桌面/420/390、键盘连接、Escape两层行为、全屏恢复焦点、reduced motion、活跃模型/工具节点、模块切换不重复请求、回退/刷新不发起新调用均由正式React确定性用例记录。真实脚本另补三轮初始状态、按需教学、日志折叠、键盘断线重接、完整工具消息滚动、真实两卡和实际奖励展开。

## R01–R14 证据索引

下表均为已满足。确定性测试由本次check/指定浏览器命令证明；历史n01测量是明确复用的已接受真实证据。所有runner-fixture产物都标为test，不能代替real目录的供应商证据。

| ID | 当前候选确定性证据/已接受依赖 | 当前真实或交付证据 |
| --- | --- | --- |
| R01 | [四关dist公开范围](production/four-level-scope.json)、[实际旧存档](legacy-regression.json) | [summary](real/summary.json)源第三关hash固定；[completion-proof](real/completion-proof.json)已保存第四关 |
| R02 | adapter/compiler测试、[修复后正式三轮](repaired-browser/actual-fixture-records.json) | [轮1初始](real/round1-initial.png)、[轮2初始](real/round2-initial.png)、[轮3初始](real/round3-initial.png)、[缺线诊断](real/round1-disconnected-diagnostic.png)、[实际接线](real/round3-connected.png)、[start-4](real/start-4.json) |
| R03 | frontend/backend三轮及来源认证测试、store原子迁移 | [原组与第二轮请求逐字相同](real/round1-to-round2-proof.json)、[第三轮原始存档](real/stores-4.json)空history/sourceRunIds |
| R04 | runtime/tool-loop顺序/ID/重复/反序矩阵、正式双工具记录 | [report-4](real/report-4.json)模型→工具→工具→模型顺序；[原ToolResults](real/actual-tool-results.json)、[contents-4](real/contents-4.json)完整关联 |
| R05 | [check](check.log)内runtime/integrations错误矩阵和backend反例 | [同runner 404后修正](runner-fixture-recoverable-1790800960438/completion-proof.json)原错误消息保留；[真实旧中断](real/report-read-failure/failure.json)准确保留unknown；未收费跑故障矩阵 |
| R06 | backend2/4/6及非法值、最后一次边界；[配置事件](repaired-browser/configuration-events.json) | [evaluation-4](real/evaluation-4.json)冻结6/2048/197632， [ledger](real/budget-ledger.json)区分实际4、unknown1、预约9 |
| R07 | [n01实测](../n01/measurement.json)、[容量推算](../n01/capacity.json)与本次容量边界测试 | [completion-proof](real/completion-proof.json)实际两页16039/35642 code points；[contents-4](real/contents-4.json)完整成功三字段、无blocks、未裁剪 |
| R08 | levels/build-loop及backend伪origin/错ID/截断/来源反例 | [同次真实evaluation passed](real/evaluation-4.json)、[实际completion](real/completion-proof.json)，第三轮第一次正式尝试通关 |
| R09 | frontend准备/启动句柄/CAS/工具/内容迟到/停止测试、[浏览器恢复](repaired-browser/actual-fixture-records.json) | [completion-proof](real/completion-proof.json)原第三关成绩hash不变，恢复不撤销成绩 |
| R10 | frontend失败新历史重试、自动历史不补工具组、backend旧来源拒绝 | [start-4](real/start-4.json)独立双页任务；[stores-4](real/stores-4.json)运行前history/sourceRunIds均空 |
| R11 | n01 composite-continuation验证、frontend实际奖励/目标限额转换 | [实际真快照继承](real/actual-reward-inheritance.json)目标限制2编译通过且空历史；[奖励展开](real/real-reward-expanded.png)，无第五关生产入口/收费 |
| R12 | [live tool activation](repaired-browser/live-tool-activation.png)、loop-evidence内容身份核验 | [contents-2](real/contents-2.json)、[contents-3](real/contents-3.json)、[contents-4](real/contents-4.json)与[stores-4](real/stores-4.json)对应；[第二轮实际长消息](real/round2-full-actual-tool-messages.png)、[滚动数据](real/long-message-scroll.json) |
| R13 | [check](check.log)、workspace/n07/n08/n09四组日志、[历史导出升级](legacy-regression.json) | 复用历史真实第三关snapshot；成功真实路径没有收费重跑前三关 |
| R14 | [repaired-browser](repaired-browser/)1440/420/390、键盘/全屏/焦点/reduced motion；[产物hash](production/build-hashes.json) | [真实1440](real/real-cards-1440.png)、[420](real/real-cards-420.png)、[390](real/real-cards-390.png)、[按需帮助](real/on-demand-help.png)、[发布说明](../../../release/0.2.0/release-notes.md) |

真实终态为run `run-1fbeec72-d8aa-4193-bb3f-14801516892d`，evaluation `a2bba8db-bc25-422c-a5d1-a50abc809135`，snapshot `completion-a2bba8db-bc25-422c-a5d1-a50abc809135`。Manager独立核对14份已保存content引用的长度/摘要、调用关联、同评测snapshot和冻结限制通过；1440/420/390真实卡片均已直接查看，窄屏没有内容重叠/横向溢出。
