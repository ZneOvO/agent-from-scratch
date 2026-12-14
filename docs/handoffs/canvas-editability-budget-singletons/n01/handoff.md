# n01 — 一次性工作草稿预算迁移交接

节点分支 `codex/canvas-editability-n01`，唯一施工树 `D:/CodexWorktrees/canvas-editability-budget-singletons/n01`。产品基线 e954c4619aa45dbc580c82001ff7eb8236e9b0c0；批准计划基线 c2cf8dd21ae383e4e15b781b9fa10dda071799cd；节点起点 b2e44faf14f2538fdc80849a99641545203b3a50。交付源码、测试、小证据与本handoff属于同一提交；精确提交SHA由Owner完成提交后的交付消息给出。计划文件未修改，未merge/push/publish。

## 接口与行为

`output-budget-migration.ts` 提供 `planBudgetMigration`、`undoBudgetMigration`、`retainBudgetMigration`、`budgetChoice`。五关共用；仅合法低于8192的模型实例被改，原不一致/未知策略仍报错。新输出budget常量、其他预算、通用编译器、hash/fingerprint/签名算法和课程版本未变。

`outputBudgetMigration` 是纯工作草稿顶层元数据：CanvasLearningDraft 与 DraftSchema 的可选字段，绝不放入 graph、solution、editorState、编译请求或冻结执行快照。版本 `working-output-8192-v1`，记录 identity、checked/upgraded/undone/chosen/invalidated 状态、受影响nodeId/原token、原policy与补丁适用的规范语义。Canvas当前每workspace/level仅一份草稿，其稳定身份即IndexedDB键 `workspace/level`；Session使用 `workspace/level/draftId`。若以后引入一关多工作草稿，需扩展Canvas键，不可把此标记当全局布尔量。

Canvas先等最近运行reader的ready/当前scope、已持久结果、业务/教程/配置/保存锁以及连接注册ready。迁移以完整草稿CAS和实时ref/version/锁守卫保存，然后通过正常Canvas事务发布图与policy。CAS用stableJson内容比较，不能改回原始JSON.stringify（schema会重排键）。迁移瞬间暂停整个Canvas输入，写完解除；一般运行仍保留原布局权限。新空白第一笔保存就带checked；首次继承只复制parseCanvasDocument字段，来源processed元数据不复制，低值在新稿安全时迁移。

L5复用现有saveDraft revision CAS及workspace lease事务；启动未知、恢复、确认、保存失败与活动运行均通过controller.canEdit阻挡。保存失败不先发布新值。输出参数在实例配置默认展开。业务A/B会话、输入和旧报告不改。

持久撤销只补回token/policy，不保存整份旧稿。适用语义仅graph/solution、policy、调用上限及L5轮次；位置、视角、选择、输入/历史与连接UI元数据不影响补丁。后续语义变更持久标为invalidated并明确提示；旧history快照不能重新激活失效补丁。CanvasHistory仍作为图+policy原子事务；保留外层草稿标记，工具栏undo/reopen不会再强升。L5原configurationUndo仍沿用原失效规则，恢复时保留当前迁移元数据。

原Canvas缺policy的逆补丁统一保存/发布为等价 `canvas-legacy-v1`；这是工作草稿表示规范化，原预算/语义/hash保持，原历史字节不变。L5缺policy仍可恢复为缺字段。显式恢复通过版/历史内核调用 `budgetChoice`，保留其原值、原policy和原调用次数，不再自动覆盖。以后手动低值、低值复制也保留用户选择。

`beforeunload` 在迁移/组件保存/普通保存未完成或失败时请求浏览器阻止离开；它不是同步flush保证。原桌面关闭registerFlush继续await真实CanvasStore队列，L5继续await自身queue/controller/operations。浏览器可以由用户确认离开，未完成写入的内存不能据此宣称持久化成功。

## V01–V03 证据

详见 `docs/work-products/canvas-editability-budget-singletons/n01/verification.md`、`commands.json`、`browser-summary.json`、`wire-summary.json`、`baseline-reverification.json`、`large-artifact-index.json`。大根 `D:/CodexTaskData/canvas-editability-budget-singletons/n01`。

- V01：五关正式UI旧稿升8192、L5默认参数可见与首次L4继承。浏览器实际L1 wire8192/512、L4 wire8192；L5真实adapter8192/512通过真实preflight/start。冻结Run/limits证据保留。纯函数覆盖512/1024/2048/4096/8192、多实例；逐关新LLM默认8192及8193/unknown/其他预算拒绝由受影响检查覆盖。
- V02：四关及L5重开持久撤销，再开不升；手动低值/复制/显式恢复保留。真实输入和布局稍后编辑不被撤销覆盖；语义修改明确失效。真实IndexedDB保存失败/重试、晚到锁、不同writer、切关、启动reader未知、教程暂停、CanvasHistory普通undo覆盖；真实L5 controller运行→完成/持久停止后迁移，原runId/A输入不变且没有新调用。最后beforeunload/inert断言及新空白首存标记通过。
- V03：复用ca08e4b签名原件，原7文件长度/SHA256全部不变；四关全部原method与sourceMap/limits重编译一致，旧Run评测零新调用；L5原fingerprint、A/B材料与旧配对保持，混指纹拒绝。新迁移只产生新工作方法。旧结果正式历史评测UI入口由n03完成。

6文件52项主受影响检查全通过；收尾分别4/2/6项定向检查通过，不将跳过项计入通过数。最终typecheck、受影响eslint、依赖边界、build通过。原失败尝试与浏览器截图全部保留：连接注册竞态与CAS键顺序已修复并有反例。

## 下游与限制

n02/n03修改草稿时继续从当前草稿合并、走既有update/save/persist事务；不要把迁移字段放入CanvasDocument历史或运行请求，不要从通过版复制迁移标记，不要用旧整稿覆盖新metadata。布局/视角归一化不触发语义失效；新语义命令会由retainBudgetMigration自动失效旧补丁。显式恢复配置需保留用户选择标记。

browser-v3是headless真实built UI，17动作/21编译请求/11截图；浏览器本地adapter3次模型，真实外部模型/网页/DNS均0。成功旅程为build-03；最后初始化/关闭/保存期间输入保护在build-05，并已定向DOM重验。本节点没有正式原生窗口/DPI/最终ZIP或完整pnpm check；g01在最终集成源承担，不把DOM/headless证据冒充Windows宿主证明。n03负责新增单例后的可信历史UI评测隔离。

5291已核对本节点PID路径后释放。旧工作树、旧任务状态、旧交付包、原签名fixture与个人profile均未写入。提交后本Owner停止写入，交Manager核验集成。
