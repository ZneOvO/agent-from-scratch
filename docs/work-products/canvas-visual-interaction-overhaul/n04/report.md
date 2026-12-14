# n04 工作台整合自验

生产实现提交：`6ffb90959dcaedd8546602c2853afa50b4b5de8f`；基线：`c421bdf8d351667ff7288f5e31cdd58c67000d14`。授权计划 v1.0.0，digest `ad1cfdcb907b46e7a5949b4d429bf32383ddc46faa0a2794ddde6c0111d433d8`。Owner 固定 gpt-6-astra/xhigh，无委派。未改 provider/runtime/evaluator、课程任务或旧存储格式。

## 结果与证据

| 项目 | 结果 | 证据 |
|---|---|---|
| V02 主工作台减负 | 通过。关卡/任务/运行停止评测直接可见；题面/历史/共享连接/工具声明按需展开。L4 画布高 609.25 / 487.25 CSS px，顶部位置 232.56 / 226.56（含公共导航） | workshop/verification.json、l4-overview 两尺寸 |
| V06 配置与正式撤销 | 通过。实例配置原子走现有 CanvasHistory→onChange→正式 store；名称非语义；运行锁；共享声明表单读取当前图，撤销不被旧表单元数据覆盖；入口仅 L4 | final-focused-tests.log、workshop/verification.json |
| V07 真实详情与状态 | 通过。三次循环实际第二次 activation 的唯一 DOM I/O 区和 5 条消息；真实 TOOL_BATCH_LIMIT failed 已知输入/outputs=null；真实停止部分/未执行；课程错误回传产生 interrupted | latest-loop、failed-known-input、stopped-unexecuted；canvas-loop/browser-journey.json |
| V08 阅读与评测隔离 | 通过。最新失败/停止不回退旧 success；invalid/空图仍读旧快照；预检未启动；当前新增同类 node 无旧 activation；旧任务晚返回及 workspace/origin/跨 Run evidence 拒绝 | workshop/verification.json、attempt-state.test.ts、已有 n03 reader 回归 |
| V09 原课程 | 通过。真实 UI 从空图完成教学、2/3/2/2 九题；运行/评测分离；首次完成当前视野反馈；重评同响应且不再弹窗 | canvas-loop/playwright.log、workshop/completion-verification.json |
| V10 v2 数据保持 | 通过。固定旧 store blob 生成全新 v2 草稿，正式 UI 读取；9 个真实历史 Run 与 4 个通过版关闭服务重开后逐项不变；浏览器真实 profile 关闭重开保持图/路线/名称/视口 | workshop/baseline-generation.json、verification.json |
| V11 第五关 | 通过受影响范围。保留独立编辑器及会话机制，真实 UI 导入循环、建两独立会话、运行/停止与恢复；5/4 课程结构由现有 session-control/session-projection 回归 | canvas-loop/browser-journey.json、session 截图、affected-tests.log |

缺证据 interrupted 的真实进程退出 fixture 已由 n03 提供，n04复用同一只读模型/reader并跑受影响回归；本节点不把自己的普通 interrupted 回传错误冒充崩溃缺证据试验。原生 DPI/隔离宿主/ZIP 仍留 g01。

## 真实检查结果

完整命令、实际退出码见 [verification-results.json](verification-results.json)。受影响首轮 23 文件 152 测试中，唯一失败是旧 output-limit 状态提示回归；修复提示优先级并把测试替身从旧 latest 更新到 compile/latestAttempt。最终聚焦 5 文件 23 测试退出 0，包含新增共享声明撤销来源测试；去重后覆盖 23 文件 153 测试，无未解决失败。未把首轮非零退出伪记为成功。

最终 typecheck、受影响 ESLint、dependency boundaries、生产 Vite 构建均退出 0。两条指定 Playwright 配置在 3196 串行执行，各 1 test passed；最终 loop 包含前三关全旅程。节点未跑根全量 check；冻结计划脚本 26 个 ESLint finding 仍按 Manager 约定留 g01 精确路径 ignore。

修复过的验证问题均有具体原因：旧单击/Enter 脚本适配新组件详情与边选择；诊断定位后关闭遮挡面板；跨关旧 draft 在一次 render 中发错 scope（已加 draftLevel 屏障）；概览从1440缩到1366未再次fit（脚本改为每尺寸显式概览并验证全部节点边界）；通关截图早于 modal effect（专用新 fixture 完成最后一题补拍，课程脚本亦等待 dialog 可见）；快速重载矩阵触发原240 reads/min窗口（分窗等待，不改服务限流）。没有降低断言或修改课程规则。

## 计数账本

各行是独立新 profile，不相加当作一次学习过程。所有真实模型/网页请求均 0。

| 场景 | fixture模型 | fixture工具 | 读取/评测新增调用 |
|---|---:|---:|---|
| 独立前三关 UI journey（含探索/上游再通过/停止） | 18 | 3 | 评测0/0 |
| 完整九题 + 第五关最终 journey | 32 | 15 | 评测0/0 |
| 负例 fixture seed，真实教学+9题 | 22 | 11 | 读0/0 |
| 负例正式 UI 三次新运行：success / failed / stopped | 5 | 3 | 配置/详情/布局/重开0/0 |
| 通关截图 fixture seed，教学+8题 | 19 | 8 | 读0/0 |
| 正式 UI 最后一题与重复评测 | 3 | 3 | 首评/重评均0/0 |

最终第五关停止可能在 HTTP 任务交接结束前获胜，日志有一次 SESSION_RUN_ENDED 409，UI正确恢复保存状态；未把这次未额外发出的模型调用算成 transport abort。前四关运行中停止有独立计数及持有 transport 的真实证据。

## 视觉证据

主图：`workshop/l4-overview-1440x900.png`、`l4-overview-1366x768.png`；配置与三次执行详情两尺寸；`completed-feedback-*` 两尺寸。其余包含 L1 空图与完整输出、L2 真实历史、L3 声明/真实工具 I/O、L4 数据层/执行层/选中模型相关线、失败/停止、L5 导入和恢复。所有截图为真实生产 React，暖纸面 rgb(255,253,248)，无水平溢出，对话框底部操作可达。图与路线采用既有 fixture 的 **11节点/24边（13数据+11控制）**，不冒称 n02 的11/20参考门禁。

概览两尺寸分别显式调用「全图概览」，并验证全部11个节点的四边都在 .canvas-surface 中。resize按原契约保留用户视口，不自动整理或重置。截图含明确概览提示，不以缩小的概览文字冒称编辑字号。DPR=1 的 headless Chromium 不代表 Windows 原生100/125/150% DPI通过。

复现步骤、接口及g01注意事项见 [handoff](../../../handoffs/canvas-visual-interaction-overhaul/n04/handoff.md)。
