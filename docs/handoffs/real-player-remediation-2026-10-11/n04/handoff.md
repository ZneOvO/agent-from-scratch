# n04 交接 · LOGIC-01 / UX-04

状态：节点实现与定向自验完成，交 g01 作集成版本处理及真实生产验收。依据已批准计划 v1.1.0；未使用真实模型、网页服务或凭据。

- 工作树：`C:/Users/23985/Documents/ChatGPT/.agent-learning-worktrees/real-player-n04`
- 分支：`codex/real-player-remediation-n04`
- 基线：`3abe9b1ffcbad4cc9f0c4e4feab54a144f37709d`
- 实现提交：`bde0a37c16757cc0204a733ba316346cca3c59e3`。本 handoff 与证据在其后的独立文档提交，最终 SHA 向 Manager 回报。
- 没有修改 WorkspaceApp、RunPanel、全局 CSS、根依赖、课程注册入口、主工作区或 Manager 状态。

## 实现与前后证据

原报告 source-report.txt 的 LOGIC-01 记录两个目标均被精确值拒绝；基线 schema 的 `value.trim().toLowerCase() === 'python'` 与该现象一致。本节点没有把历史报告改写为新规则通过证据。

共享 `hasPythonTopic` 使用已批准的 `/(^|[^a-z])python(?=$|[^a-z])/i`。共享规则和自然语言正反例用于 schema 错误、restrictions、教学正文、system 格式提示与三个提示层级。前端卡片及私有 judge 继续共用 `parseLearningPlan`。原文 goal 不转换、不裁剪后覆盖；JSON.parse、数字 3/30、恰好三项非空活动、额外字段不评分、第四轮同次回复评测均保持。

接受 Python、空白包围的 PYTHON、Python入门、有编程基础，学习 Python 并最终用于开发 Agent、学习Python3基础；拒绝空白、数字、null、Java、MontyPython、Pythonic。否定句“不要/不学习 Python”仍可通过主题标记检查，这是公开规则的限制，未宣称语义理解。机器证据及依赖摘要见 [rule-evidence.json](../../../work-products/real-player-remediation-2026-10-11/n04/rule-evidence.json)，可用同目录 verify-rules.ts 再生。

原 UX-04 根因是组件级 notice 成功字符串跨轮保留。现在当前 attempt 按 draftId/runId/sent.generation/teachingRound 查找；完整回复的保存提示从 complete、applied、conversation.sourceRunIds 推导。动作通知另带相同来源身份；旧内容读取、旧保存失败或成功不能覆盖新 Run 的反馈和消息视图。保存 false 与抛错均给明确重试文字；重复点击用本地 in-flight 去重，持久化仍以 CAS、messageId/sourceRunIds 幂等。追加还拒绝空白回复与旧教学轮。JSON 错误和完整回复是否可入历史分别判断。

## 验收矩阵

| 项目 | 证据 / 结果 |
| --- | --- |
| 两个原报告目标 | compose.test 的 HTTP 编译→运行→私有 judge 路径，各一次测试适配器 dispatch 通过；请求与响应保留完整描述 |
| 公开规则一致 | rule-evidence.json 的 restrictions/teaching/instruction/allHints/cardAndJudge 五项均 true |
| 其他字段、围栏、缺项与部分回复 | 原 compose 测试继续通过，不修补或转换 JSON |
| 第三轮仍只有旧历史4条 | [third-reply-unsaved.png](../../../work-products/real-player-remediation-2026-10-11/n04/N08/third-reply-unsaved.png) 明示当前回复未加入；点击后总数6，推进第四轮 |
| 四轮与同次评测 | n08 四次请求消息数 2/4/6/8；第四轮额外调用0；[plan-completed.png](../../../work-products/real-player-remediation-2026-10-11/n04/N08/plan-completed.png) 显示 Python入门及正式通过 |
| 手动重复/失败 | 新 React + 实际 IndexedDB 测试覆盖快速重复点击、CAS false、存储抛错、重试恰增一对；浏览器注入 QuotaExceededError 后原页重试成功，模型调用数不增加 |
| 新Run、回退、旧Promise | 新 React 测试覆盖迟到成功/失败、generation变化；旧成功不 adopt 新上下文；n08 回退后generation=1，历史2条，旧尝试8条保留 |
| 自动历史 | n08 验证未来生效、不回填旧通过回复、完整错误JSON可加入、部分/断连不加入、开关不调用模型 |
| 旧成绩与失败记录 | store 测试保存带旧精确值 evaluator 内容的合成旧通过快照，重新打开后快照/进度逐字相同；旧“goal 应为 Python”失败诊断仍保留。n08 验证新通过快照在后续失败、回退和重载后不可变 |
| 原文保留 | schema 正例逐一断言 goal 不变；HTTP 断言输入/响应；React 断言历史保存原始输入；n08 原始回复与卡片同时可查 |

这些均为明确 test 来源的可控适配器证据；旧存档兼容测试含合成旧快照，不冒称读取了原玩家 profile。浏览器为 Chromium 153.0.8010.12、headless、1440及390/420窄屏，无桌面输入/焦点占用。已查看第三轮状态截图与计划卡片截图；1080p完整产品布局归 n06/g01。

## 命令与退出码

所有命令 cwd 为本节点工作树，pnpm 调用前将已准备的 toolchain/node_modules/.bin 加入 PATH。Node 24.19.0 / pnpm 11.19.0。

| 命令 | 最终结果 |
| --- | --- |
| `pnpm install --frozen-lockfile` | 0，无锁文件改动 |
| `pnpm exec vitest run packages/levels/tests/compose.test.ts apps/web/tests/store.test.ts apps/web/tests/compose-history.test.tsx` | 0，54/54，6.49秒 |
| `pnpm exec playwright test --config tests/integration/n08/e2e/playwright.config.ts` | 0，3/3，48.0秒 |
| 上述 Playwright 加 `--grep 'four real-module rounds'` | 0，1/1，27.3秒；补第三轮截图并使用最终教学文本构建 |
| `pnpm exec tsc --noEmit` | 0；首次因新测试把 typed object 直接赋给 JsonValue、使用 Testing Library 不支持的 exact 而退出1，均已按实际 schema/类型修正 |
| `pnpm exec eslint` 后接本实现提交的8个 TS/TSX文件 | 0（compose源文件、conversation、compose/store/history测试、n08 fixture/spec） |
| `pnpm exec tsx docs/work-products/real-player-remediation-2026-10-11/n04/verify-rules.ts` | 0 |
| `pnpm exec vite build` | 0，最终 JS index-CGs03t4x.js；保留既有大chunk提示 |
| `git diff --check` | 0 |

未运行全量 pnpm check；未作真实模型、网页工具请求（均0）。浏览器测试的 testedCommit 是测试时 HEAD 基线，实际包含本节点待提交变更；实现现已固定在上述 bde0a37 提交，rule-evidence.json 记录产品源文件 SHA256，不能把 testedCommit 字段理解为声称基线通过。

## 下游接口、版本和剩余工作

n06 可继续使用导出的 `currentComposeAttempt(draft, conversation)`，及既有 ComposeAttempt 的 runId、sent.generation、sent.teachingRound、complete、applied、conversation.sourceRunIds；当前状态段落带 aria-label 和对应 data 属性。通知不再是全局成功字符串，不应恢复以全局字符串判断保存完成。

g01 需在最终候选版本/修订记录中明确登记新的 compose Python 主题规则。本节点未并写总注册入口或改公开版本号；level/evaluator/guide/三个hint 的内容依赖摘要已按现有 dependency() 机制变化，完整值在 rule-evidence.json（当前 evaluator digest `3c28838c8c8629f4b7b0c6f148b03debccf249624058563c0f4d7b146f012a37`）。若 g01 选择提升 level/course/resource 版本，必须配套旧草稿可读/继续及旧 EvaluationSnapshot 保持原版本/内容的兼容检查，不直接改历史快照，不将过去失败重新计算为通过。

无需存储迁移；旧记录完整性及旧分数保持由现有不可变快照机制承担。真实供应商输出和正式生产候选验收仍交 g01；本节点不以测试适配器通关代替真实课程通关。没有已知 n04 功能失败；长历史布局和 Markdown 仍由 n06 负责。
