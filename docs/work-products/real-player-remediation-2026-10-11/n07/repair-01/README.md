# n07 repair-01 · 真实 options 对象反例

基线：`2380d388f9a9fdc09bbb9897491b7828a4fae7fb`。Manager 因 g01 真实 L5 交付 not_passed 派回最小修复。当前只完成离线修复，未调用 provider、模型或工具，未启动浏览器服务。

## 已证实机制

g01 的四份真实产物（A/B × exercise/self-test）中，16 处 `questions[].options` 全部为对象；A 为 `{A:"文字",…}`，B 为 `{A:{text:"文字"},…}`。`formal-delivery-message-comparison.json` 保留每份实际请求末条 user、Run、contentRef 和原始输出摘要；`formal-delivery-not-passed-report.json` 保留失败报告。四份原始回答在本目录 `original-*.json` 按原字节保存，未转换 options。

`capture.ts` 从 g01 只读的四份 contents.json.gz 核对来源 SHA 和原始输出 SHA，再调用未改 parser：四份各出现4条 options schema诊断。四份实际末条 user 都与冻结版 sessionRoundInput 逐字相同，证明含糊文字实际发送，而非只在页面展示。未将“模型一定会成功”当作离线结论。

Manager 要求补充形状错误是否遮住其他缺陷的验证：明确标记 **test-only** 的内存副本仅把16处 options 按原 key/text 机械映射成数组。四份都通过原 `parseSessionArtifact` 的 schema及确定性产物校验（含公开题/答案），A/B两对又通过 `compareSessionArtifacts`；恢复副本的原 options 后，其余字段序列化全文与原对象相等。转换副本写盘0，未写真实profile/成绩，也不作为真实修复产物。结果见 offline-verification.json 的 testOnlyMemoryCopy/testOnlyPairChecks，日志 test-only-shape-verification.log exit0。

## 最小修改

唯一产品文件为 `packages/levels/src/session-control.ts`。实际初始/后续模板和公开 formatGuide 共用一条 options 规范：明确恰4个对象的**数组**、每项 key/text，并给出 A–D 四项 JSON 数组形状；明示示例文字必须替换为本题原文，禁止以 A/B/C/D 作为对象属性。questions/answers 同时明示数组，这是原 schema 和 formatGuide 已有契约。五轮、公开题、评分、产物 schema、限制不变。新实际模板最长1455 code points，仍低于2000。

未增加 UI 按钮、入口或自动修复逻辑。SessionWorkspace.tsx、Artifact.tsx、session-artifact.ts 与基线 LF 字节完全相同。既有“查看与编辑当前任务模板 / 后续任务模板”会显示新数组文字，应用、取消、预览、已有草稿保护和发送路径保持原实现。

## 两条可编辑修复提示

- `initialExercise.txt`：690 code points，A/B通用，用于当前任务的 exercise 格式修复。
- `queuedSelfTest.txt`：691 code points，A/B通用，用于后续任务的 self-test 格式修复。

两条文本只要求模型基于本次真实提供的原产物重发合规 JSON，逐题保留 id/prompt、可见 key/text、答案及其他字段；区分字符串值对象和嵌套 text 对象，禁止重出题、改答案或补造来源。它们不是新作品，也不会修改已保存原回答。若缺原文，要求如实说明，不制造历史。

批准后的实际 UI 操作：选择对应会话，打开已有“查看与编辑当前任务模板”或“查看与编辑后续任务模板”，用对应 txt 替换“可编辑模板文本”，展开“发送前原文预览”，确认后显式“应用到空白草稿”。已有草稿仍由玩家处理，不自动覆盖。运行与排队仍须分别显式操作；后续任务仍在原边界开启新 Run。当前本节点未进行这些收费运行，真实复验由 Manager/g01 在补充许可范围内执行。

## 验证

所有命令在 n07 工作树，前置指定 Node24.19.0/pnpm11.19.0 PATH；原始日志及退出码在 logs。

| 命令 | 结果 |
|---|---|
| `pnpm exec tsx docs/work-products/real-player-remediation-2026-10-11/n07/repair-01/capture.ts` | exit0：4旧模板匹配、4 raw不变、16 options诊断、3 UI/schema文件不变，0调用 |
| 同脚本补充 test-only 内存副本可行性检查 | exit0：4份确定性校验+2对前序/最终比较通过，转换产物写盘0；未重复31测试 |
| `pnpm exec vitest run --pool=threads --maxWorkers=1 packages/levels/tests/session-control.test.ts packages/contracts/tests/json-preservation.test.ts` | exit0：31通过；新增2种真实对象形状拒绝反例、公开/发送模板同源数组形状及固定输入原文一致性 |
| `pnpm exec tsc --noEmit` | exit0 |
| `pnpm exec eslint packages/levels/src/session-control.ts packages/levels/tests/session-control.test.ts` | exit0 |
| 产品/测试 `git diff --check` | exit0 |

零调用 UI 证据复用此前 `browser/course/teaching-templates.json` 的18次模板操作及 `browser/legacy1080-final/observations.json` 的编辑/预览/取消/原文保持；本次先证明 UI 整文件不变，再复用该结论，不虚构新的浏览器执行。未重复完整course、全量check或性能测试。

新证据独立存入 repair-01；旧 manifest/prompt-diff/截图/失败成绩及来源保持。旧 manifest 是2380时点的冻结快照，不能用它要求本次新增产品/交接仍具有旧摘要。本次增量 manifest 单独记录产品和证据摘要。

g01 集成需更新 session-control-guide 正文摘要及实际模板资源事实；版本注册继续由 g01 集中处理。真实模型遵守新提示与否仍待获批真实修复执行，离线检查不能替代该结果。
