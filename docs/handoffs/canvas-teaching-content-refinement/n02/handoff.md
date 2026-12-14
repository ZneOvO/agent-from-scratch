# n02 handoff

n02 已实现并完成受影响自验，交给 Manager 集成后供 n03 接入。基线 `08bdff2274cce648fe8bd2c22aa06acbeead32e4`，分支 `codex/canvas-teaching-n02`。提交身份以包含本文件的 Git commit 为准；Owner 回报完整 SHA。

交付：`CanvasConnectionRegistry` 按 workspace/session/documentKey/bindingId 管理稳定 controller；server 显式 scope/target/selectionVersion，精确 metadata 与实际 generation；保存 id 和 binding id 分离；无 origin 借权；新保存身份避免覆盖；unbind/关闭自动恢复/forget 分离；宿主有界独立 pending/ref 池及生命周期。旧 controller 构造与方法保持编译兼容，当前任务未触碰共享画布、ComponentDetails、CanvasWorkbench、SessionWorkspace 或教程。

**n03 先读 [interface.md](interface.md)**：实际类型、接口表、调用例、运行锁、事务顺序和 token 不能换目标的导入约束均已固定。只持久化每 binding 非秘密 metadata 与 `{savedConnectionId,autoRestore}`；scopeId/selectionVersion/generation/token 不入草稿。UI checkbox 读取 autoRestore，不把 remembered 文件存在状态当成开关。旧面板“撤销并忘记”文字需由 n03 新入口替换。

图事务由 n03 负责：先验证 document/node/旧 config/旧 binding/锁，原子提交 config+binding+保存项映射，再 configure+bind/restore；确认导入在同一预分配独立候选 binding 进行，先提交图后 confirmImport，不 configure 掉 token。异步失败明确“配置已保存，连接未绑定”；只重试当前目标。详情关闭只清 key/cancelImport，不 dispose 共享 handle。删除最后引用用 registry.remove，undo 用同 id get/initialize；不要全局清理旧孤立 binding。

已验证结果：

- `pnpm typecheck`、受影响 ESLint、contracts boundary：退出 0。
- 7 个受影响测试文件 / **41 tests**：退出 0。含生产 HTTP 双 LLM 请求账户/参数、不同 generation、反序/迟到/跨 scope、解绑/忘记、失败与重试、当前 Run 不被取消。
- 当前全部 launcher C# 的专项 harness 编译与 **27 原生断言**：退出 0；旧 DPAPI/v1 导入兼容、CurrentUser/workspace 隔离、引用过期/容量/清理、文件写失败。
- 正常宿主编译与 **7 组 WebView2 原生桥验证**：退出 0；真实隔离 Open/Save 对话框、A/B 引用互不影响、严格目标与文件身份、导航清理和正常关闭。
- 两次独立 Windows desktop 执行，输入桌面 Default 未切换；3210 已释放。零真实模型/网页请求，未读取个人凭据。

证据：[verification.md](../../../work-products/canvas-teaching-content-refinement/n02/verification.md)、[evidence-index.json](../../../work-products/canvas-teaching-content-refinement/n02/evidence-index.json)。大日志/原生包/无效 fixtures 全在 `D:/CodexTaskData/canvas-teaching-content-refinement/n02/` 及明确新建的 isolated test profiles；完整路径和 SHA256 在索引中。临时旧运行数据和所有旧包均保留。

限制：未执行全量 pnpm check、未制作最终 ZIP、未做 n03 组件 UI/L5 接入。原生桥用私有 fixture callback；生产 HTTP/Run 另用本地 dispatcher 验证，不宣称二者是完整原生产品旅程。旧 n05 单连接 UI driver 不适配本轮语义，现行窄原生入口已更新为 scripts/launcher/verify-import.mjs；g01 使用新组件 UI 旅程和最终包统一门禁。
