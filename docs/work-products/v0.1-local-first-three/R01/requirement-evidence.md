# R01 最终需求证据索引

按计划原表的 **33 个 ID** 映射。R01 最终候选为 `80ae09a847526f10e0802250f38a0873dc28c520`，成功真实路径来自 `2e8fd2a0e4328484c96798401f4fcea46ee14870`；两者仅有一句中性显示提示的产品差异，最终显示/生产构建已复验。表中 R01 文件均相对本目录；上游文件链接指向实际产物，不把计划预期当作证据。必需人工项以 verification.md 为准。

上游复用锚点：N09 产品与真实工具证据 `b636cb3a883695dceb9f5fee8e3db4144977b8aa`；N08 `70686ccae94065b62a14975c63a989871051cea7`；N04 分类/来源返修 `5b7e3940b0fda39b359258a98fe25fb6ede290a7`；N05 证据截止返修 `46382daba47316542d345501926257b6ed9e5041`；G02 组合/恢复 `e694dda7657e8f5f09018897b131ce290179714e`；G01 应用贯穿 `fbdbbe11a7235062ad58407c3f6499f20467180f`。N06 浏览器模块复用按 G02 记录的 store/API/credentials 源码边界，并由 N08/N09 的接续 UI 场景覆盖变化。

| ID | 结果 | 实际证据与判定范围 |
| --- | --- | --- |
| REL-01 | 通过 | compatibility.json及final-display.json的正式三关目录/第四关404/未来文字；corrected-real-path.json证明真实贯穿到结束页。真实结束图有password遮罩伪影，完整标题可读性用edge-events/version-end.png及N09同产品结束图补充。 |
| REL-02 | 通过 | clean-environment.json、clean-install.log、clean-check.log、启动停止记录与 build-manifest.json，中文含空格目录的全新依赖/产物。 |
| ARC-01 | 通过 | [G02 组合观察](../G02/observations.json)、[验证说明](../G02/verification.md)，十模块正式职责；boundaries.json 当前导入图与接受源码一致性。 |
| ARC-02 | 通过 | [G02 观察](../G02/observations.json)：手工、复合、投影执行同一行为，SourceMap 定位。当前 clean-check.log 重跑相同架构测试。 |
| ARC-03 | 通过 | [G02 观察](../G02/observations.json)：两轮不同工具结果、缺回传/回边反例、Agent state 与激活结果隔离。 |
| ARC-04 | 通过 | [G02 观察](../G02/observations.json)、[N05 截止证据](../N05/timeout-repair/observations.json)；edge-events/stop-observations.json 为实际 UI 取消到后端 cancelled，外部源明确 test。 |
| ARC-05 | 通过 | [G02 观察](../G02/observations.json)：临时正式注册包/能力/工具；boundaries.json 无内核三关 ID 分支，compatibility.json 正式目录。 |
| ARC-06 | 通过 | [G02 观察](../G02/observations.json)、[N05 截止说明](../N05/timeout-repair/verification.md)：prepare/collect/finally、非评分同生命周期、取消/准备失败资源清理。 |
| EVAL-01 | 通过 | [G02 观察](../G02/observations.json)：五槽必须全有效、4成功+中断不完整、补失败后4/5通过。 |
| EVAL-02 | 通过 | [G02 观察](../G02/observations.json)：同快照/模型/案例的新环境补测，上限、结果去重和已接受失败不可覆盖。 |
| EVAL-03 | 通过 | [G02 来源防线](../G02/observations.json)、[N05 返修](../N05/timeout-repair/observations.json)、corrected-real-reports.json 的实际 request/result 内容引用和固定快照。 |
| DATA-01 | 通过 | [N08 浏览器观察](../N08/browser-observations.json)、[N09 浏览器观察](../N09/browser-observations.json)：草稿优先、旧失败重玩不撤快照；corrected-real-path.json 继承与第三关零历史。 |
| DATA-02 | 通过 | [N06 模块/浏览器](../N06/verification.md)、[G02 恢复](../G02/recovery.json)，IndexedDB 失败/冲突副本与原子通关去重；当前全检复验。 |
| DATA-03 | 通过 | [N06 验证](../N06/verification.md)、[G02 恢复](../G02/recovery.json) 的重复/乱序/缺口/回看；edge-events/browser-observations.json 与 stop-observations.json 的 SSE/运行刷新恢复。 |
| DATA-04 | 通过 | [G02 恢复](../G02/recovery.json)、[N06 验证](../N06/verification.md)：后端重启、会话过期、未知执行拒绝、未知事件保留及迁移不毁原稿。 |
| SEC-01 | 通过 | [G02 恢复](../G02/recovery.json)、[N04 返修](../N04/classification-repair/verification.md)；corrected-real-path.json 的真实 key 不在 IndexedDB/证据，compatibility.json 的伪 key 持久化检查。不声称截图可检查秘密字节。 |
| SEC-02 | **通过（用户验收）** | [用户验收记录](user-acceptance.md)：F1–F8按用户本会话整体自述记为`accepted_by_user` / `passed`，不再阻塞。[N06 原生调查](../N06/native-desktop-feasibility.md)及[八步清单](../N06/manual-credentials-checklist.md)保留为历史；未新增Agent独立原生实测。Firefox仍用户排除，不标为测试通过。 |
| SEC-03 | 通过 | [G01 验证](../G01/verification.md)、[G02 恢复](../G02/recovery.json)：所有请求/事件/内容归属、重复 requestId、幂等冲突、过期清理。 |
| SEC-04 | 通过 | [N04 分类/发送前来源返修](../N04/classification-repair/verification.md)、[G02 观察](../G02/observations.json)：DNS/IP/端口/重定向/令牌、gzip/deflate/br 与下载/解压双限额，当前全检复验。 |
| SEC-05 | 通过 | final-boundaries.json 的最终浏览器/服务端实际导入图，compatibility.json/final-display.json 的生产产物私有 Judge/假源扫描；[G02 伪来源反例](../G02/observations.json)。 |
| L1-01 | **通过（含用户验收）** | [N07 公开教学来源](../N07/teaching-sources.md)、chrome-teaching.png、真实手填/返回路径；F1–F8和A1–A5剩余人工部分由用户整体确认并放行，见[用户验收记录](user-acceptance.md)。未补写具体页面截图、充值下限等未提供事实；网站本身免登录。 |
| L1-02 | 通过 | [N07 验证](../N07/verification.md) 的单次/非空/length分支；corrected-real-path.json 第一关实际模型调用和同次正式成绩，无探测/重试。 |
| L1-03 | 通过 | [N07 验证](../N07/verification.md)：2,000/512/60s，超限零调用、部分/空/length、未知用量与定位；当前全检复验，真实路径显示实际 usage。 |
| L2-01 | 通过 | [N08 验证](../N08/verification.md)、corrected-real-reports.json 四轮实际消息数2/4/6/8，前三轮无成绩、第四轮同次评测无额外调用。 |
| L2-02 | 通过 | [N08 判定样例](../N08/verification.md)、corrected-real-path.json 第四轮真实完整 JSON/同次卡片及 corrected-chrome-json-plan.png。 |
| L2-03 | 通过 | [N08 浏览器观察](../N08/browser-observations.json)：任意轮发送前回退/generation/迟到不污染、完整错答案/部分回复、开关发送前固定和恰好追加一次。 |
| L2-04 | 通过 | [N08 边界与精确24000](../N08/verification.md)、[N09 独立消息](../N09/verification.md)、corrected-real-path.json 第三关固定两条消息和零历史。 |
| L3-01 | 通过 | [N09 验证](../N09/verification.md)、corrected-chrome-tool-declaration.png、corrected-chrome-tool-request.png、corrected-chrome-real-code.png 与 corrected-real-reports.json。 |
| L3-02 | 真实来源上游已通过 | [N09 实际请求/正文](../N09/real-smoke.json)、[离线关联核查](../N09/real-verification.json)：指定URL真实标题/正文103块/42代码块；R01同实现可复用并在新路径补充实见。 |
| L3-03 | 通过 | [N09 33项矩阵](../N09/verification.md)：无/未知/非法/多调用定位，多调用零工具；edge-events 场景复核失败重试不覆盖既有快照。 |
| L3-04 | 通过 | [N09 验证](../N09/verification.md)、[N05 截止](../N05/timeout-repair/verification.md)：1模型/1网页/60/30/512/双2MiB，停止迟到与独立尝试；corrected-real-reports.json实际序列。 |
| L3-05 | 通过 | [N09 快照/奖励](../N09/verification.md)、corrected-real-path.json最终三个快照和第三关结构；结束页真实图保留遮罩说明，并用edge-events/version-end.png及N09同产品结束图证明完整标题可读；未来第四关不提供入口。 |
| REL-03 | **通过（含用户验收）** | [验收入口](../../../release/0.1.0/acceptance.md)、verification.md、candidate/evidence manifests及[用户放行](user-acceptance.md)。两组人工条件按用户自述通过，`releasePassed=true`、`pending=[]`；既有自动化与真实路径证据不变。 |

## 复用边界

R01 没有自行改产品源码、根依赖或原上游测试；最终合入已接受N06单句中性显示修正。N08/N09、N04/N05的接受返修都包含在候选中。G02原 `verify-boundaries.mjs` 固定历史产品SHA的相等断言因后续合法开发已失效，未重写它求绿；此前先对接受N09、最终对接受N06候选做产品相等/实际导入图/生产目录与bundle检查，349测试含组合恢复。原生对话框和账户事实的当前通过依据是用户确认，不由这些程序测试推出。
