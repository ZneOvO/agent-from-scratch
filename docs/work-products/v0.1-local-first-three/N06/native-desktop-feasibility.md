# N06 独立 desktop 原生验证可行性补查

2026-09-09，repair_base：`05eb5f83ee1879897739355de0b5bf12f0c07f72`。本次只核对 Manager 提出的“Win32 独立 desktop + 专用 profile + 定向原生控件”候选方法；不重跑已有 headless 探针，不改产品，不执行 R01 正式验收。

**结论：当前受支持 Computer Use 接口不能建立并证明所需隔离，因此本次停止于只读能力预检。**这不是 Windows 本身不支持独立 desktop 的结论，也不是“原生工具被禁用”或“自动审批拒绝”的结论。没有尝试其他输入机制、自制原生 helper 或改变工具配置。

## 实际调用与文档依据

1. 按 computer-use 技能在 `mcp__node_repl__js` 导入 `@oai/sky`，实际返回 `{ initialized: true }`。
2. 唯一原生能力调用为 `sky.list_windows()`：成功，返回 5 个窗口。仅输出数量与成功标志，不输出或保存窗口标题、应用标识、窗口句柄，不选择窗口、不截图、不发送输入。原始摘要见 [能力预检 JSON](./native-desktop-preflight.json)。JSON 中 `personalMetadataCaptured:false` 指没有把个人窗口元数据复制到输出或证据；不是声称底层枚举结果没有这些字段。
3. 已读 API 的 `Window` 只有 `app`、`id`、可选 `title`；`LaunchAppInput` 只有 `app`。文档没有创建/选择 desktop、指定浏览器 desktop/profile、查询窗口或瞬态对话框 desktop 归属的接口，也没有承诺跨 desktop 隔离。
4. `activate_window` 注释明确：**“input methods activate their target window automatically.”**因此指定目标窗口或使用 UI Automation 元素索引，并不证明不会激活用户前台。当前文档也未提供“仅非激活控件调用”的安全保证；不能据此继续输入试验。

依据为本次实际读取的固定版本文件：

- [computer-use SKILL.md](C:/Users/23985/.codex/plugins/cache/openai-bundled/computer-use/26.903.61454/skills/computer-use/SKILL.md)：**“Do not spawn `codex-computer-use.exe`, search for the helper executable, or build a custom helper protocol client.”**
- [computer-use API](C:/Users/23985/.codex/plugins/cache/openai-bundled/computer-use/26.903.61454/docs/api.md)：上述 `Window`、`LaunchAppInput` 与自动激活注释。
- [computer-use guidance](C:/Users/23985/.codex/plugins/cache/openai-bundled/computer-use/26.903.61454/docs/guidance.md)：**“Use only the Computer Use JS APIs for Windows app automation.”**
- [long-task-manager SKILL.md](C:/Users/23985/.codex/skills/long-task-manager/SKILL.md)：**“无法保证后台隔离时，Owner 应改用可行的后台验证方式并继续不受影响的工作；将无法验证的项目及机制限制写入 handoff，回报 Manager，不得自行回退前台或将未验证项标记为通过。”**
- [Manager 方法备忘](../../../execution/v0.1-local-first-three/r01-native-validation-options.md)：候选方法须先确认浏览器及原生对话框属于隔离 desktop，且不切换/激活用户当前 desktop。它是授权范围与方法前提，不是方法已成功的证据。

停止原因是当前受支持能力缺少隔离证明，适用上述 Manager 前提；没有把技能解释成额外的用户审批要求。原生库可枚举窗口只证明只读调用可用，不能推出原生输入可安全隔离。

## 可复用的最小只读预检

以下两段分别在 Computer Use 的 `node_repl` 执行。本次已按此流程执行一次，无需在同一环境重复；工具版本变化时可重用。它只报告原生接口可读性，**不创建 desktop，不验证隔离，不授权后续输入**。先重读当前受支持 API，只有出现可核验的隔离能力才重新评估方法。

```js
if (!globalThis.sky) {
  const { sky } = await import('@oai/sky');
  globalThis.sky = sky;
}
nodeRepl.write({ initialized: Boolean(globalThis.sky) });
```

```js
try {
  const windows = await sky.list_windows();
  nodeRepl.write({ operation: 'sky.list_windows', ok: true,
    count: windows.length, personalMetadataCaptured: false });
} catch (error) {
  nodeRepl.write({ operation: 'sky.list_windows', ok: false,
    errorName: error?.name, message: error?.message ?? String(error) });
}
```

## 范围、清理与 R01 影响

本次没有创建 Win32 desktop、浏览器进程、专用 profile、凭据文件或测试 HTTP/产品服务，因此这些资源无须清理；没有遗留本次启动的测试资源。只初始化受支持工具库并执行一次只读枚举；工具自有运行时由宿主管理，没有尝试终止共享 helper。没有窗口激活、桌面切换、全局/定向键鼠输入、系统或应用设置修改、权限允许/拒绝动作、真实凭据或模型调用。

未开展产品原生路径，所以没有由本次验证发现的产品缺陷，也不能据此证明没有缺陷。此前 Chrome 原生句柄/IDB/headless 权限证据保持原有边界，见 [native-followup.md](./native-followup.md)。实际 picker 选择与写入/取消、授权持久与撤销/允许/拒绝、文件移动/删除与重选、产品重新绑定及兼容/隐私流程仍全部未验。

R01 应在其最终候选 SHA 对照 [精简人工清单](./manual-credentials-checklist.md)执行并保存实际结果。本次方法调查完成不等于 R01 通过，也不替代最终候选的复核。仅做文档相对链接、JSON 解析与 `git diff --check` 检查，不运行产品或全量测试。
