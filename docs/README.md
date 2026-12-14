# 文档索引

2026-12-14 整理。这里只保留现行文档。历次交付的过程记录（计划包、交接单、执行日志、验收报告）、动工前的架构设计稿和桌面版发布说明都已删除，需要时从 git 历史里找：`main` 分支的第一次提交（`b864570`）里有它们的全部 md 文件。

内容冲突时，以日期新的为准；现在最新的是 `plans/browser-only/` 下的三份文档（2026-12-14）。

## 要做什么、做到哪了

| 文档 | 内容 |
| --- | --- |
| [纯网页版实施计划](plans/browser-only/implementation-plan.md) | 现行计划：目标、现状调研、目标架构、14 个阶段、已确认的决定、**进度记录** |
| [可行性调研](plans/browser-only/feasibility.md) | 为什么可行；模型服务商的 CORS 实测；风险与对策 |
| [后续关卡重新设计](plans/browser-only/later-levels.md) | 第 6–11 关相对旧设计改了什么、为什么 |

## 课程

| 文档 | 内容 |
| --- | --- |
| [课程主线](curriculum.md) | 目标、十一关、设计原则、构建方式、体验模式、毕业 |
| [评测设计](evaluation.md) | 通关规则、运行上限与故障、不防作弊 |
| [levels/](levels/) | 每关一份。01–05 描述已实现的行为；06–11 是已确认的设计，开工前还要写关卡细案 |
| [../CONTEXT.md](../CONTEXT.md) | 术语表 |

## 规范

| 文档 | 内容 |
| --- | --- |
| [学习体验规范](plans/learner-experience/standards.md) | 学习者看到的用语（术语表）、教学内容的写法、哪些信息不给学习者看 |
| [视觉与交互规范](plans/ui-refresh-b/visual-spec.md) | 颜色、字号、间距、组件和布局的现行规则，数值以 `apps/web/src/styles/tokens.css` 为准 |

## 决定记录

[adr/](adr/)：0001 探索式学习；0002 外部能力的接入范围；0003 浏览器加后端（已被 0005 取代）；0004 关卡包与可组合的运行内核；0005 只在浏览器里运行。

## 背景资料

| 文档 | 内容 |
| --- | --- |
| [research/level-01-model-providers.md](research/level-01-model-providers.md) | 第一关选模型服务商时的资料核查 |
| [research/level-03-webpage-reading.md](research/level-03-webpage-reading.md) | 第三关网页读取的调研 |
| [research/level-04-*.md](research/) | 第四关的上下文容量、文档选择、工具结果消息 |
| [research/pi-harness/](research/pi-harness/) | 2026-09 对 pi（一个开源 Agent harness）的源码调研。事实部分可以参考；其中关于课程路线的结论已经被后来的决定取代 |
| [0.4.0 界面改版记录](plans/ui-refresh-b/implementation-plan.md) | 改版每个阶段改了什么、保留了什么、已知遗留。修旧验收脚本时用得上 |
| [学习体验问题清单](plans/learner-experience/problem-list.md)及两份附录 | 2026-11 试玩发现的问题和处理计划 |
| [新用户首次体验走查（2026-12-01）](plans/learner-experience/first-run-walkthrough-2026-12-01.md) | H1–H4 已处理；中、低优先级的问题还没处理，是现成的待办 |

## 代码旁边的说明

`apps/*/README.md`、`packages/*/README.md`、`tests/integration/README.md` 写于各模块最初交付时，里面有当时的施工编号（N01、G01 等），部分内容已经过时。它们会在纯网页版迁移到对应模块时重写；在那之前，以代码为准。
