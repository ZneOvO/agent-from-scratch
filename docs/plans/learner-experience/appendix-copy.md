# 附录 A：逐关文案问题

这份附录来自 2026-11-23 通读教学数据和任务文案的结果，配合[问题清单](problem-list.md)使用。它是线索，不是结论：改之前逐条再核对一次。

## 文件简称

| 简称 | 文件 |
|---|---|
| T | `apps/web/src/tutorials/catalog/tutorials.json` |
| CW | `apps/web/src/workspace/CanvasWorkbench.tsx` |
| CT | `apps/web/src/workspace/current-task.ts` |
| TK | `packages/levels/src/canvas-tasks.ts` |
| SC | `packages/levels/src/session-control.ts` |

下文中 `l1-intro-current` 这样的编号是 T 里的页面编号。B1、B2、B3 指页面正文的第 1、2、3 段，F 指文字步骤，NOTICE 指页面底部的提醒。

## 跨关问题

### 同一段文字显示两到三遍

规则在 `apps/web/src/tutorials/TutorialMedia.tsx:74-75`：页面正文和“查看完整文字步骤”都会显示。

- 15 个组件入门页的正文 B1–B3，和文字步骤逐字相同。
- 所有动图页里，每一帧的图注、图片替代文字和文字步骤是同一句。这句话在图下出现一次（“1/3 · …”），在文字步骤里再出现一次。
- 插图和视频的替代文字被直接当成图注显示，所以 15 处图注露出了内部 ID，例如“input.current 的真实端口与数据示例”。
- 视频图注还都带着“· 隔离示例”。

### 教程用英文端口名，画布显示中文端口名

- 画布的端口名在 `apps/web/src/editor/sharedcanvas/visual-model.ts:46`：文本、消息列表、工具请求、进入、再次执行、有请求、无请求。
- 教程写的却是“text 接 text”“repeat”“true/false”。
- 第五关的这些端口在上述文件里没有中文名，画布上直接显示英文：acknowledgement、revision、head、consumption、intent、supplements、empty、task。

### 关卡名不统一

| 关卡 | 工作台（CW:47）和教程 | 目录（manifest 标题和 `packages/levels/src/index.ts` 的 futureRoute） |
|---|---|---|
| 第一关 | 接通模型 | 连接模型 |
| 第二关 | 组装消息 | 组织消息 |
| 第四关 | 搭出循环 | 构建循环 |

### 可能已经不用的教学文字

`packages/levels/src` 里第 1–4 关的 markdown 教学和提示，看起来当前前端已经不用了：`client.getTeaching` 没有调用方。改之前先确认。第五关的会显示，位置在 `SessionWorkspace.tsx:297` 和 `SessionTaskCard.tsx`。

## 第一关 接通模型

### 页面顺序

**入门导览：**
1. 本轮用户消息：这次想问什么
2. LLM Call：向选定的模型提问
3. 实际输出：让本次结果有去处
4. 先完成一次教学，再做两道题
5. 连线决定消息去哪里

**更多教学：**
- 获取 API key：从官方入口开始 / 把 key 当作自己的钥匙 / key 与余额是两回事
- 配置模型连接（5 页）：保存连接 / 认准 API ID / 记住与导入的边界 / 两个 LLM 各选连接 / 配置保存与绑定分开看
- 拖入并连接：拖出就看见 / 同类型端口相接 / 明确删除
- 运行、阅读、评测：三个状态 / 沿本次证据回看

### 难懂的句子

| 位置 | 现在 | 改写方向 |
|---|---|---|
| l1-intro-current B2 | 教学时可以修改本轮消息；正式题会提供固定问题，按题面运行。 | 练习时可以自己改问题，正式题的问题是固定的。 |
| l1-intro-llm-call B1 | 调用你为这个实例选择的模型服务 | 去掉“实例”：把问题发给你选的模型，拿回回答。 |
| l1-intro-llm-call B3 | 本页只强调第一关的文本口。 | 删除。 |
| l1-intro-task B3 | 保持同一套方法，每题恰好一次完整模型调用，实际输出非空；两题分别运行、评测通过。 | 两道题各运行一次、点评测，都通过就过关。 |
| l1-intro-idea B2 | 评测核对本次完整调用和实际输出，不按精确句数或文风评分。 | 只看模型有没有答出来，不给文笔打分。 |
| l1-key-route B1 | 登录后的页面未核实；下图只是流程示意……公开资料核对：2026-11-02。 | 删掉核实说明，写成“登录 → API keys → 创建 → 复制保存”。 |
| l1-key-secret B1 | 演示使用无效示例值；阅读无需注册、充值或提交 key。 | 删除。 |
| l1-key-balance B1 | key 与余额是两回事，这里不承诺免费额度或固定价格。 | 正面说清楚：调用按用量扣费，要先充值，在哪里看余额。 |
| l1-connection-fields B1 | 保存先写配置再准备绑定；保存与绑定不请求模型。 | 保存不扣费，点运行才真正调用模型。 |
| l1-connection-preset B1 | 连接的高级参数与本实例输出上限、请求能力分别核对；运行才验证实际可用性，已绑定不等于调用成功。 | 填好后运行一次，能回答就说明配好了。 |
| l1-connection-preset F3 | 新组件默认8192；现有工作草稿首次可编辑时一次性升级低值，可撤销…… | 这是草稿迁移细节，删除。 |
| l1-run-details B1 | 查看所选 Run 的真实输入、输出和来源……旧 Run 的成功不能替代当前题的新结果。 | 换题后要重新运行。 |

### 术语和内部信息

- 图注露出 input.current、llm.call、output、input.current.text、output.text（l1-intro-* 和 l1-canvas-ports）。
- 出现 socket（l1-canvas-drag）。
- 出现实例、绑定、Run、证据、题面、“同方法 2/2”、模型 API ID，以及 401/402/429 这些错误码（l1-key-balance）。

### 顺序和缺失

- 入门导览从头到尾没提 API key。还没连接模型时，工作台的“查看这一步的教学”跳到 model-connection，而不是 get-api-key（CW:605）。所以没有 key 的人永远不会被引到获取 key 的那一页。
- 缺少这些解释：API 和 key 是什么，和聊天会员有什么不同；为什么要充值；token 和输出上限是什么；“LLM”是什么。
- 核心思想页放在最后一页，应该放第一页。
- 配置连接的 5 页里，大部分在讲边缘情况：加密重试、导入导出、A/B 复用、解绑。建议移到常见问题。

### 重复

- 3 个组件页的正文和文字步骤逐字相同。
- “绑定不等于调用成功”出现 3 次：l1-connection-fields、l1-connection-preset、l1-connection-status。
- 完成条件写在 4 处，措辞各不相同：l1-intro-task、l1-run-stages、TK:21,27、CT:8。

### 任务描述

- 引导卡默认的“下一步”是“运行只探索实际接线；阅读输出后，评测这一次已保存的结果。”（CW:598），看不懂。
- 完成要求里写着“运行结束、证据保存后评测本轮。”（CT:8）
- 缺一句明确的“先双击 LLM Call 填入 key”。

## 第二关 组装消息

### 页面顺序

**入门导览：**
1. 历史消息：把之前的对话带来
2. 系统提示：给本次调用通用要求
3. 消息组装：按角色排好再发送
4. 四轮积累条件，再验证三种输入
5. 模型只看到这次送入的消息

**更多教学：**
- 角色与消息组装：三种来源，一份有序消息 / 历史不是一段改写摘要
- 把真实问答加入历史：通过后，把这一问一答留下 / 教学历史与题面历史分开看
- 用 system 约束 JSON：把格式规则写进 system / 代码围栏也算多余内容
- 同方法适应新输入：条件从哪里来？/ 通用规则，不写死每题答案

### 难懂的句子

| 位置 | 现在 | 改写方向 |
|---|---|---|
| l2-intro-history B1 | 输出已有对话的 Message[]，保留 user、assistant 等角色和原顺序。 | 它装着之前你和模型各说了什么，按先后排好。 |
| l2-intro-history NOTICE | 本轮输入不是历史；自行编写的旧回复也不能当作前一次真实结果。 | 改成正面说法。 |
| l2-intro-system B2 | 亲手写入统一格式要求，字段值由题目条件决定。 | 给一个示例句。 |
| l2-intro-build B1 | 把 system、history 和本轮 currentInput 合成有序 messages。 | 用画布上的中文端口名。 |
| l2-intro-task B2 | 验收 3 题：保留 Python 的 3 次 / 30 分钟；改成 4 次 / 20 分钟；迁移到 SQL…… | 去掉“验收”“迁移”这类词。 |
| l2-intro-task B3 | 同图、通用规则不变……恰好三项非空 activities。 | 用同一张图回答三道题。 |
| l2-roles-wires B1 | system.prompt.text → messages.build.system；input.history.messages → history……不同时接两种消息输入。 | 改成“把系统提示接到消息组装的‘系统提示’口”这样的说法。 |
| l2-roles-history B1 | 也不只留一个脱离来源的摘要。 | 删除。 |
| l2-history-action B1 | 再点“将本次真实问答加入历史并进入下一轮”，应用追加这次实际 user 与 assistant | 按钮名太长，句子也要拆短。 |
| l2-history-sources B1 | 它们是题面材料，不是你刚刚运行出来的回复。切题后检查本次请求中的实际来源。 | 正式题的历史是题目给的。 |
| l2-json-fence B1 | 应用不会替你剥掉多余文字；"3" 与 3 不是同一类型。 | 先解释带引号的是文字，不带引号的是数字。 |

### 术语和内部信息

- 出现 Message[]、currentInput，以及整串点号路径，例如 l2-roles-wires F2 的“messages.build.messages 接到 llm.call.messages”。
- 出现字段名 goal、sessionsPerWeek、minutesPerSession、activities。
- 出现“隐式添加提示词”“Markdown 围栏”。
- 工作台里：
  - 目标写成“显式组织 system、history 和 current”（CW:48）。
  - 历史直接显示成 JSON 原文（CW:663,673）。
  - “本题预期值”显示原始 JSON（`apps/web/src/workspace/TaskReader.tsx:48`）。

### 顺序和缺失

- 核心思想“模型没有记忆”放在最后一页。
- 第 1 页就用了“角色”，到更多教学里才解释。
- 从没讲过 JSON 是什么。
- “加入历史”按钮先在任务页被提到，后面才讲它在哪里。

### 重复

- JSON 规则写了 6 处：l2-intro-task B3、l2-json-structure、l2-json-fence、TK:22、CT:18、CW:52。
- “不写死答案”写了 3 处：l2-intro-system NOTICE、l2-input-general B1 和 F1。

### 任务描述

- 四轮共用同一句目标。
- 加入历史的按钮藏在“教学输入与历史”弹窗里（CW:676），很难找。
- 完成要求“预设历史与本轮输入通过可见消息组装，保留角色与顺序”（TK:22）读起来像法律条文。

## 第三关 调用工具

### 页面顺序

**入门导览：**
1. 工具定义：把使用说明交给模型
2. Tool Use：执行模型提出的请求
3. 一次提出请求，一次读取网页
4. 模型提请求，程序才执行

**更多教学：**
- 说明工具用途和参数：告诉模型何时用、怎么用 / 工具声明只是说明书
- 连接定义、请求和执行：沿专用端口走完整链路 / 请求内已有名称、参数和 ID
- 查看真实工具结果：把真实结果接到实际输出 / URL 文本不是网页证据
- 换网页验证方法：同一工具链，两个网址 / 在工具结果处结束本关

### 难懂的句子

| 位置 | 现在 | 改写方向 |
|---|---|---|
| l3-intro-definition B1 | 描述 read_webpage 的用途、名称和参数 schema，输出 toolDefinitions。 | 写一份说明书，告诉模型有个读网页的工具，用它时要给网址。 |
| l3-intro-definition B3 | 并启用当前模型的 toolCalls 能力。 | 说清楚在哪里点。 |
| l3-intro-execute B2 | results 输出带来源和请求身份的真实结果。 | 改成学习者看得懂的说法，去掉“请求身份”。 |
| l3-intro-execute NOTICE | 普通 text 或一段网址不是 toolRequests；结果必须与原请求 ID 对应。 | 改成学习者看得懂的说法，去掉英文名和“请求 ID”。 |
| l3-intro-task B3 | 同一方法，每题一次完整模型调用、一个正确请求、一次成功网页读取 | 改成平常的话，去掉“同一方法”。 |
| l3-tool-declaration B1 | 声明是一份可调用函数说明……不是模型官网的搜索产品。 | 改成平常的话，去掉“可调用函数”。 |
| l3-tool-ports B1 | tools.define.tools → llm.call.tools；llm.call.toolRequests → tools.execute.toolRequests。 | 用画布上的中文组件名和端口名说怎么接。 |
| l3-result-details F4/F5 | 核对 success、tool_call_id 和来源 requestedUrl……片中网页正文来自隔离 fixture。 | 删掉开发细节。 |
| l3-result-proof B1 | 重定向后的来源信息也要留在结果中，并能对应原请求。 | 学习者没办法操作这件事，删除。 |
| l3-stop-at-result B1 | 不加第二个 LLM 总结；下一关才学习回传。 | 改成正面说法，并说明这样做的原因。 |

### 术语和内部信息

- 出现 schema、string、toolDefinitions、toolRequests、toolResults、toolCalls、arguments.url、request.id、tool_call_id、fixture、请求身份。
- 工具设置弹窗写着“共享声明：修改用途和 schema 会更新所有工具定义及使用 read_webpage 的绑定；单实例请求上限仍在该组件配置。”（CW:677）

### 顺序和缺失

- 前提“模型自己上不了网，只能提出请求，由程序去读”放在最后一页。
- 第 1 页就要求填 schema、string、必填，但没解释参数、字符串、必填是什么。

### 重复

- “确认工具不会读取网页”写了 4 次。
- “不加第二次总结”写了 5 次：l3-intro-task F3、l3-intro-idea B1 和 F3、l3-stop-at-result、CT:10。

### 任务描述

学习者没法照着做的要求：
- “保留来源与重定向证据”（CT:10）
- “调用关联一致”（TK:23）

## 第四关 搭出循环

### 页面顺序

**入门导览：**
1. 历史回传：带着完整结果回来
2. 是否有工具请求：决定下一步
3. 循环历史：下一次用上新消息
4. 三轮搭建，再处理两页与三页
5. 数据线传内容，执行线排顺序

**更多教学：**
- 读数据线和执行顺序：分别查看“数据”和“执行” / 有数据，还要轮到它执行
- 回传完整工具消息：保留完整响应与工具身份 / 第一轮结束在消息组
- 接判断与循环历史：第二轮继续原消息，不重读网页 / 第三轮接上真正的回边 / 一次节点可以执行多次
- 结束分支与停止：无请求出口才是正常结束 / 预算是护栏，不是循环次数
- 让同一回路适应两页和三页：页数变化，回路保持 / 卡片保留本次来源与类型

### 难懂的句子

| 位置 | 现在 | 改写方向 |
|---|---|---|
| l4-intro-append B1 | 第 1 轮开放：接收原 messages、完整 response 和真实 results，输出补齐后的 messages。 | 先说目的：把工具读到的内容交回给模型。 |
| l4-intro-append NOTICE | 请求 ID 与 tool_call_id 必须对应。 | 改成学习者看得懂的说法，或者删除。 |
| l4-intro-branch B2 | 圆口接工具请求；方形 enter 接执行。true / false 是执行出口，不传回复文本。 | 用画布上的中文端口名，先讲清两种口的区别。 |
| l4-intro-branch NOTICE | 数据就绪与轮到组件执行是两件事 | 放到讲完数据线和执行线之后再说。 |
| l4-intro-loop B2 | 首次进入 enter；工具执行和回传后，控制线接回 repeat，再由 next 继续。 | 用画布上的中文端口名，按步骤说怎么接。 |
| l4-intro-loop NOTICE | 必须接出真实用户回边 | 解释“回边”，或者换个说法。 |
| l4-intro-task B3 | 同回路真正经过回边，输出纯 JSON cards；来源完整，指定 answers 保留数字或布尔类型。 | 拆成几句平常话，格式要求交给检查器报错。 |
| l4-layers B1 | 执行视图显示控制端口，也可手动勾选；圆口传值，方口交接执行。 | 改成平常的话。 |
| l4-round-two B1 | 沿用原图中的唯一实际输出，把上一轮的 messages 输入改成模型 text。无请求时，判断的 false 交接给这个输出。 | 拆短，用中文端口名。 |
| l4-round-two F3 | 前面说本轮不读网页，F3 又写“有请求时……接回本轮用户消息的 enter”。 | 前后矛盾，要统一。 |
| l4-budget B1 | 预算耗尽不会补成答案；……不按固定次数跳过判断。 | 改成正面说法。 |
| l4-card-shape B1 | 每张卡有非空 title、notes、sourceUrl 及指定 answers…… | 这类格式要求交给检查器去报错。 |

### 术语和内部信息

- 出现整串路径，例如 l4-append-inputs F1 的“messages.build.messages（第 3 轮 history.loop.messages）接 append.messages”。
- 出现 branch.tools、history.loop.repeat、output.messages、Message[]。
- 工作台里：
  - “第二轮从 sourceRunId 读取……”（CT:19）
  - 直接显示来源 Run 的 ID（CT:20、`apps/web/src/workspace/loop-teaching.tsx:25`）。
  - 来源历史显示成原始 JSON（`TaskReader.tsx:22`）。
  - “本题预期值”把答案 JSON 直接显示出来（`TaskReader.tsx:48`）。

### 顺序和缺失

- 第 2 页就用了“圆口、方口”，到第 5 页才解释。
- 从没用平常话讲过“模型 → 工具 → 结果交回模型 → 模型再决定”这个循环为什么存在。第三关和第四关之间缺了这一步。

### 重复

- l4-intro-loop 和 l4-round-three 基本相同。
- l4-intro-idea、l4-exit、l4-two-kinds 基本相同。
- 轮次说明（`loop-teaching.tsx:6-8`）把专题页又讲了一遍。
- 预算数字写了 4 处。

### 任务描述

- 两道题的输入（TK:40-41）各是 400 多字的单段文字，中间夹着 JSON 模板和字段名。
- 第三轮的要求（CT:19）是一句约 150 字的长句。
- 第一轮提示“按数据依赖连接每步 next → enter”（`loop-teaching.tsx:6`）看不懂。

## 第五关 会话与运行控制

### 页面顺序

**入门导览：**
1. 新建与切换 A/B：准备两个会话
2. 会话保存：留下完整真实消息
3. 会话载入：把历史送进这次请求
4. 读取运行中补充：在原 Run 继续
5. 下一任务：本次正常结束后开始
6. A/B 各走五轮，确认已有作品
7. Session 留资料，Run 完成一次执行

**更多教学：**
- 创建与切换 A/B 会话：先准备两个独立会话 / 切换查看，不等于停止 / 当前内核的每个 LLM 各自配置
- 保存与显式载入：第二轮保存完整消息 / 第三轮把历史送进实际请求
- 向当前运行补充：补充在当前 Run 的边界生效 / 待处理与已生效分开看
- 排队下一任务：下一任务进入新的 Run / 模板不自动提交，排队不立即执行 / 异常结束后，队列保持暂停
- 停止、恢复与确认作品（7 页）：接回原 Run / 每个 Run 都有自己的预算 / 练习与自测保留同一组题目 / 题目和答案用同一题号对应 / 两道公开题原样保留 / 保持完整 JSON 和公开字段边界 / 只确认已有作品

### 难懂的句子

| 位置 | 现在 | 改写方向 |
|---|---|---|
| l5-intro-sessions B3 | 查看 B 不会停止 A 的活动 Run。 | 第 1 页时还没解释 Run 是什么，要先解释。 |
| l5-intro-save B2 | 保存后输出 acknowledgement 与 revision，并由 next 继续。 | 给端口起中文名，用平常话说保存后会发生什么。 |
| l5-intro-load B2 | head 提供保存头信息 | 给端口起中文名，或者不在入门里讲。 |
| l5-intro-supplements B1/B3 | 在允许的消费点读取已提交补充……用消费记录和 effectiveCallId 找到…… | 改成平常的话，去掉“消费点”和英文字段名。 |
| l5-intro-task B2/B3 | 在当前第五轮配置先跑前序 exercise……确认按钮不再生成。不能选第四轮练习替代。四题格式在更多教学。 | 拆成几步平常话。 |
| l5-intro-idea B1 | session.control 是最终奖励。 | 删除，或说清学完能得到什么。 |
| l5-model-instance B1 | 点击“配置模型 {节点 ID}” | 模板占位符直接显示给了学习者，要修复。 |
| l5-supplement-timing B1 | takeSupplements 在完整模型响应或工具批次之后消费，不打断半条响应…… | 改成平常的话。 |
| l5-recovery B1 | 不恢复旧执行栈。先处理活动、恢复或未保存成果，再在空闲时补读教学。 | 改成平常的话，去掉“执行栈”。 |
| l5-artifact-limits B3 | 长度按 Unicode code points：id≤64（字母数字开头……）……原始 JSON≤24000。 | 改成可以直接复制的格式模板。 |
| l5-public-questions B3 | 解析与自由题语义没有做完整自动验证。 | 这是免责声明，删除。 |
| l5-deliver B2 | 同配置可只修失败侧；改配置后两侧第五轮的前序与最终作品都需重验，旧记录保留。 | 拆成两句平常话。 |

### 术语和内部信息

- “Run”出现 62 次。
- 端口直接用英文名：acknowledgement、revision、head、consumption、effectiveCallId、intent、supplements、empty、task。
- 出现账本（`SessionTaskCard.tsx:27`）、消费点、内核、执行栈、节点 ID call/review、正则表达式（SC:142）。
- 第 5 轮任务卡直接列出原始限制（SC:163），例如：
  - “模型2–8/default6；工具每响应2、每Run4；模型120s/工具30s/Run600s；输出8192tokens；HTML2MiB”
  - “完整wire messages … code points：来自网页实测候选…未知窗口尚未验证”
- 帮助 4（SC:173）写着“高级实现使用 sessionRoundReference(实际继承方案, 当前轮) 生成参考”，下面还附了一整段 JSON（`SessionWorkspace.tsx:297`）。

### 顺序和缺失

- Session 和 Run 的定义在第 7 页，第 1 页就已经在用。
- 入门导览一次性预讲了第 2–5 轮才开放的组件端口。建议改成每轮开放时再讲。
- 缺少生活化的类比，例如“两个聊天窗口”“对话中途插一句话”“排队等下一件事”。

### 重复

- “不能用第四轮练习替代”写了 4 次。
- “提交不等于生效”“排队不等于执行”写了 4 次。
- 同一张任务卡（`SessionTaskCard.tsx:29`）里，lesson.observe 和 SESSION_ROUNDS.observation 几乎同义。例如第 3 轮的“切换页面能看到历史，不代表它已发送”和“界面能看历史不等于模型收到历史”。
- 课程标签页的 markdown（SC:167）把任务卡的目标、操作、观察又写了一遍。

### 任务描述

- 目标写成“问句 + 断言”，例如“模型这次看到了哪些消息？保存记录必须由内核显式载入。”（SC:156）
- 接线说明写成“普通答复 → save → takeSupplements 的 empty 分支 → nextTask → finish…”（SC:158）
- 任务卡没有“下一步”，学习者要自己摸清课程、内核、会话三个标签页的先后顺序。

## 跨关要改的写法

1. **法条式的否定一个接一个。** 常见句式有“不……也不……”“不能……替代”“……不等于……”“……才……”。
   - 例：“预算耗尽不会补成答案；……不按固定次数跳过判断”（l4-budget）。
   - 例：“已绑定不等于调用成功”（l1-connection-preset）。
2. **每句都塞限定词。** 常见的有真实、实际、完整、本次、本轮、同次、身份。
   - 第五关“完整”出现 32 次，第四关“真实”出现 23 次，第一关“核对”出现 15 次。
   - 例：“带来源和请求身份的真实结果”（l3-intro-execute）。
3. **用代码路径代替动作。** 用点号 ID 加箭头来说怎么接线，例如 l2-roles-wires、l3-tool-ports、l4-append-inputs。
4. **写给维护者的话进了学习页。** 例如核实日期、“未验证”、“不承诺”、fixture、“隔离示例”、免责说明。
5. **用评审用的术语。**
   - 常见的有验收、题面、方法、证据、Run、公开题。
   - 还有用“·”拼成的状态串，例如“运行完成 · 完整证据尚未保存”（`current-task.ts:32`）、“此方法 1/2”（CW:637）。
   - 问题列表的诊断行显示成“code · nodeId · path”（CW:646）。
6. **结构问题。**
   - 核心思想总放在最后一页。
   - 组件页套用“它做什么 / 怎么使用 / 往哪里接”三段模板，后面再附一份逐字相同的文字步骤。
   - 格式规则写成了规格书。应该改成“给一段可以复制的格式要求，写错了由检查器报错”。
