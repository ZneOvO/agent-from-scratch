# g01 · 集成验证

结论：批准 v0.5.0 的本地集成门禁通过；未解决失败为 0。本次没有产品修复，没有真实供应商调用、远端推送或部署。

## 候选与环境

- 固定产品 base：`349be680811d643850fe8e156e4da0be5fc3d037`，包含 n01/n02/n03 及 generic 目录标记返修。
- 验证资产/被测 HEAD：`e951e8fa8482499b0dc98904ff4c340ee2d52312`。仅修改既有 N07/N09 浏览器资产：n03 证据路径可配置、长回复与缩放、完整课程奖励/下一关与末关刷新断言。全部门禁在该提交后执行，被测产品等同 base；随后交付提交仅文档/证据/README 索引。
- Windows；Node `24.19.0`、pnpm `11.19.0`。`pnpm install --frozen-lockfile --offline` 成功，266 包全部复用，锁文件未改。
- headless Chromium `153.0.8010.12`；原型 headless Edge `153.0.4234.32`。请求配置 Astra medium，effective 没有工具回显，记未知；没有升档或子代理。

## 按规定顺序执行

每条命令之前均设置以下 PowerShell 环境变量，旧版本证据未覆盖：

```powershell
$env:WORKSPACE_EVIDENCE_DIR='docs/work-products/blue-white-progressive-ui/g01/workspace'
$env:N02_EVIDENCE_DIR='docs/work-products/blue-white-progressive-ui/g01/course'
$env:N03_EVIDENCE_DIR='docs/work-products/blue-white-progressive-ui/g01/presentation'
```

| 顺序/命令 | 实际结果 | 日志 |
| --- | --- | --- |
| 1. `pnpm check` | lint/依赖边界、typecheck、31 文件 363 Vitest、生产 build 全通过 | [check](logs/check.txt) |
| 2. `pnpm exec playwright test --config apps/web/tests/e2e/playwright.config.ts` | 10 passed、1 skipped，26.7s | [workspace](logs/workspace.txt) |
| 3. `pnpm exec playwright test --config tests/integration/n07/e2e/playwright.config.ts` | 6 passed，29.3s | [N07](logs/n07.txt) |
| 4. `pnpm exec playwright test --config tests/integration/n08/e2e/playwright.config.ts` | 3 passed，1.2m | [N08](logs/n08.txt) |
| 5. `pnpm exec playwright test --config tests/integration/n09/e2e/playwright.config.ts` | 3 passed，1.0m | [N09](logs/n09.txt) |

总计浏览器 22 passed、1 skipped、0 failed。跳过项是原有 `native OPFS handle survives IndexedDB serialization`，未解除 skip，未声称验证系统文件选择/授权。没有用根 `test:e2e` 替代四套配置，也未运行 `tests/release/e2e`。N08/N09 总耗时包含服务器退出等待；均正常 exit 0。

新增末关断言验证：第一次通关奖励动画恰好一次；动画结束 `data-fresh=false` 后仍为“三关完成！”；刷新重开为静态同标题，动画计数 0，模型/网页调用数不变。第一关奖励保留手动下一关按钮，点击前仍停留第一关，不因切回复或等待奖励而新增请求。原独立尝试消息数、网页调用、快照、真实来源、代码缩进与下一关保护断言全部保留。

## R1–R13 证据索引

| 要求 | 命令与证据定位 |
| --- | --- |
| R1 蓝白与对比度 | workspace 完整套件；[实际主按钮](workspace/primary-contrast.json) normal 5.17、hover/focus 6.70，均≥4.5；[布局计算值](workspace/layout-verification.json)与[八态对照](visual-comparison.md) |
| R2 目录/先修/当前关 | workspace shell 与固定快照路径；N07 progressive 初始单图；N09 完整三关导航和无第四关入口 |
| R3 日志常驻/停止 | workspace shell 活跃时隐藏/展开、双面板收起停止、DOM 保持；N07 presentation 全屏停止；N08/N09 隐藏模块完成路径，计数不增加 |
| R4 首关渐进/绑定 | N07 progressive 与 complete first learning；[01–04](visual-comparison.md)，绑定零探测、自动聚焦、撤销/刷新重绑；check 中 credentials 延迟 bind 的 set/forget/revoke 反例 |
| R5 四轮/历史/CAS | N08 全部三条；[观察](course/N08/browser-observations.json)，2/4/6/8 消息、第四轮同次评测、原子历史+轮次写失败不推进、pending handle/迟到 generation 隔离 |
| R6 工具声明与身份 | N09 三条；[观察](presentation/N09/browser-observations.json)、[来源代码](presentation/N09/source-and-code.png)，三处声明同步、改动失效、后台不抢导航、旧 runId 选择保留、多个请求不执行网页 |
| R7 教学位置/正文 | N07 教学返回/阅读位置及焦点；[教学图](course/N07/teaching-diagrams.png)、八态底部帮助；下方边界审计确认三关教学正文与路径一致 |
| R8 图/并排/全屏/窄屏 | workspace layout 几何172/882/320px与 Escape；N07 progressive 真实输入/Tab/焦点保持与 200% CSS 缩放；N08 390×1600、420×950；N09 390×844；[视觉索引](visual-comparison.md) |
| R9 实际运行投影 | check 中 run-presentation/client 反例：runId/nodeId/activationId、终态优先、断线/缺口/历史；N07 调用/取消/回放与 N09 工具独立运行截图 |
| R10 通关保存/一次奖励 | N07 presentation 完成存储事务失败不奖励、重试一次、重读/刷新静态、reduced-motion；N09 完整课程下一关与末关静态/刷新零新增调用 |
| R11 旧稿/凭据/存档 | workspace 迁移、多标签冲突、IndexedDB 失败重试、固定快照、secret 不落盘/回放零调用；check store/credentials；N07–N09 历史及被测快照断言 |
| R12 构建/页面异常 | 全部上述命令；[生产冒烟](production-smoke.json)、[构建哈希](build-hashes.json)；已有观察 JSON pageErrors 为空；独立3291服务完成后退出 |
| R13 参照八态 | [完整逐状态对照](visual-comparison.md)；[原型副本执行](reference-run/reference-verification.json)8状态通过，0外部请求/0 pageerror；参考和产品图明确分开 |

## 边界审计

读取 `git diff ece31388aa4084eca910d258e103964bd815f3a7..349be680811d643850fe8e156e4da0be5fc3d037 -- apps packages` 及三个 `packages/levels/src` 文件完整 diff：

- `apps/server`、`packages/contracts`、`packages/authoring`、`packages/evaluation`、浏览器 store 核心无产品变更；公开 HTTP/SSE、SolutionSpec、编译/模板/评分、数据库结构不变。
- 关卡包三个文件只改教学/hint 文本；manifest 的先修、限制、奖励、evaluation/scenario 等未改。首关配置/输入、第二关手动保存成功推进、第三关声明确认与证据 Tab 的正文对应实际操作。
- 前端模块映射使用既有 draft/conversation 与 compile；LLM 上游只读预览，消息编辑源唯一。第二关追加真实问答及下一轮写入同一次原有 saveConversation CAS。第三关声明同步 call、execute、binding，确认保存声明指纹。
- CredentialSession 非敏感订阅不发送 payload；版本号隔离迟到 bind；key 不写 UI 持久化状态。既有浏览器 secret 不落盘断言继续通过。
- RunObserver 增加浏览器内 source/connection 投影，当前固定 runId 的事件驱动图与标题；没有增加服务器协议。CompletionNotifications 仅接受本页主动评测、passed 且 applyCompletion 成功的未展示身份；存储事务和去重沿用现有核心。
- g01 相对产品 base 仅验证资产/交付资料，未修改产品或批准计划。

## 限制与清理

浏览器交互经过真实 React、现有控制器与确定性应用/API transport；夹具模型与网页结果不是真实供应商认证。缩放使用页面 CSS `zoom=2` 验证可读/键盘/全屏，不声称自动化了浏览器菜单缩放；常规窄视口重排另有独立断言。原生 OPFS 人工授权路径沿用历史限制。

生产构建以独立空闲 `PORT=3291`、`node dist/server/index.js` 后台启动，仅读取 `/api/v1/health`、页面与静态资源（页面自行 GET 当前 session），未建立会话/填写 key/绑定/运行；无外部请求。冒烟 Node 检查成功；PowerShell 最后查询已关闭端口返回无条目（其查询状态不代表冒烟失败）。[清理检查](cleanup.json)确认5174/3197/3198/3199/3291均无监听且没有本工作树Node/Chrome/Edge进程，未触碰用户3000服务或浏览器。

没有失败需要责任节点返修；全部通过后不重复无变化全套。Manager 后续本地合入时补录最终合入与此被测候选关系。
