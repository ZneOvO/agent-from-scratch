# N01 定向返修：JSON 保留键不能静默丢失

repair_base：`b578413789c72536f8ea760256cb17f75b7eefd2`。返修开始前 N01 工作树干净，从原 HEAD `3ef90502f3007f37365809e4c58712072a294942` fast-forward 到该集成候选；候选已包含 N03。工作树、Node 24.19.0 / pnpm 11.19.0 与此前一致。

## 失败事实与修复

N02 发现 `JSON.parse('{"__proto__":{"value":"own data"}}')` 放入 constant.value 后，`SolutionSpecSchema.safeParse` 可能成功并返回丢失该字段的对象。Zod 4.5.4 的 record 解析在 key/value 校验前跳过 `__proto__`，因此原先位于解析后的敏感字段检查不能看见原始键。相同问题会影响嵌套 JSON、草稿字段及其他 record 字典。

新增 8 项针对性回归，修复前 7 失败、1 正常数据用例通过，见 [repair-json-before.log](repair-json-before.log)。覆盖根对象、嵌套对象、嵌套数组、根数组、Solution constant/config/inputs、Draft 方案与编辑字段/位置、CompletionSnapshot 固定任务输入，以及 JSON Schema properties。

修复在 `JsonInputGuardSchema` 中只读检查原始 own 可枚举 JSON 属性，发现 `__proto__` 时返回 `JSON_RESERVED_KEY` 与对象/数组完整字段路径，然后通过 pipeline 阻止 Zod 转换继续；不写入原对象或原型。该检查应用于 `JsonValueSchema`、`JsonObjectSchema` 及 contracts 的 record 字典入口。普通 JSON 保持原值和序列化结果，包括正常的 `constructor` / `prototype` 字段。源对象在失败时保持不变。

没有修改 `packages/runtime` 或 N02 实现、版本、评分、依赖和根配置。N02 自行增加的编译 canonical 差异拒绝可继续作为独立防线。

## 复验

| 命令 | 结果 |
| --- | --- |
| `pnpm exec vitest run packages/contracts packages/runtime` | 4 文件，48/48 通过：[repair-json-tests.log](repair-json-tests.log) |
| `pnpm typecheck` | 通过：[repair-json-typecheck.log](repair-json-typecheck.log) |
| `pnpm lint` | 通过，含共享导入边界：[repair-json-lint.log](repair-json-lint.log) |
| `git diff --cached --check` | 提交前通过 |

本次没有改应用启动或构建配置，不重复完整产品构建与启动。全部是后台本地验证；没有浏览器前台操作、桌面输入或付费请求。修复提交 SHA 与最终交接 HEAD 由本次 N01 handoff 追加记录引用。
