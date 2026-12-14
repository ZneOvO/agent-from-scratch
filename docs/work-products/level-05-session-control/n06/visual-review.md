# n06 视觉与键盘检查

2026-10-02，隔离headless Edge。实际使用view_image查看以下1440/420/390 PNG（非仅检查文件存在）；全宽均有页面scrollWidth≤innerWidth+1断言。完整五轮截图来自12dfa5a fresh；故障/排队截图由其后专属故障强化复验更新。没有桌面键鼠操作。

| 截图前缀（browser/） | 实际检查结论 |
|---|---|
| delivery-confirmation | A/B前序/最终Run和来源、共同指纹、确认/关闭均可读。修前窄屏select越界，修后独立完整ID换行；无横向溢出。 |
| session-long-history | 1440列表与完整长历史滚动区域同时可见；420/390列表换行、操作和状态不溢出，长历史在下方滚动区域。聊天保留原始工具内容，不删真实来源。 |
| actual-kernel-detail | 实际请求定位进入只读内核，桌面多列、窄屏纵向卡片和端口文本可读；连接/源位置来自实际签名配置sourceMap。图可纵向滚动，不裁去节点。 |
| fullscreen-return | Escape返回后全屏按钮明显焦点环；A/B选择、教学第五轮、历史不变。 |
| delivery | 实际通过报告、两侧状态、完整作品题目/答案折叠、来源与奖励。420/390全文换行，打印/交付/历史入口保留。 |
| save-failure | 明确未保存、故障原因、仅重写保存、实际活动归属与Run/代次；三宽主要恢复控件可操作。 |
| manual-continue-confirmation | 显示真实暂停文本和当前绑定/预算预览，新Run/不恢复旧栈说明；长配置在框内可滚动，确认按钮不被覆盖。 |
| running-queue | 真实活动归属、Run和代次、旧会话列表/禁编辑控件；此组主要是运行状态视口，具体已接受待办另见accepted-queue。 |
| accepted-queue | 真实accepted/pending/no-callId后截图；桌面显示目标文本“停止后不能接续”和编辑/撤回，窄屏显示独立输入/排队区与公开边界说明，无横向溢出。 |
| stopping | generation3下等待真实调用结束，停止期间禁启动/编辑；确认后同输入暂停、call计数不增加。 |

实际视觉发现并修复：旧nav通用网格把Session标签挤成28px宽文字且每个标签占满一行；现在只对.session-tabs覆盖display/width/grid，正常紧凑排列，420/390可自动换行，不改变旧课程导航。旧图不充当最终通过证据。

另在accepted-queue的实际查看中发现手动继续关闭后误显示旧编辑框：原previewInput同时用于继续与编辑。最终修复独立editDraft，继续成功清预览；已消费的失败编辑保留原文但禁保存，不丢手动文本。故障浏览器新增继续后编辑框数量0的断言并重跑；未更改协议或真实调度。

键盘实测：逐端口Enter选起点、Space选终点；加入队列focus+Enter；交付确认focus+Enter；原生dialog提供模态焦点约束；Escape退出全屏并回到触发按钮。查看帮助后草稿深比较不变，再实际接线持久完成。

打印由真实页面“打印本卷”入口生成paper-arithmetic.pdf与paper-conditionals.pdf，各2页。浏览器断言仅选中卷、答案展开、afterprint恢复选择状态；题目与答案独立分页，未使用截图或题目重建来替代原始JSON。PDF页数/大小见final-verification.json与文件，图像查看结论针对上述PNG。

最终0472eeb故障复验更新状态/队列截图，停止390再次实际查看：generation3保持真实停止中，旧owner迟到heartbeat不再污染错误提示；已消费输入不再出现旧编辑框。截图核对已完成。
