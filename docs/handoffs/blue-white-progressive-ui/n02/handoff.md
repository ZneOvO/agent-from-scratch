# n02 · 真实组件图与渐进模块交接

批准入口：blue-white-progressive-ui v0.5.0。输入 `19a35e7c449a193e173de0a4f2e61b4b812d8a68`，分支 `codex/blue-white-progressive-ui-n02`。最终实现 `535658cc0e11fb79d060b284c2a0ccb31c472cee`，包含 `a99eafe72ccc34202556a36959b86492c9a5d6eb` 与 `06f991cea814537c75e7e9d329f2179ac4c97e94`，再含 `cfa05a9` 恢复配置与 `535658c` 已学功能回看；随后证据文档提交不改实现。

请求配置 gpt-6-astra / medium；effective 未由工具回显，记录未知。无自动升档、子代理、新工作树、计划修改、Manager状态写入、推送或付费供应商调用。

## 交付

真实三关直接复用 n01 WorkspaceHeader / WorkspaceLayout / ModuleNode / ModuleActions。白顶栏、小点阵图列、主导白功能页、SVG、细线Tab、最右320px日志与底部帮助已落到真实编辑器。首关初始只有一个 LLM 图块，点开唯一配置Tab；绑定零探测，连接门槛独立于消息校验。全屏/收起/切模块/切Tab均不卸载 RunObserver、评测/保存或 Compose/Tool 控制器。

| moduleId | tabId | 真实数据/节点映射 |
| --- | --- | --- |
| llm | config / input / reply | `call:llm.call`、model binding的endpoint/model-name slot；第一关聚合内部messages/finish。第二三关input只读预览 `prepareInput`，编辑入口回messages。 |
| messages | organize / history / format | `messages:messages.build`；唯一ConversationRevision编辑源，角色/历史/当前输入沿用compile和prepareInput。format学习后可回看。 |
| tools | declaration / requests / result | `call.config.tools`、`execute.config.bindings`、`webpage.schema`同步；requests对应同次完整ModelResponse，result对应同次ToolResult或终止诊断。 |

已知关卡通过 `authoring.view.kind` 选择图形路径；未知view保持通用SolutionEditor（含steps/不完整JSON与TypeScript）。图形compact不再露出旧稿steps列表。配置仅显示model binding字段，第三关声明唯一编辑源仍是ToolLevelEditor。

第二关前三轮“将回复加入历史”成功后，自动进入下一轮/选中组织消息，第四轮选输出格式；不保留额外下一轮按钮，也不自动调用。最终 `appendCompletedPair` 在浏览器内部接受受控role/next参数，将真实角色、问答、sourceRunIds和下一轮/currentInput放到同一笔既有saveConversation CAS，成功后才adopt与导航。默认参数保持其他调用者兼容；没有改store schema、协议、评分或模板。回退仍先等待stop及pending handle，以generation/CAS隔离迟到结果。

第三关声明确认保存当前指纹；三处配置或类型/必填确认改动即失效。保留已有输入/结果，禁运行并提供声明入口。完整结果按runId/callId/contentRef校验，后台完成只出现查看入口，不强制跳模块。已验证的历史事实保留工具Tab可见性；“查看工具尝试”按runId选择旧记录，当前尝试尚无结果时不冒用旧内容。后台完成不改变显式选择。结束页入口先打开日志/目录。

## UI与凭据状态

- 内存：moduleId、每模块activeTab、面板显隐/全屏、教学触发元素与module/tab返回位置。主动切换后聚焦新Tab；错误定位后聚焦字段，优先于Tab焦点。后台结果不抢焦点。
- Draft.editorState.fieldValues：`modules.v1.input/reply/format: true` 仅代表曾解锁可回看（format进入第四轮即记录，无需先运行）；`modules.v1.declaration: string` 为非敏感声明指纹。无key、无新存档表，旧稿缺字段安全初始化。
- CredentialSession.subscribe 只发送无参数失效通知，覆盖set/bind/loadAndBind/revoke/forgetBindings。客户端revision隔离在途bind，避免key变更、forget或撤销后旧响应重新解锁；门槛检查合法endpoint/model、bound、origin与expiresAt。不发供应商探测。
- 当前已在配置页编辑key时，不把焦点抢到配置Tab；其他模块失效会打开配置。刷新恢复已解锁草稿且当前凭据不可用时，`cfa05a9` 首次挂载主动打开LLM/config；新草稿仍是纯图。N07恢复/重绑定向在该提交上通过。
- 声明与连接失效不清空输入；可回看并不等于可运行或评分通过。

教学/提示、第二关示例/JSON指导、第三关教学外链位于当前操作底部。教学DOM关闭时保留，返回原模块/Tab/触发焦点，阅读位置仍独立保存。同步三个packages/levels正文及当前工作区说明；历史发布材料没改。

## n03 接入点

WorkspaceApp仍持有view、launching/evaluation、固定发送快照与applyCompletion成功回调；ModuleNode的status和.module-head状态槽、ModuleActions停止入口可接真实运行投影。图与日志组件均常驻。n02未实现旋转/奖励动画，保留现有静态通关反馈及其保存语义，不据delta或Tab解锁判通关。n03可基于view.trace/report与现有评测/保存成功事实接入，不应以当前编辑草稿替代固定运行身份。

## 验证、证据与限制

详见 [验证记录与逐状态视觉差异](../../../work-products/blue-white-progressive-ui/n02/verification.md)。01/02/03/04/07/08实际图已目视核验；原型副本后台headless运行8状态全通过，无外部请求。

- 最终lint/typecheck/build通过。
- 相关Vitest：credentials+levels 75 passed；apps/web既有29 passed；原子helper改后store14 passed。计数重叠，不当作总数相加。
- N07既有3条通过，新增渐进路径通过；焦点/恢复最后定向在cfa05a9为1 passed。
- N08最终3 passed：完整四轮、pending stop/generation回退、隐藏控制器与含下一轮写入失败反例。最终源码内容对应06f991c，之后恢复配置effect不改变历史处理。
- 最后已学回看定向：N08四轮1 passed，N09保留Tab/旧runId选择1 passed，内容对应535658c。
- N09三条3 passed：保留三关调用、历史、回退、网页/代码来源断言，增加三处同步/声明指纹与后台不抢导航。其后共享第二关原子helper由N08全路径核验，旧工具记录选择由最后定向核验。
- generic恢复/secret回放2 passed，升级副本1 passed。

JSON的testedCommit是当时HEAD，不包含当时未提交修改；verification.md逐项说明源码/提交关系，不声称全部套件均在最终HEAD重跑。最终无未解决验证失败。未跑真实供应商、全部发布脚本或n03动画/奖励检查；这些不属于n02通过声明。后台测试服务已由Playwright关闭。

## 2026-09-24 定向返修交接

在已含 n03 候选的基线 `ab3211b4efa03418efa56a46b88011aaae007aa6` 上，将课程目录的完成判断恢复为 `progress.includes(level.id)`；未知 view 走 generic 时也正确显示通关标记。源码/用例提交为 `ffc46510e83ac0361ca2fa3e3c5f7b4b8849860b`。

指定 generic 快照保护用例在该已提交源码上 **1 passed / 0 failed**，增加目录已通关断言并保留原快照、重复报告、下一关草稿及调用数保护。无需 n03 选择器适配。日志与截图独立放置于 `n02/repair`，准确命令/提交关系见 [验证记录返修节](../../../work-products/blue-white-progressive-ui/n02/verification.md)。本交接及证据提交不改变被测源码。

测试服务已停止，5174 无监听，未遗留本工作树 Node/Chrome 进程。未扩跑全矩阵或提前执行 g01；后续按 Manager 新工作树指令进行。