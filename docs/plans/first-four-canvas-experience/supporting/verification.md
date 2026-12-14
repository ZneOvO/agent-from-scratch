# 验收证据矩阵

本文件定义执行期必须获得的证据，不表示已经执行。规划期只校验计划结构、引用、DAG/模型配置与源码覆盖层哈希。所有实现前提是整版 manifest 获批。

## 检查分层

Owner 对受影响模块实现与自验；唯一跨模块门禁 g01 整合证据，只在新变更、失败或未覆盖风险出现时增加回归。fixture 用于确定性失败/崩溃/边界覆盖；正式 WebView2 用于真实输入、保存、生命周期与视觉；官方模型/真实网页用于外部兼容和完整课程路径。三者不能互相冒充。

| ID | 必需验证 | 执行/证据 |
| --- | --- | --- |
| V01 | 真实拖入/移动节点、相同类型接错、异型拒绝、端点吸附与重接、曲线改形、取消重接、键盘替代操作 | n04 pointer/keyboard 轨迹 + 桌面截图；保存/刷新后图一致 |
| V02 | 图执行真实受接线影响、两个 LLM 实际串联、未接实际输出不得显示伪输出 | n02 runtime fake gateway 调用顺序与输入；n06 用户操作复验 |
| V03 | L2 的 history/current 真实进入 messages；L3 工具 name/args/callId 可溯源；L4 实际判断/回传/回边/无工具结束 | n02/n03 正反例和 SourceMap；n07 桌面 I/O |
| V04 | run 与 evaluate 分离，运行可先阅读；所有评测含重复/失败/重启评测均零模型/工具调用 | n03 计数断言；g01 真实 ledger 前后对比 |
| V05 | 2/3/2/2 固定公开题，N/N 才过；同方法保留已过题，失败可重试；method/input/taskset 不能错配 | n03 9 题 fixture 与并发反例；n06/n07 任务切换记录 |
| V06 | 方法语义变化重新验，纯布局/线形不失效；只恢复同方法自己的进度 | hash 样本与服务返回；桌面 UI 清楚标注当前方法/历史通关 |
| V07 | 第一关空图；首次下一关复制一次；换轮不造图；上游再通关不覆盖下游；清空和最后通过恢复 | n06/n07 前后图/布局和 store 行为；最后通过版仅 N/N 更新 |
| V08 | completed 未评测重启仍能评测；已过题跨重启；pending 中断无重发；磁盘满/缺证据/篡改不伪成功 | n03 确定性故障注入和重启；g01 至少一个真实 completed Run 重启后评测 |
| V09 | 顶部持续状态、首通结果卡/下一关、部分任务不冒充通关、机制/字段错误靠近节点 | n06/n07 两尺寸截图、键盘焦点与定位点击；不依赖底部日志 |
| V10 | 官方 deepseek-flash 请求、精确 CommandCode 规则保留、旧别名不被错误诊断 | n05 mock body 捕获 + g01 官方真实成功；旧报错未复现如实说明 |
| V11 | opt-in 记住默认关闭；DPAPI save/restore/remove；启动绑定零探测，endpoint 换供应商不复用 key | dummy key 宿主/连接测试；受控工件无明文；真实 key 不输出 |
| V12 | 正式独立窗口、自带 Runtime/Node、稳定 origin/profile、单实例/端口冲突/外链/窄桥 | n01 原生 smoke；g01 从最终包脱离仓库启动 |
| V13 | 空闲关窗先保存；活跃继续保留窗口或停止并退出；仅清理自有进程；换包目录保留新数据 | n01 协议自验 + g01 集成；正常关窗/强制崩溃分开记录 |
| V14 | 新第四关快照进入第五关，基本会话/共享 editor 正常，原 5/4 保留 | n07 fresh-data smoke + 受影响 level05/session 测试；无旧个人记录迁移 |
| V15 | 真实教学流程与 9 题全部合格，同关统一方法；三页完整正文容量合法 | g01 官方调用、Run/方法/任务证据与全局预算账本 |
| V16 | 最终工程检查、ZIP 与依赖/许可证、无用户数据/密钥混入 | g01 一次 pnpm check、显式 E2E config、ZIP SHA256/清单、脱敏交付 |

## 实际测试入口

执行时先检查 package scripts 与配置是否随实现调整，记录真实命令，不能照抄空目录造成“0 tests passed”：

- pnpm check 已包含 lint/typecheck/test/build，最终集中执行；各节点运行受影响检查即可。
- authoring/contracts/capabilities/runtime、evaluation、levels/server、integrations 的现有测试提供基础。
- apps/web/src/editor/loop 与 session 的 adapter/state 及 e2e/editor.spec.ts；前三关 tests/integration/n07/e2e、n08/e2e、n09/e2e；第四关 tests/integration/level04；第五关 tests/integration/level05。这里 n07/n08/n09 是既有测试目录，与本计划节点编号无关。
- 根 playwright.config.ts 当前默认目录 tests/e2e 缺失。必须使用对应已有配置或新增明确的桌面配置，输出实际测试数/用例列表。
- scripts/launcher/verify-package.mjs 与新原生 WebView2 fixture harness；若使用 CDP，仅测试模式临时开启，最终 ZIP 不开放调试端口。

主验收 viewport 为 1440×900、1366×768（工作区/客户区尺寸实际记录），100% 与 125% DPI；最小尺寸不足时应用明确 minimum size，不宣称手机端是正式支持产品。当前 Windows 版本记录为实际实测，不能从 API 支持说明推导另一 OS 已通过。

## 真实请求顺序与额度

g01 独占全执行任务账本，上限 48 个模型请求、24 次网页读取。发出前持久预留额度；失败、重试、真实容量预检均算。逐个 Run 显示本次调用数；工具重定向/transport 重试也记录实际外发，不能靠 SDK 自动重试绕过限额。未用额度不是必须耗尽的目标。

先完成 fixture 与桌面路径，再用实际工具预检 5 个唯一页面容量（计入 24），再执行官方教学与 9 题。至少一个真实完整 Run 在评测前关闭重启，至少一题通过后重启保留进度；把这些验证嵌入正常路径，不另加重复付费整轮。成功即止；修复只重验受影响部分，方法变化仍按同方法规则重验该关。

真实凭据来源与 endpoint 限制以 manifest 为准。规划没有读取凭据或启动真实请求；fixture 不证明官方模型可调用。凭据缺失、网络/额度/容量阻塞时保留缺口，不能合并 fake/real 成一个通过记录。

## 必要交付与完成判定

必须交付候选 commit/diff、可直接解压启动的 ZIP/校验和、脱敏验证报告、真实调用用量和9题证据、主要桌面截图、启动/数据/连接/更新说明。每个必需项都有 pass/fail/blocked 和证据链接；未完成项不能只留在折叠日志。全部通过才完成计划目标；未获授权的发布/主分支合并不是完成条件。
