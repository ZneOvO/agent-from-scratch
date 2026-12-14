# 方案构建 v1.0.0

纯入口：`compile(solution, rules, registry, options?)`、`validate(...)`、`renderCode(program, registry)`。前三个参数实现 contracts 的 `AuthoringService` 接口；`compile` 返回 contracts 的 `CompileResult`。没有网络调用、凭据读取、方案修复、关卡分支或运行调度。

`CompileOptions` 是本模块附加的可信上下文：

- `baseline`：后端注册的 starter，用 rules.editableSlots 比较固定字段；有 nodeId 的槽位 path 相对该节点，无 nodeId 的槽位 path 相对 SolutionSpec。只传 rules 无法知道固定字段原值，因此不能单靠 allowlist 验证未编辑字段。
- `bindingDescriptions`：adapter 的纯 describeBinding 结果。所需模型能力必须 known；unknown / unsupported 阻止运行，不探测模型、不改用其他绑定。
- `fixedInput`：本次固定 FixedInput。存在时校验 input.path 是否存在及值是否匹配端口 validator。编辑期尚无固定输入时不猜测 task 的值，运行端仍负责实际输入验证。
- `dependencies`：可信 course/level/scenario/evaluator/resource 等实际内容快照。能力定义由注册内容固定，冲突的同版本内容被拒绝；模型绑定完整保存在 Program.bindings，工具绑定加入依赖内容。

应用启动前用 `compileForExecution(solution, rules, registry, options)` 重新编译；这个入口在类型和运行时都要求可信 baseline、bindingDescriptions、fixedInput，缺任一项返回 EXECUTION_COMPILE_CONTEXT。纯编辑 compile 的成功不是正式启动授权。应用不接受浏览器上传 Program。评测快照必须使用这一次返回的 solution、program、sourceMap 与 code。代码不发模型探测请求。

流水线依次检查严格 schema、公开能力/工具/绑定规则、注册完整性、配置与槽位，展开复合，再检查控制/数据图。缺连接的草稿继续可保存，但编译返回 EXIT_COVERAGE / MISSING_INPUT 等定位诊断。未知能力版本、缺执行器/投影、不可达节点、重复 ID/控制出口、多入口循环和可用性未证明均阻止运行。schema 解析如静默丢弃保留数据键，编译端比较解析前后 canonical JSON 并返回字段级 SCHEMA_DATA_CHANGED，保留原输入。

复合模板用 `${userNodeId}/${childNodeId}` 命名空间展开，重写入口、控制边、具名输入目标和输出/出口来源。嵌套模板继续展开；递归模板拒绝。`expandFlow` 可用于“展开查看”；它不是可执行证明，必须再走 compile。

循环采用支配关系识别回边，删除回边后的图必须无环。自然循环以同一头合并，允许互不相交或严格包含的区域；父区域是最小包含区域。Program.loopRegions 含 regionId、headerNodeId、nodeIds、backEdges 和 parentRegionId。输入可用性采用所有前驱交集，并在回边上清除该区域输出，不能用上次迭代的分支值补空。循环外节点输出仍可见；跨迭代累计只能走显式 state.write/state 引用。state 输入同样要求每条路径已 set，delete 撤销可用性。引用 optional output 因无法证明每次产生而拒绝。

Program.inputAvailability 的每项对应一个已证明的 output 引用；regionIds 是生产节点所属区域（含父区域）。内核仍按 activationId 和区域迭代维护可见性，不把此元数据当作缓存输出。`readState` 返回 undefined 或实际输入缺失时，运行端拒绝该步。

编译结果及嵌套 JSON 对象全部冻结；相同输入/注册版本内容得到确定输出。依赖 `digest` 使用带 `canonical-json:` 前缀的完整规范化内容标识，无碰撞且无浏览器 crypto/异步依赖；它不是授权签名。

SourceMap.entries 覆盖每个展开原语、所属 userNodeId、componentPath、配置树路径、具名输入槽位，以及 solution.ts 的代码范围。configPath 相对展开原语配置；componentPath 指明如何在复合内定位。错误同时保留展开路径并将 nodeId 指向用户组件。

投影先调用相同注册的 projectNode，再组合 TypeScript 回调和原 Program；配置与输入数据保持 JSON 语义，模型凭据只有占位符。可读节点代码在前，固定 Program 元数据在末尾。生成模块导出 `program`、`projectedCapabilities(helpers)` 与 `start(prepared, runtime, dependencies, helpers)`。调用 `createProjectionHelpers(registry)` 得到 helpers。start 仍调用注入的同一 RuntimeService；helper 只替换节点执行回调，不复制调度器。回调读取内核已经解析的端口值，因此同配置的多个节点也保持各自路径输入。

共同样例在 `fixtures/index.ts`，不经生产入口导出：connectModelFixture、composeMessagesFixture、callToolsFixture、compositeFixture、toolLoopFixture、nestedLoopFixture。fixtureRules(true) 明确启用内部循环预算。前三关及手工/复合样例默认调用一次模型；第三关只执行工具并 finish；内部工具循环显式包含 branch、append、state.write 和回边。fixtures 只使用 test-only-model 名称和 example.com 配置，测试注入受控句柄，不访问公网。

本节点通过模块输入/调用数断言、手工/复合的固定三激活对比、生成 TypeScript 类型检查及实际执行投影 callbacks 验证语义。完整队列、循环失效、预算、取消与端到端投影 RuntimeService 对比由 N03/G02 组合验收；本模块不自称已完成联合运行验收。
