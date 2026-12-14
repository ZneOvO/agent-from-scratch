# N06 验证记录

原 node_base_commit：`66a263ed8e34b4003ff97d57f444d9921f145cfc`。为接统一大内容接口，工作树在保留产品修改下安全 fast-forward 到 Manager 接受候选 `2e42b4fd027460b7e6116ff72b9f78c426419f92`。本节点只修改 apps/web 与 N06 交接/证据，没有修改 contracts、server、根配置/锁或公开课程注册。

## 实际检查

- `pnpm install --frozen-lockfile` 成功，使用既定依赖，不改锁。
- `pnpm check` 全通过：lint、共享依赖边界、TypeScript、181/181测试与生产 Vite/esbuild 构建。N06新增26项，包含IndexedDB事务/冲突/通关/迁移/裁剪、消息generation/去重、500ms串行保存、SSE、回看零请求、实际模型配置、内容身份和凭据文件状态机。原始输出：[final-check.log](./final-check.log)。最后增加的公开导出barrel另做typecheck/lint确认。
- `pnpm exec playwright test --config apps/web/tests/e2e/playwright.config.ts`：8项核心浏览器场景通过，1项原生OPFS句柄探索明确跳过（先前失败已保留）。[browser-test.log](./browser-test.log)。Chromium headless-shell 153.0.8010.12 / Playwright 1.63.0，全程headless、独立context、独立loopback端口5174，不访问用户浏览器profile。
- 生产包扫描未发现N06测试课程/模型/fixture入口标记；浏览器src不导入服务端能力或编译实现。正式main仅HttpApiClient，测试入口位于 `apps/web/tests/browser/`，不在生产bundle。

## 浏览器证据

| 场景 | 实际观察 | 截图 |
| --- | --- | --- |
| 不完整草稿刷新 | endpoint=`https://`、空model、未完成JSON字段、独立currentInput经真实IndexedDB恢复 | [恢复](./browser-incomplete-restored.png) |
| 多标签冲突 | 同一隔离context两页共享IndexedDB；BroadcastChannel通知先到，CAS拒绝静默覆盖，并持久保留两份版本 | [冲突](./browser-multitab-conflict.png) |
| 保存失败 | 对真实IDBObjectStore.put做故障注入，abort真实事务并抛QuotaExceededError；UI不显示已保存、revision不增加，恢复后重试成功。这是事务故障注入，不声称真实耗尽磁盘。 | [失败](./browser-storage-failure.png) |
| 被测快照 | 评测等待时改模型名；完成记录仍是后端固定测试快照，重复报告不重复奖励，旧报告不覆盖已存下一关草稿 | [固定快照](./browser-evaluation-fixed-snapshot.png) |
| 流式/回看/隐私 | 乱序/重复事件去重、显式gap保留；run.completed不解锁。点击本地回看后全部API请求数、启动次数均不增。实际IDB全表、页面console/pageerror与编译代码扫描不含输入的伪key；刷新后key为空。 | 浏览器断言及日志 |
| 大内容 | 包装先显示summary，用户点击经统一API读取并检查runId/contentId和固定ref；原始HTML作为文本显示。内容过期不重跑任务。 | [内容](./browser-large-content.png) |
| 评测恢复 | 刷新查询已有evaluationId，继续观察并保存正式报告；start调用总数保持1 | 浏览器断言及日志 |
| 合成迁移 | UI识别合成0.0.0草稿，生成新ID副本，原稿和新稿同时保留；没有声称曾发布旧产品版本 | 浏览器断言及日志 |

浏览器运行由Playwright route提供显式API fixture。计数是fixture API启动计数，模型/工具真实外部调用均为0；测试通过报告不是产品真实服务通过证据。API fixture的code是明确测试投影，正式界面只展示API的code；同Program投影正确性沿用N02/G02验收。

## 凭据授权的证据边界

`tests/credentials.test.ts` 中有效/失效权限、允许/拒绝、文件缺失、取消和兼容导入导出使用模拟File System Access接口，句柄存储在该组测试中为spy。这证明状态机、主动触发与不写作品边界，**不证明原生选择器或持久权限**。

额外原生OPFS探索已真实尝试：headless-shell在File System Access操作中退出；[失败日志](./browser-opfs-shell-failure.log)保留8个核心通过及第9项失败。按Manager限定尝试一次完整Chromium headless替代，启动报`spawn UNKNOWN`，[替代日志](./browser-native-handle.log)。没有回退到前台窗口，没有用户桌面键鼠，没有显示/输入/辅助设置变更。该探索已明确skip，原生句柄序列化与原生权限仍未验。

R01按[人工凭据验收脚本](./manual-credentials-checklist.md)在隔离测试环境完成真实原生选择器、授权持久/撤销/恢复、文件移动、兼容浏览器及重启绑定。所有项目当前标未验。没有读取个人/环境密钥或发付费调用。

## 已修复问题与剩余接入

首轮浏览器测试暴露原生fetch被当作类成员调用产生Illegal invocation（Node mock不会暴露）。已固定Window/globalThis接收者，随后8项浏览器核心场景通过。另修复事务abort的done拒绝处理、写入期间编辑保留、迟到运行查询覆盖新回看、事件缺口及重复ID冲突处理。

G01需装配真实会话/归属/幂等/编译/执行/评测/SSE/内容库；N07/N08注册真实关卡和专属教学，通过renderLevel/prepareInput接入，第三关排除前关对话。N06只按真实报告通关，不生成假通过。模块扩展点和表结构见 [apps/web/README](../../../../apps/web/README.md)。本节点规定检查完成后交付，不继续扩大权限/浏览器矩阵。
