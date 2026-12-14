# n03 handoff — UX-01 / UX-02 / UX-03

状态：节点实现、自验完成，待 Manager 核验集成。仅本节点工作树施工；未改计划、Manager state/events、n02 文件或 n05 取消清理逻辑。

- 工作树：`C:/Users/23985/Documents/ChatGPT/.agent-learning-worktrees/real-player-n03`
- 分支：`codex/real-player-remediation-n03`
- 固定 base：`ed21b343452672a8216fd50da58d5abed676c09c`
- 代码与测试提交：`f3cf7d11bbb3374508dff0aa3cb35bb9d4b05439`
- 批准计划：v1.1.0；digest `d450b99a1d683871c75feb158bdada97fad29713ff3c15f686390b1c46384499`。
- 证据目录：`docs/work-products/real-player-remediation-2026-10-11/n03/`。日志均执行时 Tee 保存，末行记录退出码；失败过程保留。

## 交付行为与接口

### 平台会话初始化

`application.ts` 仅添加每个 application 实例的非秘密随机 UUID header `X-Agent-Learning-Service-Instance`，以及 GET `/api/v1/session` 无 cookie 时的 diagnostic `SESSION_MISSING`。外层仍是兼容的 HTTP 401 / `SESSION_EXPIRED`，DTO/schema 未改。带未知或过期 cookie 仍返回 `SESSION_EXPIRED`，不会凭未知 cookie 猜测重启。

`HttpApiClient` 的 `ApiFailure` 新增只读 `diagnostics`（经过已有 SecretGuard 清洗）及可选 `sessionCondition: missing | expired | restarted`。仅 GET `/session` 参与该分类。明确 missing 且没有已建立历史时，WorkspaceApp 自动 POST 建立一次临时会话；普通过期、未知 cookie 和有历史但 cookie 消失均要求明确点击重建。旧服务未提供新诊断时退化为显式重建，不猜测首次访问。网络失败保留 NETWORK_ERROR，页面显示课程服务不可达及重试。

同源 localStorage 键 `agent-learning-platform-session-v1` 仅保存成功 GET/POST 会话响应的 `{ instance: string | null }`。不保存 session ID、cookie、API key、endpoint 或模型信息；失败响应不覆盖旧标识。只有已见非空旧实例与当前非空实例不同，才显示服务重启。无历史/无 header 不宣称重启。存储不可用时保守降级，不影响会话实际使用。

初始化有单飞保护，重复触发不会重复创建；加载期间按钮禁用。重建保留 IndexedDB 草稿、成绩。`files.restoreHandle` 仍只恢复文件句柄，未自动读文件/授权/读取密钥。

### 字段错误接口（给 n06）

`credentials/validation.ts` 提供独立纯函数：

- `credentialFieldErrors(endpoint, model, secret, bindingId)` 返回 `CredentialFieldError[]`；每项 `{ field, message, slot? }`，slot 为 `endpoint` / `model-name`，key 项无 slot。
- `draftCredentialErrors(draft, bindingId, secret)` 优先检查尚未进入真实 solution 的 `editorState.fieldValues` 原始编辑文本，防止旧的合法字段掩盖正在编辑的不合法值。
- endpoint 重用 contracts 的 `SecureEndpointSchema`（HTTPS、无 userinfo/query/fragment、仅标准端口），模型/key/endpoint 拒绝空白，模板占位符拒绝。错误文本不回显密钥或恶意 URL。

`CredentialPanel` 新增可选 `onValidationAttempted()`；首次点击后持续计算字段错误，聚焦第一个问题字段，key 有 aria-invalid/aria-describedby。`SolutionEditor` 新增可选 `fieldErrors`，为对应 slot 展示错误并关联 aria 属性。WorkspaceApp 将两个组件连接，用户修改后立即更新错误。未使用新回调的现有消费者仍在 Panel 中看到逐字段反馈。无效配置不发 bind；显式导入文件也经过同样校验再绑定。正确 bind 仅注册会话凭据，不验证模型，不发模型探测。

认证/模型/服务运行失败沿既有可信 provider diagnostic 投射：401→密钥、model_not_found→模型、404→地址、503→服务错误；可定位前三种字段。没有额外调用来提前检测这些错误。Panel 对后端失效/网络错误分开提示，不能将未知失败宣称为用户填错密钥。

### 第一关可信输入边界

公开纯函数 `connectModelInputProblem(prompt)` 只检查原文：trim 仅用于空白判断；实际输入不 trim、不改写。保留 2,000 Unicode codepoint 上限。

WorkspaceApp 通用 start 函数与课程 validateCourseStart 都检查；即使未装课程回调，第一关手动启动也被拦截。后端 createConnectModelPackage.resolveCases 再次检查并返回 FIRST_INPUT_EMPTY / INPUT_TOO_LONG。直接 `/evaluations` 空白返回 400，无 handle、无 dispatch；`/runs` 的 evaluation 目的沿既有 USE_EVALUATIONS 拒绝，不能绕过评测入口。合法带前后空格/换行的 2,000 Unicode 原文完整进入模型请求与 snapshot；2,001 继续拒绝。

## 权限与兼容

n01 `canEdit/canStart/canDeliver` 仍由 SessionController 决定。初始化没有解除 authority、lease、cleanup 或 archive 保存屏障。新增 WorkspaceApp 组件测试覆盖 unknown/running/stopping/confirming/saveFailed 配置仍禁用，只有权威 paused/canEdit=true 后开放；既有 session-http-join 24 项恢复、清理、签名/保存与 HTTP 截止测试同跑通过。n05 cancellation/preparation drain 代码无改动。

首次访问不再出现“建立新会话”按钮，因此旧 E2E 首访 helper 应等待“打开目录”可用；n07 已更新。已通知 Manager 协调其它 suite 的 helper。真正过期仍使用原重建按钮。

## 验证与命令

所有命令 cwd 为本工作树，PowerShell 前置：

```powershell
$env:PATH='C:\Users\23985\Documents\Codex\2026-10-11\new-chat\work\toolchain\node_modules\.bin;' + $env:PATH
```

Node `24.19.0`，pnpm `11.19.0`。未运行全量 pnpm check（归 g01）。

| 命令/阶段 | 退出码 | 原始证据与结果 |
| --- | --- | --- |
| `pnpm install --frozen-lockfile` | 0 | install.log；未改 engines/.npmrc/lockfile |
| `pnpm exec vitest run packages/levels/tests/connection.test.ts --pool=threads --maxWorkers=1`（修复前） | 1 | blank-red.log；4 个空白反例实际返回 200 |
| 初次定向 4 文件 | 1 | unit-first.log；公开 export 遗漏导致 500，已补导出 |
| 第二次定向 5 文件 | 1 | unit-second.log；/runs 按已有 USE_EVALUATIONS 拒绝，修正测试期望 |
| 定向 5 文件 | 0 | unit-green.log；41/41 |
| 最终定向 7 文件（下方完整命令） | 0 | unit-final.log；68/68，51.13 秒 |
| `pnpm exec tsc --noEmit` | 0 | typecheck.log、typecheck-final.log |
| `pnpm exec vite build` | 0 | web-build.log；仅现有 bundle size 提示 |
| 受影响源/测试文件 `pnpm exec eslint ...` | 0 | lint.log、lint-final.log |
| n07 完整浏览器 suite（当时 9 项） | 0 | e2e-first.log；9/9 |
| 新增完整分类后重跑 onboarding.spec.ts | 0 | e2e-final.log；3/3；与首轮重合 2 项，总共 10 个独立 browser 测试 |
| `git diff --check -- apps packages tests` / staged check | 0 | 提交前已核验 |

最终单元/HTTP/恢复命令：

```text
pnpm exec vitest run apps/web/tests/platform-initialization.test.tsx apps/web/tests/session-http-join.test.ts apps/web/tests/client.test.ts apps/web/tests/credentials.test.ts apps/server/credentials/credentials.test.ts packages/levels/tests/connection.test.ts apps/server/tests/platform-session-diagnostics.test.ts --pool=threads --maxWorkers=1
```

浏览器命令：

```powershell
$env:N03_EVIDENCE_DIR='docs/work-products/real-player-remediation-2026-10-11/n03/browser'
$env:N02_EVIDENCE_DIR='docs/work-products/real-player-remediation-2026-10-11/n03/browser'
pnpm exec playwright test --config tests/integration/n07/e2e/playwright.config.ts
pnpm exec playwright test --config tests/integration/n07/e2e/playwright.config.ts onboarding.spec.ts
```

Playwright Chromium 全程 headless，独立浏览器上下文/profile，未连接用户 profile，未发送桌面键鼠、不抢焦点。n07 单独端口 3197；无其它节点端口使用。Playwright 已关闭其 fixture 服务与浏览器，最终 3197 无监听。

## 可审核证据与调用计数

- `browser/01-required-fields-focused.png`：三字段错误，服务地址焦点；修正后逐字段错误清除的断言通过。
- `browser/02-blank-input-zero-calls.png`：原空白输入保留、输入焦点、日志仍未运行。
- `browser/03-expired-preserves-work.png` / `03-restarted-preserves-work.png`：明确过期/重启，必须用户重建；重建后旧 draft 与 snapshot 一致、key 为空。
- `browser/04-service-unreachable.png`：不可达提示与重试。
- `browser/05-provider-service-error.png`：受控 provider 错误。
- `browser/onboarding-observations.json`：首次初始化1次 session POST；无效配置0次 bind；合法 bind1次但0模型探测；四类空白0次启动 POST、0模型/工具 dispatch、0新增成绩；正常路径1次 test 模型请求/1次成绩，过期/重启恢复无重发。
- `browser/N07/browser-observations.json`：完整第一关、2001拒绝、停止、旧成绩与秘密存储检查。文件中的 testedCommit 是运行当时 base；测试时的工作树代码与本 handoff 代码提交一致，详见 verification.json。
- HTTP 测试实际创建 application，真实过期使用受控 clock，重启使用第二个独立 application，header 改变；两者均0外部 dispatch。浏览器重启诊断用受控响应，未声称杀死真实服务进程。
- 所有 adapter 都来自明确 `test` 来源，仅假 key。节点真实模型请求 **0**，真实网页/工具请求 **0**，自动模型探测 **0**，真实凭据读取 **0**。

## 剩余限制

没有旧实例标识或旧服务缺 header 时只能诚实判定失效，不能可靠分辨重启；显式重建仍可用。运行时才知道真实服务是否接受模型/密钥，这是保持零探测的设计。真实 provider 和最终跨节点生产回归留给 g01 的批准额度。已有计划包的预置修改保留未暂存；本节点提交不包含它们。
