# n03 v0.5.0 验证与视觉对照

输入：`ee94fdca6b284e8895d3bc9f9d26b2d4158b502c`。运行/奖励实现与测试：`4e93c504b48e38bb64f7f5e1bd170db630353904`。最终实现：`58db55ea10f83a83838751d5a8fe2b41cc1556e4`，只比前者多一项纯文案优先级修正：末关标题始终“三关完成！”，不随动画结束变成通用已通关。

Windows、Node 24.19.0、pnpm 11.19.0；依赖 `pnpm install --offline` 成功。全部浏览器 headless，测试集成使用确定性 transport，没有真实付费供应商调用。请求 Astra medium，工具没有 effective 配置回显，effective 记未知；不以自述作为配置证明。

## 检查与提交关系

| 检查 | 结果 |
| --- | --- |
| `pnpm exec vitest run apps/web/tests/run-presentation.test.ts apps/web/tests/client.test.ts apps/web/tests/store.test.ts` | [unit.txt](unit.txt)：31 passed。早期完整投影/observer/store；未改 store。 |
| `pnpm exec vitest run apps/web/tests/client.test.ts apps/web/tests/run-presentation.test.ts` | [observer-final.txt](observer-final.txt)：18 passed，代码等于 4e93c50；补最终报告延迟、SSE断开、terminal事件早于report的反例。与前一行有重叠，不相加。 |
| `pnpm lint` / `pnpm typecheck` | [lint.txt](lint.txt)、[typecheck.txt](typecheck.txt)，均在 4e93c50 通过。首次新测试helper的JsonValue类型不兼容已用DisplayEventSchema.parse修正；没有产品类型错误。 |
| `pnpm build` | [build.txt](build.txt) 通过，代码等于4e93c50，build未纳入git。 |
| `pnpm exec playwright test --config tests/integration/n07/e2e/playwright.config.ts tests/integration/n07/e2e/presentation.spec.ts` | [browser-final.txt](browser-final.txt)：4e93c50上2 passed；[browser-observations.json](browser-observations.json) 无pageerror。 |
| `N02_EVIDENCE_DIR=docs/work-products/blue-white-progressive-ui/n03 pnpm exec playwright test --config tests/integration/n07/e2e/playwright.config.ts --grep 'complete first learning UI'` | [failure-browser.txt](failure-browser.txt)：1 passed。完整首关含不可变快照与失败重试、定位凭据、请求计数；发生于最终observer断线补丁之前。 |
| `N03_EVIDENCE_DIR=docs/work-products/blue-white-progressive-ui/n03 pnpm exec playwright test --config tests/integration/n09/e2e/playwright.config.ts --grep 'stop with late webpage'` | [tools-browser.txt](tools-browser.txt)：1 passed。含前置两关完整推进、手动下一关、工具执行/停止、迟到隔离、刷新/窄屏与旧记录；同样早于最终observer断线补丁。 |
| `git diff --check` | 通过。 |

最终observer补丁后只重跑18个受影响单测和2条N07呈现路径，未重复整套。58db55e仅改变奖励标题条件表达式，按Manager复核要求不写镜像测试、不重复上述检查；g01完整第三关路径应断言动画后与重开末关都显示“三关完成！”。其后交付仅文档/证据。

纯投影覆盖准备与实际调用区分、node/activation匹配、模型→工具、完成/失败/取消/中断优先于旧running报告、runId隔离、缺口与断线、历史静态。observer反例在getRun最终结果被延迟时断言动画已停止；非终态断线仍可取消，终态事件不能被旧report重新转动。已有实际请求模型摘要及零请求回放测试继续通过。

浏览器直接操作真实WorkspaceApp/课程/API fixture：LLM图和标题同时旋转；全屏日志隐藏后可停止；停止无通关；仅completionSnapshots事务失败时无奖励/无动画；手动重读成功保存后动画一次；再次重读/回放/刷新静态；reduced-motion运行文字和奖励等价且animationName为none。工具用例在程序网页请求进行中核验工具图旋转而LLM不转。n02原子轮次、工具状态与回看代码未改。

## 原型与实际图

开工view_image查看05/06/04，并复制HTML和脚本到reference-run后台执行。仅副本require使用仓库的@playwright/test；运行完移除副本HTML/脚本，保留[运行结果](reference-run/reference-verification.json)和8张参考重现图。计划文件无修改。

| 参照/状态 | 实际页面 |
| --- | --- |
| [原型05](../../../plans/blue-white-progressive-ui/supporting/reference/05-running-demo.png)，1440×1000 | [模型调用](05-model-running.png)：图与模块标题同源旋转/文字，右日志真实trace |
| [原型06](../../../plans/blue-white-progressive-ui/supporting/reference/06-completion-demo.png)，1440×1000 | [通关并排](06-reward-docked.png)、[全屏通关](06-reward-fullscreen.png) |
| 同一视觉体系的工具阶段，1440×1050 | [工具执行](N09/tool-running.png)：messages/LLM已执行，工具独立高亮 |
| 同一视觉体系的失败与历史 | [停止](cancelled.png)、[保存失败无奖励](save-failed-no-reward.png)、[回放](history-replay.png)、[重开旧成绩](old-completion.png) |
| 同一布局、减少动态效果 | [静态等价奖励](reduced-motion-reward.png) |

Owner已目视05、06并排/全屏、工具及reduced-motion截图，Manager也复核主要图。截图均为真实React页面、同名viewport，fullPage捕获实际滚动高度，不把原型截图当产品证据。样式保留浅蓝点阵、左小组件、白功能页、右320px日志、图标与底部帮助；奖励采用蓝面/勾选/短入场动画。

必要差异：真实页面保留保存失败恢复、评测编号、输入限制、只读代码入口、完整统计与runId，使内容比原型更高；日志320px是已批准差异。实际请求模型只来自保存的requestRef内容校验，尚未读到时明确说明未知，不拿当前草稿填补。原型固定回复/计时器未进入产品。

N07服务器只注册第一关，因此06截图奖励没有“下一关”按钮；不能以它证明完整课程全部动作。N09已通过前置两关手动下一关，g01仍须在完整课程留“手动下一关”和末关“三关完成”代表截图。工具图不是LLM运行05的同状态复制，而是计划要求的额外真实阶段证据。旧目录兼容标记问题由Manager安排n02定向修复，本节点未改该行。

没有自建常驻服务；Playwright管理的服务器已退出，最终进程检查未见命令包含本工作树的Node。当前未执行g01要求的完整四套矩阵，不能把本节点代表路径计作完整集成门禁。
