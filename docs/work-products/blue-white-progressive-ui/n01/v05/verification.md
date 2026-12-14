# n01 v0.5.0 验证与视觉对照

输入 HEAD：`7d382191a4c57ee189bb5ab52440b9e8502a35cf`。实际实现/测试代码提交：`5eb86e831358dd9bc1feaa726e5c1cdc0c5d249d`。批准摘要：`76d4ef609ac3137236be4add9d38d957412401a23213808d8d5882af349f6123`。

环境：Windows、Node 24.19.0、pnpm 11.19.0；headless Chromium，单 worker。节点请求配置为 gpt-6-astra / medium；工具未回显 effective 配置，因此 effective model/effort 记为未知。没有真实供应商调用、桌面操作或远端推送。

## 验证结果与最终代码关系

| 命令 | 结果与证据 |
| --- | --- |
| `pnpm lint` | 通过，[lint.txt](lint.txt)，含依赖边界检查 |
| `pnpm typecheck` | 通过，[typecheck.txt](typecheck.txt) |
| `WORKSPACE_EVIDENCE_DIR=docs/work-products/blue-white-progressive-ui/n01/v05 pnpm exec playwright test --config apps/web/tests/e2e/playwright.config.ts apps/web/tests/e2e/layout.spec.ts apps/web/tests/e2e/workspace.spec.ts` | [playwright.txt](playwright.txt)：10 passed、1 个既有 native OPFS skip |
| 同上环境，`pnpm exec playwright test --config apps/web/tests/e2e/playwright.config.ts --grep 'reference layout slots\|blue and white shell'` | [playwright-final-focused.txt](playwright-final-focused.txt)：2 passed |
| `git diff --check` | 通过 |

完整浏览器运行后仅修改了三项：两面板收起仍显示停止入口；从全屏收起功能页时下一帧恢复图形按钮焦点；08 夹具日志与参考一样显示已完成。最终针对性运行覆盖布局夹具和 N06 外壳生命周期，包括新停止入口。lint/typecheck 也在这些修改后通过。提交 `5eb86e8` 与最终检查代码相同；随后只补文档和证据，不重跑无变化检查。

N06 保留并通过：草稿刷新、多标签冲突、事务失败重试、固定评测快照、缺口回放、密钥不落盘、旧稿迁移、大内容和评测恢复。外壳验证确认隐藏日志仍保留 DOM、继续接收结果且不增加调用；运行/评测期间两面板收起时主区停止按钮可见。刷新恢复目录关闭、日志展开，窄屏无页面横向溢出。

[layout-verification.json](layout-verification.json) 记录实际计算几何与主按钮颜色：正常 5.17:1，hover/focus 6.70:1，active 8.72:1。没有 pageerror。布局夹具验证全屏隐藏顶栏/图/日志、Escape 返回按钮焦点、输入不丢失、保留收起的日志状态、功能页收起返回组件焦点、Tab 箭头键及 390/420px 无溢出。夹具只验证呈现，不声称真实业务解锁。

## 与批准原型对照

截图使用实际 React `WorkspaceLayout`、`WorkspaceHeader`、`ModuleActions`、`ModuleNode` 及产品 CSS；仅图形内容/表单/日志是明确标识的静态夹具。生产 generic WorkspaceApp 同样复用容器；其兼容表单截图只证明回归，不是目标视觉证据。

| 状态/视口 | 批准参考 | 实际截图 |
| --- | --- | --- |
| 初始图 / 1440×1000 | [01](../../../../plans/blue-white-progressive-ui/supporting/reference/01-graph-desktop.png) | [01](01-graph-desktop.png) |
| 配置并排 / 1440×1000 | [02](../../../../plans/blue-white-progressive-ui/supporting/reference/02-config-docked.png) | [02](02-config-docked.png) |
| 输入、hover / 1440×1000 | [03](../../../../plans/blue-white-progressive-ui/supporting/reference/03-input-docked-hover.png) | [03](03-input-docked-hover.png) |
| 输入全屏 / 1440×1000 | [04](../../../../plans/blue-white-progressive-ui/supporting/reference/04-input-fullscreen.png) | [04](04-input-fullscreen.png)、[退出恢复](04-return-docked.png) |
| 消息组装 / 390×1600 | [08](../../../../plans/blue-white-progressive-ui/supporting/reference/08-messages-narrow.png) | [08](08-messages-narrow.png) |
| 常规手机滚动视口 | 同 08 体系 | [390×844](narrow-390x844.png)、[420×844](narrow-420x844.png) |

已用 view_image 逐张复核 01/02/03/04/08；调整后再次查看 08。保留紧凑白顶栏、浅蓝点阵、172px 小组件列、主导白功能页、最右日志、真实 SVG 图标、Tab 下划线和底部帮助。实际桌面功能页 882px、日志 320px。

必要差异：
- 日志由原型 262px 扩到计划允许的 320px，给真实长日志留空间；功能页仍明显主导。
- 应用使用完整视口，未复制原型 iframe 外侧 8px 白边；页面剩余背景沿用浅蓝，外边界/字体渲染无需逐像素一致。
- 图标使用本地轻量 SVG 组件，保留脑/消息/面板/展开/发送/活动的功能形状，不依赖原型内嵌 Lucide runtime；消息功能页也统一显示图标标题。
- 文案标识“夹具”，配置/发送按钮不会绑定或调用；08 的已完成日志是静态状态，不是通关或真实结果证据。真实映射、绑定、渐进 Tab 与教学在 n02，事件与奖励在 n03。
- generic N06 继续显示既有配置与输入表单，使用 `compatibility` 宽列，避免将其挤进 172px 图形列。此次不宣称前三关已接入新图形流程。

## 原型实际运行与只读边界

开工先查看批准 01/02/03/04/08 图片，再复制完整 HTML 和 capture 脚本到本证据的 reference-run 目录后台执行。独立脚本原始 `require('playwright')` 在仓库不直接可解析；仅副本改为 `require('@playwright/test')` 后执行成功。运行副本 HTML/脚本已移除，保留 [reference-verification.json](reference-run/reference-verification.json) 和 8 张运行截图作复核记录。它们是参考演示，不是产品证据。

全仓 lint 原本扫描批准附件的 CommonJS/浏览器混合脚本而报 20 项错误。经 Manager 确认，仅精确忽略 `docs/plans/blue-white-progressive-ui/supporting/reference/capture-reference.cjs`，未扩大排除产品或测试。批准计划文件无差异。

原 v0.4 证据留在父目录，未覆盖。最后停掉本节点自行启动且路径/端口已核验的 5176 Vite，Playwright 自管 5174 服务已退出；检查未发现命令含本工作树的残余 Node 进程。
