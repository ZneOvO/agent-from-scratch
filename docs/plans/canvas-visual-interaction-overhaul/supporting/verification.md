# 验收与证据

节点自验覆盖其修改的行为；g01只在跨模块的真实桌面/持久化/打包边界集中复核。每条记录pass/fail、实际命令/步骤、候选提交、运行环境和证据路径，不能只写“已测试”。所有测试使用新隔离fixture资料，既有个人草稿与旧任务证据不读写。

| 编号 | 必须证明 | 主要证据 |
| --- | --- | --- |
| V01 | 暖色基准、图形组件、层级与可读性符合visual-spec | n01真实React各组件状态；g01同尺寸截图和逐项可读性结论 |
| V02 | 全工作台减负、主要操作可见，长I/O不挤压画布 | n04实际关卡/任务/配置/输出状态；两客户区截图 |
| V03 | 重复拖出独立实例、坐标正确、回收及删除清连线、撤销/重做恢复配置和位置 | 指针轨迹 + 前后CanvasDocument；移动/回收取消；图上限沿用128节点/512边 |
| V04 | 类型/方向拒绝，同型错误可保存并真实执行；缩放后吸附到预览端口，重接/占用替换原子化 | pointer harness；旧边带曲线/选中→替换→保存→运行/评测；Esc/空白释放/指针取消保留旧边 |
| V05 | 走线避障、平行/回边可辨；手动路线持久化；分层不改图；整理只经显式操作 | 11节点20边路线几何断言+截图、移动前后其余节点坐标比较、方法hash不变、撤销/重启 |
| V06 | 每类节点双击/键盘配置；只读/实例/共享区分；提交原子且运行锁有效 | 真正配置值到编译请求，取消不写；双击与拖动互斥；轮询期间焦点/输入保持 |
| V07 | 正常/失败/停止/部分/未执行/中断缺证据、循环逐次I/O与冻结配置 | 可控服务fixture + sourceMap/activation核对；改配置后快照不变；新增同类节点不继承输出 |
| V08 | 最近尝试读取与当前评测分离，跨任务/关卡/异步竞态不串结果 | invalid当前图仍读旧尝试；输入差异标记；旧请求晚返回；workspace/origin隔离；预检失败未启动提示；重启读取；最新失败/停止不回退旧成功Run评测 |
| V09 | 原教学分轮/解锁、2/3/2/2题同方法通关，独立运行/评测与显著反馈 | 现有workbench/loop课程journey扩展；单题和整关反馈截图；运行/详情/评测调用账本 |
| V10 | 原v2草稿、最后通过版、历史Run可读；跨关复制仅一次且独立 | 升级前生成fixture，升级后对比；编辑/撤销/关闭重启保存；上游再次通过不改下游 |
| V11 | 第五关只同步共用外观，5/4、会话接续和控制行为不变 | session-projection与受影响level05/session现有测试，正式第五关共用UI截图 |
| V12 | 真实WebView2指针、字体/DPI、自动保存与轮询稳定 | 两客户区原生截图；拖动/接线/双击/回收/详情焦点轨迹；记录实际系统缩放/DPR，连续交互不闪隐 |
| V13 | 最终候选全量检查和ZIP冷启动/重启可信 | check退出码0、实际测试数、ZIP SHA256/清单、原生未篡改renderer冷启动、资料目录隔离 |

## 参考场景与负例

主截图至少含：L1空图及已连接实际输出；L2历史与当前消息；L3工具声明/调用/输出；L4全图数据层、执行层、选中LLM相关线；双击配置；本轮多次执行；停止后未执行；失败有部分输出；单题通过与整关通过；L5共享外观。L4完整图、详情和通关反馈在两尺寸均检查；其余状态主尺寸检查即可，不机械地为每个像素生成全组合。

路由使用课程参考11/20图及至少30节点、60边的合法教学类型扩展图。默认整理布局不重叠，自动路径不穿无关节点；复杂路径算法有有界工作量及稳定降级。记录10秒连续拖动/接线的性能轨迹，任何用户可感知长停顿、误接、闪隐或焦点丢失都需定位，不能用只测初始渲染掩盖。既有schema最大图规模用有界算法测试验证不会无限循环，不要求最大图能同时可读显示在单屏。

通过状态需要文字/图标，不仅靠绿色。不通过和运行停止不触发通关奖励。减少动态效果时所有反馈仍可理解。详情打开时键盘焦点限制在对话框，Esc关闭回到触发组件；文本编辑框中Delete不能删画布节点。

I/O负例必须含：evidence.runId与Run不符、同类新nodeId、投影多runtime节点、多工具request ID、outputs=null、当前图不能编译、旧输入结果、任务切换后旧请求晚到、证据丢失/损坏。不能以空数组统一解释为“未执行”；不跨Run补齐输入输出。预检失败不发模型请求，视图清楚显示未启动。

## 复用测试入口

执行前核实实际脚本参数，不创建没有断言意义的镜像测试。可用入口：

- `pnpm exec vitest run apps/web/src/editor/sharedcanvas`，包括state和TeachingCanvas已有测试；新增routing/detail tests放相应模块。
- `pnpm exec vitest run apps/server/tests/canvas-runs.test.ts apps/server/tests/canvas-http.test.ts apps/server/tests/canvas-durability.test.ts packages/authoring/tests/canvas-execution.test.ts`；扩展只读attempt scope与身份负例。
- `pnpm exec playwright test --config tests/integration/canvas-workbench/playwright.config.ts` 与 `pnpm exec playwright test --config tests/integration/canvas-loop/playwright.config.ts`；两者占用同一fixture端口，串行执行。根配置指向不存在的tests/e2e，不能把0 tests当通过。
- `apps/web/src/editor/sharedcanvas/harness/pointer-journey.mjs`、`native-driver.mjs`和focus-diagnostic/journey.mjs；复用真实手势与焦点检测。具体launch参数由Owner在handoff记录。
- `tests/integration/canvas-loop/session-projection.test.ts`及受影响的第五关/session测试；不全量重做第五关产品设计。
- `tests/integration/n06/perf/isolated_desktop.py`可复用隔离宿主手法，必须使用本任务新profile/输出路径，不能覆盖旧resume资料。
- g01最终 `pnpm check`、`pnpm package:windows`、`pnpm test:desktop`，记录退出码和包对应提交。若已有桌面harness覆盖了相同场景，只补真实缺口，避免重复整轮。

`verify-package.mjs`部分生命周期测试会注入fixture renderer；这些证据只能证明该专项。生产视觉和交互必须使用原样实际React renderer + 隔离本地服务fixture，不以替换成测试页的窗口证明产品观感。

## 环境、调用与报告

正式面为Windows x64 WebView2应用。记录OS、宿主DPI意识、Windows实际缩放、DPR、逻辑/物理窗口与客户区，主要客户区1440×900、1366×768。当前已知系统150%；不能把浏览器deviceScaleFactor改成1/1.25就宣称Windows100/125%通过。若系统条件无法满足某尺寸，明确说明实际可测尺寸和影响，不把缺口写成pass。

外部真实请求预算为0。fixture替身驱动实际服务、编译、持久化和课程UI；详情、配置、布局、评测均不得增加替身模型/工具计数。运行本身按原机制增加计数；9题和教学用确定性返回保持来源证据，不允许前端直接注入“已通过”。提供fixture与real来源隔离断言；测试进度不能解锁个人正式课程。

旧任务full-check有929断言通过但EPIPE退出1的记录，本次不得继承为绿色。最终check出现非零退出要解决并针对最终候选记录完整成功；修复后按影响补测。通过后不无理由反复扩展测试。

最终报告列V01–V13状态、证据链接、已知限制、实际模型/网页请求数（预期均0）、本地候选commit、ZIP路径/hash与启动方法。截图脱敏；不得打包个人profile、连接凭据、旧真实运行或测试调试端口。候选和旧版本均保留，回滚使用旧包；新增数据必须保持当前v2兼容，不靠清除资料回滚。
