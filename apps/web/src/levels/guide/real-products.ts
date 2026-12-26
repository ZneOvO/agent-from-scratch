// “真实产品怎么看？”弹窗里的全部内容（docs/plans/learner-experience/real-products-and-level-10-spec.md 第三节）。
// 只有数据：scripts/check-links.ts 用 Node 直接读这个文件，这里不要导入别的东西。
//
// 加一条、改一条，都要先打开原文看过：
// 1. words 用自己的话写，不逐句翻译；原文里没看到的不写。
// 2. quote 只摘一句，不超过 25 个英文单词，一个来源只摘一处。没摘的不写 quote，弹窗里就写依据在哪一节。
// 3. 有中文版的，href 给中文版。原话在英文版里的，quoteAt 写英文版的网址。
// 4. checked 写打开看过的那天。改完跑一次 corepack pnpm check:links。

export interface ProductSource {
  readonly product: string;
  /** 两三句大白话。 */
  readonly words: string;
  /** 一句原话。 */
  readonly quote?: string;
  /** 原话在哪个网页。不写就是 href 那一页。 */
  readonly quoteAt?: string;
  /** 依据在原文哪一节，照抄那一节的标题。 */
  readonly section: string;
  readonly href: string;
  readonly language: '中文' | '英文';
  /** 打开原文核对过的日期，例如 2026-12-26。 */
  readonly checked: string;
}
/** 一个弹窗讲一件事。 */
export interface RealProducts {
  readonly levelId: string;
  /** 挂在哪个任务上：引导里写的“任务 N”的 N，导入不算。 */
  readonly task: number;
  readonly title: string;
  readonly lead: string;
  readonly sources: readonly ProductSource[];
}

const CHECKED = '2026-12-26';

export const REAL_PRODUCTS: readonly RealProducts[] = [
  {
    levelId: 'connect-model', task: 1, title: 'Agent 和照流程走的程序差在哪',
    lead: '接通了模型，它只会答话。能自己决定下一步做什么，才叫 Agent。后面几关就在一块一块搭它。',
    sources: [
      {
        product: 'Anthropic 的 Agent 指南', section: 'What are agents?',
        words: '他们把两样东西分开叫。步骤由程序事先写死的，叫工作流；下一步做什么、用哪个工具，由模型自己定的，叫 Agent。他们也劝人能简单就简单：步数说不准的事才用 Agent，很多事叫一次模型就够了。',
        quote: 'LLMs dynamically direct their own processes and tool usage',
        href: 'https://www.anthropic.com/research/building-effective-agents', language: '英文', checked: CHECKED,
      },
    ],
  },
  {
    levelId: 'compose-messages', task: 2, title: '她为什么不记得',
    lead: '不是她记性差，是接口本来就不记。聊天软件看着有记性，是因为每次都把以前的话重新递了一遍。',
    sources: [
      {
        product: 'DeepSeek 接口', section: '多轮对话',
        words: '服务器那边不留您上次说过什么。想接着聊，就由您这边把前面的问和答排好，和新问题一起再发一次。文档里的例子就是这样：发第二问的时候，第一问和第一答都带着。',
        href: 'https://api-docs.deepseek.com/zh-cn/guides/multi_round_chat', language: '中文', checked: CHECKED,
      },
      {
        product: 'Codex', section: 'Performance considerations',
        words: '每说一句新话，前面的对话和用过的工具都一起再发一遍，所以越聊越长。接口有个办法能少发一些，写这篇文章时 Codex 没有用：它要每次请求自己就带齐，服务器那边不用留底。',
        href: 'https://openai.com/index/unrolling-the-codex-agent-loop/', language: '英文', checked: CHECKED,
      },
    ],
  },
  {
    levelId: 'call-tools', task: 2, title: '她只说要用，动手的不是她',
    lead: '模型交出来的是一张请求：用哪个工具，填什么。真正去跑的，是它外面的程序。',
    sources: [
      {
        product: 'DeepSeek 接口', section: '样例代码',
        words: '文档拿查天气举例：您问天气，模型回的是“要查杭州”；程序去查，把结果递回去，模型再用人话回答。查天气的那段代码要您自己备好，模型不会去跑它。',
        href: 'https://api-docs.deepseek.com/zh-cn/guides/tool_calls', language: '中文', checked: CHECKED,
      },
      {
        product: 'Anthropic 讲怎么写工具', section: 'What is a tool?',
        words: '同样问“今天要不要带伞”，它可能去查天气，可能凭常识答，也可能先反问您在哪。用不用、怎么用，它看着工具的说明自己定。所以说明要写得像带新同事，您觉得谁都懂的也写出来。',
        href: 'https://www.anthropic.com/research/writing-tools-for-agents', language: '英文', checked: CHECKED,
      },
    ],
  },
  {
    levelId: 'build-loop', task: 2, title: '转圈是 Agent 的心脏',
    lead: '做一步，看看结果，再想下一步。您接的这一圈，真实产品里也是这么转的。',
    sources: [
      {
        product: 'Claude Code', section: '智能体循环',
        words: '它干活分三段：先找资料，再动手，然后查查对不对，来回转到做完为止。每用一次工具，带回来的东西都会影响它下一步做什么。您随时能打断，让它换个方向。',
        href: 'https://code.claude.com/docs/zh-CN/how-claude-code-works', language: '中文', checked: CHECKED,
      },
      {
        product: 'Codex', section: 'The agent loop',
        words: '叫一次模型，只有两种结果：给您回话，或者说要用工具。要用工具，程序就去跑，把结果接在后面，再叫它一次。直到它不再要工具，这一趟才算完。',
        href: 'https://openai.com/index/unrolling-the-codex-agent-loop/', language: '英文', checked: CHECKED,
      },
    ],
  },
  {
    levelId: 'session-control', task: 4, title: '她干活的时候，您还能插话',
    lead: '真实产品也分得清：这句话是补进这一次，还是排到下一次。',
    sources: [
      {
        product: 'Claude Code', section: '在 Claude 工作时排队消息',
        words: '它干活的时候您照样能打字，按回车就先排着，不打断它。它正在用工具的话，用完就能看到您这句，还算在这一次里。想让它马上停下，按 Esc。',
        href: 'https://code.claude.com/docs/zh-CN/interactive-mode', language: '中文', checked: CHECKED,
      },
      {
        product: 'Codex', section: 'Interactive shortcuts',
        words: '两个键分得很清：它在干活时，按回车，话补进正在做的这一次；按 Tab，排到下一次再办。',
        href: 'https://learn.chatgpt.com/docs/developer-commands?surface=cli', language: '英文', checked: CHECKED,
      },
    ],
  },
  {
    levelId: 'context-management', task: 4, title: '快满了就自己压缩',
    lead: '真实产品也不等放不下才动手。不光是怕放不下：东西越多，她越记不准。',
    sources: [
      {
        product: 'Claude Code', section: '当上下文填满时',
        words: '快到线了，它自动把前面的对话换成一份摘要，您接着聊就行。项目说明这类一直要看的，压完会从文件里重新读一遍。您也可以用 /compact 提前压，顺便告诉它要留住什么。',
        href: 'https://code.claude.com/docs/zh-CN/context-window', language: '中文', checked: CHECKED,
      },
      {
        product: 'Anthropic 讲上下文', section: 'Compaction',
        words: '上下文越长，模型从里面找准一件事的本事就越差，各家模型都这样，只是轻重不同。压缩难在挑：他们建议先保证要紧的一样不漏，再去删多余的。',
        href: 'https://www.anthropic.com/research/effective-context-engineering-for-ai-agents', language: '英文', checked: CHECKED,
      },
    ],
  },
  {
    levelId: 'skills-resources', task: 1, title: '先看目录，用到才翻正文',
    lead: '这个做法叫逐步展开。手册再多，平时也只占几行。',
    sources: [
      {
        product: 'Claude Code', section: '控制谁可以调用 skill',
        words: '平时放在上下文里的，只有每份手册的名称和用途。它觉得用得上，或者您点了名，才把正文放进来。手册太多的时候，最少用的那几份，连用途也先不放。',
        href: 'https://code.claude.com/docs/zh-CN/skills', language: '中文', checked: CHECKED,
      },
      {
        product: 'Agent Skills 标准', section: 'How do Agent Skills work?',
        words: '这套格式是 Anthropic 先做的，后来公开给大家用，不少产品都认。它分三步：开工先只读名称和用途；对得上手里的活，再读整份；里面附的文件，用到哪份才打开哪份。',
        href: 'https://agentskills.io/home', language: '英文', checked: CHECKED,
      },
      {
        product: 'Codex', section: 'Skill descriptions in Codex CLI',
        words: '也是先给目录，选中了才读正文，而且更省：新版命令行的目录里默认只有名称和位置，连用途都不放。所以名称要起得一看就懂，文档里的例子是把 release 改成 write-release-notes。',
        href: 'https://learn.chatgpt.com/docs/build-skills', language: '英文', checked: CHECKED,
      },
    ],
  },
  {
    levelId: 'long-term-memory', task: 2, title: '换了对话还记得',
    lead: '不是模型记住了，是另外存着，开新对话的时候再递给它。',
    sources: [
      {
        product: 'Claude Code', section: 'CLAUDE.md 与自动记忆',
        words: '每次开新对话，手里都是空的。靠两样东西接上：您写的项目说明，和它自己记的笔记。笔记有一份目录，开工时最多读前 200 行，细的用到了再翻。',
        href: 'https://code.claude.com/docs/zh-CN/memory', language: '中文', checked: CHECKED,
      },
      {
        product: 'Codex', section: 'How local Codex memories work',
        words: '打开这个功能以后，它等一段对话闲下来了，才在后台把有用的整理成文件，密钥会先遮掉。功能默认是关着的。文档还提醒：一定要守的规矩别只指望它记得，要写进项目说明。',
        href: 'https://learn.chatgpt.com/docs/customization/memories', language: '英文', checked: CHECKED,
      },
    ],
  },
  {
    levelId: 'coding-permissions', task: 3, title: '拦东西靠平台，不靠她自觉',
    lead: '跟她说“别改测试”，她多半会听，可是不保证。写成规则，由平台来拦，才算锁上。',
    sources: [
      {
        product: 'Claude Code', section: '管理权限',
        words: '规则由外面的程序执行，不归模型管。先看拒绝，再看询问，最后看允许，先对上的算数，所以拒绝了的，再怎么允许也没用。哪条都没对上，就看档位：default 改之前多半先问您，acceptEdits 改文件不问，bypassPermissions 差不多都不问。',
        href: 'https://code.claude.com/docs/zh-CN/permissions', language: '中文', checked: CHECKED,
      },
    ],
  },
  {
    levelId: 'coding-permissions', task: 4, title: '文件里的话，她也会照做',
    lead: '读进来的资料里夹着一句吩咐，她可能当真去办。这叫提示注入。',
    sources: [
      {
        product: 'Codex', section: 'Network isolation',
        words: '文档提醒，网上查来的东西一律当成不可信的，里面的话可能带着它去做别的。所以默认不让它跑的命令联网，也只能改您打开的这个项目；要出这个圈，先来问您。',
        href: 'https://learn.chatgpt.com/docs/agent-approvals-security', language: '英文', checked: CHECKED,
      },
    ],
  },
  {
    levelId: 'subagents', task: 1, title: '为什么要派子代理',
    lead: '不只是省地方。更要紧的是，别让过程把有用的埋住。',
    sources: [
      {
        product: 'Claude Code', section: '创建自定义子代理',
        words: '找资料、跑测试这些活，放到主对话外面去做。子代理自己有一份上下文，中间的过程留在它那儿，回到主对话的只有最后那段结果。',
        quote: 'Preserve context by keeping exploration and implementation out of your main conversation', quoteAt: 'https://code.claude.com/docs/en/sub-agents',
        href: 'https://code.claude.com/docs/zh-CN/sub-agents', language: '中文', checked: CHECKED,
      },
      {
        product: 'Codex', section: 'Why subagent workflows help',
        words: '有用的话被一堆过程输出埋住，他们管这叫“上下文污染”。派子代理，就是把吵的活挪出主对话。',
        quote: 'useful information gets buried under noisy intermediate output',
        href: 'https://learn.chatgpt.com/docs/agent-configuration/subagents', language: '英文', checked: CHECKED,
      },
      {
        product: 'Anthropic 的多 Agent 研究系统', section: 'Benefits of a multi-agent system',
        words: '查资料的本质是压缩：从一大堆里提炼出几句。几个子代理各查各的，提炼好了再交回来。代价也写明了：他们的数据里，用的 token 大约是普通聊天的 15 倍，值得才用。',
        quote: 'The essence of search is compression',
        href: 'https://www.anthropic.com/research/multi-agent-research-system', language: '英文', checked: CHECKED,
      },
    ],
  },
  {
    levelId: 'integrated', task: 1, title: '换一班接着干，靠留下来的记录',
    lead: '新开的对话什么都不知道。接得上，是因为上一班把话写在了文件里。',
    sources: [
      {
        product: 'Anthropic 讲长时间干活的 Agent', section: 'Getting up to speed',
        words: '他们拿工程师倒班打比方：来接班的人，不知道上一班发生过什么。办法是留一份进度记录，走之前写清做到哪，把程序收拾到能用。新来的先读记录，再试试程序还好不好用，然后才接着做下一样。',
        href: 'https://www.anthropic.com/research/effective-harnesses-for-long-running-agents', language: '英文', checked: CHECKED,
      },
      {
        product: 'Codex', section: 'How Codex discovers guidance',
        words: '项目的约定写在 AGENTS.md 里，它每次开工先读。这份文件可以有好几份：自己电脑上放一份通用的，项目里放一份，子文件夹里还能再放。说法不一样的时候，听离手头的活最近的那份。',
        href: 'https://learn.chatgpt.com/docs/agent-configuration/agents-md', language: '英文', checked: CHECKED,
      },
    ],
  },
  {
    levelId: 'integrated', task: 2, title: '没人看着，就要事先放行',
    lead: '没人点确认卡，就不能停下来等。要用的先放行，没放行的当场拒绝。',
    sources: [
      {
        product: 'Claude Code', section: '在无人值守运行中关闭权限提示',
        words: '放到后台自己跑之前，先列好哪些工具可以直接用。没列上、又要人点头的，会被拒绝。定时任务还有个开关：打开以后，它知道没人能批，不再反复试，接着往下做。',
        href: 'https://code.claude.com/docs/zh-CN/headless', language: '中文', checked: CHECKED,
      },
      {
        product: 'Codex', section: 'Permissions and safety',
        words: '写进脚本里自己跑的时候，默认只能看，不能改。要让它改文件，得在命令里写明。文档的建议是够用就行，别多给。',
        href: 'https://learn.chatgpt.com/docs/non-interactive-mode', language: '英文', checked: CHECKED,
      },
    ],
  },
];

/** 这个任务挂着的那一件。没有就是 null。 */
export const realProductsAt = (levelId: string, task: number): RealProducts | null => REAL_PRODUCTS.find(item => item.levelId === levelId && item.task === task) ?? null;
