# 19 项最终验收映射

最终通过。真实五关均通过，A/B 正式交付均 passed；原失败交付完整保留。累计 30 次模型 / 8 次工具、25 个 Run 全部权威终态结算，额外 Session 修复链使用 3/3；账本第164行 success-stop 已持久保存。真实删除 B 后重新打开，A 空闲且五份成绩与两份交付快照逐值相等，零新增调用。 固定产品输入 `c22598fec5771fdf41ee196be7d5b85adc5d4a1a`；最后收费源码 `f2de41659e7879ebe64bdca40a9575dd7b04958f`，最终纯追加审计源码 `d5b4e088fb737f2065255bbd2e3c6f6805dec8b1`。见[真实最终汇总](real/real-final-summary.json)、[正式 passed 报告](real/format-repair-formal-report.json.gz)、[删除重开证明](real/delete-reopen-observation.json)。本表区分18项已确认缺陷与PERF-01观察。

Owner 提交及 requested/effective 配置见 [owner-configurations.json](owner-configurations.json)。各 Owner 的原 handoff 位于 [节点交付目录](../../../handoffs/real-player-remediation-2026-10-11/)；其原证据保持冻结。下表“修复验证通过”指对应反例与当前候选回归，不表示已证明原报告的所有故障根因。

| ID | Owner / 实现提交 | 结论及实际范围 | 当前候选证据 |
| --- | --- | --- | --- |
| LOGIC-01 | n04 `bde0a37` | 修复验证通过。两个报告自然目标在 Owner HTTP 公开规则用例接纳；结构/主题反例仍拒绝。g01 实际使用“Python入门”，同次一次评测。 | [n08 正式浏览器](logs/browser-n08.log)、[真实链](logs/real-course.log)、n04 handoff |
| LOGIC-03 | n01 `c89c0d0` + `5655` + `57a146f` | 修复验证通过。读取同一受控基线超时故障副本；清理/签名/落盘后恢复，恢复零派发；原记录 75 条逐 key 哈希保持，然后第一/四关公开 UI 可编辑并显式启动。活动未知/保存屏障不提前放行。 | [恢复日志](logs/browser-upgrade-repaired.log)、[timeout 对照](browser/upgrade/timeout-cross-level-continuation.json)、[timeout 状态](browser/upgrade/candidate-timeout-upgrade.json)、[L5 边界](logs/browser-level05.log) |
| LOGIC-05 | n01 同上 | 受控 archive 提交后丢响应路径修复验证通过，原报告是否同因未知。复用原落盘副本、相同 origin/workspace/test signer；未知态可正常查询，稳定请求身份，无执行重放，57 条原记录保持，恢复后第一/四关新任务可用。完整删除链与旧成绩保存另经 course 验证。 | [archive 对照](browser/upgrade/archive-cross-level-continuation.json)、[网络](browser/upgrade/candidate-archive-network.json)、[course](logs/browser-level05-offset.log) |
| UX-01 | n03 `f3cf7d1` | 修复验证通过。空 profile 正常自动初始化；真实生产认证 cookie 过期返回 401，显式重建且原草稿保留。 | [零调用首访](production/zero-call-preflight.json)、[生产兼容](logs/browser-production.log)、[真实过期修正通过](logs/browser-production-expiry-repaired.log) |
| UX-02 | n03 `f3cf7d1` | 修复验证通过。字段/URL/模型等边界沿 n03 HTTP/DOM 证据；正式浏览器显示新反馈，绑定不探测。实际 key 仅内存桥接，页面保持占位输入。 | n03 handoff、[L4 正式](logs/browser-level04-repaired.log)、[零调用 helper](browser/helpers/proof.json) |
| UX-03 | n03 `f3cf7d1` | 修复验证通过。空/空白 UI 与 HTTP 零派发、无成绩；Unicode/长度边界及正常真实 L1 保留。 | n03 handoff、[815 单测](logs/pnpm-check-threads.log)、[真实 L1](real/L1-passed.png) |
| UX-04 | n04 `bde0a37` | 修复验证通过。新回复显示未加入历史，与当前 Run 身份一致；真实前三轮逐轮截图和显式保存，旧历史仍在。 | [n08](logs/browser-n08.log)、[真实第二关日志](logs/real-course.log)、real/L2-round-*-unsaved.png |
| UI-01 | n06 `3da87a9` + `c25a311` | 修复验证通过。正式 1080p 长历史/长正文局部阅读，操作可达；原始数据、复制和编辑不变。 | [n06](logs/browser-n06.log)、[n09](logs/browser-n09.log)、[n07 定向](logs/browser-n07-repaired.log) |
| LOGIC-02 | n05 `5382dfe` | 修复验证通过。停止/慢清理/晚事件隔离沿 Owner 与 L4 正式场景；实际 L4 Run 9f02a649 权威 cancelled、模型调用已计数且多个面板一致，不能凭隐藏按钮推定终态。 | [L4 正式](logs/browser-level04-repaired.log)、n05 handoff、[真实取消报告](real/L4-explicit-stop-run-9f02a649-132f-4ec1-8e3d-3b2afd57418b-report.json.gz)、[取消面板](real/L4-explicit-stop-consistent-cancelled.png) |
| UX-05 | n05 `5382dfe` | 修复验证通过。合法新源改选、键盘、Esc、只读、方向/类型边界保留；第四/五关实际键盘接线完成。 | [editor](logs/browser-editor.log)、[L4](logs/browser-level04-repaired.log)、[L5 course](logs/browser-level05-offset.log) |
| UX-06 | n07 `2eac850` | 修复验证通过。五轮任务/提示/编辑模板逐轮公开应用；不自动接线/提交，补充与后续队列确有实际操作。页面引用与捕获请求一致，旧请求原文哈希保持。首次真实输出发现 options 数组提示缺口，n07 `5aeb7c4` 明确既有数组形状。用户批准 v1.2 后，A/B 各显式编辑模板修复 exercise 与 queued self-test，四份新原始输出仅容器形状变化，最终正式交付 passed。 | [n07](logs/browser-n07.log)、[修正定位器后通过](logs/browser-n07-repaired.log)、[五轮模板](browser/level05-offset/teaching-templates.json)、[真实失败模板对照](real/formal-delivery-message-comparison.json)、[真实修复执行](logs/real-course-format-repair.log)、[passed](real/format-repair-formal-report.json.gz) |
| UX-07 | n07 `2eac850` | 修复验证通过。练习/最终卷及 A/B 来源明确，raw JSON 与正式来源可查，旧成绩保留。 | [course 观察](browser/level05-offset/observations.json)、[四视图](browser/retained1080/observations.json) |
| LOGIC-04 | n02 `30e1ea0` | 修复验证通过。队列拒绝本地移除/显式重提，未知先查 command；真实已接受撤回 CAS。claimed successor 接管与停止反例已在当前正式边界通过，无额外派发。 | [L5 边界原始日志](logs/browser-level05.log)、n02 handoff |
| UX-08 | n02 `30e1ea0` | 修复验证通过。队列/代次/终态/凭据错误中文行动入口与原始码，原文保留；旧 archive 故障可公开重试。 | [L5 边界](logs/browser-level05.log)、[恢复截图](browser/upgrade/candidate-archive-unknown.png)、[已恢复](browser/upgrade/candidate-archive-recovered.png) |
| PERF-01 | n06 `3da87a9` + `c25a311` | 原持续卡死/疑似 OOM 未复现、归因未知；本轮同规模及更大样本响应/完整性达标。22,915,055 / 53,516,225 B，summary 最大 108.9 ms，开合/返回最大 33.2 ms，完整导出 SHA 一致。 | [fresh 汇总](perf/g01-summary.json)、[原始四次日志](logs/perf-representative-minimal.log)、perf/g01-final 下 metrics/截图/导出 gzip |
| UI-02 | n06 `3da87a9` | 修复验证通过。1080p 工具标题、日志开关、普通/全屏无孤字挤压或横向溢出。 | [n09](logs/browser-n09.log)、[n06](logs/browser-n06.log) |
| UI-03 | n07 `2eac850` | 修复验证通过。教学/帮助编号单次出现，导航可访问名称保持。 | [n07](logs/browser-n07.log)、[retained1080](browser/retained1080/observations.json) |
| UI-04 | n07 `2eac850` | 修复验证通过。A/B 普通/全屏每选项一个真实 key，代码缩进/答案映射/raw JSON 保持；交付按钮首屏且一次 Tab 可达。 | [四视图 0 派发](browser/retained1080/observations.json)、browser/retained1080/*.png |
| UX-09 | n06 `3da87a9`，n07 接入 | 修复验证通过。Markdown 所有入口清单沿 n06；安全链接/HTML/流式/长代码表格/复制编辑、JSON与来源保持。当前正式 n07/n08/n09/L4/L5 + workspace 覆盖真实保存/回看路径。 | [n06](logs/browser-n06.log)、[n08](logs/browser-n08.log)、[n09](logs/browser-n09.log)、[workspace](logs/browser-workspace.log)、[L5](logs/browser-level05-offset.log) |

## 检查覆盖与失败保留

- `pnpm check` 首次 forks 未完成，主动结束作为环境阻断；threads 原 2 workers 完整 71 文件 / 815 tests / build exit 0。随后新增 n07 数组格式模板澄清（5aeb7c4 / 本地11d9371），只改提示原文，Owner 31项定向检查通过；不把815测试声称为最终相同字节的全量结果。最终 root lint/typecheck、门禁独立 tsconfig、门禁 eslint 均 exit 0。
- 八个正式受影响配置：n07、n08、n09、level04、level05、workspace、editor、n06。生产兼容另外执行。n07 两个旧定位器、L4 旧反馈全文、L5 restart 后累计 calls 与当前 requests offset、过期 UI 定位等门禁适配均保留首次失败和定向通过日志，没有削弱断言。
- L5 全配置 10 通过 / 1 条件 skip / 1 course 失败后，保留非零 restart offset 的边界 + 完整 course 定向 2 通过；原条件 skip 另用 retained profile 四视图单项通过。workspace 一个 native OPFS 能力条件 skip 如实保留，其他 10 用例通过，不声称该平台支持 native OPFS。
- n07 已经覆盖短教学流程、模板、长回复及保存；不重复 Owner 的全部 11 浏览器。g01 对最终同路径四视图另外验证首屏/一次 Tab/原记录哈希。共享 editor 8 用例、n06 3 用例及 n09 3 用例避免第三关遗漏。
- 原硬编码历史输出的本次文件已迁移本轮目录并仅恢复原历史路径；追加可选输出参数/默认 ignored 目录，原断言不变。check-side-effects 保存本次字节。
- LOGIC-03/05 输入不是原报告未找到的 profile，而是 n01 实际基线 API/UI 边界产生并落盘的受控副本。恢复新增模型/工具 0；每份恢复后的第一/四关显式新任务另计 2 test 模型 / 1 test 工具。timeout 另有原候选显式 L5 新任务 1 test 模型，不能混记为恢复重放。
- PERF 使用隔离 Windows desktop、1920×1080、30 秒外部 PID watchdog，两个样本各 minimal/integrity，未与重型浏览器并跑。数据预加载后的实际 SessionWorkspace snapshot 分支；不声称整 app、新 submission 网络/解析/持久化同样快。L5 第三次约 71 MB 交付 durable 34.244 s 单独保留。
