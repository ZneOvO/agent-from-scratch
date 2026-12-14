# n01 交接：8192 默认与可信历史兼容

交付节点：n01；分支 `codex/workshop-polish-n01`；集成单元为本 handoff 所在提交。施工起点 `250d4c78f6213d31ce9934597df49589806a22c2`，产品基线 `ca08e4b6017cd3824275450e5da7f89a3124dff2`。计划目录未产生 staged diff。只在 n01 树施工，基线树只装依赖并生成独立 fixture。没有 merge、push、发布或个人 profile 访问。

## 接口与兼容边界

`packages/contracts/src/output-budget.ts` 是默认值与受限 ID 的单一来源：`NEW_MODEL_OUTPUT_TOKENS = 8192`。Canvas 接受 `canvas-legacy-v1 | canvas-output-8192-v1`；Session 接受 `session-legacy-v1 | session-output-8192-v1`。公开 compile/start DTO 的 `budgetPolicy` 可缺省，缺省按对应 legacy。unknown、跨 scope、任意 limits、额外 duration/context 字段均被 strict schema 拒绝。

Canvas 文档字段在 graph 外；旧缺字段不重写节点。新空文档/跨关新文档 current；复制保留原节点值和策略；旧文档新增 LLM 时仅新实例 8192，并在同一文档事务切 current。L5 使用 `editorState.fieldValues.budgetPolicy`，已存在草稿不被导入覆盖。首次旧 L4→新 L5 current，但所有导入实例值原样保留，已去掉强写 4096。范围 1–8192，其他预算、调用数、评分及版本保持。

`canvasBudgetLimits(levelId, maxModelCalls, policy?)` 选择完整服务器规则；`canvasPolicyForLimits` 全字段精确匹配。历史读取先由 CanvasStore 验证签名/workspace/origin，再检查 method/prepared limits 相等，复编译精确比较 method（含 hash/limits）、program、sourceMap、inputIdentity、input、prepared.input/bindings。通过版验证所有 accepted Run；恢复同时恢复原 maxModelCalls（fixture L4 为 5），不重签、不改 hash 算法。

L5 `createSessionControlPackage(policy)` 保留原 profile/resource dependency bundle。`packages/levels/server/session-legacy-v1.json` 与原基线输出逐字节相同，SHA256 `06f12c4d7aadc2d147a4509c482161ae00b910c6a70d343a425faafb77710e59`。CourseRegistration 的 `resolveSessionLevel`、`resolveProfile`、`resolveAuthoring` 选用相同 policy；manifest 与 profile/authoring 一致性校验未放松。WorkspaceApp preflight → StartConfiguration → controller spread → application prepare 的重建请求已贯通，不需要下节点补字段。

## n03 / n04 接缝

- Canvas 组件配置内“采用新默认值（8192）”暂存，点击“应用配置”才提交当前实例值及策略。`ConfigurationCommitRequest.budgetPolicy = { expected, next }` 参与并发守卫和 semantic 判断。TeachingCanvas 保留 policy，并将 graph+policy 作为一笔历史；应用失败不提交；新增自动保存失败则恢复整个原文档及原策略。
- 独立连接、保存项及 generation 逻辑沿用现有入口。新增、复制均调用 `addIndependentNode(..., 'new' | 'copy')`，不共享 bindingId。Manager 批准将**已有复制事务**接到可见工具栏“复制所选组件”，只允许单选、未锁定、节点数小于128；原 inspector 的“复制此组件”复用同一 helper。n03 保留此真实入口，n04 移布局时沿用该动作与守卫。
- L5 组件内采用后点击“应用实例参数”，经既有 `persistConnection` 一次保存；“返回内核”取消暂存。内核“撤销上次组件配置”恢复完整旧 draft 的值与策略，已保存 A/B 历史不动；历史运行内核的“恢复此配置与预算”恢复 solution、已知策略及原调用预算。没有重做内核编辑器。
- 未修改 tutorials Gate/Player/Media/progress/CSS/catalog generator，无 n02 文件冲突。

## V10–V12 证据

小证据与命令日志位于 `docs/work-products/workshop-runtime-guidance-polish/n01/`。`verification.md` 给出命令、真实退出码及失败尝试；`large-artifact-index.json` 索引 D 盘67个原件（路径/大小/SHA256）。大数据根 `D:/CodexTaskData/workshop-runtime-guidance-polish/n01`。

V10：`browser-v6/evidence/browser-evidence.json` 是 headless 实际 WorkspaceApp 22 动作与15编译请求；仓内 `browser-summary.json` 为摘要。四关旧草稿值、复制、旧稿新增、取消、采用、撤销、保存失败、重开、旧通过版恢复均有动作后 graph/policy/值。L4 3次调用改回原5；首次 L4→L5 current 且2048；旧 L5 双模型4096/4096仅当前实例变8192/4096，保存失败/取消/撤销均恢复，重开仍8192/4096。DOM/IndexedDB 用例另覆多实例、独立授权、失败保存与旧 A/B 历史保持。

`wire-summary.json` 汇总五关实际捕获的 `body.max_tokens`，原始请求分别在 `canvas-and-legacy-evidence.json`、`session-current-evidence.json`：L1旧cap512、L2旧cap1024、L3旧cap512、L4旧cap2048、L5旧cap4096；五关 current 均实际8192，逐关8193编译失败。L4 两次实际模型 wire 均8192。L5 preflight配置与 prepared/start 实际配置一致。

V11：`baseline-v2` 全部由 ca08e4b 原代码生成，原7文件共92,180,977字节，Manager 独立验过；收尾再次逐项重算SHA/长度，全部未变。测试只 cp 到临时目录，保留原签名及身份，不在新代码生成旧证据。四关包括原教学、九题通过版、每关一个已完成未评测Run；当前代码复编译全对象深等，旧Run零调用评测，完整通过版/导出深等，签名数据库行前后摘要相等。L5 没有 Run 依赖的原草稿重编译 fingerprint 相同；原 A/B 各练习+自测四份材料在原签名下 restore+deliver passed，零新增请求；混新fingerprint拒绝。

原身份：

| 关卡 | 原 methodHash / fingerprint |
|---|---|
| L1 | sha256:c759da952b00a97c18563daba76bb96932e25a3b082e45b84fadfe2b4e1f5b65 |
| L2 | sha256:6a53fc555c9588ed1731841f32c482e0de66fa068744f0cdcb02e11aca54e782 |
| L3 | sha256:66fa472e002c392f324219473b8458d8c05c7d987105c5e47974b8bf5f13d636 |
| L4 | sha256:b3654d96f00f31a3a730b2cd8829406713bc89f05803fb516d10616df2915d71 |
| L5 | b903b05598a6aabd56e7d0990a8349b9b7cb5f82142c4e12b5beec01559ede6b |

V12：unknown/cross-scope/额外limits/非原 duration/context/call count、篡改签名 snapshot、跨 workspace/origin、8193与混指纹拒绝。受影响 context sizing、超时/中止、2MiB正文、Unicode边界与length原判分测试通过。L1原规则允许非空length；L3及L5原完整性规则继续拒绝length，未统一修改评分。

## 限制、失败尝试与下游

浏览器初次复制入口被隐藏，按 Manager 批准接出既有动作；browser-v3/v4 高频全页重开触发原有240 reads/min限制，未扩大。v4 的429为 `/api/v1/canvas/workspace`，在L5旧稿重开时发生；截图时间窗口 UTC 08:20:13–08:20:59（最后30秒为断言等待）。这是脚本短时间重开多关及连接初始化的累加，不是新产品轮询：n01没有增加定时轮询/读取effect。v6重开间隔8秒、UTC08:24:27.368–08:26:10.577，264次总GET、任意60秒最多156，零429；每次GET都有时间和path可复核。只有新隔离浏览器首次 `/session` 的预期401随后自动建会话。v5另外修正fixture实际有两个旧LLM的断言，未删第二模型。

最终受影响 eslint、typecheck、build均exit0，构建保留既有>500k chunk警告。没有运行最终全量 `pnpm check`（归g01），没有真实模型/网页调用，也没有正式宿主/新打包验收。浏览器v6使用build-02功能版本；build-03补齐call-tools现行限制文案；Manager抽图要求将采用动作与请求能力分行，build-04包含这一局部span→p修正，真实补图 `browser-visual-final/adopted-8192-separated.png` 已通过，局部eslint exit0。g01应使用其合入后的产物重新核完整链路及正式宿主。

n05 需更新新组件输出字段/说明为8192，旧草稿截图必须保留真实旧值；采用按钮、L5应用/撤销、复制工具栏入口可见。原始历史截图/档案不能批量改写为8192。5291 headless fixture服务已按拥有PID核验后关闭并释放；5292未触碰。交付后本树冻结，等待Manager核验。

## Manager 最终核验返修：撤销不得覆盖后续草稿编辑

在首交付 `3cc0af1159a59192e9e2d1a6f483f06c8893a8a1` 后发现：整份 Draft 的组件撤销快照在后续普通 save 后仍存留，会覆盖后来保存的调用预算/接线/轮次。已最小修正 `SessionWorkspace.save`：完成输入校验后、发布新的草稿状态及入队保存前，立即清除 `configurationUndo`。因此后续普通编辑一开始旧组件撤销便失效，按钮禁用；没有扩展编辑器或新增历史系统。新的成功组件事务仍建立自身快照，未发生后续编辑时仍可立即撤销；失败组件保存不提交新值或策略。

新增实际 React+IndexedDB 反例“采用8192→把调用次数改为3并保存→尝试旧组件撤销”。修复前测试exit1，捕获预算3→6、8192→4096及revision变化；修复后完整4测试exit0，后续整个已存 Draft（含revision）保持原样，预算仍3、选中实例仍8192、无模型调用。原立即撤销/取消/保存失败/重开测试一并通过。局部eslint与typecheck exit0；日志 `undo-guard-before/after/lint/typecheck.log`。旧22动作浏览器矩阵和大产物原件保持不变；此次只跑受影响验证，未重跑全量check或浏览器矩阵。
