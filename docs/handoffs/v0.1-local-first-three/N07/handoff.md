# N07 交接：正式课程包与第一关

状态：节点范围已完成，规定检查通过，待 Manager 验收。节点卡允许移交的登录后教学事实及最终真实学习路径已列为 R01 必验项。

- 分支：`codex/v0.1-local-first-three-N07`
- 工作树：`C:/Users/23985/Documents/ChatGPT/.agent-learning-worktrees/v0.1-N07`
- node_base_commit：`cad60d74233305d1a22f1c9fc3385bc14384b208`（含已接受 G01）
- result / 实际被测 SHA：`75ba660f80a6794f6ec03eb79bf796012e94879f`
- 本交接与工作证据在其后独立提交，不改被测实现。

## 交付与边界

正式 `packages/levels/src` 提供 getCourse/getLevel/getTeaching/getHint/createLevelCatalog，固定版本及真正存在的执行包；`packages/levels/server` 提供 getExecutionProfile/validatePackage/createCourseRegistration。生产默认已替换等待目录；没有导入fixture。

首关独立包提供手填三项的实际空白初始草稿、固定输入→模型→回复骨架、2000 Unicode/512 tokens/60秒/单次、主动提示、六步教学/回查/官方链接、两张原创建模图和官方未登录局部截图。配置回查与返回不卸载输入，独立凭据不进入作品。第一关正常完整非空及length通过，空文本失败，其余未完成保持旧成绩；通关保存原被测快照并解锁llm.call。后续路由未发布时没有失效入口。

首关非敏感binding ID为`model`，options为空对象，N04正式DeepSeek Flash传输强制关闭思考；兼容入口不携带未经验证的thinking参数。用户只能改公开地址/型号与独立key、当前输入，不能经改变方案抬高限额或追加历史。浏览器启动校验不取代后端可信resolveCases及同次compileForExecution。

课程/关卡设计与相关ADR已加八关完整路线、v0.1前三关、Skill/MCP后置、第四关讨论状态注记；架构ADR采纳来源明确为用户已批准计划，未把历史规划改写为全部已交付。

## N08 与 G02 接缝

`BackendLevelPackage={public, profile, environment, judge, resolveCases}`。`createCourseRegistration({packages, capabilities, views, tools, metadata})` 对局部包也运行正式内容检查；G02只需在自己的测试文件中创建包和注册表传入，继续使用正式N07目录。测试profile可明确origin=test/requiredEvidenceOrigin=test，实际应用使用测试装配；这些不是公共HTTP参数或生产目录入口。`createLevelCatalog(packages, metadata)` 可直接作公开内容层测试局部注入。

N08新增公开包到publishedPackages并加入后端默认factory列表，追加自身受信view；先修connect-model，starter.imports选择modelBindings（fromLevelId=connect-model，capabilityRefs=[]），模板保留第二关自身消息骨架。首关奖励为llm.call@1.0.0，下一关根据当前版本的公开能力规则显式导入。只导入非敏感已通过配置，既有N06草稿优先、前关重玩不覆盖后关、key独立的语义不变。

`apps/web/src/levels/course.tsx` 为课程专属入口；WorkspaceApp新增可选initializeDraft/initializeConversation/validateStart扩展，仍用N06同一存档/凭据/观察器。N08在课程入口扩展本关输入与教学四轮，第四轮直接单次evaluation；不能重新生成一次响应来判第四轮。通用N06渲染在未接课程专属入口时继续有效。

Judge源码只在server闭包中。profile、cases、dependencies会随真实EvaluationSnapshot交给浏览器，不能在这些可持久内容里夹带私有Judge或隐藏答案，也不能靠剥字段掩盖。更多见 [课程包README](../../../../packages/levels/README.md)。

## 验证与未验

- 标准pnpm check：255/255（N07新增22），lint/typecheck/build通过。
- 正式注册 + 实际本地HTTP/SSE + 生产web bundle隔离浏览器：3/3，实际存档/快照/限制/取消/字段定位可见。
- 正式生产启动/目录/图片/私有与测试代码边界：通过。
- Node24.19.0 / pnpm11.19.0 / TypeScript5.9.3 / headless Chromium153.0.8010.12；根依赖锁未改。
- 真实模型请求0，费用0，未读取真实key；G01真实证据复用范围明确，不声称首关真实学习路径已完成。

详见 [完整验证与截图](../../../work-products/v0.1-local-first-three/N07/verification.md)。[教学来源与R01清单](../../../work-products/v0.1-local-first-three/N07/teaching-sources.md)列出登录后注册/实名/最低充值额/key/账单图文及最终真实通关。原生凭据选择器/授权持久继续使用N06的R01清单，未豁免。所有浏览器与启动探针已结束，未操作用户前台桌面。
