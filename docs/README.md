# 文档索引

2026-12-14 整理。这里只保留现行文档。历次交付的过程记录（计划包、交接单、执行日志、验收报告）、动工前的架构设计稿和桌面版发布说明都已删除，需要时从 git 历史里找：`main` 分支的第一次提交（`b864570`）里有它们的全部 md 文件。

内容冲突时，以日期新的为准；现在最新的是 `plans/browser-only/` 下的文档和[架构说明](architecture.md)（2026-12-15）。

## 要做什么、做到哪了

| 文档 | 内容 |
| --- | --- |
| [开发说明](development.md) | 要改代码的人从这里开始：读哪几份、有哪些约定、怎么运行和检查、目录 |
| [GitHub 自动部署到 EdgeOne](deploy-edgeone.md) | 主站、Python 沙箱、域名与证书、上线检查和更新 |
| [纯网页版实施计划](plans/browser-only/implementation-plan.md) | 现行计划：目标、现状调研、目标架构、14 个阶段、已确认的决定、**进度记录** |
| [待决定的事项](plans/browser-only/open-questions.md) | 需要项目负责人拿主意的事。现在没有 |
| [可行性调研](plans/browser-only/feasibility.md) | 为什么可行；模型服务商的 CORS 实测；风险与对策 |
| [主线设定：AI 驿站](plans/browser-only/storyline.md) | 十一关的剧情、员工、台词规矩、形象素材要求 |
| [第 1–5 关换主线的细案](plans/browser-only/levels-01-05-storyline-spec.md) | 已确认（2026-12-16）：前五关换成驿站主线后的题面、五份资料、台词 |
| [第一关新形式细案](plans/browser-only/level-01-redesign-spec.md) | 已做完（2026-12-17）：剧情、教学、任务合成一条线。后面各关照着改 |
| [第 2–4 关新形式细案](plans/browser-only/levels-02-04-redesign-spec.md) | 已确认（2026-12-17）：每关先导入、看员工出事，再一个任务补一样，前后对照；剧情任务、来信、步骤、台词、演示、旧教学去向 |
| [第四关新细案](plans/browser-only/level-04-redesign-spec.md) | 又换了组件（2026-12-23）：“本轮新增上下文”只放东西，往里加的是“更新本轮上下文”，任务 1 从 13 步变 12 步。上一回（2026-12-22，题库 11.0.0）：“历史回传”改成“本轮新增上下文”，前两个任务合成“看完再回”，信写成人话，没讲过的接口先不露出来，第五、六关跟着改；回信不核对“20 克”；新写的三封信在本机用真模型试过，九遍全过。上一版（资料互相引用，六件都按建议）2026-12-21 确认，代码已做（题库 9.0.0），和那一版不一样的地方记在实施计划里。取代第 2–4 关新形式细案的第五节 |
| [引导改成页面内弹窗](plans/browser-only/guide-popups-spec.md) | 已确认（2026-12-22），已做完：不默认填 DeepSeek、逐栏介绍、“看这里”气泡、Agent 和 JSON 卡片、完成弹窗点一下就走 |
| [第 5–8 关新形式细案](plans/browser-only/levels-05-08-redesign-spec.md) | 已确认（2026-12-17）：会话关换成右边引导，每个任务先看她出事再补上；任务、步骤、台词改法、旧教学去向、开工顺序 |
| [第六关细案](plans/browser-only/level-06-spec.md) | 已实现：为什么这样设计、三份资料、台词、用量推算。现在的行为看 `levels/06` |
| [第六关新细案](plans/browser-only/level-06-redesign-spec.md) | 已实现（2026-12-21 确认，九件都按建议；同一天写完代码，还没用真实模型跑过）：换了模型教学窗口就不准，改成资料拆成十三小份、她一份份读到真实用量过线为止；检查用量挪到每次叫模型之前；一趟的次数放宽；任务和引导、数值和花费、第十关的同类问题、要改的地方、用真模型在本地验的步骤。取代第 5–8 关新形式细案的第五节。2026-12-21 说了开工，代码另开任务做 |
| [第六关校准记录](plans/browser-only/phase7-checklist.md) | 用真实模型量到的用量，和据此改了什么 |
| [第七关细案](plans/browser-only/level-07-spec.md) | 已确认（2026-12-16）：任务换成驿站的事、两份示例 Skill、判定、界面、台词；四件事都按建议做 |
| [第八关细案](plans/browser-only/level-08-spec.md) | 已确认（2026-12-17）：员工记住站长的工作习惯、“长期记忆”组件、三个记忆工具、判定、界面、台词；五件事都按建议做 |
| [第九关细案](plans/browser-only/level-09-spec.md) | 已确认（2026-12-19）：修驿站的派件程序，先给看和改的工具，再演出事、装门禁；项目文件、两个错、权限策略的接法、任务、台词、判定；九件事都按建议做 |
| [第十关细案](plans/browser-only/level-10-spec.md) | 已确认（2026-12-19）：年底忙不过来，招帮手读三本意见簿、分头改程序；帮手名册和帮手卡、派活、并行、没办成、工作副本和合并、帮手的门禁；任务、台词、判定；九件事都按建议做。2026-12-24 起去掉了帮手名册，接线页和引导以上面第六到第十一关那份为准 |
| [第十一关细案](plans/browser-only/level-11-spec.md) | 已确认（2026-12-19，九件都按推荐）：周年庆，上午交代规矩、下午换新对话接着修，没人在旁边，换三个分站的题 3 次 2 过；五份题、判定 8 条、彩排、毕业页和自由试运行 |
| [后续关卡重新设计](plans/browser-only/later-levels.md) | 第 6–11 关相对旧设计改了什么、为什么 |

## 代码怎么组织

[架构说明](architecture.md)：整体结构、一次运行怎么走、启动、包之间的依赖、数据存在哪、安全。

## 课程

| 文档 | 内容 |
| --- | --- |
| [课程主线](curriculum.md) | 目标、十一关、设计原则、构建方式、体验模式、毕业 |
| [评测设计](evaluation.md) | 通关规则、运行上限与故障、不防作弊 |
| [levels/](levels/) | 每关一份。01–06 描述已实现的行为；07–11 是已确认的设计，开工前还要写关卡细案 |
| [../CONTEXT.md](../CONTEXT.md) | 术语表 |

## 规范

| 文档 | 内容 |
| --- | --- |
| [学习体验规范](plans/learner-experience/standards.md) | 学习者看到的用语（术语表）、教学内容的写法、哪些信息不给学习者看 |
| [体验优化访谈记录](plans/learner-experience/experience-interview.md) | 项目负责人提的体验问题和已定的事（2026-12-17 起） |
| [初学者走查怎么做](plans/learner-experience/walkthrough-method.md) | 给接手走查的人：同一位初学者从首页走到毕业，全程录像、只查不改，怎么准备、怎么核对、清单怎么写，负责人定过哪些不算毛病。[给初学者的交代](plans/learner-experience/walkthrough-brief.md)是现成的模板，工具在 `scripts/walkthrough/` |
| [第五关起换成前四关那张画布](plans/learner-experience/session-canvas-spec.md) | 第四、五关做完了（2026-12-23）：第五关的接线页换成同一张画布，新组件自己拿；旧的“本轮新增上下文”换成只放东西的同名组件和“更新本轮上下文”，第四关一起改；整页怎么摆、引导写短的新旧对照、怎么算接对、第六到十一关怎么往后推；有样图，分五步做 |
| [第六到第十一关跟着前五关改哪些](plans/learner-experience/later-levels-spec.md) | 已定（2026-12-23），第 1 到 6 步做完了（2026-12-24）：先重排会话页，再做第六到第十一关，分七步；第六关的压缩换成四样组件，压缩完接着转；第六关动手时要试的清单；和 Pi、Codex、Claude Code 逐条比 |
| [第六关的页面](plans/learner-experience/level-06-canvas-spec.md) | 已实现（2026-12-24，还没用真实模型跑过，画面没看过），任务书里的细案乙：引导新旧对照、四样组件的介绍、卡住了给多少、十六种接错的真的会怎样和怎么说、双击打开什么、“整理”以后怎么摆；有十一张真页面的样图 |
| [第六到第十一关的任务书](plans/learner-experience/later-levels-tasks.md) | 给云端动手的人：可以开工了，从第 1 步连着做到第 6 步，每一步看哪份细案，共同约定（2026-12-24） |
| [模块的任务书](plans/learner-experience/modules-tasks.md) | 给云端动手的人：做同一件事的几样组件收成一个模块，双击进到里面，分四批做；引导怎么带着收、怎么带着进，各关的步骤写什么 |
| [第七轮走查：定下来要改的](plans/learner-experience/walk-7-fixes.md) | 给动手的人：第一到第十关走查出来的 29 条，每条以前怎样、改成了什么、在哪个文件；最后一节是重看的结果，都改完了 |
| [第八轮走查：定下来要改的](plans/learner-experience/walk-8-fixes.md) | 给动手的人：十一关演示从头到尾走查出来的 17 条，分五份改；“整理”在第三关画布开始乱的时候提一次。2026-12-27 都改好了 |
| [第十四轮初学者走查与修改](plans/learner-experience/walk-14-fixes.md) | 两位初学者分别使用免 Key 体验和 DeepSeek 正式模式，独立走一遍课程。记录 79 条修改的前后差别和核对结果，另列 8 条保留原样的决定 |
| [第九轮走查：定下来要改的](plans/learner-experience/walk-9-fixes.md) | 给动手的人：同一位初学者走完十一关演示，查出 20 条，改 13 条，加上去掉第十一关结尾的通关小窗、“帮我做”真的做给他看，分五份改。2026-12-27 都改好了 |
| [第十一关换新画布](plans/learner-experience/level-11-canvas-spec.md) | 短细案：换上新画布，删老接线页，换掉老说法，补六处毛病。附录是引导全文。都做完了，用真的模型从头跑到了毕业，走出来的六处毛病也改了 |
| [第十关讲清只拿结果、导入不许跳过、真实产品怎么看](plans/learner-experience/real-products-and-level-10-spec.md) | 三件一起补的细案：第十关的新对照窗；去掉“跳过导入”“跳过这一步”；每关一个按钮，讲真实产品怎么做，附原文链接。三件都做完了（2026-12-26） |
| [会话页怎么重排](plans/learner-experience/session-page-spec.md) | 做完了（2026-12-24），任务书里的细案甲：第五到第十一关共用的会话页分成几栏、每种东西长什么样、右边放什么、跑着的时候、对照、“看完了”才打勾；有十五张真页面的样图 |
| [员工形象提示词](plans/learner-experience/character-art-prompts.md) | 四个员工的标准图、动作和切图规格，生成图片时用 |
| [视觉与交互规范](plans/ui-refresh-b/visual-spec.md) | 颜色、字号、间距、组件和布局的现行规则，数值以 `apps/web/src/styles/tokens.css` 为准 |

## 决定记录

[adr/](adr/)：0001 探索式学习；0002 外部能力的接入范围；0003 浏览器加后端（已被 0005 取代）；0004 关卡包与可组合的运行内核；0005 只在浏览器里运行。

## 背景资料

| 文档 | 内容 |
| --- | --- |
| [research/level-01-model-providers.md](research/level-01-model-providers.md) | 第一关选模型服务商时的资料核查 |
| [research/thinking-mode.md](research/thinking-mode.md) | 各家思考模式的开关、强度、字段和传回要求 |
| [research/level-03-webpage-reading.md](research/level-03-webpage-reading.md) | 第三关网页读取的调研 |
| [research/level-04-*.md](research/) | 第四关的上下文容量、文档选择、工具结果消息 |
| [新用户首次体验走查（2026-12-01）](plans/learner-experience/first-run-walkthrough-2026-12-01.md) | H1–H4 已处理；中、低优先级的问题还没处理，是现成的待办 |

## 代码旁边的说明

每个模块目录下有自己的 README。它们是读代码写的，和代码不一致时以代码为准，并顺手改掉 README。

- `apps/web`，以及里面的 `src/local-backend`、`src/tutorials`；
- `packages/` 下的 `contracts`、`levels`、`capabilities`、`authoring`、`runtime`、`environments`、`evaluation`、`integrations`；
- `tests/`、`scripts/`、`scripts/tutorials/`。

