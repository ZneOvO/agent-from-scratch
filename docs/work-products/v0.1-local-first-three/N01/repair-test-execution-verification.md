# N01 定向返修：Windows 测试执行等待与并发

原 node_base：`76b25f8e98656799969e0df7e8c50f28434fcf5d`。本次 repair_base：`276f01c13b8678b88c5587a88939c033ee20486b`，为 N01–N06 已接受产品候选。N01 工作树原 HEAD `f49f91e3431fd367dbdbc5474bbef416fb69ef0e` 干净，按指定 SHA fast-forward；没有同步 G01 未接受产品。环境为 Windows PowerShell、Node 24.19.0、pnpm 11.19.0。

## 失败事实与判定

只读核对 G01 工作树 `docs/work-products/v0.1-local-first-three/G01/` 的 `test.log`、`test-bounded.log`、`test-serial-repair.log`，未读取大型 observations。

| 原始反馈 | 事实 |
| --- | --- |
| G01 产品候选 cf6611c 的默认 `vitest run` | 227/228 通过；N02 生成 TypeScript 语义检查用时 5522ms，超过默认 5000ms，未出现行为断言失败。 |
| 并发浏览器负载下的后续全量 | 224/228 通过；编译 22920ms、投影执行 7263ms、环境网页提取 5796ms、适配网页提取 5324ms，均报测试执行等待超时。 |
| 三个失败文件 `--maxWorkers=1` 复验 | 18/19 通过；只有语义编译 8096ms 超默认 5000ms，其他行为检查通过。 |
| G01 交接验证窗口前的单文件 `--maxWorkers=1 --testTimeout=30000` | G01 Owner 回报 N02 projection 4/4 通过，总 13.38 秒；随后全部测试/浏览器/构建子进程退出。 |

证据支持的排序是：默认 5 秒无法容纳实际编译时间；并发资源争用进一步延长时间；产品行为断言缺陷证据较弱。复用这些已执行的失败与通过反馈，不刻意再制造一次负载超时或新增与配置镜像的测试。现有 N02 测试仍真正编译并检查投影语义，作为本次回归检查。

## 修改

仅在根 `vitest.config.ts` 设置 `testTimeout: 30_000` 与 `maxWorkers: 2`。30 秒覆盖已观察到的实际编译开销，两个同时活动的 worker 保留适度并发并减少 TypeScript/JSDOM 争用。保持默认测试文件隔离；输出中的“18 workers spawned”是全程按文件创建数量，不代表 18 个同时运行。

没有修改测试断言、产品实现、测试数据、依赖锁文件、运行预算或公开模型 60 秒限制。测试执行器等待与产品运行限制属于不同配置。

## 标准入口复验

通知 G01 暂停重任务并取得独占窗口后，在 repair_base 加上述配置修改上执行一次：

```powershell
pnpm check
```

退出码 0。lint/共享导入边界、全局 typecheck、18 文件 **218/218** 测试、前后端 build 全部通过；Vitest 测试段总计 41.37 秒。原始输出：[repair-test-execution-check.log](repair-test-execution-check.log)。提交前 `git diff --cached --check` 通过。

该候选尚不含 G01 的 10 项应用 HTTP 测试，因此本次 218 项与 G01 228 项总数相符。G01 需同步被接受的根配置后运行包含其产品/测试的标准入口；本记录不代替 G01 应用验收。检查进程退出后已通知 G01 与 Manager 释放验证窗口。

本次只有后台本地命令，没有启动浏览器、向用户桌面发送输入、修改系统设置、寻找密钥或发起付费/公网请求。检查已达标，不继续扩大或重复测试。
