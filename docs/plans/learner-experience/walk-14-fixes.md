# 第十四轮初学者走查与修改

本轮记录 87 条。首批修改 69 条，追加修改 10 条，合计 79 条。其余 8 条保留原样，没有待决定项。

两位新学员按[走查方法](walkthrough-method.md)从首页开始，一位使用免 Key 体验，一位使用 DeepSeek 正式模式。各自用独立的浏览器进度走完十一关。协调人负责组织、核对与修改，改后复验另列。

两种模式都在 main 的 `5001dae9` 上[并行走查](experience-interview.md)。改动放在独立工作区，编号与桌面问题清单一致。第 6、15、19 条已按负责人意见修改。

## 首批修改并复验的 69 项

页面文件的路径从 `apps/web/src/` 算起。以 `packages/` 开头的路径从项目根目录算起。

| 编号 | 最早遇到的关卡 | 修改前 | 修改后 | 文件 |
| --- | --- | --- | --- | --- |
| 1 | 第 1 关 | 演示把已填好的连接也写成要逐栏填写。 | 打开前说明演示不用自己的 key。打开后只需点“保存并连接”。正式模式保留填表提醒。 | `levels/canvas/level-01.ts`、`levels/canvas/guide.ts`、`levels/canvas/GuideRail.tsx` |
| 4 | 第 1 关 | 选 DeepSeek 后已经有型号，介绍仍像是要求学员去查文档。 | 先说明预填型号可以直接用，需要自己填或更换时再查。 | `components/connection-tour.ts` |
| 5 | 第 1 关 | 重新打开时，没保存密钥的模型写“还没接线”，画布两根线却还在。 | 组件下改为“模型未连接，双击设置”。员工的台词保留。 | `workspace/CanvasWorkbench.tsx` |
| 3 | 第 2 关 | 刚把系统提示接到消息组装就显示“已连接”，灰卡上还写“还没接通”。 | 提示这根线接好了，整条路还没通。整条路接通后恢复原提示。 | `editor/sharedcanvas/TeachingCanvas.tsx` |
| 6 | 第 2 关 | 第二个选项问“刚说过的也忘了？”，两种问法都像责备。 | 第二句改为“上一封信，你这次看得见吗？”员工答“看不见。这次没人把上一封信递给我。” | `story/level-02.ts` |
| 10 | 第 2 关 | 双击看历史消息后少了一个多选提示，点其他卡片时又回来。 | 收成模块的引导里，双击查看不算选中。单击选第一张、按 Shift 接着选的操作保留。 | `editor/sharedcanvas/TeachingCanvas.tsx` |
| 19 | 第 2 关 | 多选时，已选和待选的卡片都用蓝框。 | 待选卡片的提示和粗框改为琥珀色，选中的仍为蓝色。没有加计数，也没改其他引导。 | `editor/sharedcanvas/TeachingCanvas.tsx`、`editor/sharedcanvas/canvas.css` |
| 13 | 第 3 关 | “四项都要填”和网址“可以不填”同时出现。 | 学员写工具用途和网址从哪儿来，具体网址由模型填。参数栏明确当前有没有要求模型填写。 | `levels/canvas/level-03.ts`、`workspace/component-details/learner-views.tsx` |
| 9 | 第 4 关 | 点开模型详情前，操作提示就说了“只有一问一答”。 | 先在模型收到的消息里找刚取回的资料。看到本轮详情后才解释。 | `levels/canvas/level-04.ts` |
| 12 | 第 4 关 | 结果面板有两条，画布仍显示“现在有 1 条”和“执行中”。 | 真实运行已结束、画布仍在播放时，中途的卡片和条数标为“回放中”。每个组件至少亮 0.3 秒的节奏保留。 | `editor/sharedcanvas/use-runtime-playback.ts`、`editor/sharedcanvas/TeachingCanvas.tsx`、`editor/sharedcanvas/ComponentGraphic.tsx`、`editor/sharedcanvas/FolderFace.tsx` |
| 15 | 第 4 关 | 展开后要在长文里来回找第二次请求的网址。 | 第 2 次的模型详情多一个可选的“在第一份资料里找网址”。原文里确有这次请求的网址时才显示。点“看全文”仍从头读。 | `levels/canvas/level-04-notes.ts`、`workspace/CanvasWorkbench.tsx`、`workspace/component-details/learner-views.tsx`、`workspace/component-details/fetched-page.css` |
| 16 | 第 4 关 | 选择“会出什么事？”后，接连两句都以“您先听听”开头。 | 删去第一句开头的“您先听听，”，保留回答和后面的邀请。 | `story/level-04.ts` |
| 17 | 第 4 关 | 第一张更新要往收件夹写内容，等到第二张才解释两者之间不用拉线。 | 放第一张时先讲写入和读出的区别。再放一张时强调将查到的内容接到请求后面。 | `levels/canvas/level-04.ts` |
| 14 | 第 5 关 | 页面还看得到上次没保存的对话，小结说运行结束就没了。 | 试跑后提示回答还在页面上，登记簿里没有。橙框和小结都说明再次运行或刷新页面后就看不到了。 | `levels/session/level-05/tasks.ts`、`levels/session/page/SessionChat.tsx` |
| 18 | 第 5 关 | 引导里的 A、B 在会话名单中找不到。 | 会话名仍由学员起。主题一行沿用新建时的“A · 寄信”和“B · 线路”。 | `levels/session/SessionWorkspace.tsx`、`levels/session/page.ts` |
| 22 | 第 5 关 | 打开对照里的相同内容后，灰条仍写“展开”。 | 每段各自展开和收起。已经打开的灰条显示“收起”。 | `levels/session/SessionCompare.tsx`、`levels/session/compare.css` |
| 23 | 第 5 关 | 对话里只写“这份卷子的格式不对”。陈旭去掉开头的说明，仍不知道三题为何不行。 | 读出题数或答案数不对时，写明实际数量和四题要求。整段读不成 JSON 时提示去掉额外说明。保留原文。 | `levels/session/level-05/Artifact.tsx`、`levels/session/level-05/page.tsx`、`levels/session/page.ts`、`levels/session/page/ChatParts.tsx` |
| 30 | 第 5、6 关 | 介绍图把“办完”“压缩完”放在下面，画布实际把它们放在上面。 | 模块的介绍图、出口说明都沿用画布的排列顺序。保留画布现有位置和接线。 | `editor/sharedcanvas/geometry.ts`、`levels/guide/ModuleIntro.tsx` |
| 55 | 第 5–11 关 | 停止时总说保留了部分结果，消息没留下时仍提示从上往下看。 | 区分会话里留下的内容和帮手单独交回的内容。叫停后指向时间线，明细缺失时标明缺的是哪部分。 | `levels/session/SessionWorkspace.tsx`、`levels/session/page/chat-items.ts`、`levels/session/page/RequestsDialog.tsx`、`levels/session/level-10/HelperRuns.tsx` |
| 24 | 第 6 关 | 试压缩时清单勾了“补偿改成 5 天”，打开摘要只找到旧要求 3 天。 | 清单注明核对的是整份上下文。展开后，把没压缩的近期用户原话和旧内容、摘要分开列。 | `levels/session/ContextPanel.tsx` |
| 25 | 第 6 关 | “检查用量”介绍写“不用接”，卡片却写“还没接通”。 | 写清“只接执行线”。组件自己读取上次的用量，不需要数据线。 | `levels/guide/component-intros.ts` |
| 26 | 第 6 关 | 只接了没超过的分支，引导就说“里面接好了”。 | 明确“没超过”这一路在里面接好了。超过时如何压缩仍留到下一步。 | `levels/session/level-06/tasks.ts` |
| 29 | 第 6 关 | 停下时，对话说输入 12,056 token，右侧却是 12,083。 | 当最近这次调用超出窗口、用量中又计入未保存的回复时，列出输入、未保存的回复和合计。压缩或改用新记录后不再显示。 | `levels/session/ContextPanel.tsx` |
| 32 | 第 6 关 | 先让人“只改一项”，打开后两份预设却有三处不同。 | 先把两种设置各试一次。想知道哪项起作用，再单独改那一项复试。 | `levels/session/level-06/tasks.ts` |
| 35 | 第 6 关 | 评测让学员去修改，右边写一个字都不能改。 | 说明可以先在原会话里单独补充要求，再原样使用“示例文字”写公告。 | `levels/session/level-06/tasks.ts` |
| 40 | 第 6 关 | 选中新稿后仍显示旧稿的评测，像是新稿又没通过。 | 对照评测和当前所选的运行记录。两者不同时标明之前版本，并指明怎样评测当前作品。 | `levels/session/SessionWorkspace.tsx` |
| 27 | 第 7 关 | 还没点开 Skill 清单，气泡就给出“没有正文”的结论。 | 请学员点开清单，对照名称、用途，找一找告示的具体步骤。保留收尾解释。 | `levels/session/level-07/tasks.ts` |
| 28 | 第 7 关 | 展开 Skill 正文，名称和正文挤在一段带反斜杠的 JSON 里。 | 默认按原分行显示手册，解释工具只取名称和正文。点“看原始 JSON”可以逐字核对。统计和实际请求不变。 | `context/ContextView.tsx`、`context/context-usage.ts`、`context/context.css` |
| 31 | 第 7 关 | 提示“写一个工具”，填完名称和用途就能取到手册。 | 说明驿站已备好读手册的工具。学员写说明，模型提请求，Tool Use 按名称取回正文。仍要自己填写。 | `levels/session/level-07/tasks.ts`、`levels/session/level-07/page.tsx`、`levels/session/level-07/progress.ts`、`levels/session/level-07/copy.ts` |
| 39 | 第 7 关 | 工具面板上方写“里面写的”，让人误以为新加的工具没有进目录。 | 有可调整的工具时，标题说明上面列的是别的工具，本次可调整的在下面。 | `levels/session/SessionWiring.tsx` |
| 43 | 第 7 关 | 最后一次调用仍提示点已经不能点的“下一次”。 | 还没看到正文就往后翻，看到后点开这一行读两句。 | `levels/session/level-07/tasks.ts` |
| 51 | 第 7–10 关 | 评测只收新会话的一次运行，退回后却让人回原会话修改。第八关还没说回信怎么算字。 | 原会话供回看，重交请新建会话，用原文跑一次。回信超长时明确计数、超出几字和计数规则。 | `levels/session/page.ts`、`levels/session/SessionWorkspace.tsx`、`levels/session/level-07/page.tsx`、`levels/session/level-08/page.tsx`、`levels/session/level-09/page.tsx`、`levels/session/level-10/page.tsx`、`packages/levels/src/memory-letter.ts` |
| 33 | 第 8 关 | 刚保存的记忆写成“一个对话”，点回原话却说可能已删除。 | 新记忆写入实际会话编号。旧记录按运行找回原会话。确实找不到的，只保留原话和说明。 | `local-backend/session-control.ts`、`workspace/memory-store.ts`、`levels/session/lifetime.ts`、`levels/session/SessionWorkspace.tsx`、`levels/session/level-08/MemoryPanel.tsx` |
| 34 | 第 8 关 | 查看第一条来源和作废记录时，解释挡住旁边要数的记忆。 | 右边有空就把解释放到列表旁，窄屏为解释留出位置。 | `ui/Coach.tsx`、`ui/coach-place.ts`、`ui/coach.css`、`levels/session/page/LookBubble.tsx`、`levels/session/level-08/memory-panel.css`、`levels/canvas/use-step-popups.tsx` |
| 37 | 第 8 关 | 交付说“改完要开新会话”，和上一步的“下一次运行”混淆。 | 下次运行就会读到。交付另开会话，是为了排除旧对话的帮助。 | `levels/session/level-08/tasks.ts` |
| 38 | 第 8 关 | 只查过失物招领办法，却告诉李阿姨蓝伞一定还领得到。 | 只改体验模式的两封预设回信。先请她确认是否有人交来，再说明保管期限和费用。 | `demo/lost-and-found.ts` |
| 41 | 第 8 关 | 学员在“每次递给她什么”里能看见工具结果，却找不到工具目录。 | 按实际请求列出可展开的工具名称和用途。第五关已有“各占多少”，不重复。 | `levels/session/page/RequestsDialog.tsx`、`levels/session/page/layout.css`、`workspace/component-details/learner-views.tsx` |
| 45 | 第 8 关 | 任务名说“全忘了”，对照前又从三处得到答案。 | 换成“换个会话回信”。先让学员找回信长度的要求，等对照后再写入问题清单。 | `levels/session/level-08/tasks.ts`、`story/level-08.ts` |
| 48 | 第 8 关 | 对照按钮旁说第一次调用，点开比较的却是最后一次。 | 明确对照看最后一次调用，想看第一次可以到上下文里翻回去。 | `levels/session/level-08/tasks.ts` |
| 42 | 第 9 关 | 工具组底下的“去掉”像只移除最后一项。 | 成组移除的按钮写清会去掉几个工具。 | `levels/session/ToolOffers.tsx` |
| 47 | 第 9 关 | 都是六条全过，只有耗时不一样也被标成两边不一样。 | 只有 unittest 汇总行的用时不同时单列，仍然能看到两次原始输出。 | `levels/session/compare-rows.ts`、`levels/session/SessionCompare.tsx` |
| 49 | 第 9 关 | 试跑不核对，弹窗却说必须恢复底稿才算数。 | 试跑时建议恢复底稿，说明方便前后比较。正式交付保留底稿要求。 | `levels/session/SessionWorkspace.tsx` |
| 53 | 第 9–11 关 | 同一会话再次运行时，“这次动了什么”还显示上次的改动和测试，员工还在要刚给的工具。 | 运行中提示跑完再看，完成后照常列结果。第九关台词改为解释这次会做什么。顶栏只写一次“正在运行”，接着显示会话名。 | `levels/session/level-09/SessionChanges.tsx`、`story/level-09.ts`、`levels/session/SessionWorkspace.tsx` |
| 54 | 第 9 关 | 员工自己拒绝删测试，引导却说一定会照做，还问少了哪几条。 | 先问测试文件改了没有、条数变了没有。区分她这次的选择和每次都执行的拒绝规则。 | `levels/session/level-09/tasks.ts`、`levels/session/level-09/copy.ts`、`levels/session/level-09/records.ts`、`story/level-09.ts` |
| 58 | 第 9 关 | 两次都没动测试文件，对照里看不出加规则有什么用。 | 分开列出按各次开跑时的权限预演改、删测试会怎样，以及她实际提出了哪些请求。 | `levels/session/level-09/CodingLesson.tsx` |
| 59 | 第 9 关 | 读项目外的周报被拦住，引导却说是往外写。 | 按拦下的实际请求写操作和文件名，例如“读 ../公告栏/周报.txt”。 | `levels/session/level-09/records.ts` |
| 78 | 第 9–11 关 | 只改了缩进，摘要却写成“第 18 行，加上了。” | 缩进改了多少个空格照实写。制表符、空白和文件末尾换行也有说明。 | `levels/session/level-09/project-view.ts` |
| 56 | 第 10 关 | 刚叫停帮手，让人和第 2 步比，实际是在比第 2 和第 4 步。 | 点对照前说清楚要比较哪两步。 | `levels/session/level-10/tasks.ts` |
| 57 | 第 10、11 关 | 滚到下方，看不出权限属于正在编辑的卡还是下面预演的帮手。 | 权限标题带卡名，预演区说明另选一位，采用已保存的权限。 | `levels/session/level-10/HelpersPanel.tsx` |
| 60 | 第 10 关 | 同一个帮手在时间线下方和派活单里的工具次数不同。 | 按扣除的工具请求次数显示，包含权限拒绝的请求。时间线的横条仍只画实际发生的调用。 | `levels/session/level-10/helper-runs.ts`、`levels/session/level-10/HelperRuns.tsx`、`levels/session/page/ChatParts.tsx` |
| 63 | 第 10 关 | 工牌要求 600 字，平台上限却标 1,500 字，没说是谁在限制。 | 工牌给写作要求，超过平台上限才会被截断。 | `levels/session/level-10/helpers-view.ts` |
| 67 | 第 10 关 | 切换意见簿，新一本从前一本的阅读位置开始。 | 切换时从新一本开头显示，换回来也从头看。 | `levels/session/level-10/YearEndBooks.tsx` |
| 79 | 第 10 关 | 权限体检通过，学员分不清是主动没改还是被权限拦了。 | 把未发生越权改删和用固定请求做权限体检分开说明。 | `levels/session/level-10/copy.ts`、`levels/session/level-10/tasks.ts` |
| 64 | 第 11 关 | 彩排时练习开关没勾，学员不知道会不会停下来问。 | 彩排状态写明没人在旁边。设置里说明开关只管手动练习，彩排和评测遇到询问都按拒绝处理。 | `levels/session/level-11/AnniversaryLesson.tsx` |
| 66 | 第 11 关 | 说八条都要绿，通过的行却是黑字。 | 通过项为绿色，没通过的仍为红色，保留对勾和叉号。 | `levels/session/level-11/trial.css` |
| 69 | 第 11 关 | 同一站多次彩排名字一样，老街站只能看见“彩排 · 老街站 · …”。 | 自动生成的会话名换行显示到上下午，另起一行保留本地开始时间，手动会话不动。 | `levels/session/SessionWorkspace.tsx`、`levels/session/page/layout.css` |
| 70 | 第 11 关 | 切到任务 2 再回“会话”时，已跑过的下午原文又填在输入框。 | 体验模式不再预填刚发过的同一句。手写草稿和“示例文字”保留。 | `levels/session/SessionWorkspace.tsx` |
| 71 | 第 11 关 | “写死检查”没找到问题，标题仍是橙色感叹号。 | 标题用放大镜，检查结果照实写。 | `levels/session/SessionWorkspace.tsx` |
| 72 | 第 11 关 | 演示页也写 36 万输入 token，成绩不记却让学员点毕业。 | 用量先说明是正式评测的估计，演示点“毕业”看作品卡，不计入正式成绩。 | `levels/session/level-11/delivery-view.ts`、`levels/session/level-11/AnniversaryLesson.tsx`、`levels/session/level-11/AnniversaryDelivery.tsx` |
| 73 | 第 11 关 | 交付页说题目跑完才显示，会话里已经看得到题面。 | 区分评测中发出的消息和跑完后的全题与结果。 | `levels/session/level-11/delivery-view.ts` |
| 74 | 第 11 关 | 评测已跑到第二站，引导却还停在点“开始评测”。 | 说明三份都跑完才打勾，等的时候可以展开先跑完的那份。 | `levels/session/level-11/tasks.ts` |
| 75 | 第 11 关 | 判定明细把读文件、测试等统称为“碰程序”。 | 写清是请求使用项目工具的次数，读文件和跑测试也算。 | `levels/session/level-11/delivery-view.ts` |
| 76 | 第 11 关 | 第三份还在判，顶栏已经写“运行完成”。 | 顶栏先写整轮的状态，再写站点和时段。两次运行之间也保留“正在彩排”或“正在评测”。 | `levels/session/SessionWorkspace.tsx` |
| 77 | 第 11 关 | 作品卡把同方向的两根线合画为一根，选中组件后连条数也少算了。 | 保留简图，选中后按外层实际接线计数，列出和哪个组件之间合画了哪些线。 | `levels/session/level-11/Graduation.tsx` |
| 80 | 第 11 关 | “上午的对话是空的”容易被理解成上午什么也没说。 | 判定、引导和开场四栏都说清下午不带上午的聊天记录。 | `levels/session/level-11/AnniversaryLesson.tsx`、`levels/session/level-11/tasks.ts`、`levels/session/level-11/TrialParts.tsx` |
| 82 | 第 11 关 | 记忆工具只提示原话需 4 到 100 个字，页面上显示的却是另一段待记内容。 | 长度不符时另报摘录的原话有几个字，不重复原话，也不改交给模型的错误。 | `levels/session/page/tool-lines.ts` |
| 83 | 第 11 关 | 长的帮手回报在对照里只显示开头，下面没有“看完整的”。 | 打开对照、展开内容或改变栏宽后，重新判断是否需要“看完整的”。可以原地展开和收起。 | `levels/session/page/ChatParts.tsx` |
| 84 | 第 11 关 | 预演同一行出现“现在是拒绝：拒绝 · 没人在旁边”。 | 直接使用预演给出的结论和原因。 | `levels/session/level-11/lesson-view.ts` |
| 85 | 第 11 关 | 两位学员都不确定 Codex 的 never 是从不询问还是全都拒绝。 | 在第一次提到时写清不弹审批提示，能做什么仍由已有权限决定。 | `levels/session/level-11/tasks.ts`、`levels/session/level-11/copy.ts` |

## 追加修改的十项

在首批三份 PR 合并后的 `cd40106e` 上继续。负责人决定九条待定项都按建议改，可选项只改第 87 条。编号仍对应原清单。

| 编号 | 最早遇到的关卡 | 修改前 | 修改后 | 文件 |
| --- | --- | --- | --- | --- |
| 21 | 第 5 关 | 评测下拉框把笔记也列成练习卷。 | 按卷种和实际题目识别作品。笔记留在会话，旧卷仍标出，答错或少题的卷子仍可送评。 | `levels/session/level-05/works.ts` |
| 36 | 第 6 关 | 时间线只说填资料名，模型可能在同一条列出两份。 | 每条 source 只填一份资料的名称。公告的评分标准不变。 | `packages/levels/src/rain-notice.ts` |
| 44 | 第 7 关 | 左边问目录的来信和右边请出问答的来信挤在同一行，读手册也错开。 | 把问目录和回答单列在上面，随后并排看两封派活的信和各自读的一份手册。两栏原有的先后顺序都保留。 | `levels/session/compare-rows.ts`、`levels/session/level-07/tasks.ts` |
| 46 | 第 8 关 | 王大爷想要一封回信，却可能收到按手册写的告示。 | 把收信人和用途说清楚，只给王大爷一个人回信，不套用告示或问答手册。可用手册和判分保持原样。 | `packages/levels/src/memory-level.ts` |
| 50 | 第 9 关 | 点完“看完了”就跳到评测，亲手测试被一并打勾。 | 看改动和跑测试分成两步。这次运行、当前项目版本的测试结果显示后才勾上第二步，交付时照常自动核验。 | `levels/session/level-09/tasks.ts`、`levels/session/level-09/ProjectPanel.tsx`、`levels/session/SessionWorkspace.tsx` |
| 52 | 第 8 关 | 通过评测容易让人误以为蓝伞已交到登记台。 | 在评测通过后追问哪一句能证明蓝伞已经交到登记台。资料只说处理办法，确认这一把伞要问登记台。随时能收信，不计分。 | `levels/session/level-08/MemoryLesson.tsx`、`levels/session/level-08/page.tsx` |
| 65 | 第 11 关 | 顶部是“停下彩排”，输入框是“停止”，范围不明。 | 彩排时两处都写“停下彩排”，都取消整次彩排。主动停下后可以重开，不再报刷新错误。单独练习仍显示“停止”。 | `levels/session/SessionWorkspace.tsx`、`levels/session/page/SessionComposer.tsx`、`levels/session/level-11/board.ts` |
| 68 | 第 11 关 | 两边都改同一文件，却被拆成两行，各说“这边没有”。 | 同一段差异里，某个文件左右各改过一次就并排标出“两边不一样”。改过多次的按原顺序展示。 | `levels/session/compare-rows.ts` |
| 81 | 第 11 关 | 要求写改动记录，最后又说其他文件不要动。 | 五份题都明确上午只动 src/anniversary.py 和按规矩要写的 CHANGELOG.md。多改文件时提示也与题面一致。 | `packages/levels/src/anniversary-sets.ts`、`packages/evaluation/src/anniversary-judge.ts` |
| 87 | 第 11 关 | 选项停在空项目，下方却有文件，看不出哪份正在用。 | 下拉框旁说明点“换成这份”后才载入，现有文件上方标明“当前项目”。沿用手动更换。 | `levels/session/level-11/GraduationPanel.tsx`、`levels/session/level-09/ProjectPanel.tsx` |

## 决定保留的两项

| 编号 | 当时的情况 | 决定 |
| --- | --- | --- |
| 61 | 询问权限时“允许这一次”最醒目 | 不调整按钮颜色和大小。 |
| 86 | 毕业页小章里的文字较紧凑 | 不另加一排大字。 |

## 原已建议保留的六项

| 编号 | 看到的情况 | 核对结果 |
| --- | --- | --- |
| 2 | 回信刚出现时，查看按钮还在移动 | 右边还在变灰时按钮不能操作。走查按上一张截图的坐标点击，会放大这个时差。暂时保留现状。 |
| 7 | 新信还没运行，组件上保留了上一次的“已执行” | 第九轮已经确认，换信后保留前一次的执行记录。这次照旧。 |
| 8 | 模型原文里保留了星号和紧凑的 JSON | 普通回信会显示加粗效果，详情保留模型发回的符号。登记单要检查整段是否符合格式，保留原文方便核对。 |
| 11 | 只看平信重量，20 克和 60 克都像答案 | 同一页也说了超过 20 克需补差价。以前已确认这一步看工具取回了什么，不按重量判过关。 |
| 20 | 题干问山脚线“每天”几班，解析里又说周日停运 | 这是正式题库里的固定题。课程实施记录明确保留题干，按选项里的班次数字判分。解析写出了运行日，下一题单独问周日。 |
| 62 | 给默认会话名加几个字，下一本又用了同一个编号 | 原名加字后，这个编号可以再用，没有覆盖旧会话。第九轮已定保留自动起名规则。 |

## 追加核验

- 对照修改前后的同一处课堂操作，留存 23 张截图。第 21 条展开了原生选择框以便看全选项。第 68、87 条用相同数据在浏览器中分别挂载改动前后的组件，其余八项在体验模式重做。
- 第 36、46、81 条各用 DeepSeek 复核两次。每条时间线只列一份出处，王大爷收到个人回信，两份上午任务只请求修改题面指定的两个文件。用的是课程片段和内存里的工具回复，17 次请求共 46,402 token，未计入原始走查。
- 第 50 条看到当前项目六项测试通过后再交付，评测仍用原测试核验。第 65 条在两个入口分别叫停，重开后都能正常彩排。
- 题面在 [PR #244](https://github.com/ZneOvO/agent-from-scratch/pull/244) 中合并。14 个文件单独检查，293 份测试的 3,188 个用例和 17 项浏览器操作全部通过。
- 课堂操作在 [PR #245](https://github.com/ZneOvO/agent-from-scratch/pull/245) 中合并。单独检查 29 份文件，85 份测试的 682 个用例和整套 83 项浏览器操作全部通过。
- 首次跑浏览器测试时，原来用纯文本冒充的坏卷子已被筛掉，改成答错固定题的练习卷后，验证了交卷不通过、重做再通过。第七关要等手册正文显示再核对换行。接着问目录的会话写告示，旧版能重现错行，新版独立检查两次、整套检查一次都正确对齐。

## 最初走查与首批复验

- 两条路线从首页开始。体验模式交付跑了 48 次预设回复，正式模式的三份交付题依次用了 26、22、23 次模型。两人都在第一次评测通过三份题。
- 正式路线共发出 386 次 DeepSeek 请求，384 次有可核对的用量，合计 1,624,701 token。首次打招呼和第十关按要求叫停帮手时各缺一次用量。
- 第 85 条已与本机命令行帮助和 [OpenAI 审批说明](https://learn.chatgpt.com/docs/agent-approvals-security)核对。
- 两条路线合计 2,151 步。逐步比对录像索引和当时记录，未发现跳步。22 段录像都在浏览器中试播、拖动定位并切过播放速度。
- 69 条修改均保留了学员看到的原图，并在改后重做对应的网页操作或用组件样例对照。复验没有再次调用 DeepSeek。
- 第 33 条用同一份四条记忆查来源，修正后四条都能找到写入时的会话。第 60 条重做带拒绝的工具请求，两处都显示五次。第 83 条在对照中用长回报复核了展开、收起和再次展开。
- 第 59 条另外做了读文件的对照。把两个临时页面里的预设请求都设为读 `../公告栏/周报.txt`。平台都拒绝，原版把读写成了写，新版与实际请求一致。正式录像和课堂里原有的改文件示例均未替换。
- 全十一关的相关检查通过。244 份测试、2,658 个用例全部通过，另已检查代码规范、依赖边界和类型。
- 第四关的存档样本需要多轮运行和评测。在 Windows 上与其他测试同时执行时，准备阶段两次超过默认 10 秒。仅将这组准备工作的时限设为 30 秒，原有 19 项用例和断言不变。
- 全项目检查通过。345 份测试、3,636 个用例全部通过，没有跳过。生产构建成功，Vite 提示主脚本超过默认的 500 kB 阈值。
- 最终版整套浏览器测试通过 83 项。第十关保存设置的步骤改用完整文案定位，能和后面的对照步骤区分开。
- 第一组在 [PR #241](https://github.com/ZneOvO/agent-from-scratch/pull/241) 中合并。单独应用 37 份文件，相关检查跑过 140 份测试的 1,505 个用例和 10 项浏览器操作。
- 第二组在 [PR #242](https://github.com/ZneOvO/agent-from-scratch/pull/242) 中合并。基于第一组合并后的 `151db304` 单独应用 104 份文件，相关检查跑过 229 份测试的 2,559 个用例。两组没有重复修改同一文件。
- 首批文档在 [PR #243](https://github.com/ZneOvO/agent-from-scratch/pull/243) 中合并，包含原始走查记录和课程说明。
