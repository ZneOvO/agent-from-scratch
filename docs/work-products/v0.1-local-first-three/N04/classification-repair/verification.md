# N04 中断分类与发送前迟到证据返修

- repair_base：`78c225b6318e80d5b4288a37f0265099fd3d3af2`；原 node_base：`6e017d16e1d1a1d47e99e52b84a7e65d8dab312a`。
- 固定实现结果：`5b7e3940b0fda39b359258a98fe25fb6ede290a7`；证据与原 N04 handoff 追加另行提交。
- 范围：`packages/integrations` 实现、回归与 README。没有修改 runtime、N05、contracts、凭据、应用路由或时间戳语义。

## 复现与原因

N09 未接受候选的断流场景及 N03 的 `timeout-repair/diagnosis.md` 提供两条事实：普通 body iterator Error 被统一改写为 `BODY_DECODE_FAILED/protocol`；RuntimeFault 的公开 Diagnostic 虽通过 AbortSignal 到达，N04 只认识本地 IntegrationFault，故把 `CALL_TIMEOUT/network` 与 `DURATION_LIMIT/limit` 改写为 cancellation。最小命令 `pnpm exec vitest run packages/integrations/tests/fault-classification.test.ts` 首次运行仅含这三项反例，3/3 失败，见 [red.log](red.log)。按网络读取阶段、decoder 层与信号原因三处分别定位，先修 body 的读取 catch，单项通过（另两项跳过），再修可信取消原因，3/3 通过。

网络修复只围住 `upstream.next()`：实际传输读取失败产生 `BODY_INTERRUPTED/network`。catch 若围住整个 generator，会把 decoder 清理时在 yield 处抛入的错误误归为网络，因此保留 decoder 层独立判定。gzip/deflate/br 字节损坏或截断、HTTP 干净 EOF 为 `BODY_DECODE_FAILED/protocol`；明确迭代器中断为 network；既有 IntegrationFault、abort 和大小 limit 保留。清理异常不替换主要失败。

取消原因只从应用拥有的 AbortSignal.reason 提取；支持直接 Diagnostic 或自有数据属性 diagnostic 包装，经共享 DiagnosticSchema 校验，不依赖 RuntimeFault 类，不信任任意外部 Error.diagnostic。复制自有数据描述符后校验，拒绝 accessor 原因；message/path 等经当前凭据 redactor 后才返回或抛出。普通取消和无效原因仍是 cancellation。模型与工具各覆盖 CALL_TIMEOUT/DURATION_LIMIT，并验证已知假密钥不会进入返回错误或记录。

修复过程中 N05 追加确认：DNS 挂起时 runtime 超时先结束，report.calls=[]，适配器迟到 finish 把 rejected 加入 source，造成严格调用计数不符。N04 用实际 model/tool + held DNS 最小 seam 复现，两项均失败，dispatch 均为 0，见 [pre-send-red.log](pre-send-red.log)。首要假设是 repository 无条件插入迟到 rejected；回调误写与 DNS 后续误发为次要假设。仅修改该插入判定即 2/2 通过。

新判定精确要求 `context.signal.aborted && !prior && status === 'rejected'`：不加入权威 calls Map，但继续调用既有 recordCall。Runtime 本身会将该回调写入旧运行 call.recorded/LATE_CALL_RESULT 轨迹，不修改结束报告。脱敏内容引用仍支持旧轨迹，session 处置统一删除。未 abort 的 rejected、已有 sent 后 incomplete/completed 保留；disposed session 仍最先拒绝任何写入和回调。无需新增接口，也没有泛化忽略调用计数。

## 验证结果

| 检查 | 结果 | 证据 |
| --- | --- | --- |
| 初始三项分类反例 | 3/3 red | [red.log](red.log) |
| 单独 body 阶段修复 | 1 通过，2 跳过 | [network-stage.log](network-stage.log) |
| 分类最小闭环 | 3/3 green | [minimal-green.log](minimal-green.log) |
| 分类与压缩/限额/处置边界 | 58/58 | [boundaries.log](boundaries.log) |
| 发送前 abort 反例 | 2/2 red → 2/2 green | [pre-send-red.log](pre-send-red.log)、[pre-send-green.log](pre-send-green.log) |
| `pnpm exec vitest run packages/integrations apps/server/credentials` | 102/102，8 文件 | [targeted-tests.log](targeted-tests.log) |
| 最终分类测试写法复验 | 17/17 | [classification-final.log](classification-final.log) |
| `pnpm typecheck` | 通过 | [typecheck.log](typecheck.log) |
| `pnpm lint` | 通过，包含共享契约依赖边界 | [lint.log](lint.log) |
| 实现提交前 `git diff --cached --check` | 通过 | 本实现提交前命令退出 0 |

首次 lint 仅发现三处只抛错、不 yield 的测试 async generator；[lint-initial.log](lint-initial.log) 保留该失败。改成等价显式 async iterator 后受影响的 17 项、typecheck、lint 全部通过。102 项运行后产品源码和其他测试没有变更，不重复全套。新增测试合计 22 项：分类 17 项、发送前取消及权威记录边界 5 项。未增加 DEBUG instrumentation，源码与测试搜索无 `[DEBUG-`。

## 下游及事实边界

- **N09 必须识别 `BODY_INTERRUPTED/network` 为外部中断**；其明确 code 集合不能继续漏掉新码。保留 timeout 特判顺序，不将 decoder protocol 错误当网络中断。
- N05 负责已发送调用在 runtime 终止 cutoff 与迟到 source 之间的时间戳/resultRef 对照、合法超时证据采集及严格核验；这些独立差异没有在 N04 修改。
- N05 的 before-DNS 集成复验应等待旧运行迟到轨迹，断言 report.calls 与 source 均为空、dispatch=0、collect/verify 可用。该跨模块组合验证由 Manager 接受本结果后刷新依赖执行，本报告不声称其已通过。
- 本返修实际模型请求 0、公网 GET 0、外部网络请求 0、费用 0；只用显式 test harness 与假密钥。没有读取真实密钥、浏览器、前台激活、桌面输入或系统设置变更。
