# G01 应用装配验证记录

原始 node_base_commit：`276f01c13b8678b88c5587a88939c033ee20486b`。执行环境 Windows、Node `24.19.0`、pnpm `11.19.0`；浏览器为隔离 headless Chromium `153.0.8010.12`。实际最终被测候选与门禁状态以本记录末尾及独立 handoff 为准。

## 验证方式

`tests/integration/g01/application.test.ts` 在真实 loopback TCP HTTP 上验证 Fastify、cookie、session、N02编译/代码、N03共享内核、N04受控外部传输与来源仓库、N05环境/评测。只替换明确标test的外部wire transport，没有浏览器API假路由。

`tests/integration/g01/e2e` 用相同生产 `dist/web`、N06 HttpApiClient/IndexedDB/UI、独立tests后端注册。每场景独立浏览器context，server只监听127.0.0.1，headless、单worker。没有原生文件对话框、前台激活、用户桌面键鼠或系统设置操作。

公开根启动验证脚本 `tests/fixtures/g01/check-production.mjs` 只持有自己 spawn 的后台子进程，不枚举或停止其他进程。记录构建产物 health/index/session/course、测试注册标记扫描。首次 PowerShell Start-Process/Stop-Process 复合命令被自动审批拒绝，仅给“blocked by policy”；未继续该命令，已改用此窄范围 Node child 脚本并成功运行。

## 修复过程和证据失效

1. 首个固定装配候选 `683383f40c8669d5a4d03a620826471ea279bf3d`：typecheck/lint/build通过；HTTP首次5/8通过，两项被默认5秒测试等待截断，一项测试复用失败requestId正确得到409。测试拆分新requestId，并给HTTP明确20秒等待。
2. `aa6d579fd9af29d667427b9ab63ed66712dccc77`：HTTP7/8，剩余Host测试使用Node fetch时Host被运行时覆盖，已改用真正node:http恶意Host请求。浏览器2/2通过；第一次浏览器测试的response.text异步读取被取消SSE导致测试错误，改为断言真实持久事件及授权的SSE再读取，不影响产品。
3. `cf6611c6c5a7be8be141917139b0cea32b21fa9b`：补齐应用队列满400误映射为429 CAPACITY_EXCEEDED；新增N03大事件wrapper内容API。标准全量227/228通过，G01当时10/10通过；唯一N02真实TypeScript语义编译超过Vitest5秒（5.52秒）。原日志见[test.log](test.log)。同时跑浏览器和maxWorkers=2造成资源竞争，4项默认5秒超时，日志见[test-bounded.log](test-bounded.log)，这些不是有效最终通过证据。
4. 停止其它重任务后，串行3文件18/19通过，唯一TypeScript编译8.096秒超过默认5秒：[test-serial-repair.log](test-serial-repair.log)。单独同一N02文件以30秒等待4/4通过：[projection-wait-repair.log](projection-wait-repair.log)。没有改N02/N04/N05产品或断言；Manager交N01调整根执行设置，产品公开60秒限制保持原值。
5. `4b05863c157c9b7b1be7bd441dd9f2c23c9267ea`：发现关闭服务器需先关活跃SSE再等待HTTP连接，将清理移至Fastify preClose并加回归；G01浏览器expect等待设20秒，只影响验收等待。公开API诊断提供中文操作提示。
6. `1abb16b2b808ac55e7389fd7da0109a78b36d15e`：G01固定捕获原session redactor闭包，避免到期后晚回调重新取得空秘密集合；新增到期后迟到传输回归。实际发现N04仓库dispose只清当前map，晚到writer重新写回旧session，期望0条却得到1条：[late-session-reproduction.log](late-session-reproduction.log)。旧HTTP始终401、停止终态不变，但证据清理不完整；已退N04原Owner，不跨模块修复。
7. N01根测试设置修复 `739e30fe96cb3c6aeb6a4da9be7ee616f0cefb80`、N04处置后晚写修复 `2a40e0fc604bf7787387dddc73b3d8a3a3ee84fa` 已通过Manager接受候选 `6aafc129f15451f882a42f1ebf221ef0167d726e` 合入G01。N04原HTTP失败定向复验通过：[late-session-repair.log](late-session-repair.log)。
8. 标准检查指出新增根启动脚本的Node fetch全局需要显式 `globalThis.fetch`；修复自身脚本并加真实smoke `streamedDeltaEvents >= 1` 条件，不发真实请求。保留[初始脚本lint记录](check-script-lint-before.log)。
9. 全量检查发现超大上传POST /compile偶发 `ECONNRESET`，尚未取得413。经仅同一HTTP文件的反馈循环定位；重复12次“超大POST→同会话GET”最小回归在相同文件中也变红：[http-reset-file.log](http-reset-file.log)。Fastify已知Content-Length拒绝会在请求尚未接收完时返回，Windows在途上传遇过早响应/关闭可重置连接。只resume并马上close仍失败：[http-reset-repair.log](http-reset-repair.log)。最终先流式丢弃到请求结束/关闭，再响应413；不缓存、不解析、不放宽512KiB，等待仍受既有30秒请求接收超时控制。相同13项HTTP全部通过：[http-reset-drain-complete.log](http-reset-drain-complete.log)。没有加客户端重试或跳过断言。

上述早期browser截图/JSON会在最终候选串行复验后刷新，不把脏树或过期候选证据作为当前通过声明。截至上述确定性验证阶段，没有扩大真实请求矩阵，没有付费请求，也没有读取环境或个人秘密；后来授权的一次真实请求见末尾补充。

## 固定覆盖范围

- 实际编辑输入成为外部请求；同一requestId并发重复只取得一个run和一次外部调用；异内容409。
- compile代码位置对应真实node.started；SSE afterSeq/Last-Event-ID续读零重跑；N03/N04内容引用同session/run校验。
- A不能读取/停止/订阅B的运行和评测；body未知authority字段、不可编辑节点、更改限制、旧凭据generation、Origin/Host及512KiB body失败均不发外部请求。
- 停止/迟到不改变终态与输出；每会话1活动+2排队，超额429；凭据/启动每分钟20次，幂等重放不消耗新的变更额度。
- 伪key反射在HTTP/SSE/内容产生处脱敏，作品输入包含已登记secret会被拒绝；浏览器全部普通存储表不含伪key。
- 非评分TaskAttemptRunner的原receipt可内部零新增调用评分；会话过期撤销vault/评测/归属，关闭服务先结束SSE；到期后迟到仓库写入的N04返修须闭环。
- 浏览器修改并刷新草稿、一次评测、SSE记录、同事务完成快照、刷新不重跑；停止后的晚模型stream不改取消记录。
- 生产bundle/目录不包含临时关、测试模型或测试工厂；正式课程仍待N07注册。

## 历史真实门禁阻塞（2026-09-09 已解除）

原交付时尚未提供用户专门指定的DeepSeek凭据文件绝对路径和费用额度，`real-smoke.ts` 仅是待授权手动入口，当时没有真实证据。后来用户提供专用文件并授权所有真实测试累计 1 元、仅 `deepseek-v4-flash`，Manager 为 G01 预留 0.10 元并明确释放一次请求，已完成末尾记录的真实验收。

G01必须同时确定性链路与真实文本接入通过；原阻塞期间未提前解锁N07。N06原生文件授权清单仍留R01，未用fixture冒充人工授权验收。

## 最终候选

确定性完整验证候选：`c076f63a7a973742dcb79ac5e1694fdc661d885a`。恢复后的实际最终被测候选：`fbdbbe11a7235062ad58407c3f6499f20467180f`，只调整手动真实 smoke 凭据格式、预算记录及文档，所有 `apps/**/src`、`packages/**`、机制关及既有确定性测试源码相同；复用确定性证据，仅对新手动入口免费检查并执行一次真实请求。

| 命令/检查 | 最终结果 |
| --- | --- |
| `pnpm check` | lint/边界、typecheck、20文件233/233测试、Vite/esbuild构建全部通过；测试段42.28秒 |
| `pnpm exec vitest run tests/integration/g01/application.test.ts` | 13/13实际HTTP回归通过，含原N04失败、活跃SSE退出、超大上传反馈；标准check再次覆盖 |
| `pnpm exec playwright test --config tests/integration/g01/e2e/playwright.config.ts` | 2/2通过，47.9秒，headless Chromium153.0.8010.12；无页面异常/伪keyconsole |
| `node tests/fixtures/g01/check-production.mjs` | 根构建health/index/session/course均200；所有prod JS/HTML/CSS/maps测试注册标记0匹配；后台child已关闭 |
| 截图目视检查 | 完成页与停止页布局可读、无覆盖；只读代码为有意滚动容器；停止页明确显示缺失事件区间而不伪造完整轨迹 |
| 真实DeepSeek | **通过**：最终恢复候选上 1 次真实流式调用，10 个delta，完整非空响应，详见末尾 |

主要最终证据：[标准check](final-check.log)、[浏览器日志](browser.log)、[实际消息与SourceMap/快照事实](browser-observations.json)、[生产启动与注册扫描](production-start.json)、[完成截图](browser-completed.png)、[停止截图](browser-stopped.png)。浏览器/根启动JSON均直接记录同一个最终SHA。早期失败日志只用于缺陷闭环，不作为当前通过声明。

## 授权恢复后的一次真实验收

固定实际被测候选 `fbdbbe11a7235062ad58407c3f6499f20467180f`。该提交包含 raw-key 内存适配、官方来源及费用预检；执行前 `pnpm typecheck`、`pnpm exec eslint tests/fixtures/g01/real-smoke.ts`、同入口 `--preflight` 全部 exit 0，预检 `paidRequests:0`。命令及退出结果见 [real-smoke-validation.json](real-smoke-validation.json)。

Manager 释放 G01 0.10 元预留后，以用户指定的专用文件执行 `pnpm exec tsx tests/fixtures/g01/real-smoke.ts --credentials ABSOLUTE_PATH --max-cny 0.10`，**只执行一次**，无探测或重试。运行使用真实 production factory/verifier、HTTP/SSE、N05 评分及隔离机制注册。脚本 exit 0，`finally app.close()` 已完成，无驻留服务。

| 实际证据 | 结果 |
| --- | --- |
| 评测 | completed / passed，diagnostics 为空 |
| 模型调用 | 恰好 1 次，kind=model，origin=real，status=completed |
| 时间 | 2026-09-09 10:56:57.737Z → 10:56:59.709Z，模型调用 1.972 秒；含编译/评分全流程 2.608 秒 |
| 结束与流式 | finishReason=stop，completion=complete；10 个 model.delta |
| 固定同次响应 | 「你好！欢迎开始你的学习之旅。」 |
| 供应商用量 | 输入 14、输出 8、合计 22 tokens |
| 用量费用估计上界 | `(14×3 + 8×9)/1,000,000 = 0.000114 元`，采用官方高峰未命中价格；不是发票金额 |
| 累计预算 | G01 预留 0.10 元保持计入用户全部测试 1 元上限，后续由 Manager 统一登记 |
| 隐私 | 仅显式文件进入内存；结果写入前拒绝包含 key / cookie 的内容，未复制或提交凭据 |

完整脱敏证据：[real-smoke.json](real-smoke.json)；输入边界、官方来源、保守 0.007680 元事前估算：[real-preflight.md](real-preflight.md)。价格查询为免费公开文档请求。没有调用第二模型、工具、余额端点或增加评测次数，仍然全程后台/headless，无桌面焦点或输入操作。

结论：**G01 装配、确定性链路与必需真实流式接入均通过，Owner 已完成，待 Manager 核验接受与合入后解锁 N07。** 三关产品与 R01 发布尚属后续节点，本节点不声明其完成。
