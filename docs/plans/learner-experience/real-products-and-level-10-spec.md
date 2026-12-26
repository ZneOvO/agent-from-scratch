# 三件一起补：第十关讲清“只拿结果”、导入不许跳过、真实产品怎么看

状态：**负责人 2026-12-26 看过，都照建议。三件都做完了。** 第三件是负责人提的，第二件是他改定的。第三件有一处改了：25 条里 21 条没有摘原话，写的是依据在原文哪一节，负责人 2026-12-26 看过，就这样。

## 零、结论

1. **第十关**现在只讲“上下文放不下”。补上更要紧的一层：帮手把过程留在自己那儿，她只拿结果。专门做一个窗口，把前后她手里的东西并排放给人看。
2. **先看她出错的那一段，一律不许跳过。** 第二到第十一关的“跳过导入”“跳过这一步”都去掉。
3. **每一关的讲解旁边放一个“真实产品怎么看？”按钮，** 点开是弹窗，写真实产品怎么做，附能点的原文链接。

步数、判定、评测、发给模型的话，都不动。

---

## 一、第十关：她只拿结果，过程留在帮手那儿

### 现在的毛病

演示里真跑的一次，同一封信：

| | 她自己读 | 帮手读 |
| --- | --- | --- |
| 她手里一共 | 21,102 token，放不下 | 1,984 token |
| 其中读回来的 | 约 18,800，三本原文，312 条意见 | 约 210，九行 |

差了十倍，页面却没讲：

- 对照窗打开先看到时间线和次数条，那是任务 2 才讲的。
- 最该看的“最后一次叫她，递过去的东西”折叠在最底下，只写“左边多出 2 段，右边多出 3 段”。
- 三本意见簿里连“花猫天天蹲在登记台上晒太阳”都有，客人要的只有九行。这么好的例子没用上。

![现在：最该看的折叠在最底下](prototypes/level10-context-now.webp)

### 改成什么

**1. 任务 1 的“对照”换成“她手里的东西”。**

![新的对照窗](prototypes/level10-context-compare.webp)

- 最上面一句话，两根一样比例的条，画着最多能放多少的线。
- 左边是导入那次最后递给她的：三本原文，一条一条，算进那三件事的标黄。先露几条，能展开看全。
- 右边是这次最后递给她的：帮手交回的，全文。
- 底下说那些原文去哪了，点“看帮手手里的”，看其中一个帮手的上下文。
- 时间线、次数条、各人的上下文那张表，挪到任务 2 的对照里，那时才讲并行。

**数字和条数都照记录算，不写死。** 真的模型可能只读了两本、自己压缩过、帮手交回一大段、有一本是她自己读的。有几本写几本；压缩过的，左边放那份摘要，写明“这是压缩过的”；帮手交回得长，就照实显示长，这也是一课。

**2. 导入多讲一层。** 讲解改成：

> 方案是上一关的。三本意见簿放在网页库里，一本九千多字，她用读网页的工具一本一本读。
>
> 读回来的每一页，都留在发给模型的消息里。客人只要每条线提得最多的三件事，可她手里堆着的是三百多条。先照现在的样子让她读。

问题清单第 ① 条：“三本书都得我自己读，上下文放不下”改成**“三本书全堆在我手里，放不下，要的那几行也埋在里头”**。

**3. 任务 1 的讲解。**

> 帮手就是子代理，也叫子 Agent：另一个员工，有自己的工牌、自己的工具、自己的上下文。
>
> 她把一件活写成派活单交出去。帮手自己读、自己数，三百多条都留在它手里，只交回要的那几行。**过程不进她的上下文，她只拿结果。**
>
> 帮手看不到您和她说过的话。反过来，帮手没写进结果的，她也不知道。所以派活单要写清要什么。
>
> 要配两处：“帮手”页写一张帮手卡，“工具定义”里加上“派发子代理”。

学到了：**“帮手自己读、自己想，过程留在它那儿，她只拿结果。上下文里少了没用的，有用的才不会被埋住。”**

**4. 任务 4 再点一次。** 分头改程序跑完，那一步底下加一句，照记录写，例如：“两个帮手一共读了 6 个文件、跑了 4 次测试，都留在它们那儿。她手里只多了两份交回的结果。”不加步骤。

**5. 随手查加一条，讲代价。** “什么时候不用派？”：帮手自己也要叫模型、也花 token；它没写进结果的，她看不到，您点帮手的名字能看。一两步就能做完的，她自己做更快。要翻一大堆、最后只要几句的，才值得派。

---

## 二、导入不许跳过

### 现在哪些能跳

| 跳过 | 在哪 | 以后 |
| --- | --- | --- |
| “跳过导入”，整段不做 | 第 2、3、4、7、9、10、11 关 | 去掉 |
| “跳过这一步”，先跑一次看她出错的 | 第 2 关任务 3，第 5 关任务 2 到 5，第 7 到第 10 关，第 11 关的彩排 | 去掉 |
| 第 8 关任务 4，“想自己在‘记忆’页改，这一步可以跳过” | 加 revise、forget 那一步 | 去掉，都要加 |
| 剧情窗口右上角的“跳过” | 每一关开头、结尾 | **留着**，引导最上面能重看 |
| 逐栏介绍的“不看了” | 第一次打开几个设置时 | **留着** |

能跳过是 2026-12-17 照细案定的，当时的理由是“不挡路、少花一两次模型调用”。负责人 2026-12-26 收回：要保证流程和体验完整。

### 去掉以后要守住的

- **不能把人卡死。** 这几次照旧不核对，她答成什么样都算跑过。连不上、中途断了的不算，写清“没跑成，再点一次”。
- 多花的模型调用：第 2 关 3 次，第 3、4 关各 1 次，第 5 关 4 次，第 7、8 关各 1 次，第 9 关 3 次，第 10 关 2 次，第 11 关彩排约 22 次。都是运行次数，第 5 关起一次运行会叫几次模型。
- 以前跳过过的旧进度作废就行，不能因为存着“跳过了”就卡住或者白屏。
- 第七轮走查刚加的“先跑的那次跳过了，没有可比的，这一步也跳过”那套，用不上了，一起删掉。提示里的“可以跳过”也删。

---

## 三、真实产品怎么看

### 样子

按钮放在任务标题右边，就是原来“跳过导入”的位置：

![按钮](prototypes/real-products-button.webp)

点开是弹窗：

![弹窗](prototypes/real-products-window.webp)

- 一个弹窗讲一件事，两三家。每家两三句大白话，一句很短的原话，一个原文链接，写明是中文还是英文。
- 链接在新标签页打开。弹窗最底下写核对日期，和“产品常更新，以原文为准”。
- **不是步骤，不打勾，不看也能往下走。** 做完的任务回头也能点。
- 随手查里同样的几条（第 6、9、10、11 关）改成打开同一个弹窗，不写两份。
- **原话只摘一句，别的用自己的话写。** 没在原文里看到的，不写。

### 每一关放什么

一关一件，第九、十一关各两件。原文 2026-12-26 都打开核对过。

| 关 | 放在哪个任务 | 讲什么 | 原文 |
| --- | --- | --- | --- |
| 1 | 任务 1 | Agent 和照流程走的程序差在哪：Agent 自己决定下一步做什么 | [Anthropic：Building effective agents](https://www.anthropic.com/research/building-effective-agents)（英文） |
| 2 | 任务 2 | 她为什么不记得：接口不记对话，每次都要把以前的话重新递一遍 | [DeepSeek：多轮对话](https://api-docs.deepseek.com/zh-cn/guides/multi_round_chat)（中文）、[OpenAI：Unrolling the Codex agent loop](https://openai.com/index/unrolling-the-codex-agent-loop/)（英文） |
| 3 | 任务 2 | 她只说要用工具，自己不动手：模型本身不执行函数 | [DeepSeek：工具调用](https://api-docs.deepseek.com/zh-cn/guides/tool_calls)（中文）、[Anthropic：Writing tools for agents](https://www.anthropic.com/research/writing-tools-for-agents)（英文） |
| 4 | 任务 2 | 循环就是 Agent 的心脏：做一步，看结果，再想下一步 | [Claude Code 如何工作](https://code.claude.com/docs/zh-CN/how-claude-code-works)（中文）、[OpenAI：Unrolling the Codex agent loop](https://openai.com/index/unrolling-the-codex-agent-loop/)（英文） |
| 5 | 任务 4 | 她干活时插一句、排一件：真的产品也有打断、补充、排队。Codex 里按回车是补进这一次，按 Tab 是排到下一次 | [Claude Code 交互模式](https://code.claude.com/docs/zh-CN/interactive-mode)（中文）、[Codex 命令](https://learn.chatgpt.com/docs/developer-commands?surface=cli)（英文） |
| 6 | 任务 4 | 快满了自己压缩；东西越多，越记不准 | [Claude Code 上下文窗口](https://code.claude.com/docs/zh-CN/context-window)（中文）、[Anthropic：Effective context engineering](https://www.anthropic.com/research/effective-context-engineering-for-ai-agents)（英文） |
| 7 | 任务 1 | 先只给目录，用到才翻正文，叫逐步展开 | [Claude Code：skills](https://code.claude.com/docs/zh-CN/skills)（中文）、[Agent Skills 标准](https://agentskills.io/home)（英文）、[Codex：skills](https://learn.chatgpt.com/docs/build-skills)（英文） |
| 8 | 任务 2 | 换了对话还记得：另外存着，开始时再递进来 | [Claude 如何记住您的项目](https://code.claude.com/docs/zh-CN/memory)（中文）、[Codex：Memories](https://learn.chatgpt.com/docs/customization/memories)（英文） |
| 9 | 任务 3 | 拦东西靠平台，不靠她自觉：先看拒绝，再看询问，最后看允许 | [Claude Code：权限](https://code.claude.com/docs/zh-CN/permissions)（中文） |
| 9 | 任务 4 | 文件里的话她也会照做，叫提示注入 | [Codex：审批和安全](https://learn.chatgpt.com/docs/agent-approvals-security)（英文） |
| 10 | 任务 1 | 为什么要派子代理（样图就是它） | [Claude Code：子代理](https://code.claude.com/docs/zh-CN/sub-agents)（中文）、[Codex：Subagents](https://learn.chatgpt.com/docs/agent-configuration/subagents)（英文）、[Anthropic：多 Agent 研究系统](https://www.anthropic.com/research/multi-agent-research-system)（英文） |
| 11 | 任务 1 | 换一班接着干，靠留下来的记录：像工程师倒班，新来的什么都不知道 | [Anthropic：Effective harnesses for long-running agents](https://www.anthropic.com/research/effective-harnesses-for-long-running-agents)（英文）、[Codex：AGENTS.md](https://learn.chatgpt.com/docs/agent-configuration/agents-md)（英文） |
| 11 | 任务 2 | 没人看着跑，要事先放行 | [Claude Code：无人值守运行](https://code.claude.com/docs/zh-CN/headless)（中文）、[Codex：非交互模式](https://learn.chatgpt.com/docs/non-interactive-mode)（英文） |

### 链接会变

核对时就碰上了：Codex 的文档从 `developers.openai.com` 搬到了 `learn.chatgpt.com`，Anthropic 的文章也换了地址。所以：

- 所有条目放在一个文件里，每条写着链接、语言、核对日期。
- 写一个小脚本，手动跑一次，挨个打开看还在不在、那句原话还在不在。不放进测试：测试不联网。
- 测试只看格式：都是 https，都有日期，原话不超过一句。

---

## 四、怎么做

三件，三个 PR。第十一关那个会话还在改引导，碰得到它的排在它后面：

| 编号 | 做什么 | 什么时候开始 |
| --- | --- | --- |
| 1 | 第十关的窗口和讲解 | 现在 |
| 2 | 真实产品怎么看 | 现在。按钮只放在任务上，“跳过导入”只在导入上，不会撞。随手查里第十、十一关那几条，等那两关的 PR 合了再换 |
| 3 | 不许跳过 | 第十一关第二个 PR 合了以后，和 2 一个会话 |

都合了以后，跑整套测试，再用真的模型走一遍第十、十一关。第十关的窗口要在真的模型上看过才算数：她未必读三本，帮手也未必只交回三行。

## 五、负责人定的四处

2026-12-26，四处都照建议。

| 编号 | 事 | 定了怎么做 |
| --- | --- | --- |
| a | 剧情窗口的“跳过”和逐栏介绍的“不看了” | 留着。剧情能重看，介绍是帮手，不算流程 |
| b | “真实产品怎么看？”按钮放在任务标题右边，一关一件 | 照样图 |
| c | 原话放英文，配中文解释；有中文版的链到中文版 | 照样图 |
| d | 上面那张表的选题 | 照表做，写的时候哪条原文撑不住就换，换了告诉您 |
