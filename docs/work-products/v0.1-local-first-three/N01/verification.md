# N01 验证记录

节点基准：`76b25f8e98656799969e0df7e8c50f28434fcf5d`。实际工作树：`C:/Users/23985/Documents/ChatGPT/.agent-learning-worktrees/v0.1-N01`，分支 `codex/v0.1-local-first-three-N01`。环境为 Windows PowerShell、Node 24.19.0、pnpm 11.19.0；2026-09-09 自验。

| 验证 | 结果与证据 |
| --- | --- |
| 精确依赖安装 | `pnpm install` 成功安装；`pnpm install --frozen-lockfile` 通过，[install.log](install.log) |
| 静态类型 | `pnpm typecheck` 通过，[typecheck.log](typecheck.log) |
| 契约样例 | `pnpm test:contracts` 13/13 通过，[contracts-test.log](contracts-test.log) |
| lint / 共享边界 | `pnpm lint` 通过，shared contracts 仅 Zod/相对导入，[lint.log](lint.log) |
| 最小构建 | `pnpm build` 浏览器 Vite 与服务端 esbuild 通过，[build.log](build.log) |
| 实际启动 | `pnpm start` 后 health/index 各 200，健康 capabilities 为空，未实现 `/runs` 为 404；[startup.json](startup.json) |
| 修改格式 | `git diff --check` 通过 |

契约测试覆盖未完成字段/连线草稿保存与运行拒绝、未知执行版本、非法端口和输入形态、原型路径、嵌套敏感字段及凭据文件独立通道、确定性副本迁移、message role/tool_call_id/messageId 与激活身份往返、模型结束信号/length/工具分片/缺用量、未知展示事件、终态及未完成评测成绩拒绝、注册完整性与客户端执行配置注入拒绝。

自验曾发现 `z.url().superRefine` 在无效 URL 上仍会调用精炼逻辑，`new URL` 导致异常而非字段诊断；已增加可解析检查，相关两个失败用例复验通过。未隐瞒为首次全过。

本节点只证明契约和工程启动；没有真实模型 key/额度，不读取环境或个人密钥，不发生模型请求。所有测试能力位于 `packages/contracts/fixtures`，未进共享公开源码。网络政策、真实适配、内核、编译、评分、存储及完整浏览器流程均由下游负责，未在本节点宣称完成。

Computer Use 使用后台命令和 loopback HTTP；未激活前台、未发键鼠、未修改显示/输入/辅助设置。N01 不要求原生文件授权验证；Playwright 仅配置隔离 headless 默认，浏览器二进制安装和 UI 验收留给 N06/G01/R01。
