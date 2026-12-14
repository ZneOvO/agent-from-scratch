# n01 repair-02：交付请求使用独立有限期限

起点 `5655cc9c34e8962519b1f400d9e9729365bd3d59`。产品只改 `apps/web/src/api/session-client.ts`；直接测试在 `apps/web/tests/session-client-deadlines.test.ts`。原 c89 及 repair-01 的副本、manifest、日志完全冻结。本目录证据对应包含本文件的新返修提交。

## 确证与范围

n02 诊断冻结提交 `327bfa1b9486b24807b61ec35984e9bbbdd44ae5` 的 `n02/logs/course-diagnostic.log` 明确记录第三次交付 commandId `075eb28f-fe05-4f9b-b54c-b890b00fa7fd`：fetch 开始后 15009ms AbortSignal.reason 为 SESSION_REQUEST_TIMEOUT，15010ms fetch 错误且 aborted=true，15015ms submitWorks catch，requestfailed=net::ERR_ABORTED。该客户端中止来自 n01 新增的统一 15s 期限。前两份合法响应约 53.5 / 64.8 MB，解析完成分别约 13.8 / 17.3s；第一次 passed、第二次按预期 not_passed。客户端期限是直接失败机制；大响应为何增长及处理开销仍是独立性能问题。

## 策略与兼容性

| 请求 | 默认有限等待 |
| --- | --- |
| submitWorks，POST /submissions | 60 秒 |
| submission，GET /submissions/:submissionId | 60 秒 |
| 其余非 SSE：状态、重连、stop、普通档案读取/恢复/上传、编译等 | 原 15 秒 |
| 构造器明确传入第 4 参数数字 | 覆盖两类请求，保持测试注入语义 |

60 秒是针对上述已经超过控制请求期限的完整交付材料，给约 17 秒的已观测解析完成耗时留约三倍余量，并保留永久无响应的出口；不是无限等待或自动重试。只按两个精确协议路由选择，不按 URL 前缀扩大例外。计时仍覆盖响应及 JSON 读取，保留脱敏、schema 检查、原始材料和证据 envelope，不改评分、签名规则、存储、服务端、模型/工具限额或请求身份。SSE 行为不变。

**60 秒仅是客户端传输/解析等待策略，不是 n06 的响应性门槛，也不能证明性能已经达标。** JS 同步解析/校验不能被 timer 抢占；本修复没有解决主线程阻塞。n06 仍须独立量测和满足性能要求。n02 后续仅从保留的 pre-delivery profile 续跑原后半段，Playwright 30 秒响应观察值保持不变；本节点不以放宽测试等待掩盖失败。

## 直接验证

全部为 test-origin 协议夹具，fake timers，不启动浏览器服务，无真实模型/网页调用，也没有重新制造旧 120 秒故障。

- 交付提交、读取交付：10 秒到响应头、再 10 秒完整 body，15 秒后仍等待，20 秒成功。使用既有 schema-valid 正式交付夹具，返回对象连同原文及证据 envelope 深度相等；transport 只调用一次。
- 普通 workspace status / archive read 永久无响应：14999ms 尚未结束，15000ms 超时并 abort。
- 两类交付 body 永久不结束：59999ms 尚未结束，60000ms 超时并 abort；无自动重试。
- 明确注入第 4 参数 25ms：两类交付均在 25ms 超时，不被默认 60s 覆盖。原有 HTTP join 的 10ms 注入亦继续通过。
- 模拟的合法交付用于验证等待策略与材料保留，不冒充 64 MB 浏览器吞吐测试；真实大材料续跑由 n02 执行。

## 命令与完整日志

cwd 始终为 n01 工作树，每条 PowerShell 命令以已批准 toolchain PATH 前缀执行。Node 24.19.0 / pnpm 11.19.0。stdout/stderr 通过 `2>&1 | Tee-Object` 完整保存，末行单列 `$LASTEXITCODE`。

| 命令 | 结果 |
| --- | --- |
| `pnpm exec vitest run apps/web/tests/session-client-deadlines.test.ts --pool=threads`（改产品前） | red.log：4 failed / 4 passed，exit 1；两个交付操作都被旧 15s 提前结束 |
| `pnpm exec vitest run apps/web/tests/session-client-deadlines.test.ts apps/web/tests/session-control.test.ts apps/web/tests/session-http-join.test.ts --pool=threads` | green-regression.log：3 files / 66 passed，exit 0，45.68s |
| `pnpm exec tsc --noEmit` | tsc.log 初次发现测试泛型推断错误，显式 `observed<unknown>` 修正；tsc-final.log exit 0 |
| `pnpm exec eslint apps/web/src/api/session-client.ts apps/web/tests/session-client-deadlines.test.ts` | eslint.log exit 0 |

没有使用 xhigh，没有修改 n02/n03 文件或 Manager 状态。本轮直接检查均通过；n02 的大材料 suffix 浏览器接受仍待合入后执行，g01 总 gate 也不能由本轮单测替代。
