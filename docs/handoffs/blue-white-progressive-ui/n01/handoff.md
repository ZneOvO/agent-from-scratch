# n01 · v0.5.0 蓝白外壳交接

批准版本：v0.5.0；摘要 `76d4ef609ac3137236be4add9d38d957412401a23213808d8d5882af349f6123`。接替输入 `7d382191a4c57ee189bb5ab52440b9e8502a35cf`；旧 `775d122`/`98477f6` 仅作为输入和历史保留。新版实现与测试代码：`5eb86e831358dd9bc1feaa726e5c1cdc0c5d249d`。本交接及 v05 证据随后续文档提交交付。

按要求请求 Astra medium；effective 配置未被工具回显，记录未知。没有推送、付费调用、计划修改或 Manager 状态写入。

## 本节点交付

从用户指定原型迁移紧凑白顶栏、小图形列、点阵、白功能页、SVG 图标、Tab 下划线和帮助样式，抽出可复用 React 呈现容器。生产 WorkspaceApp 已复用顶栏、三插槽布局、功能页操作条；保留 generic 编辑器与控制器。静态视觉夹具位于 `apps/web/tests/layout/`，不在生产入口导入或打包。

WorkspaceApp 仍持有 navigationOpen（false）、logOpen（true）、panelOpen（generic 兼容入口 true）及 panelFullscreen。CSS/inert 只改变可见性，不卸载 LevelWorkspace、RunObserver、RunPanel、草稿或会话。全屏隐藏应用顶栏/图/侧栏，退出恢复原状态。Escape 和关闭恢复焦点；从全屏收起功能页时在下一帧聚焦组件按钮。日志与功能页都收起时，活动运行的停止入口仍在主区。

## n02 直接接入

文件：`apps/web/src/components/WorkspaceLayout.tsx`。

- `WorkspaceHeader({title, subtitle, children})`：白顶栏与品牌，children 放目录/日志动作。
- `WorkspaceLayout({diagram, children, log, heading?, panelOpen, fullscreen, logOpen, compatibility?, collapsedStatus?})`：diagram 是常驻图、children 是常驻功能页、log 是常驻 RunPanel；heading 可把关卡标题放进画布列，使日志从顶栏下方开始。默认图列 172px，日志 320px；`compatibility` 仅给旧 generic 表单宽列。
- `ModuleActions({fullscreen,onClose,onFullscreen,fullscreenRef,children?})`：收起/全屏按钮和额外停止操作。
- `ModuleNode({title,caption,status,icon,selected,onClick,buttonRef?})`：模型/消息图形按钮。n02 按真实映射提供数据及选中状态，无需重建卡片外观。
- `WorkspaceIcon`：本地 SVG 词汇。模块内容沿用 `.module-head/.module-name/.module-icon/.module-state/.module-tabs/.module-fields/.module-help`。布局夹具展示完整 DOM 层次与语义；夹具的静态 URL state、日志、按钮行为不要复制为业务状态。

n02 为真实关卡选择模块时将 `panelOpen` 初始设为 false；generic 仍保留兼容能力。真实组件图接入后移除该路径的 `compatibility`，将关卡标题移入 `heading`，外部 `.workspace-content` 对图形路径取消旧 24px padding（容器画布自身已带 24px）。根 `.workspace-fullscreen` 控制顶栏隐藏，原侧栏值无需重置。`LevelEditorContext.openNavigation/openLog` 保持可用。

不要在切 Tab 或选组件时重建控制器；图、模块、日志的 mounted 生命周期不变。真实 Tab 解锁、键盘语义、错误定位、输入持久化、凭据和教学位置由 n02 继续接入；当前夹具仅验证外观/容器。n03 使用现有事件和保存成功事实驱动图标/奖励。

## 验证与要求映射

| 要求 | 证据 |
| --- | --- |
| R1 | [计算色与对比度](../../../work-products/blue-white-progressive-ui/n01/v05/layout-verification.json)：正常5.17、hover/focus6.70、active8.72，均≥4.5 |
| R2 | [最终 N06 外壳用例](../../../work-products/blue-white-progressive-ui/n01/v05/playwright-final-focused.txt)：初始目录隐藏/日志可见、锁定、开关、Escape、刷新默认值 |
| R3 外壳 | 同上：隐藏日志 DOM 保留、结果持续到达、调用数不增加、双面板收起仍可停止 |
| R8 容器 | [配置并排](../../../work-products/blue-white-progressive-ui/n01/v05/02-config-docked.png)、[全屏](../../../work-products/blue-white-progressive-ui/n01/v05/04-input-fullscreen.png)、[恢复](../../../work-products/blue-white-progressive-ui/n01/v05/04-return-docked.png)、[窄屏](../../../work-products/blue-white-progressive-ui/n01/v05/08-messages-narrow.png)及焦点/输入保持断言 |
| R13 外观 | [逐状态参考链接与差异](../../../work-products/blue-white-progressive-ui/n01/v05/verification.md)，01/02/03/04/08 同视口实际 React 夹具截图 |

lint/typecheck 通过；完整 N06+布局为 10 passed、1 既有 native OPFS skip，最后三项小改动后仅重跑受影响两例，2 passed。最终测试代码等于 `5eb86e8`；其后仅文档/证据。详情、命令、限制及原型实际运行见 [v05 verification](../../../work-products/blue-white-progressive-ui/n01/v05/verification.md)。旧证据保留，不将兼容表单截图充当目标视觉。

已知限制：真实前三关图形与渐进 Tab 尚待 n02；静态夹具已完成日志不证明真实通关；native OPFS 原有 skip 未扩验。本节点无未解决验证失败。只读参考截图脚本造成全仓 lint 扫描错误，按 Manager 同意增加精确 ignore，计划字节保持不变。后台自建 Vite 已停止，无本工作树残余 Node 进程。
