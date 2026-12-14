# n02 验证与视觉对照

固定输入：`19a35e7c449a193e173de0a4f2e61b4b812d8a68`。最终实现：`535658cc0e11fb79d060b284c2a0ccb31c472cee`（包含 `a99eafe` 的模块/Tab 实现、`06f991c` 的原子历史推进修正、`cfa05a9` 恢复配置与 `535658c` 保留已学Tab/按身份回看）。以下不是全仓或真实供应商认证；均使用本仓确定性传输夹具，没有付费调用。

请求模型配置为 gpt-6-astra / medium；工具未回显 effective，故 effective 未知。Node v24.19.0，pnpm 11.19.0，按锁文件安装。浏览器产品检查为 headless Chromium 153.0.8010.12；原型为 headless Edge 153.0.4234.32。

## 原型与实际页面

开工查看了批准原图 01/02/03/04/07/08。将完整原型及脚本复制到本目录 prototype 后执行截图脚本，NODE_PATH 指向 bundled node_modules。8 个演示状态全部检查通过，无 pageErrors、无外部请求；见 [原型运行报告](prototype/reference-verification.json)。该目录中的原型图片是演示，不是产品证据；执行后的脚本副本已移除，原批准脚本与输入未修改。实际产品图在 browser/。

| 状态、视口 | 批准参考 | 实际产品 | 核验与可接受差异 |
| --- | --- | --- | --- |
| 初始单图，1440×1000 | [01](../../../plans/blue-white-progressive-ui/supporting/reference/01-graph-desktop.png) | [01](browser/N07/01-graph-desktop.png) | 仅一个 LLM 图块，功能页未打开；实际课程名、保存状态、浏览器存储提示保留。日志320px，原型较窄。 |
| 配置并排，1440×1000 | [02](../../../plans/blue-white-progressive-ui/supporting/reference/02-config-docked.png) | [02](browser/N07/02-config-docked.png) | 小图列172px，主导白功能页，唯一配置Tab，SVG图标与细下划线；真实输入为空，绑定/撤销与凭据文件说明使功能页更高。绑定为蓝色主按钮。 |
| 输入并排，1440×1000 | [03](../../../plans/blue-white-progressive-ui/supporting/reference/03-input-docked-hover.png) | [03](browser/N07/03-input-docked-hover.png) | 绑定后输入Tab选中，配置保留；真实字符计数、预算、编译入口及评测按钮增加高度。主按钮hover为深蓝白字；非原型假回复。 |
| 全屏，1440×1000 | [04](../../../plans/blue-white-progressive-ui/supporting/reference/04-input-fullscreen.png) | [04](browser/N07/04-input-fullscreen.png) | 顶栏/图/侧栏隐藏；功能页保持输入与Tab，Escape恢复。真实限制说明仍保留，所以高于原型。 |
| 消息组装，1440×1000 | [07](../../../plans/blue-white-progressive-ui/supporting/reference/07-messages-docked.png) | [07](browser/N08/07-messages-docked.png) | 消息→LLM竖向连线，组织消息为唯一首轮Tab；角色选择、计数和预算来自真实业务，消息预览默认折叠。全页截图高于视口，未压缩必要字段。 |
| 消息组装，390×1600 | [08](../../../plans/blue-white-progressive-ui/supporting/reference/08-messages-narrow.png) | [08](browser/N08/08-messages-narrow.png) | 紧凑两块图横排、功能页下移、日志底部，零横向溢出。真实字段/说明增加纵向滚动。 |
| 第三关三模块，390×1600 | 原型未提供第三关；沿用08体系 | [工具窄屏](browser/N09/tools-narrow-three-modules.png) | 三块图横排与向右连线，工具SVG、声明/请求/结果Tab。教学外链在底部，真实声明JSON与完成反馈增加页面长度。 |

以上实际图均已通过 view_image 目视核验。截图使用相同视口，fullPage 包含真实内容超过视口的部分。原型的日志空态、旋转图标与奖励动画不在 n02 实现范围；后续 n03 处理。没有用静态夹具或演示图代替实际三关证据。

## 检查与提交关系

命令均在 n02 工作树执行；浏览器截图设置 `N02_EVIDENCE_DIR=docs/work-products/blue-white-progressive-ui/n02/browser`，generic 使用 `WORKSPACE_EVIDENCE_DIR=docs/work-products/blue-white-progressive-ui/n02/generic`。旧默认输出目录仍保留。

| 检查 | 结果与覆盖 | 与最终代码关系 |
| --- | --- | --- |
| `pnpm install --frozen-lockfile` | 通过，266包按锁文件安装 | 未改锁文件 |
| `pnpm lint` / `pnpm typecheck` | 通过；[lint](final-lint.txt)、[typecheck](final-typecheck.txt) | 最终提交后执行 |
| `pnpm build` | 通过，最终产物 index-tNgs_mLI.js | 内容与 `535658c` 一致，构建时该最后修正尚未提交 |
| Vitest credentials + packages/levels | 5文件75用例通过；其中凭据8例含 set/forget/revoke 后迟到bind不能重新就绪、订阅零敏感payload | 实现与最终凭据/关卡代码一致；其后只动浏览器历史与恢复呈现 |
| Vitest apps/web/tests | 3文件29用例通过（含凭据8、原store13与client） | 原子推进前执行；受影响store随后单独重跑 |
| Vitest store 最终定向 | 14 passed；原子CAS失败不写去重/轮次，重试保存真实role、问答、下一轮；保留generation/迟到去重 | [日志](final-atomic-store.txt)，对应 `06f991c` 内容，其后只加恢复配置呈现 |
| N07 既有路径 | 3 passed；空草稿、教学返回、三次夹具调用、不可变快照、错误定位、停止迟到/刷新、窄屏 | 核心无后续改动；错误定位/教学返回在焦点修正后又定向通过 |
| N07 新渐进路径 | 1 passed；首屏单图/配置唯一、绑定零调用与自动聚焦、返回旧Tab、key改动不抢输入焦点、全屏/Escape、收起焦点、撤销禁运行、刷新重绑 | [最终日志](final-n07.txt)，在 `cfa05a9` 执行；01–04图来自该次。之后仅新增已学reply/format回看标志与工具记录选择，不改变该路径 |
| N08 全部3条 | 3 passed；2/4/6/8消息数、第四轮同次评测、手动保存后自动轮次/Tab/焦点推进、未来自动历史、不可变快照、等待pending handle回退、generation迟到隔离、隐藏模块继续读结果、合并保存失败不推进 | [最终日志](final-n08.txt)，内容对应 `06f991c`（运行时HEAD仍为a99eafe，工作树有待提交原子修正）；后续恢复配置/已学回看由定向检查覆盖 |
| N09 全部3条 | 3 passed；完整三关、真实网页来源/代码缩进、独立尝试、多个请求拒绝、停止迟到、重载固定请求恢复、声明指纹失效/三处同步、隐藏模块读结果不抢导航/不增加调用 | 第三关基础实现对应a99eafe；执行在a99eafe提交前，JSON内testedCommit为当时HEAD基线。后续第二关原子helper改动已由N08全路径覆盖；工具记录选择由下项覆盖 |
| 保留已学Tab最终定向 | N08四轮1 passed，验证进入第四轮尚未运行即保存format解锁、回退后仍可回看；N09声明/隐藏处理1 passed，第二次运行时旧结果Tab保留，选择旧runId并等待后台完成不改变选择、不增加回看调用 | [N08](final-n08-review.txt)、[N09](final-n09-review.txt)；对应 `535658c` 内容，运行时HEAD为cfa05a9且该修正在工作树 |
| generic 2条 + migration1条 | 2 passed：未知view通用字段/未完成JSON恢复、轨迹回放零新调用与secret不落盘；1 passed：旧草稿升级副本 | 未知view回退修正后通过。迁移见[日志](final-migration.txt)；后续仅graphical恢复effect，不影响generic |

browser-observations.json 的 testedCommit 记录运行时 HEAD，不会自动包含未提交工作树变化；以上表格明确区分源码内容与提交时间。没有声称对最终HEAD重跑全部历史用例。其他已通过且不受后续修改影响的检查未重复扩验。

## 已收敛的问题

- 首次 N07 新用例发现 openLevel 未关闭真实关卡功能页，修正后新路径通过。
- N08 刷新时过早打开目录被加载完成动作关闭，加载期间禁用目录，保留升级异常入口；最终刷新/迁移通过。
- generic 定向发现一处错误用 level.id 判图形路径，改为 authoring.view.kind；两例通过。
- 初版自动推进有历史与轮次两笔保存窗口，已改为单笔现有 saveConversation CAS；注入含下一轮与两条历史的 revision 写失败，证明历史、去重和轮次均不落盘，重试成功且不重新调用模型。
- 已学reply/format仅记可回看标志；工具Tab沿用历史已验证事实并提供按runId选择旧尝试，不把旧结果当新尝试完成。
- 迟到bind的 revoke 单测最初夹具错误识别HTTP方法，按真实 `/revoke` 路径修复后3种竞争分支全部通过。

未解决验证失败：无。未运行真实付费供应商、旧发布脚本、桌面键鼠或n03动画/奖励验收；未推送。

## 2026-09-24 定向返修：generic 通关目录

- 接收基线：`ab3211b4efa03418efa56a46b88011aaae007aa6`，已合入 n03 候选 `14a0810c0433a50a771220163fe3ee54fa5ab71d`。
- 修复/用例提交：`ffc46510e83ac0361ca2fa3e3c5f7b4b8849860b`。目录完成标记按 progress 中的 `level.id` 判断，修正把 `authoring.view.kind` 当作关卡 ID 的语义错误；图形/generic 分流保持原实现。
- 在既有 `running edits cannot replace the tested snapshot; repeated reports and old replay leave next draft intact` 中新增通关后打开目录并断言该关卡“已通关 · 可重玩”。原固定发送快照、评测 ID 去重、下一关草稿保护及仅一次请求断言均保留；没有 n03 DOM 选择器改动。
- 已提交源码后执行：`WORKSPACE_EVIDENCE_DIR=docs/work-products/blue-white-progressive-ui/n02/repair pnpm exec playwright test -c apps/web/tests/e2e/playwright.config.ts -g 'running edits cannot replace'`。PowerShell 以 `$env:WORKSPACE_EVIDENCE_DIR` 设置环境变量。运行时 HEAD 精确为上述修复提交且源码树干净；结果 **1 passed / 0 failed**，4.7 秒。后续提交仅补本节、handoff 和证据，不改被测源码。
- [执行日志](repair/browser-test.txt)、[1440×1000 视口完整页面截图](repair/browser-evaluation-fixed-snapshot.png)。截图已目视确认目录标记正确，下一关开放；完整页面高度为 1804px。
- `git diff --check` 通过。此次仅运行授权代表路径，未重跑全矩阵或声明 g01 通过。Playwright 已退出；检查 5174 无监听，未发现命令行含此工作树的 Node/Chrome 测试进程。