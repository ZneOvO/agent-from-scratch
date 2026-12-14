# N08 验证记录

实际被测结果：70686ccae94065b62a14975c63a989871051cea7。节点基线：5fc8727460da4113f979ac3a94964a6b2df15d5e。

本节点只使用明确 test wire，真实能力、编译器、内核、临时凭据、TaskAttemptRunner、EvaluationService、正式关卡包、HTTP/SSE、生产 web bundle 和 IndexedDB 均实际运行。真实 DeepSeek 请求 0 次，未读取真实 key，费用 0 元；真实四轮学习路径按节点卡留 R01。

## 判定与执行

packages/levels/tests/compose.test.ts 共 12 项。前三轮经 /runs teaching，第四轮经 /evaluations 一次正式执行，外部 wire 总计四次；第四轮快照保留固定消息与当时 autoHistory=false。正确结果允许替代活动、ASCII 大小写和首尾空白、额外字段；拒绝围栏、不完整 JSON、数字字符串、错误 goal、空活动、缺字段。不完整调用无成绩。

服务端提前拒绝前三轮评分、第 4 轮伪装 teaching、2001 字符 system/user、24001 字符总内容和改大输出限额，均零外部 wire 调用。精确 2000 system + 20000 assistant history + 2000 Unicode user = 24000 的请求实际原文发出；1024 tokens、60000 ms 固定于正式 profile 与可信骨架，不裁剪历史。

final-check.log 是固定结果的标准 pnpm check 输出：267/267，lint、typecheck、全套 Vitest 与 production build 全通过。N06 既有 apps/web/tests/store.test.ts 的真实 IndexedDB CAS、完整对去重、回退 generation 与迟到写入拒绝复用并在标准检查内通过。

检查迭代范围：b0490f1 曾通过 267 项；随后 5fb1b8e 增加发送时非敏感 bindings 留档与取消观察对齐，其整套检查通过。70686cc 又修正刷新恢复的活动非评分 run 停止引用和普通 stop 的取消失败提示，因改动涉及运行控制重新执行最终标准检查。最终日志只对应 70686cc；较早 preflight/length 日志仅用于发现问题，不替代最终证据。

## 隔离浏览器

tests/integration/n08/e2e/playwright.config.ts 使用单 worker、headless Chromium、独立浏览器上下文与本地后端端口 3198；应用服务端使用正式层，只有外部模型 wire 为 test。没有激活用户前台窗口、桌面键鼠或系统设置。输出为 browser.log 与 browser-observations.json。

最终两个场景 2/2 通过；browser-observations.json 与 production.json 的 testedCommit 都为 70686ccae94065b62a14975c63a989871051cea7。

- 从第一关实际测试评测通过快照进入第二关，继承模型地址/型号，system 与历史为空。完成四轮，实际消息数依次 2/4/6/8；前三轮手动追加 user/assistant 各一次，不能通关。第四轮同次回复生成计划卡片和正式快照；自动开关默认开启但不回填第四轮回复。之后完整错误 JSON 自动入历史；开关切换不补历史、不调用；运行中从关闭改为开启只影响未来请求；断连 partial 不入历史。
- 首个评测 GET 尚未让页面看见 runId 时，回退先按 evaluationId 取消再恢复任意旧轮；旧尝试和通关快照保留，迟到结果不污染新 generation；刷新恢复同一当前消息。
- 等待 /runs 启动响应时回退，generation 保持原值直到真实 handle 返回并取消，随后恢复发送前消息并保存取消记录。system/user 超限在浏览器零调用；420 px 窄屏无横向溢出。

截图第四轮发送前预览、通关卡片与解锁、回退保留记录、窄屏分别为 fourth-before.png、plan-completed.png、rollback-retains-records.png、narrow-pending-rollback.png。已目检角色、预览、输入、按钮与运行记录可读；长对话的历史与预览可折叠。

production.json 与相邻 stdout/stderr 来自 node tests/fixtures/n08/check-production.mjs：隐藏子进程启动真正的 dist/server/index.js，核验 health/session/course、已发布第一/二关及第二关教学，生产 browser bundle 无私有 Judge 或测试入口。端口 3199 探针只发本地读取，结束关闭自己的子进程。

## 发现并修正的问题

- 首轮浏览器最后刷新导航的测试定位器漏掉实际无障碍名称中的空格；此前四轮和回退断言均已完成。只修正定位器，最终完整场景重新验证。
- 精确长度测试发现 N08 曾在 task 重复放 system，N03 正确按任务字符串总量执行 2000 限额，导致合法的 2000+2000 提前被拒绝。修正 N08 塑形为 task 仅含 prompt 和数字 round，system 留在固定 messages/ConversationRevision。length-diagnostic.log 保留失败 INPUT_LIMIT，length-fixed.log 保留修复后 12 项通过。
- 补齐 pending HTTP handle、已有 evaluationId 尚无 runId、刷新恢复活动任务的 stop 控制来源；等待真实取消确认后才恢复 generation。停止失败在 UI 明示并保留当前消息。
- 发起时冻结非敏感绑定与 autoHistory，之后的草稿修改不改当次记录。取消请求的实际观察仍进入同一 RunObserver，partial 留在轨迹而不入历史。

## 下游

不将确定性通过宣称为真实模型四轮通过。R01 按正常学习路径验收真实四轮，成本由 Manager 统一管理。N06 原生文件授权清单继续沿既有交接，不在本节点重复或豁免。N09 只继承模型配置与消息结构，其任务不读取本关 Python 对话；见 handoff 和 packages/levels/README.md。
