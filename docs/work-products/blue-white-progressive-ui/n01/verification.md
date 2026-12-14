# n01 验证记录

测试提交：`775d122a934720c2e988f6ad25a2685369d7b521`（父提交 `64d6c19f9e47d3befcbbd9d5bc939a355aace663`）。环境：Windows，Node `24.19.0`，pnpm `11.19.0`；Playwright 使用仓库的 headless、单 worker、隔离 API fixture，未请求真实供应商。

| 命令 | 结果 |
| --- | --- |
| `pnpm lint` | 通过，含 dependency boundary 检查 |
| `pnpm typecheck` | 通过 |
| `$env:WORKSPACE_EVIDENCE_DIR='docs/work-products/blue-white-progressive-ui/n01'; pnpm exec playwright test --config apps/web/tests/e2e/playwright.config.ts apps/web/tests/e2e/workspace.spec.ts` | 9 passed、1 skipped；跳过项是既有 native OPFS 句柄用例。完整输出见 [n06-playwright.txt](n06-playwright.txt)。 |
| `git diff --check` | 通过 |

新增浏览器路径确认：目录初始隐藏、先修关卡锁定、Escape 与焦点返回；日志初始可见、折叠后 DOM 节点保持挂载、运行和评测期间折叠/展开不新增请求、主区停止入口可见；刷新后目录隐藏而日志可见；全屏隐藏组件区域和日志，退出恢复焦点与原输入；390px 无页面水平溢出。

主按钮的浏览器计算色与 WCAG 对比度见 [primary-contrast.json](primary-contrast.json)：正常白字 `#2563EB` 为 `5.17:1`，hover 和 focus 白字 `#1D4ED8` 均为 `6.70:1`。截图在同一测试提交下重新生成：[桌面默认并排](shell-desktop-default.png)、[功能页全屏](shell-fullscreen.png)、[390px 窄屏](shell-narrow.png)。这些是 n01 外壳截图；真实组件图和渐进 Tab 属 n02。

既有 N06 业务断言继续覆盖草稿刷新、多标签冲突、事务失败重试、固定评测快照、缺口回放、密钥不落盘、旧稿迁移、大内容和评测恢复。旧版截图默认目录仍保留；本次通过环境变量将证据导入当前 n01 目录。
