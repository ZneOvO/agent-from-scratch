# n03 · 可视接线编辑器交接

基于 n01 合入后的 `50b4fa797ff5e90cca3a45f2854d8ba957935635`；仅新增 editor/loop、此交接和本节点产物。未修改正式入口、课程、store、全局 CSS 或 n02 包。没有模型请求、凭据读取或真实工具调用。

## 交付 API

从 `apps/web/src/editor/loop/index.ts` 导入 `LoopEditor`、`LoopScope`、`Port`、`LoopEditorStateSchema`、`createLoopEditorState`；CSS 随组件局部导入，所有选择器在 `.loop-*` 下。

```tsx
const restored = LoopEditorStateSchema.safeParse(draft.editorState.fieldValues.loopWiring);
const wiringState = restored.success ? restored.data : createLoopEditorState();
<LoopEditor
  solution={activeRun ? activeRun.solution : draft.solution}
  scope={currentRoundScope}
  diagnostics={compileResult.diagnostics}
  readOnly={false}
  running={Boolean(activeRun)}
  editorState={wiringState}
  onChange={solution => updateDraft(current => ({ ...current, solution }))}
  onEditorStateChange={loopWiring => updateDraft(current => ({
    ...current,
    editorState: {
      ...current.editorState,
      fieldValues: { ...current.editorState.fieldValues, loopWiring },
    },
  }))}
/>
```

以上 `activeRun` / `updateDraft` 为接入示意，不是本节点提供的 store API。n04 应接自己已有的原子草稿保存和固定运行快照；保存完整原 draft 的其他字段。两个回调采用最新状态/函数式更新或等价原子 patch，避免连接后清除选中状态的呈现回调覆盖刚修改的 solution。运行期间传入固定图并设置 running，所有执行编辑锁定；呈现态也应按 n04 的运行快照/当前视图策略选择对应来源。无运行/编译/保存请求由组件自动发出；调用方必须对最新 solution 重新编译，真实执行走可信后端编译门禁。未完成 solution 可以保存，不要因编译拒绝丢弃草稿。

| 属性 | 契约 |
| --- | --- |
| solution | 受控 `DraftSolution`，组件无内部执行图副本；每次编辑都读取最新 prop |
| scope.definitions | n01 `createCapabilityRegistry().listDefinitions()` 的已注册元数据；按 kind+version 匹配 |
| scope.visibleNodeIds | 本轮显示节点；隐藏不删除真实方案 |
| scope.visiblePorts | 可选端口显示子集；未提供则显示可见节点全部注册端口；隐藏端口禁止修改 |
| scope.editablePorts | 必须明确列出可编辑端口；连接时源与目标均需允许（reference 除外） |
| scope.pendingPorts | 当轮待学端口；已连输入/出口不再显示待连接标记 |
| scope.references | 可选允许的外部数据源，含 id/label/dataType/ref；ref 仅 input/state/constant |
| scope.predicates | 按 branch nodeId 提供有限 `{ id,label,config }[]`，config 是完整注册分支配置；无脚本输入 |
| scope.labels | 按节点 ID 覆盖标题，用于教学中文描述 |
| diagnostics | 真实编译诊断；保留 code/path/message，nodeId 对应模块提示及定位链接 |
| projection | 可选 `{code, sourceMap}`；折叠只读代码及 nodeId→代码行定位。仅传当前 solution 编译投影，编译拒绝时省略，不沿用旧图代码 |
| readOnly/running | 任一 true 锁定执行编辑；布局移动仍只改变呈现 |
| onChange | 输出新 DraftSolution，调用方接保存，不包含位置或选择状态 |
| editorState | 可选受控 `LoopEditorState`：`{order:string[], selected:输出或出口端点或{referenceId}或null, replace:boolean, showData:boolean}`，JSON 可序列化 |
| onEditorStateChange | 独立呈现回调，只给新 LoopEditorState；布局移动/端口选择/Escape/显示数据线/更换模式不调用 solution onChange |

端点格式 `{nodeId, kind:'input'|'output'|'exit'|'entry', port}`。控制入口固定 `port:'enter'`，真实出口来自 definition.exits（next/true/false/done）；数据端口使用注册原名。`done` 是注册终端出口，无需强制补线；是否应连接由真实编译器判断。

当轮缩减示例（仅说明注入方式，不是第四关正式骨架）：

```ts
const currentRoundScope: LoopScope = {
  definitions,
  visibleNodeIds: ['execute', 'append'],
  visiblePorts: [
    { nodeId: 'execute', kind: 'output', port: 'results' },
    { nodeId: 'append', kind: 'input', port: 'results' },
  ],
  editablePorts: [
    { nodeId: 'execute', kind: 'output', port: 'results' },
    { nodeId: 'append', kind: 'input', port: 'results' },
  ],
  pendingPorts: [{ nodeId: 'append', kind: 'input', port: 'results' }],
};
```

完整历史/响应教学时应另外显示 `call.response`、`append.response`、`append.messages` 和允许的历史状态 source；新版 append 不使用旧 assistant 端口。历史引用精确显示为 `历史状态 · key`、`运行输入 · path`、固定数据或 `node.port`，不会伪造为模型输出。第一轮用 n02 当前轮可信骨架和对应编译诊断，不把本 harness 的完整第三轮缺回边诊断搬到正式第一轮。

适配器 `connect(solution,scope,source,target,replace=false)`、`disconnect(solution,scope,endpoint)`、`setPredicate(solution,scope,nodeId,optionId)` 都是纯函数并克隆输入。数据连接仅写目标 inputs，控制连接仅写 edges；默认重复出口/输入报错，显式更换才替换单个来源。断线不补线。registered dataType 与 json 兼容规则跟当前编译器一致；可用性/循环结构/schema/可信范围仍由真实编译器判定。UI allowlist 是编辑体验边界，不能替代后端信任边界。

## 呈现接入要求

推荐放详细功能页或全宽区域，最小可用容器约 320px；**不要放入原 172px 缩略图列**。原图列可保留模块入口，打开后在功能页承载此编辑器。桌面宽于 760px 的容器使用图 + 250px 连线诊断栏；容器不超过 760px 自动纵排，亦有窄 viewport fallback。n04 需在正式 workspace 布局中核验并排/全屏、现有日志和标题；本节点未声称正式 workspace 已通过。

正式接入把 `LoopEditorState` 放在 `Draft.editorState.fieldValues.loopWiring`（或 n04 约定的同等 editorState 字段）中，随 LoopAttempt 快照/原子恢复一起保存并传回。order 是卡片的呈现顺序，没有复制执行图；selected 为准备连接的源端口或允许的外部来源。JSON 读取先用导出 schema 验证，不通过则使用 createLoopEditorState。传入 editorState 时组件完全受控，最新 prop 立即恢复布局/选择/显示模式，重挂载不丢失；不传时保留非受控缺省供简单使用。

新 scope 中隐藏、禁止编辑、移除或注册不存在的保存源端口会在渲染/连接时视为未选择，同时禁用其遗留更换模式；不会悄悄改 solution，也不在 render 中反向写入调用方。下一次呈现操作发出的完整状态会清理失效选择。无效 order ID 对排序无效；未排序的新节点按原节点顺序排在后面。默认隐藏数据曲线以降低交叉，控制曲线+右侧出口列表常显；打开数据线时虚线与实线区分。每个输入的准确来源在可键盘展开的“数据来源”中。长回边可通过出口列表定位源/目标，移动布局不改变真实执行顺序。

## 验证与产物

环境：Windows / Node 24.19.0 / pnpm 11.19.0 / headless Edge。每个 shell 先设置：

```powershell
$env:PATH='C:/Users/23985/Documents/ChatGPT/.agent-learning-worktrees/.level04-manager;' + $env:PATH
pnpm install --frozen-lockfile --offline
pnpm exec vitest run apps/web/src/editor/loop/adapter.test.ts
pnpm exec vitest run apps/web/src/editor/loop/editor-state.test.tsx
pnpm exec playwright test --config apps/web/src/editor/loop/e2e/playwright.config.ts
pnpm exec eslint apps/web/src/editor/loop
pnpm typecheck
git diff --check
```

最终结果：adapter 5/5、浏览器 6/6、局部 ESLint、全 repo typecheck、diff check 全通过。浏览器唯一独立服务是 localhost:5183；首次 config 缺 cwd 导致等待超时，修正后运行；首次错误提示选择器命中 output 和 status 两项，收紧到组件状态后通过。无产品错误被跳过。

Manager 定向返修另增 editor-state DOM 测试 2 项：JSON 保存后卸载/重挂载恢复布局、输出端口选择、更换/数据线模式；仅呈现操作 solution onChange 为0且原 solution不变；新传入恢复 prop立即应用；scope隐藏源后目标点击不能连接，下一次有效选择清理旧更换模式。返修仅重跑这2项、改动文件ESLint、全仓typecheck及diff check；此前adapter5+浏览器6证据复用，不声称返修后重跑全部浏览器。

覆盖实际 solution diff、缺输入/缺回边真实编译拒绝、合法新版循环编译和 loopRegions、保存重载、鼠标+键盘接断线、错误类型/方向/重复出口、显式替换、Escape、最新受控 props、当前可见集合、布局不改 solution、1440/420/390 无页面横向溢出、长标签、历史来源、焦点、只读/活动运行锁定、reduced-motion，以及1440 viewport 内480容器重排。

独立 harness URL：运行 `pnpm exec vite --host 127.0.0.1 --port 5183` 后 `/src/editor/loop/harness/`。它使用 authoring 测试 fixture 并显式升级到 n01 新能力；**仅测试编辑与真实编译，没有发送真实模型，不是生产第四关、课程推进、正式运行或通关证据**。不得从正式页面导入 harness。n04 正式 import 只用 loop/index。

截图和视觉对照：[本节点产物](../../../work-products/level-04-build-loop/n03/verification.md)。无上游阻塞；尚待 n04 的正式轮次/持久化/运行集成和 g01 真实任务验收。
