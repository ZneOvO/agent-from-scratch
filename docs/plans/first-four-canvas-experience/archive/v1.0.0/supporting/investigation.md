# 只读调查记录

调查日期：2026-11-01。未修改交付代码、未读取密钥、未运行真实模型/工具、未操作用户浏览器。未发现仓库或所检查上级目录的 AGENTS.md。行号为规划时工作区定位，执行时以相应符号为准。

| 事实 | 定位 |
| --- | --- |
| 前三关固定 ModuleNode/箭头；源码和日志占用页面 | apps/web/src/WorkspaceApp.tsx:447–462；components/WorkspaceLayout.tsx:44 |
| 第一关隐藏 finish 已接 call.text | packages/levels/src/connect-model.ts:21 |
| 第二关历史在图外预组装，只给 provided messages | packages/levels/src/compose-messages.ts:24、40 |
| 消息能力已有 system/history/currentInput，但 compose 固定角色 | packages/capabilities/src/registry.ts:36；primitives.ts:11–17 |
| LLM 仅接 messages，输出含 response/message/text；直接文本串联需明确扩展 | packages/capabilities/src/registry.ts:37 |
| Tool Use 输入是保留关联的请求集合，第四关还需 response | packages/capabilities/src/registry.ts:38–39、58–61 |
| LoopEditor 是 grid 和点击接线，SVG pointer-events:none | apps/web/src/editor/loop/LoopEditor.tsx:75、120；loop.css:21–22 |
| 已有 positions 字段但缺新画布状态；保存需兼容 | packages/contracts/src/workspace.ts:23；apps/web/src/editor/loop/editor-state.ts:7 |
| 编译器逐字段保护 trusted starter，不能仅前端开放图 | packages/authoring/src/compiler.ts:178–191；packages/levels/server/index.ts:77 |
| starterDraft 克隆模板及从通关快照填配置，openDraft 优先恢复旧稿 | apps/web/src/workspace/store.ts:41–77、123–129 |
| 第四关换轮重建 skeleton；第五关复用 LoopEditor | packages/levels/src/build-loop.ts:42–82；apps/web/src/editor/session/SessionKernelEditor.tsx |
| 第一/三关目的限制阻止一般独立运行；旧 UI 主按钮为运行并评测 | packages/levels/server/index.ts:51；call-tools.ts:44；apps/web/src/WorkspaceApp.tsx:448–459 |
| 可信已有运行评测可复用，但目前不是公开 UI 通用入口 | apps/server/src/application.ts:468–477；packages/evaluation/src/service.ts:124–141；tests/integration/g01/application.test.ts:110 |
| 官方示例是 deepseek-flash，新草稿实际为空；旧别名被接受 | packages/integrations/src/model.ts:11–19；apps/web/src/levels/course.tsx:13–19 |
| 草稿、跨关继承和凭据导入都能保留旧模型值 | apps/web/src/workspace/store.ts:44–51、123–129；components/CredentialPanel.tsx:30–37；WorkspaceApp.tsx:450 |

## 官方来源

- [DeepSeek 模型说明](https://api-docs.deepseek.com/quick_start/pricing/)：推荐 `deepseek-flash`，对应 V4.1-Flash-1017；旧 `deepseek-v4-flash` 仍被接受。不能由此推断用户具体故障原因，也不把展示版本名直接作为 API ID。
- [DeepSeek 首次调用](https://api-docs.deepseek.com/quick_start/)：官方地址与调用形式。
- [CommandCode V4.1 Flash](https://commandcode.ai/models/deepseek-v4-1-flash) 和 [Provider API](https://commandcode.ai/docs/provider)：精确 ID `deepseek/deepseek-v4.1-flash`，供应商路由不同；保留既有定向支持即可。
- [React Flow 端点重接](https://reactflow.dev/examples/edges/reconnect-edge) 与 [自定义边](https://reactflow.dev/learn/customization/custom-edges)：公开基础 API 支持实现本次受控画布；曲线控制柄由本项目实现，不假设所有需求开箱即用。

## 可复用验证

图与存储：packages/authoring/tests、packages/contracts/tests、apps/web/src/editor/loop/adapter.test.ts、editor-state.test.tsx、e2e/editor.spec.ts。课程：tests/integration/n07/e2e/course.spec.ts、n08/e2e/compose.spec.ts、n09/e2e/tools.spec.ts、level04/e2e/course.spec.ts。第五关：editor/session 相关测试、tests/integration/level05 相关测试。模型：packages/integrations/tests/model.test.ts、commandcode-model.test.ts。评测：packages/evaluation 测试、tests/integration/g01/application.test.ts。

本轮没有运行产品测试，以上为检查过的覆盖入口，不是本计划变更已经通过的证据。
