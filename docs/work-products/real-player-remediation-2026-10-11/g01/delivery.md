# 本地候选交付

最终通过。真实五关均通过，A/B 正式交付均 passed；原失败交付完整保留。累计 30 次模型 / 8 次工具、25 个 Run 全部权威终态结算，额外 Session 修复链使用 3/3；账本第164行 success-stop 已持久保存。真实删除 B 后重新打开，A 空闲且五份成绩与两份交付快照逐值相等，零新增调用。 [真实汇总](real/real-final-summary.json)、[success 关闭审计](logs/close-real-gate.log)、[服务退出](service-exit.json)。

## 候选与版本

- g01 固定输入：`c22598fec5771fdf41ee196be7d5b85adc5d4a1a`，分支 `codex/real-player-remediation-g01`。
- 用户明确“确认 v1.2，继续完成（推荐）”后执行已批准 v1.2.0，摘要 `8be3df07ee685a6f92dce55dcc18df38fc946fd955d0bdc5ae048e86b407bcce`，manifest raw SHA256 `4afa4b3454bc776e768ca4d0fdfbfc4607cf0e6430c28a17a7fd16ef4cf66140`；原 v1.1 包与审批历史保留。
- 产品 `0.3.0`，课程 `1.2.0`，五关 `1.0.0`。采用内容修订与 registration dependency digest 记录本轮 n04/n07 改动，不改写旧版本记录或历史成绩。
- [登记内容](registered-content-revision.json) 列出五关实际执行 profile、原 limits 和依赖摘要。n04 evaluator 摘要为 `3c28838c8c8629f4b7b0c6f148b03debccf249624058563c0f4d7b146f012a37`。
- [Owner 配置证据](owner-configurations.json)：八节点 requested 均为 `gpt-6-astra/high`；工具未回显 effective 配置，全部如实记为 unknown。未使用预授权 xhigh 升档。

## 运行

使用 Node `24.19.0` 和 pnpm `11.19.0`。Windows 中先将本轮 toolchain 的 `node_modules/.bin` 放入 PATH，再执行 `pnpm install --frozen-lockfile`、`pnpm build`、`pnpm start`。默认只监听 `127.0.0.1:3000`；`PORT` 可选其他本机端口。生产服务端数据目录由 `LOCALAPPDATA` 隔离。

本轮真实门禁固定生产端口 `30925` 和独立 `test-results/g01-real-server-data`。成功后自有生产服务已停止，30925/30905/30906 无监听，数据和私有认证后代保留。普通测试使用 headless 独立 profile；性能测试在独立 Windows desktop 内运行 headed Edge，保持用户输入桌面不变。

## 验证范围与限制

- `pnpm check` 首次默认 forks 在 lint/typecheck 后没有完成测试，保留环境阻断及主动终止记录；改用 threads（仍为原 2 workers 和原超时/断言）后，71 文件、815 测试、构建全部通过，exit 0。后续门禁脚本、测试定位器、输出目的地修正，以及唯一产品增量 n07 数组格式模板澄清（31项定向检查），按受影响范围验证，不重复全量测试。
- 旧单测硬编码输出曾写回 8 个历史证据文件，已先逐字节保存到 [check-side-effects](check-side-effects/README.md)，再仅恢复原路径到固定输入。测试输出默认改为 ignored `test-results`，显式环境参数可指定本轮目录。
- 正式生产兼容测试中注入的旧第四关 completion 仅为兼容 fixture，不算真实五关通关。真实路径使用独立空 profile、生产注册和公开 UI 操作。
- LOGIC-03/05 复用 n01 两份已落盘、受控基线故障副本，保持 origin、workspace、IDB 和测试 signer；它们不是未找到的原报告 profile。恢复阶段不得重放任务，显式新任务单独计数。
- LOGIC-05 的“archive 已提交但首响应丢失”路径已经受控复现；原报告是否同因仍未知。原无故障完整删除链未复现持续重连。
- PERF-01 原持续卡死/疑似 OOM 未复现，归因未知；本轮同路径性能与完整性必须另行达标。性能测量是预加载后的真实 SessionWorkspace 交付快照阅读，不包括整应用启动、新交付网络传输、JSON 解析或持久化。
- 大交付的有限 60 秒等待策略仅处理合法大响应，普通状态/archive 恢复仍为 15 秒，无自动重试；这不替代 n06 摘要 ≤1 秒、开合/返回 ≤500ms 的响应性门槛。

## 真实额度与隐私

仅使用批准的 CommandCode endpoint 与 `deepseek/deepseek-v4.1-flash`。一份本轮累计账本固定路径，最多 72 次模型、36 次网页工具；所有失败、取消、unknown 均计入。启动和后继 ACK 前按原 Run 硬上限持久预留，只有逐 call 清单与权威终态/budget 一致才释放未用额度。unknown 保留整份预留；不自动重试、探测或重开完整验收。

逐请求保留 Run/callId、用途、起止、状态及 usage；缺失 usage/费用为 unknown。完整可续接 profile 留在 ignored 受控目录；提交的证据 profile 去掉认证 cookie。API secret 不进入日志、截图、证据或 Git。

## 交付边界

本轮不修改主仓库、不合 master、不 push、不建 PR、不清理工作树或原始资料。需要回退时由用户或 Manager 选择已有固定提交建立独立候选；保留原工作区和历史数据，不通过删除数据库回退。

## 成功与保留的失败

首次原始 options 对象导致 A/B 正式 not_passed，不改写 raw 或成绩；n07 澄清模板后，用户明确批准额外修复链上限2→3（总额度72/36不变），只执行同链 A/B 各两Run，实际新增4模型/0工具。新提交 `9c34ad3f-f708-40a0-9971-1b375508affb` 两侧 passed，旧失败提交仍在。L1–L4没有重放。

删除后首次代理式恢复与5秒门禁观察未收敛并出现unknown，具体原因未证实。原现场完整恢复后采用直通请求，restore200约4.55秒到headers，最终持久化UI空闲；不更改产品超时。168MB完整profile一次导入曾Target closed，原因未确诊；门禁分块原样导入27stores/256records，全部schema/key/value SHA及完整roundtrip相等，应用启动前验证，无数据裁剪。随后一次漏切Session Tab的门禁定位失败也完整保留，最终显式导航核验exit0。

[历史 pending handoff](pending-handoff.md)仅表示批准前历史检查点，不是当前状态。最终结论及19项链接以本文件和acceptance为准。
