# 重做前的只读证据

日期：2026-11-01。主仓与独立候选当前均为 fccea5ce2fc102f86409c291e608a54e40ab48af；主仓 master 已由上一任务执行者完成推进，没有 tracked 修改。旧 execution/state.json 仍见 merging_master，是滞后记录，本任务不据此重做合入。

独立候选：C:/Users/23985/Documents/ChatGPT/.agent-learning-worktrees/first-four-canvas-task。新计划以此提交及实际最终包为基线，保留全部既有未跟踪目录、旧工作树、个人 profile、ZIP 与真实账本。

最终包：C:/Users/23985/Documents/ChatGPT/.agent-learning-worktrees/first-four-canvas-g01/release/AgentLearning-0.3.0-windows-x64-20261101T120634Z.zip。记录 SHA256：73a0cfaa013018eae305ec754aeadebac129c075d458230956252883a77ca9d5。

## 实际截图问题

已查看候选 docs/work-products/first-four-canvas-experience 下的 g01/final-package-1440x900.png、g01/real/l4cases.png、n06/01-empty.png；调查代理还查看最终 L4 两尺寸和节点 I/O 图。

- 节点共用文字卡片，标题含随机 ID；6–8 个端口逐行排列，类型/箭头/名称重复，导致高度大。
- 顶部标题、状态、目标、四个折叠设置、提示、画布工具条和接线说明占用多层高度。
- 第四关全图适配后文字缩到难以阅读，复杂线集中交叉；I/O 面板进一步挤占或遮住画布。
- 前次功能验收真实完成，并不能代替本次视觉认可。旧标准没有约束复杂图最小可读性、节点遮挡、线穿节点、端口竞争吸附或用户视觉样例认可。

## 实现定位

| 文件/符号 | 事实及新计划影响 |
| --- | --- |
| apps/web/src/editor/sharedcanvas/TeachingCanvas.tsx:46 | 端口每行常显名称/箭头/类型，标题显示随机节点 ID；需重做信息层级 |
| 同文件:64 | 两段 Bézier + 单一中点，无节点避障、平行线分流或回边专用路径；schema 有8控制点但只用第0项，未配置 markerEnd |
| 同文件:127 | 点击添加按固定三列及290×340间距，未依据真实尺寸避让 |
| 同文件:186 | connectionRadius=28/reconnectRadius=16；可复用拖接/点击接线/取消/重接，不应重做成只有静态线 |
| canvas.css:1 | 节点220px、端口40px，紧凑模式180px/24px；缩小文字不等于解决复杂图可读性 |
| packages/capabilities/src/teaching.ts:32–43 | 类型/方向编辑期拒绝；同类型错误允许；占用输入原子替换，控制出口单后继 |
| packages/contracts/src/canvas.ts:18；packages/authoring/src/canvas.ts:143 | 布局/视口/曲线/显示名独立于方法hash，可做非语义重排与视图分层 |
| apps/web/src/workspace/canvas-store.ts:14 | 正式持久化在此；sharedcanvas/persistence.ts仅harness，不能误改替代产品保存 |
| TeachingCanvas.tsx:83 | measured缓存是已修复的原生焦点/闪隐边界，视觉改版必须保留稳定节点身份和测量 |

潜在接线缺口（静态推导，未运行复现）：connect仅替换graph，被占用输入的旧边删除后edgeCurves/selectedEdgeIds可能残留；服务端service.ts:242–244可能拒绝EDITOR_STATE_SCOPE。新接线节点需覆盖“旧边已有曲线/选中→替换连接→保存→运行/评测”，不能未经复现宣称根因已确认。

## 可复用验证

- sharedcanvas/harness/pointer-journey.mjs 与 native-driver.mjs：真实鼠标/键盘接线、类型拒绝、两端改接、占用替换、取消、曲线手柄、撤销/重做、刷新、执行输入、运行锁。
- sharedcanvas/harness/focus-diagnostic：轮询/保存期间DOM身份与焦点。
- tests/integration/canvas-workbench/playwright.config.ts、canvas-loop/playwright.config.ts：前四关教学、多题与第五关接续。
- authoring canvas-execution 与 server canvas-runs：布局不改方法、来源和成绩回归。
- tests/integration/n06/perf/isolated_desktop.py：隔离正式WebView2截图与交互，新任务必须新建profile/证据目录，不用旧resume覆盖证据。

旧真实证据记载18 Run、9/9题、22模型/16网页；这些属于旧任务，不自动授权本轮重新消耗额度。旧正式实测实际为150%系统缩放；100/125%未实测。旧full-check929断言通过但因EPIPE退出，之后定向修复；不能写成最后完整命令再次通过。

新计划还需用实际11组件/多数据边/显式控制回边的第四关压测设计，不能只验三个串联模型。视觉与交互样例属于规划附件，尚不是实现成果。

## 计划收敛时的补充核对

- 当前基线的课程规则是第一关空图，后续首次进入复制上一关最后完整通过的图与布局一次；不是每关一律空图。CanvasWorkbench.tsx加载流程已实现，旧批准计划也明确如此；此次保持该规则。
- CanvasRunView在apps/server/src/canvas/protocol.ts已有method、target、input、origin、sourceMap、eligibility和persistence。getRun返回冻结method，evidence/content可读真实逐次输入输出。无需新增执行引擎。
- CanvasObservation与nodeObservations实际在sharedcanvas/state.ts。后者按Run ID与SourceMap映射activation并关联模型/工具调用；可复用其逻辑构建独立详情视图。
- 现有latest()依赖compile，并以methodHash/inputIdentity/target筛选；CanvasWorkbench的semanticKey变化立即清除run/evidence。因此新需求中“修改当前配置仍读本轮快照”需要独立只读latest-attempt查询和独立阅读状态，不能只给旧I/O栏加tab。
- 正式CanvasWorkspaceStore保存当前v2草稿；此次不得照搬上次“不要旧版记录”的迁移豁免，当前新版资料应保留。
- 应用路由注册在apps/server/src/application.ts。两个canvas-workbench/loop Playwright配置共用3196端口，必须串行或明确隔离，不让并行Owner同时抢占。
- scripts/launcher/verify-package.mjs先验证原样包，部分后续专项会注入fixture renderer；那部分证据不代表产品视觉。最终视觉需使用真实React renderer及正式WebView2，外部适配器可fixture。
