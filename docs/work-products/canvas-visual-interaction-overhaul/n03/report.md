# n03 验证报告

实现提交：`fa6ba2bc65feaaca2e70bf3cf99ea7152bf806bb`。代码来自 n01 已核验基线 `6cf0c0c5a4ccc697b028e705e423342663d22cf9`，在独立 n03 树完成。详细接口和 n04 边界见 `docs/handoffs/canvas-visual-interaction-overhaul/n03/handoff.md`。

## 本节点验收

| 证据 | 结果 | 实际验证 |
| --- | --- | --- |
| V06 配置、原子提交、锁、焦点 | PASS（节点范围） | 11 类实际 React dialog；当前实例/共享来源；非法值保留草稿；取消零写；一次提交同时保存名称和 token 并进入真实 compile；displayName-only semantic=false；lock/base/scope CAS 拒绝；画布双击/Enter；HTML dialog Tab/Shift+Tab/Esc；多次轮询保持输入 DOM/焦点 |
| V07 不可变配置、真实 I/O、多次执行、状态 | PASS（节点范围） | 实际服务三次循环、历史初始化/当前/更新投影、2+1 工具请求与结果 ID；failed 输入存在输出 null；cancelled 部分已完成+未完成；完整证据确认未执行；真实进程中断退出 77 后证据缺失；跨 Run 拒绝；同类新 nodeId 无旧输出 |
| V08 只读 scope 与异步隔离 | PASS（节点范围） | 不需要 graph 的 latest-attempt；当前无效图仍读旧快照；当前编辑后配置不变；等 createdAt 用 rowid 稳定排序；未启动 reserve 不冒充 attempt；最新失败/停止不回退成功；损坏最新记录不回退；session/workspace/origin/课程范围拒绝；重启读取；数据库行摘要/成绩无变；迟到 latest/evidence/content 不覆盖新选择 |

预检未启动的正式 UI、可评测 Run 的工作台选择策略、正式 store 原子事务、第五关公共 UI 和 Windows WebView2 属于 n04/g01，未用 harness 结果替代这些整合门禁。

## 命令结果

[verification-results.json](verification-results.json) 记录准确命令与最终真实退出码。全部最终检查退出 0。7 文件初轮 59 测试；只读 latest-attempt 补充 3 测试；最终详情复验 20 测试（初轮 19 + 名称非语义用例）。按当前测试文件去重是 8 文件 63 测试；没有把重复运行累加成断言数量。

- [vitest-results.json](vitest-results.json)：canvas-http/runs/durability、canvas-execution、三个详情测试文件。
- [attempt-order-results.json](attempt-order-results.json)：相同时间稳定顺序、读取零表写、停止不回退、损坏最新记录拒绝。
- [detail-final-results.json](detail-final-results.json)：最终 UI / Reader / Model 验证。
- [browser-verification.json](browser-verification.json)：13 截图、两个 CSS 视口的几何、各类入口/焦点/配置/activation/内容读取和 API 账本。
- [artifact-hashes.json](artifact-hashes.json)：PNG 按二进制 SHA256；文本按 UTF-8/LF 归一化后计算，避免 Windows checkout 换行转换产生假失配。

测试迭代曾发现并修复：TypeScript mock 的 boolean 字面量推断；把网络异常误选为 failed fixture（既有协议实际 interrupted，后改用工具额度失败）；activation I/O 与调用区 sibling key 重复造成旧 DOM 残留；独立 harness 被旧全局 nav 样式挤压。最终源码未改变 runtime/provider/evaluator。最终浏览器对唯一 I/O 区的真实 activation ID 和消息数断言，并收集 console errors，防止仅按钮选择态看似正确。没有隐藏最终非零退出。

## 图像核验

以下均为 headless Chromium 的真实 React/真实 fixture 服务读取，非 HTML 参考稿、非原生 WebView2。viewport 为 CSS px，DPR=1；不是 Windows 缩放比例。

| 截图 | 核验结果 |
| --- | --- |
| [配置 1440×900](configuration-1440x900.png)、[1366×768](configuration-1366x768.png) | 暖纸底、功能色芯片、两 tab；实例 token 与共享 binding 来源清楚，底部操作在视口内 |
| [第二次执行 1440×900](latest-loop-1440x900.png)、[1366×768](latest-loop-1366x768.png) | 3 次 selector、真实第二次 activation 的 5 条输入消息、对应输出、内部滚动；按钮/标签没有旧 DOM 残留 |
| [工具请求 ID](tool-request-identities.png) | 两个 read_webpage 请求各自有独立 request ID 与对应结果入口 |
| [历史投影](history-projections.png) | 同一用户组件保留初始化、当前历史与更新角色，不压成最后一条 |
| [当前修改后旧快照](frozen-after-edit.png) | 当前 token 已从 2048 改成 1024，旧 Run 仍 2048，明确差异 |
| [运行锁](configuration-locked.png) | 表单和应用按钮不可写，详情仍可读 |
| [同类新实例](new-instance-no-old-output.png) | 新 nodeId 不在旧图，明确无本轮执行，不借用原模型结果 |
| [真实失败](failed-tool.png) | TOOL_BATCH_LIMIT；已有 toolRequests 输入、无输出，不补其他结果 |
| [停止中的模型](cancelled-call.png)、[停止后未执行的输出](cancelled-output.png) | 已停止与确认未执行不同；保留部分输入 |
| [进程中断缺证据](interrupted-call.png) | “证据不可用，无法确认是否执行”，只保留可证明冻结配置 |

两尺寸对话框顶端 20px，底部分别 880/748px，footer 底部分别 879/747px；document 横向溢出为 false；paper 计算值 rgb(255,253,248)。HTML modal focus trap、关闭回原触发节点与轮询稳定性均有实际浏览器断言。原生字体、DPI 和 WinForms/WebView2 指针门禁留 g01。

## 数据来源和调用账本

- [browser-evidence/fixture-source.json](browser-evidence/fixture-source.json)：由本次独立 profile 的真实 CanvasService/runtime 生成、持久保存后由正式 HTTP API 读取。含正常/failed/cancelled/interrupted 对应 Run 与 sourceMap/evidence，未包含私有 key/tag。
- [service-evidence/real-service-fixture.json](service-evidence/real-service-fixture.json)：单元与服务联合验证所用的另一份本任务新 profile 证据。
- [service-evidence/interrupted-fixture.json](service-evidence/interrupted-fixture.json)：子进程真实退出 77、重开后 interrupted+evidence=null、重启后替身调用 0/0。

浏览器 fixture seed 22 次替身模型/9 次替身工具；其中前置课程与教学通过均走真实 compile/start/evaluate，没有写假 passed。中断子进程与 seed 分开计数。浏览器详情/配置/content/一次 compile 阶段，host 替身调用计数从 0/0 保持 0/0；API 记录没有 start 或 evaluate 请求。真实模型、真实网页请求均为 0；凭据和 private tag 字段扫描无命中。

新 latest-attempt 查询只读，读取前后 six tables 完整行摘要一致；新代码没有迁移 schema、改写旧 v2 证据、改 HMAC、改成绩或 runtime/provider 协议。已有 durability 回归另证明旧记录/通关和 >50 Run/5 MiB 保留策略继续成立。
