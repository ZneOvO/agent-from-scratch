# G01 交接：应用装配与真实接入门禁完成

状态：**Owner 已完成，确定性链路及必需真实流式接入均通过；待 Manager 核验接受与合入，之后解锁 N07。** 用户已提供专用凭据文件并授权全部真实测试累计 1 元、仅 `deepseek-v4-flash`；本节点按 Manager 释放的 0.10 元预留只执行一次真实请求并成功。

- 分支：`codex/v0.1-local-first-three-G01`
- 工作树：`C:/Users/23985/Documents/ChatGPT/.agent-learning-worktrees/v0.1-G01`
- node_base_commit：`276f01c13b8678b88c5587a88939c033ee20486b`
- 最终接受依赖：`6aafc129f15451f882a42f1ebf221ef0167d726e`（含N01测试配置返修与N04处置后晚写防线）
- **result / 实际最终被测候选：`fbdbbe11a7235062ad58407c3f6499f20467180f`**
- 确定性完整被测产品候选：`c076f63a7a973742dcb79ac5e1694fdc661d885a`；恢复只改手动真实 smoke 凭据格式/费用记录及文档，生产源码、机制关及确定性测试不变，原证据有效。
- 确定性证据提交：`54479cd096a48468569e1380104b227c61ac2526`
- 真实证据及最终验证记录提交：`4190c97b7dda8aa320f17325e3d33ef4fce3a18f`
- 本 handoff 独立提交，只更新交接事实，不修改被测产品/测试。

## 交付

`apps/server/src/production.ts` 构造不可注入测试传输的真实 N04 host/verifier；`application.ts` 装配进程共享 N03 runtime、N05 TaskAttemptRunner/评测、N02执行编译及N06既有HttpApiClient/UI。后端通过同一次 `prepareEvaluation` 发行原方案/Program/SourceMap/snapshot/profile，不接受浏览器Program、profile、limits或origin。原始model/tools/EvidenceSource对象身份保留；运行授权固定generation并每次检查会话。RuntimeDependencies固定捕获原redactor闭包，晚回调也保留已登记秘密过滤。

实现共享 `/api/v1` 最小操作：会话创建/查询、公开课程/关卡/教学/提示、compile、运行创建/查询/停止、评测创建/查询/补测/停止、SSE及大内容、凭据绑定/撤销。原始内核start经薄转发同步记session/run归属，评分与非评分共用唯一scheduler。ContentResponse先查会话及run，再查N03或N04仓库，不以浏览器提交的引用替代授权。

本地only loopback，精确Origin/Host匹配，随机256位HttpOnly/SameSite cookie，服务端只保留token摘要索引。30分钟闲置/8小时绝对会话清理评测、非评分运行、SSE、vault、证据和归属；preClose先结束这些资源再等HTTP连接退出。JSON解析上限512KiB；超限上传流式丢弃后返回明确413，既有30秒接收超时不变，不留超限body。启动/凭据每分钟20次；其他读取/编译/控制/SSE有界。幂等按session+operation+requestId，同内容重复不增外部调用，异内容409；内核队列满映射429保留可重试诊断。

SSE每帧共享ObservationResponse，afterSeq/Last-Event-ID只读续接，无重跑；单次逻辑停止不等待迟到外部Promise，不改已定稿结果。未知/过期/外部会话ID不能读停或取大内容。日志关闭，API错误和内容生成处过滤秘密；普通作品/输入若含已登记秘密，启动前拒绝。

根`pnpm dev`接同源Vite代理；`pnpm build`后`pnpm start`在127.0.0.1提供web/API。生产当前`pendingCourseRegistration()`明确为空课程等待N07，没有用临时关冒充发布课程。

## 正式课程接缝

N07替换 `ApplicationRegistration` 的公开catalog、环境/判定注册与可信 `resolveProfile(level,input,purpose)`；N08/N09扩展同一提供者。profile须验证本关任务输入和模式，使用实际可持久依赖内容；私有Judge源码/隐藏参考不进入公开目录或快照内容。共享EvaluationSnapshot按原样保存，不静默剥字段。

浏览器保持N06正式入口，只实例化HttpApiClient；专属教学通过已交付 `WorkspaceApp.renderLevel` / `prepareInput`接入。第四轮可以直接发一次evaluation得到同一响应和评分。若可信教学控制器先完成非评分运行，内部 `acceptExistingRun(sessionId,runId,requestId)` 已实测保存并消费原receipt，评分增加0次模型调用；**没有新增公共existingRunId DTO或自动历史匹配策略**，最终课程流程归N08。

临时机制关及测试注册仅在 `tests/fixtures/g01`，独立后端命令提供测试origin与外部wire transport，真实HTTP/浏览器路径不mock。`/__g01/state`不进入生产entry graph；正式bundle/目录均无测试关、测试模型或测试工厂。接法及命令详见[服务器README](../../../../apps/server/README.md)。

## 固定候选验证

| 检查 | 最终结果 |
| --- | --- |
| `pnpm check` | lint/边界、typecheck、20文件233/233测试、生产Vite/esbuild全部通过 |
| G01实际loopback HTTP/SSE | 13/13；包括到期晚写原失败、队列/速率、假authority、A/B隔离、原receipt、N03大内容、停止/关闭和超限上传 |
| 隔离headless Chromium | 原2个跨端场景2/2通过；实际编辑请求/草稿刷新/代码位置/一次评分/不可变快照/SSE/伪key扫描/停止迟到/零调用刷新 |
| 根构建启动 | health/index/session/course均200；prod文件测试标记0匹配；后台child已关闭 |
| 目视检查 | 完成与停止截图可读，无覆盖；停止时缺失事件明确显示可续读，不伪造轨迹 |
| 手动入口免费检查 | 最终恢复候选 `pnpm typecheck`、单文件 eslint、`--preflight` 均 exit 0，预检 paidRequests=0 |
| 真实 DeepSeek 文本接入 | 最终恢复候选 1 次调用 completed/passed、origin=real、10 个delta、正常 stop；输入14 / 输出8 tokens |

环境：Windows、Node24.19.0、pnpm11.19.0、headless Chromium153.0.8010.12。浏览器和启动 JSON 记录确定性候选 SHA，真实 smoke JSON 记录最终恢复候选 SHA；两者生产源码完全相同。日志/截图/修复闭环在[验证记录](../../../work-products/v0.1-local-first-three/G01/verification.md)。N01根测试等待修复、N04处置晚写修复已通过原Owner闭环；没有跨模块改产品语义。G01自行修复超大HTTP上传的过早响应/关闭竞态，保留最小实际HTTP回归，没有使用客户端重试或跳过断言。

## 真实门禁证据与费用

[G01节点卡](../../../plans/v0.1-local-first-three/nodes/G01.md)要求：“必须同时有确定性链路证据和真实文本接入证据，才能接受节点。” 原凭据/额度缺失阻塞已由明确授权解除，Owner 未在阻塞期间提前解锁 N07。

2026-09-09 10:56:57.494Z 至 10:57:00.102Z，在最终固定 SHA 上执行唯一一次命令：

`pnpm exec tsx tests/fixtures/g01/real-smoke.ts --credentials ABSOLUTE_PATH --max-cny 0.10`

只读用户指定的专用纯文本 key 文件并在内存构造已定连接，没有默认秘密路径、环境搜索或复制。固定 `https://api.deepseek.com` / `deepseek-v4-flash` / thinking disabled，15 字短提示，无历史/工具，512 输出 tokens 上限、60 秒、1 次请求、无重试；真实 factory/verifier、HTTP/SSE 和 N05 评分全部贯通。

结果 completed / passed，唯一模型调用 `origin=real`、status=completed，10 个 `model.delta`，`finishReason=stop`、完整非空同次响应「你好！欢迎开始你的学习之旅。」。模型调用耗时 **1.972 秒**，整个评测 **2.608 秒**。供应商 usage 为 **输入 14 / 输出 8 / 合计 22 tokens**，诊断为空。写入前 key/cookie 隐私检查通过，脚本 exit 0，finally 已关闭服务。

官方 2026-09-09 高峰缓存未命中价格为输入 3 元/百万、输出 9 元/百万 tokens。事前以 1024 输入预算 + 512 输出估算上界 **0.007680 元**；实际用量按同样最坏单价为 **0.000114 元**，不是供应商发票金额。G01 **0.10 元预留保持计入全部测试累计 1 元上限**，由 Manager 统一登记后续 N09 / R01 费用，未探测余额或扩大真实矩阵。

证据：[真实调用 JSON](../../../work-products/v0.1-local-first-three/G01/real-smoke.json)、[执行与退出结果](../../../work-products/v0.1-local-first-three/G01/real-smoke-validation.json)、[输入和预算依据](../../../work-products/v0.1-local-first-three/G01/real-preflight.md)、[官方来源摘录](../../../work-products/v0.1-local-first-three/G01/official-real-preflight.json)。全部产物已提交，Owner 工作树保留供 Manager 接受或定向返修。

N06 原生文件选择/持久权限人工清单仍属 R01 未验；G01 没有重做或用 mock 代替。所有操作保持后台/headless，没有前台窗口激活、桌面键鼠或系统显示/输入/辅助设置变更。三关课程及本地发布由后续节点继续，本节点没有提前声明其完成。
