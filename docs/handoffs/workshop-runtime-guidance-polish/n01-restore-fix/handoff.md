# n01-restore-fix — 同语义重建连线后的通过版恢复

分支 `codex/workshop-polish-n01-restore-fix`，基线 `2173a7c3818fb8fbbcc3806d4309d5476d1af32d`。本交接所在提交是返修交付。仅修改 CanvasService.lastPassedExecution、定向测试及交接/证据；没有修改 n04 UI、教程、hash/fingerprint、预算、课程版本或评分规则。

## 根因与最小修复

既有 `createMethodRevision` 的 semanticGraph 明确排除 edge.id。用户通过第一题后探索第二模型、删除并恢复原端点，会得到同 methodHash、不同 edge.id 的合法图。CanvasStore 原有 acceptedCases 按语义 methodHash 累计，completion 保存最后通过时的完整图/布局。n01 恢复校验却要求每个接受 Run 的完整 method 与 completion.method 相等，因此把早期合法 edge ID 误判为缺证据。

修复分开了两种身份：

1. 每个 accepted Run 仍由原 CanvasStore 验签/验 workspace/origin，要求完整 completed payload 和对应 runId，调用**原封不动**的 compileAuthenticatedHistory，精确复算它自己的完整 method、program、sourceMap、inputIdentity、input、prepared.input/bindings 和合法完整 limits。
2. 跨 Run 关联使用既有 methodHash，同时核 workspace、level、origin 和 accepted case 身份。不删除依赖或 limits 的检查，不发新 Run。
3. 只从 `canonical(compiled.method) === canonical(completion.method)` 的可信 Run 取 solution/program/sourceMap；没有完全对应恢复图的来源仍 409。找到来源后继续检查全部接受 Run，不提前 return。

因此较早的合法 edge ID 不阻断恢复，返回 sourceMap 也不会引用较早图的已删除 edge。没有重签或重写历史，没有新增 endpoint/存储架构。

## 确定性 red/green 与严格反例

`apps/server/tests/canvas-last-passed.test.ts` 使用全新 fixture，真实执行“L1 教学 → 第一题通过 → 串联第二模型探索并由 SINGLE_MODEL_REQUIRED 正确判失败 → 删除探索模型、重建 answer edge → 第二题通过 → 恢复”。修复前原逻辑稳定抛 `EVIDENCE_MISSING` 409，`red.log` EXIT1。修复后 `green-v2.log` 为 **19 tests / 1 file、EXIT0**。

正例要求两接受 Run 的 methodHash 相同而完整图/sourceMap 不同；恢复 completion 原样，返回材料精确对应最后 Run 的 `answer-rebuilt`，不含旧 `answer`；只读恢复期间调用数和快照摘要不变。

反例包括：没有与 completion 完整图对应的 source、不同的合法方法/不同的合法 case、语义图、hash、依赖版本、完整 limits 非白名单、method/prepared limits 不同、program/sourceMap/inputIdentity/input/prepared.input/bindings 不同及 workspace/level/origin 归属。故障注入发生在读取后的测试边界，**不重签任何数据**。将匹配 source 放到遍历首位，再破坏另一个接受 Run，证明不能因已找到返回材料而略过后续严格检查。

存储层反例另用新 fixture 数据库直接改 snapshot、删除 payload：分别认证失败/缺证据拒绝，随后恢复同一原行字节，未改签名。不是把 mock 当作签名认证证明。

旧兼容检查用 `BUDGET_BASELINE_FIXTURE=D:/CodexTaskData/workshop-runtime-guidance-polish/n01/baseline-v2`，原测试只复制到独立临时目录。`output-budget-compatibility.test.ts` 和 `canvas-runs.test.ts` **13 tests / 2 files、EXIT0**，涵盖原四关精确身份、未评测 Run 零调用评测、通过版恢复、旧 L4→L5，以及旧 L5 原 fingerprint/A-B 材料和严格拒绝。原冻结文件 SHA256 再核一致，见 `baseline-integrity.json`。

## n04 实际阻断的同字节复核

Manager 确认 n04 原 fixture 服务已停止后，才复制整个 `D:/CodexTaskData/workshop-runtime-guidance-polish/n04/canvas-fixture-01`。源含 SQLite/WAL/SHM 三文件，先 hash、整目录复制、逐文件比对，再重算源 hash。`source-index.json` 记录源/副本大小和 SHA256，以及原 `last-passed-edge-id-repro.json` 摘要。

两个副本用途严格分开：

- `D:/CodexTaskData/workshop-runtime-guidance-polish/n01-restore-fix/n04-source`：原始三文件归档，保持逐字节不变，**没有用 SQLite 打开**。
- `.../n04-working-copy`：由归档再复制，用来打开 CanvasStore 和调用 lastPassedExecution。SQLite 可 checkpoint 此副本，因此不声称其物理 DB 文件仍与归档相同；六张表的完整逻辑 rows 摘要在验证前、验证后及 close 后相同。

`verify-source.ts` 在工作副本成功恢复，`n04-source.log` EXIT0：

- 原 methodHash：`sha256:f3e34271b9694ad9867625de41c1150608a7b2765d417e3ab552f9bbe67724fd`。
- 两个原接受 Run 保留：`run-309afcad-1438-44f7-a6f1-3a980c473c7e`、`run-3d8e2d6b-80bc-4b71-b012-2768d79de7bd`。
- 选择后者作为完整 completion 对应来源，solution/program/sourceMap 与恢复图的重新编译精确相等。
- 所有持久表 rows 摘要一致；fixture 调用 `{model:0,tool:0}`，真实模型/网页请求0。

没有打开或修改源 DB，未触碰 n04 后续 canvas-minimum-fixture。n01/n03 旧施工树均保持冻结。

## 命令与封存

全部命令显式 workdir 为返修树。工具链 Node24.19.0/pnpm11.19.0。命令、退出码、失败尝试见 `docs/work-products/workshop-runtime-guidance-polish/n01-restore-fix/commands.md`；类型检查与局部 eslint 均 EXIT0。没有第二套全量check，没有监听新端口，没有原生/浏览器重跑。n04 完整课程旅程由其 Owner 在 Manager 集成后继续。

大证据根 `D:/CodexTaskData/workshop-runtime-guidance-polish/n01-restore-fix`，`artifact-sha256.json` 索引所有文件；red 和两次 green 的数据库/实际快照均保留。`source-index.json`、`baseline-integrity.json` 分别保护 n04 原件和 n01 原签名基线。计划原字节不变，刷新索引后计划 cached diff 为空。

Manager 核验本提交后集成 task，再机械合入 n04 树继续 course。Owner 不操作其他树，不 merge master/push/发布，交付后返修树和证据冻结。
