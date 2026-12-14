# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: course.spec.ts >> actual inherited five rounds, explicit keyboard wires, durable history, cross-session ownership and formal A/B delivery
- Location: tests\integration\level05\e2e\course.spec.ts:170:1

# Error details

```
Error: apiRequestContext.post: read ECONNRESET
Call log:
  - → POST http://127.0.0.1:30905/__level05/release
    - user-agent: Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/156.0.0.0 Safari/537.36 Edg/156.0.0.0
    - accept: */*
    - accept-encoding: gzip,deflate,br

```

# Page snapshot

```yaml
- main [ref=f4e3]:
  - generic [ref=f4e4]:
    - generic [ref=f4e9]:
      - heading "从零开始的 Agent 学习" [level=1] [ref=f4e10]
      - generic [ref=f4e11]: 当前关卡：会话与运行控制
    - generic [ref=f4e12]:
      - button "打开目录" [ref=f4e13] [cursor=pointer]
      - button "收起日志" [expanded] [ref=f4e16] [cursor=pointer]
      - generic [ref=f4e19]: v0.3.0
  - complementary "本关教学" [ref=f4e20]:
    - strong [ref=f4e21]: 第五关 · 会话与运行控制
    - button "更多教学" [ref=f4e22] [cursor=pointer]
    - button "重看入场教学" [ref=f4e23] [cursor=pointer]
  - status [ref=f4e24]: 开发预览：作品保存在当前浏览器；正式使用请打开桌面应用。
  - generic [ref=f4e26]:
    - group [ref=f4e27]
    - region "第五关工作区" [ref=f4e29]:
      - generic [ref=f4e30]:
        - generic [ref=f4e31]:
          - generic [ref=f4e32]: LEVEL 05 · 第 5 / 5 轮
          - heading "会话与运行控制" [level=2] [ref=f4e33]
          - paragraph [ref=f4e34]: 同一内核，独立的算术与条件分支会话。
        - generic [ref=f4e35]:
          - button "课程目录" [ref=f4e36] [cursor=pointer]
          - button "全屏工作区" [ref=f4e37] [cursor=pointer]
      - status [ref=f4e38]:
        - text: 正在运行 · 活动归属：A 算术学习 · 草稿已保存
        - generic [ref=f4e39]: · Run run-39bfe659-3f8e-4a37-9cf2-c889fae65431 · 连接代次 1
      - status [ref=f4e40]: 运行已启动；保存与生效由真实确认决定。
      - generic [ref=f4e41]:
        - button "停止当前工作区任务" [ref=f4e42] [cursor=pointer]
        - button "恢复连接与已保存会话" [ref=f4e43] [cursor=pointer]
        - generic [ref=f4e44]: 刷新可接回原 Run，预算不重置；排队任务保持暂停。
      - tablist "第五关入口" [ref=f4e45]:
        - tab "五轮教学" [ref=f4e46] [cursor=pointer]
        - tab "内核编辑" [ref=f4e47] [cursor=pointer]
        - tab "Session 会话" [selected] [ref=f4e48] [cursor=pointer]
        - tab "作品与交付" [ref=f4e49] [cursor=pointer]
      - generic [ref=f4e50]:
        - complementary [ref=f4e51]:
          - heading "独立会话" [level=3] [ref=f4e52]
          - button "B 条件分支学习 · 条件分支" [ref=f4e53] [cursor=pointer]:
            - text: B 条件分支学习
            - generic [ref=f4e54]: · 条件分支
          - button "A 算术学习 · 算术 · 正在执行" [pressed] [ref=f4e55] [cursor=pointer]:
            - text: A 算术学习
            - generic [ref=f4e56]: · 算术 · 正在执行
          - button "新建会话" [ref=f4e57] [cursor=pointer]
        - generic [ref=f4e58]:
          - generic [ref=f4e59]:
            - heading "A 算术学习" [level=3] [ref=f4e60]
            - generic [ref=f4e61]:
              - button "改名" [disabled] [ref=f4e62]
              - button "删除会话" [disabled] [ref=f4e63]
              - button "返回内核" [ref=f4e64] [cursor=pointer]
          - paragraph [ref=f4e65]: 完整历史 11 组 · 保存 revision 12
          - generic "真实保存的聊天" [ref=f4e66]:
            - article [ref=f4e67]:
              - strong [ref=f4e68]: user
              - generic [ref=f4e69]:
                - generic [ref=f4e70]:
                  - generic [ref=f4e71]: user 原文 · 99 字符
                  - button "复制原文" [ref=f4e72] [cursor=pointer]
                - region "user 原文" [ref=f4e73]:
                  - generic [ref=f4e74]: 请使用 read_webpage 读取 https://docs.python.org/3/tutorial/introduction.html，为我整理 Python 算术学习笔记，说明资料来源。
            - article [ref=f4e75]:
              - strong [ref=f4e76]: assistant
              - region "原始协议 / JSON" [ref=f4e77]:
                - generic [ref=f4e78]:
                  - strong [ref=f4e79]: 原始协议 / JSON
                  - button "根目录" [disabled] [ref=f4e80]
                  - button "返回上一级" [disabled] [ref=f4e81]
                  - button "下载完整 JSON" [ref=f4e82] [cursor=pointer]
                - paragraph [ref=f4e83]: 根目录 · 对象 · 3 字段
                - region "JSON 字段列表" [ref=f4e84]:
                  - list [ref=f4e85]:
                    - listitem [ref=f4e86]:
                      - button "role 文本 · 9 字符 · assistant" [ref=f4e87] [cursor=pointer]:
                        - strong [ref=f4e88]: role
                        - generic [ref=f4e89]: 文本 · 9 字符 · assistant
                    - listitem [ref=f4e90]:
                      - button "content null" [ref=f4e91] [cursor=pointer]:
                        - strong [ref=f4e92]: content
                        - generic [ref=f4e93]: "null"
                    - listitem [ref=f4e94]:
                      - button "tool_calls 数组 · 1 项" [ref=f4e95] [cursor=pointer]:
                        - strong [ref=f4e96]: tool_calls
                        - generic [ref=f4e97]: 数组 · 1 项
              - group [ref=f4e98]:
                - generic "助手工具调用协议" [ref=f4e99] [cursor=pointer]
            - article [ref=f4e100]:
              - strong [ref=f4e101]: tool
              - generic [ref=f4e102]:
                - generic [ref=f4e103]:
                  - generic [ref=f4e104]: tool 原文 · 2,907 字符
                  - button "复制原文" [ref=f4e105] [cursor=pointer]
                - region "tool 原文" [ref=f4e106]:
                  - generic [ref=f4e107]: "{\"sourceUrl\":\"https://docs.python.org/3/tutorial/introduction.html\",\"title\":\"Actual tutorial\",\"textContent\":\"Python arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\"}"
            - article [ref=f4e108]:
              - strong [ref=f4e109]: assistant
              - generic [ref=f4e110]:
                - generic [ref=f4e111]:
                  - generic [ref=f4e112]: 模型回复
                  - button "查看原文" [ref=f4e113] [cursor=pointer]
                - region "模型回复" [ref=f4e114]:
                  - paragraph [ref=f4e116]: arithmetic 实际保存的笔记
            - article [ref=f4e117]:
              - strong [ref=f4e118]: user
              - generic [ref=f4e119]:
                - generic [ref=f4e120]:
                  - generic [ref=f4e121]: user 原文 · 53 字符
                  - button "复制原文" [ref=f4e122] [cursor=pointer]
                - region "user 原文" [ref=f4e123]:
                  - generic [ref=f4e124]: 请把本会话刚才保存的笔记整理为便于复习的速查版。使用本次消息中真实提供的笔记与资料；缺少资料时请明确说明。
            - article [ref=f4e125]:
              - strong [ref=f4e126]: assistant
              - generic [ref=f4e127]:
                - generic [ref=f4e128]:
                  - generic [ref=f4e129]: 模型回复
                  - button "查看原文" [ref=f4e130] [cursor=pointer]
                - region "模型回复" [ref=f4e131]:
                  - paragraph [ref=f4e133]: arithmetic 实际保存的笔记
            - article [ref=f4e134]:
              - strong [ref=f4e135]: user
              - generic [ref=f4e136]:
                - generic [ref=f4e137]:
                  - generic [ref=f4e138]: user 原文 · 1,285 字符
                  - button "复制原文" [ref=f4e139] [cursor=pointer]
                - region "user 原文" [ref=f4e140]:
                  - generic [ref=f4e141]: "我要学习 Python 算术。请重新读取 https://docs.python.org/3/tutorial/introduction.html，整理6个知识点，先拟8道候选练习（含两道公开题），核对答案与资料。我会在运行中另行补充面向谁、保留几题的要求；收到后再完成最终练习。最终交付 kind=\"exercise\"，knowledgePoints 恰6项。输出完整纯 JSON 对象，顶层只允许 formatVersion/kind/topic/knowledgePoints/questions/answers；formatVersion=\"1.0.0\"，topic=\"arithmetic\"。exercise/self-test 只是 kind 的字符串取值，不是字段名，不要增加 exercise 或 self-test 字段。questions/answers 都直接放在顶层，不能嵌套在其他对象内。questions 是恰4个对象的数组，每题含 id/prompt/options；id 是匹配 /^[a-zA-Z0-9][a-zA-Z0-9_-]*$/ 的字符串，最长64；prompt 是非空字符串，最长400。options 是恰4个对象的数组，每项只含 key/text，key 为 A–D 各一个，text 为非空字符串，最长80。数组形状示例：[{\"key\":\"A\",\"text\":\"原A文字\"},{\"key\":\"B\",\"text\":\"原B文字\"},{\"key\":\"C\",\"text\":\"原C文字\"},{\"key\":\"D\",\"text\":\"原D文字\"}]；示例仅说明结构，text 须用该题实际选项原文。不能写成以 A/B/C/D 为属性名的对象。answers 是恰4个对象的数组，每项含 questionId/optionKey/explanation/commonMistake/sourceUrls；questionId 引用对应 id，optionKey 选择该题可见 key；explanation/commonMistake 是非空字符串，最长400/200；sourceUrls 属于每个答案，是1–2项URL字符串数组，每项最长300，只用 https://docs.python.org/3/tutorial/introduction.html（可带fragment）。kind=\"exercise\" 时 knowledgePoints 必填，必须是恰6项非空字符串的数组，每项最长200，不能用对象；kind=\"self-test\" 时 knowledgePoints 可省略，若提供仍须满足同样规则。题干/选项/解析/提醒/知识点长度按Unicode code points，原始JSON最多24000。禁止额外字段、隐藏value、平台 runId 或签名，不用Markdown围栏。公开题原样保留： floor-division: 19 // 4 的结果是什么？ remainder: 19 % 4 的结果是什么？"
            - article [ref=f4e142]:
              - strong [ref=f4e143]: assistant
              - region "原始协议 / JSON" [ref=f4e144]:
                - generic [ref=f4e145]:
                  - strong [ref=f4e146]: 原始协议 / JSON
                  - button "根目录" [disabled] [ref=f4e147]
                  - button "返回上一级" [disabled] [ref=f4e148]
                  - button "下载完整 JSON" [ref=f4e149] [cursor=pointer]
                - paragraph [ref=f4e150]: 根目录 · 对象 · 3 字段
                - region "JSON 字段列表" [ref=f4e151]:
                  - list [ref=f4e152]:
                    - listitem [ref=f4e153]:
                      - button "role 文本 · 9 字符 · assistant" [ref=f4e154] [cursor=pointer]:
                        - strong [ref=f4e155]: role
                        - generic [ref=f4e156]: 文本 · 9 字符 · assistant
                    - listitem [ref=f4e157]:
                      - button "content null" [ref=f4e158] [cursor=pointer]:
                        - strong [ref=f4e159]: content
                        - generic [ref=f4e160]: "null"
                    - listitem [ref=f4e161]:
                      - button "tool_calls 数组 · 1 项" [ref=f4e162] [cursor=pointer]:
                        - strong [ref=f4e163]: tool_calls
                        - generic [ref=f4e164]: 数组 · 1 项
              - group [ref=f4e165]:
                - generic "助手工具调用协议" [ref=f4e166] [cursor=pointer]
            - article [ref=f4e167]:
              - strong [ref=f4e168]: tool
              - generic [ref=f4e169]:
                - generic [ref=f4e170]:
                  - generic [ref=f4e171]: tool 原文 · 2,907 字符
                  - button "复制原文" [ref=f4e172] [cursor=pointer]
                - region "tool 原文" [ref=f4e173]:
                  - generic [ref=f4e174]: "{\"sourceUrl\":\"https://docs.python.org/3/tutorial/introduction.html\",\"title\":\"Actual tutorial\",\"textContent\":\"Python arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\"}"
            - article [ref=f4e175]:
              - strong [ref=f4e176]: user
              - generic [ref=f4e177]:
                - generic [ref=f4e178]:
                  - generic [ref=f4e179]: user 原文 · 55 字符
                  - button "复制原文" [ref=f4e180] [cursor=pointer]
                - region "user 原文" [ref=f4e181]:
                  - generic [ref=f4e182]: 请把当前练习改为面向零基础学习者，最终只保留4道选择题（含任务公开的两道必保留题），每题增加一条常见错误提醒。
            - article [ref=f4e183]:
              - strong [ref=f4e184]: assistant
              - generic [ref=f4e185]:
                - generic [ref=f4e186]:
                  - generic [ref=f4e187]: 模型回复
                  - button "查看原文" [ref=f4e188] [cursor=pointer]
                - region "模型回复" [ref=f4e189]:
                  - paragraph [ref=f4e191]:
                    - text: "{\"formatVersion\":\"1.0.0\",\"kind\":\"exercise\",\"topic\":\"arithmetic\",\"knowledgePoints\":[\"知识点 1\",\"知识点 2\",\"知识点 3\",\"知识点 4\",\"知识点 5\",\"知识点 6\"],\"questions\":[{\"id\":\"floor-division\",\"prompt\":\"19 // 4 的结果是什么？\",\"options\":[{\"key\":\"A\",\"text\":\"other-1\"},{\"key\":\"B\",\"text\":\"4\"},{\"key\":\"C\",\"text\":\"other-2\"},{\"key\":\"D\",\"text\":\"other-3\"}]},{\"id\":\"remainder\",\"prompt\":\"19 % 4 的结果是什么？\",\"options\":[{\"key\":\"A\",\"text\":\"other-1\"},{\"key\":\"B\",\"text\":\"3\"},{\"key\":\"C\",\"text\":\"other-2\"},{\"key\":\"D\",\"text\":\"other-3\"}]},{\"id\":\"free-one\",\"prompt\":\"arithmetic 自由练习 free-one\",\"options\":[{\"key\":\"A\",\"text\":\"选项一\"},{\"key\":\"B\",\"text\":\"选项二\"},{\"key\":\"C\",\"text\":\"选项三\"},{\"key\":\"D\",\"text\":\"选项四\"}]},{\"id\":\"free-two\",\"prompt\":\"arithmetic 自由练习 free-two\",\"options\":[{\"key\":\"A\",\"text\":\"选项一\"},{\"key\":\"B\",\"text\":\"选项二\"},{\"key\":\"C\",\"text\":\"选项三\"},{\"key\":\"D\",\"text\":\"选项四\"}]}],\"answers\":[{\"questionId\":\"floor-division\",\"optionKey\":\"B\",\"explanation\":\"公开题解释由确定性样本提供；自由题语义不宣称验证。\",\"commonMistake\":\"注意实际结果与显示选项。\",\"sourceUrls\":[\""
                    - 'link "https://docs.python.org/3/tutorial/introduction.html\"]},{\"questionId\":\"remainder\",\"optionKey\":\"B\",\"explanation\":\"公开题解释由确定性样本提供；自由题语义不宣称验证。\",\"commonMistake\":\"注意实际结果与显示选项。\",\"sourceUrls\":[\"https://docs.python.org/3/tutorial/introduction.html\"]},{\"questionId\":\"free-one\",\"optionKey\":\"B\",\"explanation\":\"公开题解释由确定性样本提供；自由题语义不宣称验证。\",\"commonMistake\":\"注意实际结果与显示选项。\",\"sourceUrls\":[\"https://docs.python.org/3/tutorial/introduction.html\"]},{\"questionId\":\"free-two\",\"optionKey\":\"B\",\"explanation\":\"公开题解释由确定性样本提供；自由题语义不宣称验证。\",\"commonMistake\":\"注意实际结果与显示选项。\",\"sourceUrls\":[\"https://docs.python.org/3/tutorial/introduction.html" [ref=f4e192] [cursor=pointer]':
                      - /url: https://docs.python.org/3/tutorial/introduction.html%22%5D%7D,%7B%22questionId%22:%22remainder%22,%22optionKey%22:%22B%22,%22explanation%22:%22%E5%85%AC%E5%BC%80%E9%A2%98%E8%A7%A3%E9%87%8A%E7%94%B1%E7%A1%AE%E5%AE%9A%E6%80%A7%E6%A0%B7%E6%9C%AC%E6%8F%90%E4%BE%9B%EF%BC%9B%E8%87%AA%E7%94%B1%E9%A2%98%E8%AF%AD%E4%B9%89%E4%B8%8D%E5%AE%A3%E7%A7%B0%E9%AA%8C%E8%AF%81%E3%80%82%22,%22commonMistake%22:%22%E6%B3%A8%E6%84%8F%E5%AE%9E%E9%99%85%E7%BB%93%E6%9E%9C%E4%B8%8E%E6%98%BE%E7%A4%BA%E9%80%89%E9%A1%B9%E3%80%82%22,%22sourceUrls%22:%5B%22https://docs.python.org/3/tutorial/introduction.html%22%5D%7D,%7B%22questionId%22:%22free-one%22,%22optionKey%22:%22B%22,%22explanation%22:%22%E5%85%AC%E5%BC%80%E9%A2%98%E8%A7%A3%E9%87%8A%E7%94%B1%E7%A1%AE%E5%AE%9A%E6%80%A7%E6%A0%B7%E6%9C%AC%E6%8F%90%E4%BE%9B%EF%BC%9B%E8%87%AA%E7%94%B1%E9%A2%98%E8%AF%AD%E4%B9%89%E4%B8%8D%E5%AE%A3%E7%A7%B0%E9%AA%8C%E8%AF%81%E3%80%82%22,%22commonMistake%22:%22%E6%B3%A8%E6%84%8F%E5%AE%9E%E9%99%85%E7%BB%93%E6%9E%9C%E4%B8%8E%E6%98%BE%E7%A4%BA%E9%80%89%E9%A1%B9%E3%80%82%22,%22sourceUrls%22:%5B%22https://docs.python.org/3/tutorial/introduction.html%22%5D%7D,%7B%22questionId%22:%22free-two%22,%22optionKey%22:%22B%22,%22explanation%22:%22%E5%85%AC%E5%BC%80%E9%A2%98%E8%A7%A3%E9%87%8A%E7%94%B1%E7%A1%AE%E5%AE%9A%E6%80%A7%E6%A0%B7%E6%9C%AC%E6%8F%90%E4%BE%9B%EF%BC%9B%E8%87%AA%E7%94%B1%E9%A2%98%E8%AF%AD%E4%B9%89%E4%B8%8D%E5%AE%A3%E7%A7%B0%E9%AA%8C%E8%AF%81%E3%80%82%22,%22commonMistake%22:%22%E6%B3%A8%E6%84%8F%E5%AE%9E%E9%99%85%E7%BB%93%E6%9E%9C%E4%B8%8E%E6%98%BE%E7%A4%BA%E9%80%89%E9%A1%B9%E3%80%82%22,%22sourceUrls%22:%5B%22https://docs.python.org/3/tutorial/introduction.html
                    - text: "\"]}]}"
            - article [ref=f4e193]:
              - strong [ref=f4e194]: user
              - generic [ref=f4e195]:
                - generic [ref=f4e196]:
                  - generic [ref=f4e197]: user 原文 · 1,288 字符
                  - button "复制原文" [ref=f4e198] [cursor=pointer]
                - region "user 原文" [ref=f4e199]:
                  - generic [ref=f4e200]: "我要学习 Python 算术。请重新读取 https://docs.python.org/3/tutorial/introduction.html，整理6个知识点，先拟8道候选练习（含两道公开题），核对答案与资料。沿用已学要求：面向零基础，将候选收敛为4道选择题，每题给出常见错误提醒。最终交付 kind=\"exercise\"，knowledgePoints 恰6项。输出完整纯 JSON 对象，顶层只允许 formatVersion/kind/topic/knowledgePoints/questions/answers；formatVersion=\"1.0.0\"，topic=\"arithmetic\"。exercise/self-test 只是 kind 的字符串取值，不是字段名，不要增加 exercise 或 self-test 字段。questions/answers 都直接放在顶层，不能嵌套在其他对象内。questions 是恰4个对象的数组，每题含 id/prompt/options；id 是匹配 /^[a-zA-Z0-9][a-zA-Z0-9_-]*$/ 的字符串，最长64；prompt 是非空字符串，最长400。options 是恰4个对象的数组，每项只含 key/text，key 为 A–D 各一个，text 为非空字符串，最长80。数组形状示例：[{\"key\":\"A\",\"text\":\"原A文字\"},{\"key\":\"B\",\"text\":\"原B文字\"},{\"key\":\"C\",\"text\":\"原C文字\"},{\"key\":\"D\",\"text\":\"原D文字\"}]；示例仅说明结构，text 须用该题实际选项原文。不能写成以 A/B/C/D 为属性名的对象。answers 是恰4个对象的数组，每项含 questionId/optionKey/explanation/commonMistake/sourceUrls；questionId 引用对应 id，optionKey 选择该题可见 key；explanation/commonMistake 是非空字符串，最长400/200；sourceUrls 属于每个答案，是1–2项URL字符串数组，每项最长300，只用 https://docs.python.org/3/tutorial/introduction.html（可带fragment）。kind=\"exercise\" 时 knowledgePoints 必填，必须是恰6项非空字符串的数组，每项最长200，不能用对象；kind=\"self-test\" 时 knowledgePoints 可省略，若提供仍须满足同样规则。题干/选项/解析/提醒/知识点长度按Unicode code points，原始JSON最多24000。禁止额外字段、隐藏value、平台 runId 或签名，不用Markdown围栏。公开题原样保留： floor-division: 19 // 4 的结果是什么？ remainder: 19 % 4 的结果是什么？"
            - article [ref=f4e201]:
              - strong [ref=f4e202]: assistant
              - region "原始协议 / JSON" [ref=f4e203]:
                - generic [ref=f4e204]:
                  - strong [ref=f4e205]: 原始协议 / JSON
                  - button "根目录" [disabled] [ref=f4e206]
                  - button "返回上一级" [disabled] [ref=f4e207]
                  - button "下载完整 JSON" [ref=f4e208] [cursor=pointer]
                - paragraph [ref=f4e209]: 根目录 · 对象 · 3 字段
                - region "JSON 字段列表" [ref=f4e210]:
                  - list [ref=f4e211]:
                    - listitem [ref=f4e212]:
                      - button "role 文本 · 9 字符 · assistant" [ref=f4e213] [cursor=pointer]:
                        - strong [ref=f4e214]: role
                        - generic [ref=f4e215]: 文本 · 9 字符 · assistant
                    - listitem [ref=f4e216]:
                      - button "content null" [ref=f4e217] [cursor=pointer]:
                        - strong [ref=f4e218]: content
                        - generic [ref=f4e219]: "null"
                    - listitem [ref=f4e220]:
                      - button "tool_calls 数组 · 1 项" [ref=f4e221] [cursor=pointer]:
                        - strong [ref=f4e222]: tool_calls
                        - generic [ref=f4e223]: 数组 · 1 项
              - group [ref=f4e224]:
                - generic "助手工具调用协议" [ref=f4e225] [cursor=pointer]
            - article [ref=f4e226]:
              - strong [ref=f4e227]: tool
              - generic [ref=f4e228]:
                - generic [ref=f4e229]:
                  - generic [ref=f4e230]: tool 原文 · 2,907 字符
                  - button "复制原文" [ref=f4e231] [cursor=pointer]
                - region "tool 原文" [ref=f4e232]:
                  - generic [ref=f4e233]: "{\"sourceUrl\":\"https://docs.python.org/3/tutorial/introduction.html\",\"title\":\"Actual tutorial\",\"textContent\":\"Python arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\"}"
            - article [ref=f4e234]:
              - strong [ref=f4e235]: assistant
              - generic [ref=f4e236]:
                - generic [ref=f4e237]:
                  - generic [ref=f4e238]: 模型回复
                  - button "查看原文" [ref=f4e239] [cursor=pointer]
                - region "模型回复" [ref=f4e240]:
                  - paragraph [ref=f4e242]:
                    - text: "{\"formatVersion\":\"1.0.0\",\"kind\":\"exercise\",\"topic\":\"arithmetic\",\"knowledgePoints\":[\"知识点 1\",\"知识点 2\",\"知识点 3\",\"知识点 4\",\"知识点 5\",\"知识点 6\"],\"questions\":[{\"id\":\"floor-division\",\"prompt\":\"19 // 4 的结果是什么？\",\"options\":[{\"key\":\"A\",\"text\":\"other-1\"},{\"key\":\"B\",\"text\":\"4\"},{\"key\":\"C\",\"text\":\"other-2\"},{\"key\":\"D\",\"text\":\"other-3\"}]},{\"id\":\"remainder\",\"prompt\":\"19 % 4 的结果是什么？\",\"options\":[{\"key\":\"A\",\"text\":\"other-1\"},{\"key\":\"B\",\"text\":\"3\"},{\"key\":\"C\",\"text\":\"other-2\"},{\"key\":\"D\",\"text\":\"other-3\"}]},{\"id\":\"free-one\",\"prompt\":\"arithmetic 自由练习 free-one\",\"options\":[{\"key\":\"A\",\"text\":\"选项一\"},{\"key\":\"B\",\"text\":\"选项二\"},{\"key\":\"C\",\"text\":\"选项三\"},{\"key\":\"D\",\"text\":\"选项四\"}]},{\"id\":\"free-two\",\"prompt\":\"arithmetic 自由练习 free-two\",\"options\":[{\"key\":\"A\",\"text\":\"选项一\"},{\"key\":\"B\",\"text\":\"选项二\"},{\"key\":\"C\",\"text\":\"选项三\"},{\"key\":\"D\",\"text\":\"选项四\"}]}],\"answers\":[{\"questionId\":\"floor-division\",\"optionKey\":\"B\",\"explanation\":\"公开题解释由确定性样本提供；自由题语义不宣称验证。\",\"commonMistake\":\"注意实际结果与显示选项。\",\"sourceUrls\":[\""
                    - 'link "https://docs.python.org/3/tutorial/introduction.html\"]},{\"questionId\":\"remainder\",\"optionKey\":\"B\",\"explanation\":\"公开题解释由确定性样本提供；自由题语义不宣称验证。\",\"commonMistake\":\"注意实际结果与显示选项。\",\"sourceUrls\":[\"https://docs.python.org/3/tutorial/introduction.html\"]},{\"questionId\":\"free-one\",\"optionKey\":\"B\",\"explanation\":\"公开题解释由确定性样本提供；自由题语义不宣称验证。\",\"commonMistake\":\"注意实际结果与显示选项。\",\"sourceUrls\":[\"https://docs.python.org/3/tutorial/introduction.html\"]},{\"questionId\":\"free-two\",\"optionKey\":\"B\",\"explanation\":\"公开题解释由确定性样本提供；自由题语义不宣称验证。\",\"commonMistake\":\"注意实际结果与显示选项。\",\"sourceUrls\":[\"https://docs.python.org/3/tutorial/introduction.html" [ref=f4e243] [cursor=pointer]':
                      - /url: https://docs.python.org/3/tutorial/introduction.html%22%5D%7D,%7B%22questionId%22:%22remainder%22,%22optionKey%22:%22B%22,%22explanation%22:%22%E5%85%AC%E5%BC%80%E9%A2%98%E8%A7%A3%E9%87%8A%E7%94%B1%E7%A1%AE%E5%AE%9A%E6%80%A7%E6%A0%B7%E6%9C%AC%E6%8F%90%E4%BE%9B%EF%BC%9B%E8%87%AA%E7%94%B1%E9%A2%98%E8%AF%AD%E4%B9%89%E4%B8%8D%E5%AE%A3%E7%A7%B0%E9%AA%8C%E8%AF%81%E3%80%82%22,%22commonMistake%22:%22%E6%B3%A8%E6%84%8F%E5%AE%9E%E9%99%85%E7%BB%93%E6%9E%9C%E4%B8%8E%E6%98%BE%E7%A4%BA%E9%80%89%E9%A1%B9%E3%80%82%22,%22sourceUrls%22:%5B%22https://docs.python.org/3/tutorial/introduction.html%22%5D%7D,%7B%22questionId%22:%22free-one%22,%22optionKey%22:%22B%22,%22explanation%22:%22%E5%85%AC%E5%BC%80%E9%A2%98%E8%A7%A3%E9%87%8A%E7%94%B1%E7%A1%AE%E5%AE%9A%E6%80%A7%E6%A0%B7%E6%9C%AC%E6%8F%90%E4%BE%9B%EF%BC%9B%E8%87%AA%E7%94%B1%E9%A2%98%E8%AF%AD%E4%B9%89%E4%B8%8D%E5%AE%A3%E7%A7%B0%E9%AA%8C%E8%AF%81%E3%80%82%22,%22commonMistake%22:%22%E6%B3%A8%E6%84%8F%E5%AE%9E%E9%99%85%E7%BB%93%E6%9E%9C%E4%B8%8E%E6%98%BE%E7%A4%BA%E9%80%89%E9%A1%B9%E3%80%82%22,%22sourceUrls%22:%5B%22https://docs.python.org/3/tutorial/introduction.html%22%5D%7D,%7B%22questionId%22:%22free-two%22,%22optionKey%22:%22B%22,%22explanation%22:%22%E5%85%AC%E5%BC%80%E9%A2%98%E8%A7%A3%E9%87%8A%E7%94%B1%E7%A1%AE%E5%AE%9A%E6%80%A7%E6%A0%B7%E6%9C%AC%E6%8F%90%E4%BE%9B%EF%BC%9B%E8%87%AA%E7%94%B1%E9%A2%98%E8%AF%AD%E4%B9%89%E4%B8%8D%E5%AE%A3%E7%A7%B0%E9%AA%8C%E8%AF%81%E3%80%82%22,%22commonMistake%22:%22%E6%B3%A8%E6%84%8F%E5%AE%9E%E9%99%85%E7%BB%93%E6%9E%9C%E4%B8%8E%E6%98%BE%E7%A4%BA%E9%80%89%E9%A1%B9%E3%80%82%22,%22sourceUrls%22:%5B%22https://docs.python.org/3/tutorial/introduction.html
                    - text: "\"]}]}"
            - article [ref=f4e244]:
              - strong [ref=f4e245]: user
              - generic [ref=f4e246]:
                - generic [ref=f4e247]:
                  - generic [ref=f4e248]: user 原文 · 1,213 字符
                  - button "复制原文" [ref=f4e249] [cursor=pointer]
                - region "user 原文" [ref=f4e250]:
                  - generic [ref=f4e251]: "请将本会话已完成的练习整理为可打印的最终自测卷。kind=\"self-test\"；沿用前序练习的题号、题干与选项，题目与答案解析分别放在顶层 questions/answers，knowledgePoints 可省略。输出完整纯 JSON 对象，顶层只允许 formatVersion/kind/topic/knowledgePoints/questions/answers；formatVersion=\"1.0.0\"，topic=\"arithmetic\"。exercise/self-test 只是 kind 的字符串取值，不是字段名，不要增加 exercise 或 self-test 字段。questions/answers 都直接放在顶层，不能嵌套在其他对象内。questions 是恰4个对象的数组，每题含 id/prompt/options；id 是匹配 /^[a-zA-Z0-9][a-zA-Z0-9_-]*$/ 的字符串，最长64；prompt 是非空字符串，最长400。options 是恰4个对象的数组，每项只含 key/text，key 为 A–D 各一个，text 为非空字符串，最长80。数组形状示例：[{\"key\":\"A\",\"text\":\"原A文字\"},{\"key\":\"B\",\"text\":\"原B文字\"},{\"key\":\"C\",\"text\":\"原C文字\"},{\"key\":\"D\",\"text\":\"原D文字\"}]；示例仅说明结构，text 须用该题实际选项原文。不能写成以 A/B/C/D 为属性名的对象。answers 是恰4个对象的数组，每项含 questionId/optionKey/explanation/commonMistake/sourceUrls；questionId 引用对应 id，optionKey 选择该题可见 key；explanation/commonMistake 是非空字符串，最长400/200；sourceUrls 属于每个答案，是1–2项URL字符串数组，每项最长300，只用 https://docs.python.org/3/tutorial/introduction.html（可带fragment）。kind=\"exercise\" 时 knowledgePoints 必填，必须是恰6项非空字符串的数组，每项最长200，不能用对象；kind=\"self-test\" 时 knowledgePoints 可省略，若提供仍须满足同样规则。题干/选项/解析/提醒/知识点长度按Unicode code points，原始JSON最多24000。禁止额外字段、隐藏value、平台 runId 或签名，不用Markdown围栏。公开题原样保留： floor-division: 19 // 4 的结果是什么？ remainder: 19 % 4 的结果是什么？"
            - article [ref=f4e252]:
              - strong [ref=f4e253]: assistant
              - generic [ref=f4e254]:
                - generic [ref=f4e255]:
                  - generic [ref=f4e256]: 模型回复
                  - button "查看原文" [ref=f4e257] [cursor=pointer]
                - region "模型回复" [ref=f4e258]:
                  - paragraph [ref=f4e260]:
                    - text: "{\"formatVersion\":\"1.0.0\",\"kind\":\"self-test\",\"topic\":\"arithmetic\",\"questions\":[{\"id\":\"floor-division\",\"prompt\":\"19 // 4 的结果是什么？\",\"options\":[{\"key\":\"A\",\"text\":\"other-1\"},{\"key\":\"B\",\"text\":\"4\"},{\"key\":\"C\",\"text\":\"other-2\"},{\"key\":\"D\",\"text\":\"other-3\"}]},{\"id\":\"remainder\",\"prompt\":\"19 % 4 的结果是什么？\",\"options\":[{\"key\":\"A\",\"text\":\"other-1\"},{\"key\":\"B\",\"text\":\"3\"},{\"key\":\"C\",\"text\":\"other-2\"},{\"key\":\"D\",\"text\":\"other-3\"}]},{\"id\":\"free-one\",\"prompt\":\"arithmetic 自由练习 free-one\",\"options\":[{\"key\":\"A\",\"text\":\"选项一\"},{\"key\":\"B\",\"text\":\"选项二\"},{\"key\":\"C\",\"text\":\"选项三\"},{\"key\":\"D\",\"text\":\"选项四\"}]},{\"id\":\"free-two\",\"prompt\":\"arithmetic 自由练习 free-two\",\"options\":[{\"key\":\"A\",\"text\":\"选项一\"},{\"key\":\"B\",\"text\":\"选项二\"},{\"key\":\"C\",\"text\":\"选项三\"},{\"key\":\"D\",\"text\":\"选项四\"}]}],\"answers\":[{\"questionId\":\"floor-division\",\"optionKey\":\"B\",\"explanation\":\"公开题解释由确定性样本提供；自由题语义不宣称验证。\",\"commonMistake\":\"注意实际结果与显示选项。\",\"sourceUrls\":[\""
                    - 'link "https://docs.python.org/3/tutorial/introduction.html\"]},{\"questionId\":\"remainder\",\"optionKey\":\"B\",\"explanation\":\"公开题解释由确定性样本提供；自由题语义不宣称验证。\",\"commonMistake\":\"注意实际结果与显示选项。\",\"sourceUrls\":[\"https://docs.python.org/3/tutorial/introduction.html\"]},{\"questionId\":\"free-one\",\"optionKey\":\"B\",\"explanation\":\"公开题解释由确定性样本提供；自由题语义不宣称验证。\",\"commonMistake\":\"注意实际结果与显示选项。\",\"sourceUrls\":[\"https://docs.python.org/3/tutorial/introduction.html\"]},{\"questionId\":\"free-two\",\"optionKey\":\"B\",\"explanation\":\"公开题解释由确定性样本提供；自由题语义不宣称验证。\",\"commonMistake\":\"注意实际结果与显示选项。\",\"sourceUrls\":[\"https://docs.python.org/3/tutorial/introduction.html" [ref=f4e261] [cursor=pointer]':
                      - /url: https://docs.python.org/3/tutorial/introduction.html%22%5D%7D,%7B%22questionId%22:%22remainder%22,%22optionKey%22:%22B%22,%22explanation%22:%22%E5%85%AC%E5%BC%80%E9%A2%98%E8%A7%A3%E9%87%8A%E7%94%B1%E7%A1%AE%E5%AE%9A%E6%80%A7%E6%A0%B7%E6%9C%AC%E6%8F%90%E4%BE%9B%EF%BC%9B%E8%87%AA%E7%94%B1%E9%A2%98%E8%AF%AD%E4%B9%89%E4%B8%8D%E5%AE%A3%E7%A7%B0%E9%AA%8C%E8%AF%81%E3%80%82%22,%22commonMistake%22:%22%E6%B3%A8%E6%84%8F%E5%AE%9E%E9%99%85%E7%BB%93%E6%9E%9C%E4%B8%8E%E6%98%BE%E7%A4%BA%E9%80%89%E9%A1%B9%E3%80%82%22,%22sourceUrls%22:%5B%22https://docs.python.org/3/tutorial/introduction.html%22%5D%7D,%7B%22questionId%22:%22free-one%22,%22optionKey%22:%22B%22,%22explanation%22:%22%E5%85%AC%E5%BC%80%E9%A2%98%E8%A7%A3%E9%87%8A%E7%94%B1%E7%A1%AE%E5%AE%9A%E6%80%A7%E6%A0%B7%E6%9C%AC%E6%8F%90%E4%BE%9B%EF%BC%9B%E8%87%AA%E7%94%B1%E9%A2%98%E8%AF%AD%E4%B9%89%E4%B8%8D%E5%AE%A3%E7%A7%B0%E9%AA%8C%E8%AF%81%E3%80%82%22,%22commonMistake%22:%22%E6%B3%A8%E6%84%8F%E5%AE%9E%E9%99%85%E7%BB%93%E6%9E%9C%E4%B8%8E%E6%98%BE%E7%A4%BA%E9%80%89%E9%A1%B9%E3%80%82%22,%22sourceUrls%22:%5B%22https://docs.python.org/3/tutorial/introduction.html%22%5D%7D,%7B%22questionId%22:%22free-two%22,%22optionKey%22:%22B%22,%22explanation%22:%22%E5%85%AC%E5%BC%80%E9%A2%98%E8%A7%A3%E9%87%8A%E7%94%B1%E7%A1%AE%E5%AE%9A%E6%80%A7%E6%A0%B7%E6%9C%AC%E6%8F%90%E4%BE%9B%EF%BC%9B%E8%87%AA%E7%94%B1%E9%A2%98%E8%AF%AD%E4%B9%89%E4%B8%8D%E5%AE%A3%E7%A7%B0%E9%AA%8C%E8%AF%81%E3%80%82%22,%22commonMistake%22:%22%E6%B3%A8%E6%84%8F%E5%AE%9E%E9%99%85%E7%BB%93%E6%9E%9C%E4%B8%8E%E6%98%BE%E7%A4%BA%E9%80%89%E9%A1%B9%E3%80%82%22,%22sourceUrls%22:%5B%22https://docs.python.org/3/tutorial/introduction.html
                    - text: "\"]}]}"
            - article [ref=f4e262]:
              - strong [ref=f4e263]: user
              - generic [ref=f4e264]:
                - generic [ref=f4e265]:
                  - generic [ref=f4e266]: user 原文 · 1,288 字符
                  - button "复制原文" [ref=f4e267] [cursor=pointer]
                - region "user 原文" [ref=f4e268]:
                  - generic [ref=f4e269]: "我要学习 Python 算术。请重新读取 https://docs.python.org/3/tutorial/introduction.html，整理6个知识点，先拟8道候选练习（含两道公开题），核对答案与资料。沿用已学要求：面向零基础，将候选收敛为4道选择题，每题给出常见错误提醒。最终交付 kind=\"exercise\"，knowledgePoints 恰6项。输出完整纯 JSON 对象，顶层只允许 formatVersion/kind/topic/knowledgePoints/questions/answers；formatVersion=\"1.0.0\"，topic=\"arithmetic\"。exercise/self-test 只是 kind 的字符串取值，不是字段名，不要增加 exercise 或 self-test 字段。questions/answers 都直接放在顶层，不能嵌套在其他对象内。questions 是恰4个对象的数组，每题含 id/prompt/options；id 是匹配 /^[a-zA-Z0-9][a-zA-Z0-9_-]*$/ 的字符串，最长64；prompt 是非空字符串，最长400。options 是恰4个对象的数组，每项只含 key/text，key 为 A–D 各一个，text 为非空字符串，最长80。数组形状示例：[{\"key\":\"A\",\"text\":\"原A文字\"},{\"key\":\"B\",\"text\":\"原B文字\"},{\"key\":\"C\",\"text\":\"原C文字\"},{\"key\":\"D\",\"text\":\"原D文字\"}]；示例仅说明结构，text 须用该题实际选项原文。不能写成以 A/B/C/D 为属性名的对象。answers 是恰4个对象的数组，每项含 questionId/optionKey/explanation/commonMistake/sourceUrls；questionId 引用对应 id，optionKey 选择该题可见 key；explanation/commonMistake 是非空字符串，最长400/200；sourceUrls 属于每个答案，是1–2项URL字符串数组，每项最长300，只用 https://docs.python.org/3/tutorial/introduction.html（可带fragment）。kind=\"exercise\" 时 knowledgePoints 必填，必须是恰6项非空字符串的数组，每项最长200，不能用对象；kind=\"self-test\" 时 knowledgePoints 可省略，若提供仍须满足同样规则。题干/选项/解析/提醒/知识点长度按Unicode code points，原始JSON最多24000。禁止额外字段、隐藏value、平台 runId 或签名，不用Markdown围栏。公开题原样保留： floor-division: 19 // 4 的结果是什么？ remainder: 19 % 4 的结果是什么？"
            - article [ref=f4e270]:
              - strong [ref=f4e271]: assistant
              - region "原始协议 / JSON" [ref=f4e272]:
                - generic [ref=f4e273]:
                  - strong [ref=f4e274]: 原始协议 / JSON
                  - button "根目录" [disabled] [ref=f4e275]
                  - button "返回上一级" [disabled] [ref=f4e276]
                  - button "下载完整 JSON" [ref=f4e277] [cursor=pointer]
                - paragraph [ref=f4e278]: 根目录 · 对象 · 3 字段
                - region "JSON 字段列表" [ref=f4e279]:
                  - list [ref=f4e280]:
                    - listitem [ref=f4e281]:
                      - button "role 文本 · 9 字符 · assistant" [ref=f4e282] [cursor=pointer]:
                        - strong [ref=f4e283]: role
                        - generic [ref=f4e284]: 文本 · 9 字符 · assistant
                    - listitem [ref=f4e285]:
                      - button "content null" [ref=f4e286] [cursor=pointer]:
                        - strong [ref=f4e287]: content
                        - generic [ref=f4e288]: "null"
                    - listitem [ref=f4e289]:
                      - button "tool_calls 数组 · 1 项" [ref=f4e290] [cursor=pointer]:
                        - strong [ref=f4e291]: tool_calls
                        - generic [ref=f4e292]: 数组 · 1 项
              - group [ref=f4e293]:
                - generic "助手工具调用协议" [ref=f4e294] [cursor=pointer]
            - article [ref=f4e295]:
              - strong [ref=f4e296]: tool
              - generic [ref=f4e297]:
                - generic [ref=f4e298]:
                  - generic [ref=f4e299]: tool 原文 · 2,907 字符
                  - button "复制原文" [ref=f4e300] [cursor=pointer]
                - region "tool 原文" [ref=f4e301]:
                  - generic [ref=f4e302]: "{\"sourceUrl\":\"https://docs.python.org/3/tutorial/introduction.html\",\"title\":\"Actual tutorial\",\"textContent\":\"Python arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\"}"
            - article [ref=f4e303]:
              - strong [ref=f4e304]: assistant
              - generic [ref=f4e305]:
                - generic [ref=f4e306]:
                  - generic [ref=f4e307]: 模型回复
                  - button "查看原文" [ref=f4e308] [cursor=pointer]
                - region "模型回复" [ref=f4e309]:
                  - paragraph [ref=f4e311]: invalid JSON stays unchanged
            - article [ref=f4e312]:
              - strong [ref=f4e313]: user
              - generic [ref=f4e314]:
                - generic [ref=f4e315]:
                  - generic [ref=f4e316]: user 原文 · 1,213 字符
                  - button "复制原文" [ref=f4e317] [cursor=pointer]
                - region "user 原文" [ref=f4e318]:
                  - generic [ref=f4e319]: "请将本会话已完成的练习整理为可打印的最终自测卷。kind=\"self-test\"；沿用前序练习的题号、题干与选项，题目与答案解析分别放在顶层 questions/answers，knowledgePoints 可省略。输出完整纯 JSON 对象，顶层只允许 formatVersion/kind/topic/knowledgePoints/questions/answers；formatVersion=\"1.0.0\"，topic=\"arithmetic\"。exercise/self-test 只是 kind 的字符串取值，不是字段名，不要增加 exercise 或 self-test 字段。questions/answers 都直接放在顶层，不能嵌套在其他对象内。questions 是恰4个对象的数组，每题含 id/prompt/options；id 是匹配 /^[a-zA-Z0-9][a-zA-Z0-9_-]*$/ 的字符串，最长64；prompt 是非空字符串，最长400。options 是恰4个对象的数组，每项只含 key/text，key 为 A–D 各一个，text 为非空字符串，最长80。数组形状示例：[{\"key\":\"A\",\"text\":\"原A文字\"},{\"key\":\"B\",\"text\":\"原B文字\"},{\"key\":\"C\",\"text\":\"原C文字\"},{\"key\":\"D\",\"text\":\"原D文字\"}]；示例仅说明结构，text 须用该题实际选项原文。不能写成以 A/B/C/D 为属性名的对象。answers 是恰4个对象的数组，每项含 questionId/optionKey/explanation/commonMistake/sourceUrls；questionId 引用对应 id，optionKey 选择该题可见 key；explanation/commonMistake 是非空字符串，最长400/200；sourceUrls 属于每个答案，是1–2项URL字符串数组，每项最长300，只用 https://docs.python.org/3/tutorial/introduction.html（可带fragment）。kind=\"exercise\" 时 knowledgePoints 必填，必须是恰6项非空字符串的数组，每项最长200，不能用对象；kind=\"self-test\" 时 knowledgePoints 可省略，若提供仍须满足同样规则。题干/选项/解析/提醒/知识点长度按Unicode code points，原始JSON最多24000。禁止额外字段、隐藏value、平台 runId 或签名，不用Markdown围栏。公开题原样保留： floor-division: 19 // 4 的结果是什么？ remainder: 19 % 4 的结果是什么？"
            - article [ref=f4e320]:
              - strong [ref=f4e321]: assistant
              - generic [ref=f4e322]:
                - generic [ref=f4e323]:
                  - generic [ref=f4e324]: 模型回复
                  - button "查看原文" [ref=f4e325] [cursor=pointer]
                - region "模型回复" [ref=f4e326]:
                  - paragraph [ref=f4e328]:
                    - text: "{\"formatVersion\":\"1.0.0\",\"kind\":\"self-test\",\"topic\":\"arithmetic\",\"questions\":[{\"id\":\"floor-division\",\"prompt\":\"19 // 4 的结果是什么？\",\"options\":[{\"key\":\"A\",\"text\":\"other-1\"},{\"key\":\"B\",\"text\":\"4\"},{\"key\":\"C\",\"text\":\"other-2\"},{\"key\":\"D\",\"text\":\"other-3\"}]},{\"id\":\"remainder\",\"prompt\":\"19 % 4 的结果是什么？\",\"options\":[{\"key\":\"A\",\"text\":\"other-1\"},{\"key\":\"B\",\"text\":\"3\"},{\"key\":\"C\",\"text\":\"other-2\"},{\"key\":\"D\",\"text\":\"other-3\"}]},{\"id\":\"free-one\",\"prompt\":\"arithmetic 自由练习 free-one\",\"options\":[{\"key\":\"A\",\"text\":\"选项一\"},{\"key\":\"B\",\"text\":\"选项二\"},{\"key\":\"C\",\"text\":\"选项三\"},{\"key\":\"D\",\"text\":\"选项四\"}]},{\"id\":\"free-two\",\"prompt\":\"arithmetic 自由练习 free-two\",\"options\":[{\"key\":\"A\",\"text\":\"选项一\"},{\"key\":\"B\",\"text\":\"选项二\"},{\"key\":\"C\",\"text\":\"选项三\"},{\"key\":\"D\",\"text\":\"选项四\"}]}],\"answers\":[{\"questionId\":\"floor-division\",\"optionKey\":\"B\",\"explanation\":\"公开题解释由确定性样本提供；自由题语义不宣称验证。\",\"commonMistake\":\"注意实际结果与显示选项。\",\"sourceUrls\":[\""
                    - 'link "https://docs.python.org/3/tutorial/introduction.html\"]},{\"questionId\":\"remainder\",\"optionKey\":\"B\",\"explanation\":\"公开题解释由确定性样本提供；自由题语义不宣称验证。\",\"commonMistake\":\"注意实际结果与显示选项。\",\"sourceUrls\":[\"https://docs.python.org/3/tutorial/introduction.html\"]},{\"questionId\":\"free-one\",\"optionKey\":\"B\",\"explanation\":\"公开题解释由确定性样本提供；自由题语义不宣称验证。\",\"commonMistake\":\"注意实际结果与显示选项。\",\"sourceUrls\":[\"https://docs.python.org/3/tutorial/introduction.html\"]},{\"questionId\":\"free-two\",\"optionKey\":\"B\",\"explanation\":\"公开题解释由确定性样本提供；自由题语义不宣称验证。\",\"commonMistake\":\"注意实际结果与显示选项。\",\"sourceUrls\":[\"https://docs.python.org/3/tutorial/introduction.html" [ref=f4e329] [cursor=pointer]':
                      - /url: https://docs.python.org/3/tutorial/introduction.html%22%5D%7D,%7B%22questionId%22:%22remainder%22,%22optionKey%22:%22B%22,%22explanation%22:%22%E5%85%AC%E5%BC%80%E9%A2%98%E8%A7%A3%E9%87%8A%E7%94%B1%E7%A1%AE%E5%AE%9A%E6%80%A7%E6%A0%B7%E6%9C%AC%E6%8F%90%E4%BE%9B%EF%BC%9B%E8%87%AA%E7%94%B1%E9%A2%98%E8%AF%AD%E4%B9%89%E4%B8%8D%E5%AE%A3%E7%A7%B0%E9%AA%8C%E8%AF%81%E3%80%82%22,%22commonMistake%22:%22%E6%B3%A8%E6%84%8F%E5%AE%9E%E9%99%85%E7%BB%93%E6%9E%9C%E4%B8%8E%E6%98%BE%E7%A4%BA%E9%80%89%E9%A1%B9%E3%80%82%22,%22sourceUrls%22:%5B%22https://docs.python.org/3/tutorial/introduction.html%22%5D%7D,%7B%22questionId%22:%22free-one%22,%22optionKey%22:%22B%22,%22explanation%22:%22%E5%85%AC%E5%BC%80%E9%A2%98%E8%A7%A3%E9%87%8A%E7%94%B1%E7%A1%AE%E5%AE%9A%E6%80%A7%E6%A0%B7%E6%9C%AC%E6%8F%90%E4%BE%9B%EF%BC%9B%E8%87%AA%E7%94%B1%E9%A2%98%E8%AF%AD%E4%B9%89%E4%B8%8D%E5%AE%A3%E7%A7%B0%E9%AA%8C%E8%AF%81%E3%80%82%22,%22commonMistake%22:%22%E6%B3%A8%E6%84%8F%E5%AE%9E%E9%99%85%E7%BB%93%E6%9E%9C%E4%B8%8E%E6%98%BE%E7%A4%BA%E9%80%89%E9%A1%B9%E3%80%82%22,%22sourceUrls%22:%5B%22https://docs.python.org/3/tutorial/introduction.html%22%5D%7D,%7B%22questionId%22:%22free-two%22,%22optionKey%22:%22B%22,%22explanation%22:%22%E5%85%AC%E5%BC%80%E9%A2%98%E8%A7%A3%E9%87%8A%E7%94%B1%E7%A1%AE%E5%AE%9A%E6%80%A7%E6%A0%B7%E6%9C%AC%E6%8F%90%E4%BE%9B%EF%BC%9B%E8%87%AA%E7%94%B1%E9%A2%98%E8%AF%AD%E4%B9%89%E4%B8%8D%E5%AE%A3%E7%A7%B0%E9%AA%8C%E8%AF%81%E3%80%82%22,%22commonMistake%22:%22%E6%B3%A8%E6%84%8F%E5%AE%9E%E9%99%85%E7%BB%93%E6%9E%9C%E4%B8%8E%E6%98%BE%E7%A4%BA%E9%80%89%E9%A1%B9%E3%80%82%22,%22sourceUrls%22:%5B%22https://docs.python.org/3/tutorial/introduction.html
                    - text: "\"]}]}"
          - region "当前 Run 实时观察" [ref=f4e330]:
            - paragraph [ref=f4e331]: 运行轨迹已保存 · 观察文本尚未等同于有效历史
            - paragraph [ref=f4e332]: 当前轨迹没有可显示的文本回复。
          - generic [ref=f4e333]:
            - generic [ref=f4e334]:
              - generic [ref=f4e335]:
                - text: 当前任务
                - textbox "当前任务文本" [ref=f4e336]:
                  - /placeholder: 先写学习意图，或打开可编辑模板
              - button "查看与编辑当前任务模板" [ref=f4e337] [cursor=pointer]
              - generic [ref=f4e338]: 0 / 2000 字符
              - generic [ref=f4e339]:
                - button "准备输入（不启动）" [disabled] [ref=f4e340]
                - button "提交并启动当前任务" [disabled] [ref=f4e341]
            - generic [ref=f4e342]:
              - generic [ref=f4e343]:
                - text: 补充当前任务
                - textbox "补充文本" [ref=f4e344]:
                  - /placeholder: 先写学习意图，或打开可编辑模板
              - button "查看与编辑补充模板" [ref=f4e345] [cursor=pointer]
              - generic [ref=f4e346]: 0 / 2000 字符
              - button "提交补充" [disabled] [ref=f4e348]
            - generic [ref=f4e349]:
              - generic [ref=f4e350]:
                - text: 排队下一任务
                - textbox "后续任务文本" [ref=f4e351]:
                  - /placeholder: 先写学习意图，或打开可编辑模板
                  - text: "请将本会话已完成的练习整理为可打印的最终自测卷。kind=\"self-test\"；沿用前序练习的题号、题干与选项，题目与答案解析分别放在顶层 questions/answers，knowledgePoints 可省略。输出完整纯 JSON 对象，顶层只允许 formatVersion/kind/topic/knowledgePoints/questions/answers；formatVersion=\"1.0.0\"，topic=\"arithmetic\"。exercise/self-test 只是 kind 的字符串取值，不是字段名，不要增加 exercise 或 self-test 字段。questions/answers 都直接放在顶层，不能嵌套在其他对象内。questions 是恰4个对象的数组，每题含 id/prompt/options；id 是匹配 /^[a-zA-Z0-9][a-zA-Z0-9_-]*$/ 的字符串，最长64；prompt 是非空字符串，最长400。options 是恰4个对象的数组，每项只含 key/text，key 为 A–D 各一个，text 为非空字符串，最长80。数组形状示例：[{\"key\":\"A\",\"text\":\"原A文字\"},{\"key\":\"B\",\"text\":\"原B文字\"},{\"key\":\"C\",\"text\":\"原C文字\"},{\"key\":\"D\",\"text\":\"原D文字\"}]；示例仅说明结构，text 须用该题实际选项原文。不能写成以 A/B/C/D 为属性名的对象。answers 是恰4个对象的数组，每项含 questionId/optionKey/explanation/commonMistake/sourceUrls；questionId 引用对应 id，optionKey 选择该题可见 key；explanation/commonMistake 是非空字符串，最长400/200；sourceUrls 属于每个答案，是1–2项URL字符串数组，每项最长300，只用 https://docs.python.org/3/tutorial/introduction.html（可带fragment）。kind=\"exercise\" 时 knowledgePoints 必填，必须是恰6项非空字符串的数组，每项最长200，不能用对象；kind=\"self-test\" 时 knowledgePoints 可省略，若提供仍须满足同样规则。题干/选项/解析/提醒/知识点长度按Unicode code points，原始JSON最多24000。禁止额外字段、隐藏value、平台 runId 或签名，不用Markdown围栏。公开题原样保留： floor-division: 19 // 4 的结果是什么？ remainder: 19 % 4 的结果是什么？"
              - button "查看与编辑后续任务模板" [ref=f4e352] [cursor=pointer]
              - generic [ref=f4e353]: 1213 / 2000 字符
              - button "加入后续队列" [disabled] [ref=f4e355]
          - generic [ref=f4e356]:
            - checkbox "准备教学预设：首次真实模型请求发出后，按普通入口提交后续任务；过晚会保留原文" [disabled] [ref=f4e357]
            - text: 准备教学预设：首次真实模型请求发出后，按普通入口提交后续任务；过晚会保留原文
          - paragraph [ref=f4e358]: 每会话最多 3 条待处理补充、3 项未开始后续任务；每次手动启动后最多自动接续 3 项。
          - region "输入操作账本" [ref=f4e359]:
            - heading "输入与暂停待办" [level=4] [ref=f4e360]
            - article [ref=f4e361]:
              - paragraph [ref=f4e362]: 请把当前练习改为面向零基础学习者，最终只保留4道选择题（含任务公开的两道必保留题），每题增加一条常见错误提醒。
              - generic [ref=f4e363]: 当前任务补充 · 教学预设 · 已生效 · call 8618d172-a3a9-46e3-a0dd-30732b23a350
            - article [ref=f4e364]:
              - paragraph [ref=f4e365]: 请使用 read_webpage 读取 https://docs.python.org/3/tutorial/introduction.html，为我整理 Python 算术学习笔记，说明资料来源。
              - generic [ref=f4e366]: 当前任务 · 手动输入 · 暂停待处理 · 需手动选择继续
              - generic [ref=f4e367]:
                - button "编辑此输入" [disabled] [ref=f4e368]
                - button "撤回" [disabled] [ref=f4e369]
            - article [ref=f4e370]:
              - paragraph [ref=f4e371]: "我要学习 Python 算术。请重新读取 https://docs.python.org/3/tutorial/introduction.html，整理6个知识点，先拟8道候选练习（含两道公开题），核对答案与资料。沿用已学要求：面向零基础，将候选收敛为4道选择题，每题给出常见错误提醒。最终交付 kind=\"exercise\"，knowledgePoints 恰6项。输出完整纯 JSON 对象，顶层只允许 formatVersion/kind/topic/knowledgePoints/questions/answers；formatVersion=\"1.0.0\"，topic=\"arithmetic\"。exercise/self-test 只是 kind 的字符串取值，不是字段名，不要增加 exercise 或 self-test 字段。questions/answers 都直接放在顶层，不能嵌套在其他对象内。questions 是恰4个对象的数组，每题含 id/prompt/options；id 是匹配 /^[a-zA-Z0-9][a-zA-Z0-9_-]*$/ 的字符串，最长64；prompt 是非空字符串，最长400。options 是恰4个对象的数组，每项只含 key/text，key 为 A–D 各一个，text 为非空字符串，最长80。数组形状示例：[{\"key\":\"A\",\"text\":\"原A文字\"},{\"key\":\"B\",\"text\":\"原B文字\"},{\"key\":\"C\",\"text\":\"原C文字\"},{\"key\":\"D\",\"text\":\"原D文字\"}]；示例仅说明结构，text 须用该题实际选项原文。不能写成以 A/B/C/D 为属性名的对象。answers 是恰4个对象的数组，每项含 questionId/optionKey/explanation/commonMistake/sourceUrls；questionId 引用对应 id，optionKey 选择该题可见 key；explanation/commonMistake 是非空字符串，最长400/200；sourceUrls 属于每个答案，是1–2项URL字符串数组，每项最长300，只用 https://docs.python.org/3/tutorial/introduction.html（可带fragment）。kind=\"exercise\" 时 knowledgePoints 必填，必须是恰6项非空字符串的数组，每项最长200，不能用对象；kind=\"self-test\" 时 knowledgePoints 可省略，若提供仍须满足同样规则。题干/选项/解析/提醒/知识点长度按Unicode code points，原始JSON最多24000。禁止额外字段、隐藏value、平台 runId 或签名，不用Markdown围栏。公开题原样保留： floor-division: 19 // 4 的结果是什么？ remainder: 19 % 4 的结果是什么？"
              - generic [ref=f4e372]: 当前任务 · 手动输入 · 已生效 · call 3f5c458b-041f-48a7-a27b-489f9abc9bc7
            - article [ref=f4e373]:
              - paragraph [ref=f4e374]: 请把本会话刚才保存的笔记整理为便于复习的速查版。使用本次消息中真实提供的笔记与资料；缺少资料时请明确说明。
              - generic [ref=f4e375]: 当前任务 · 手动输入 · 已生效 · call ce020b27-9ab8-448b-ad97-4ef80ee7e10f
            - article [ref=f4e376]:
              - paragraph [ref=f4e377]: "我要学习 Python 算术。请重新读取 https://docs.python.org/3/tutorial/introduction.html，整理6个知识点，先拟8道候选练习（含两道公开题），核对答案与资料。沿用已学要求：面向零基础，将候选收敛为4道选择题，每题给出常见错误提醒。最终交付 kind=\"exercise\"，knowledgePoints 恰6项。输出完整纯 JSON 对象，顶层只允许 formatVersion/kind/topic/knowledgePoints/questions/answers；formatVersion=\"1.0.0\"，topic=\"arithmetic\"。exercise/self-test 只是 kind 的字符串取值，不是字段名，不要增加 exercise 或 self-test 字段。questions/answers 都直接放在顶层，不能嵌套在其他对象内。questions 是恰4个对象的数组，每题含 id/prompt/options；id 是匹配 /^[a-zA-Z0-9][a-zA-Z0-9_-]*$/ 的字符串，最长64；prompt 是非空字符串，最长400。options 是恰4个对象的数组，每项只含 key/text，key 为 A–D 各一个，text 为非空字符串，最长80。数组形状示例：[{\"key\":\"A\",\"text\":\"原A文字\"},{\"key\":\"B\",\"text\":\"原B文字\"},{\"key\":\"C\",\"text\":\"原C文字\"},{\"key\":\"D\",\"text\":\"原D文字\"}]；示例仅说明结构，text 须用该题实际选项原文。不能写成以 A/B/C/D 为属性名的对象。answers 是恰4个对象的数组，每项含 questionId/optionKey/explanation/commonMistake/sourceUrls；questionId 引用对应 id，optionKey 选择该题可见 key；explanation/commonMistake 是非空字符串，最长400/200；sourceUrls 属于每个答案，是1–2项URL字符串数组，每项最长300，只用 https://docs.python.org/3/tutorial/introduction.html（可带fragment）。kind=\"exercise\" 时 knowledgePoints 必填，必须是恰6项非空字符串的数组，每项最长200，不能用对象；kind=\"self-test\" 时 knowledgePoints 可省略，若提供仍须满足同样规则。题干/选项/解析/提醒/知识点长度按Unicode code points，原始JSON最多24000。禁止额外字段、隐藏value、平台 runId 或签名，不用Markdown围栏。公开题原样保留： floor-division: 19 // 4 的结果是什么？ remainder: 19 % 4 的结果是什么？"
              - generic [ref=f4e378]: 当前任务 · 手动输入 · 已生效 · call 4748e047-58a5-46ad-bfd1-1178771d41c4
            - article [ref=f4e379]:
              - paragraph [ref=f4e380]: "请将本会话已完成的练习整理为可打印的最终自测卷。kind=\"self-test\"；沿用前序练习的题号、题干与选项，题目与答案解析分别放在顶层 questions/answers，knowledgePoints 可省略。输出完整纯 JSON 对象，顶层只允许 formatVersion/kind/topic/knowledgePoints/questions/answers；formatVersion=\"1.0.0\"，topic=\"arithmetic\"。exercise/self-test 只是 kind 的字符串取值，不是字段名，不要增加 exercise 或 self-test 字段。questions/answers 都直接放在顶层，不能嵌套在其他对象内。questions 是恰4个对象的数组，每题含 id/prompt/options；id 是匹配 /^[a-zA-Z0-9][a-zA-Z0-9_-]*$/ 的字符串，最长64；prompt 是非空字符串，最长400。options 是恰4个对象的数组，每项只含 key/text，key 为 A–D 各一个，text 为非空字符串，最长80。数组形状示例：[{\"key\":\"A\",\"text\":\"原A文字\"},{\"key\":\"B\",\"text\":\"原B文字\"},{\"key\":\"C\",\"text\":\"原C文字\"},{\"key\":\"D\",\"text\":\"原D文字\"}]；示例仅说明结构，text 须用该题实际选项原文。不能写成以 A/B/C/D 为属性名的对象。answers 是恰4个对象的数组，每项含 questionId/optionKey/explanation/commonMistake/sourceUrls；questionId 引用对应 id，optionKey 选择该题可见 key；explanation/commonMistake 是非空字符串，最长400/200；sourceUrls 属于每个答案，是1–2项URL字符串数组，每项最长300，只用 https://docs.python.org/3/tutorial/introduction.html（可带fragment）。kind=\"exercise\" 时 knowledgePoints 必填，必须是恰6项非空字符串的数组，每项最长200，不能用对象；kind=\"self-test\" 时 knowledgePoints 可省略，若提供仍须满足同样规则。题干/选项/解析/提醒/知识点长度按Unicode code points，原始JSON最多24000。禁止额外字段、隐藏value、平台 runId 或签名，不用Markdown围栏。公开题原样保留： floor-division: 19 // 4 的结果是什么？ remainder: 19 % 4 的结果是什么？"
              - generic [ref=f4e381]: 后续任务 · 手动输入 · 已生效 · call 94cf189a-5f74-4ac9-9275-14f6b230c1d6
            - article [ref=f4e382]:
              - paragraph [ref=f4e383]: 请使用 read_webpage 读取 https://docs.python.org/3/tutorial/introduction.html，为我整理 Python 算术学习笔记，说明资料来源。
              - generic [ref=f4e384]: 当前任务 · 手动输入 · 已生效 · call fba16d60-0f45-4906-9213-4b8900c0c0c3
            - article [ref=f4e385]:
              - paragraph [ref=f4e386]: "请将本会话已完成的练习整理为可打印的最终自测卷。kind=\"self-test\"；沿用前序练习的题号、题干与选项，题目与答案解析分别放在顶层 questions/answers，knowledgePoints 可省略。输出完整纯 JSON 对象，顶层只允许 formatVersion/kind/topic/knowledgePoints/questions/answers；formatVersion=\"1.0.0\"，topic=\"arithmetic\"。exercise/self-test 只是 kind 的字符串取值，不是字段名，不要增加 exercise 或 self-test 字段。questions/answers 都直接放在顶层，不能嵌套在其他对象内。questions 是恰4个对象的数组，每题含 id/prompt/options；id 是匹配 /^[a-zA-Z0-9][a-zA-Z0-9_-]*$/ 的字符串，最长64；prompt 是非空字符串，最长400。options 是恰4个对象的数组，每项只含 key/text，key 为 A–D 各一个，text 为非空字符串，最长80。数组形状示例：[{\"key\":\"A\",\"text\":\"原A文字\"},{\"key\":\"B\",\"text\":\"原B文字\"},{\"key\":\"C\",\"text\":\"原C文字\"},{\"key\":\"D\",\"text\":\"原D文字\"}]；示例仅说明结构，text 须用该题实际选项原文。不能写成以 A/B/C/D 为属性名的对象。answers 是恰4个对象的数组，每项含 questionId/optionKey/explanation/commonMistake/sourceUrls；questionId 引用对应 id，optionKey 选择该题可见 key；explanation/commonMistake 是非空字符串，最长400/200；sourceUrls 属于每个答案，是1–2项URL字符串数组，每项最长300，只用 https://docs.python.org/3/tutorial/introduction.html（可带fragment）。kind=\"exercise\" 时 knowledgePoints 必填，必须是恰6项非空字符串的数组，每项最长200，不能用对象；kind=\"self-test\" 时 knowledgePoints 可省略，若提供仍须满足同样规则。题干/选项/解析/提醒/知识点长度按Unicode code points，原始JSON最多24000。禁止额外字段、隐藏value、平台 runId 或签名，不用Markdown围栏。公开题原样保留： floor-division: 19 // 4 的结果是什么？ remainder: 19 % 4 的结果是什么？"
              - generic [ref=f4e387]: 后续任务 · 手动输入 · 已生效 · call 2e2f8c9e-d05c-403b-ab21-f0658ae501d0
            - article [ref=f4e388]:
              - paragraph [ref=f4e389]: "我要学习 Python 算术。请重新读取 https://docs.python.org/3/tutorial/introduction.html，整理6个知识点，先拟8道候选练习（含两道公开题），核对答案与资料。沿用已学要求：面向零基础，将候选收敛为4道选择题，每题给出常见错误提醒。最终交付 kind=\"exercise\"，knowledgePoints 恰6项。输出完整纯 JSON 对象，顶层只允许 formatVersion/kind/topic/knowledgePoints/questions/answers；formatVersion=\"1.0.0\"，topic=\"arithmetic\"。exercise/self-test 只是 kind 的字符串取值，不是字段名，不要增加 exercise 或 self-test 字段。questions/answers 都直接放在顶层，不能嵌套在其他对象内。questions 是恰4个对象的数组，每题含 id/prompt/options；id 是匹配 /^[a-zA-Z0-9][a-zA-Z0-9_-]*$/ 的字符串，最长64；prompt 是非空字符串，最长400。options 是恰4个对象的数组，每项只含 key/text，key 为 A–D 各一个，text 为非空字符串，最长80。数组形状示例：[{\"key\":\"A\",\"text\":\"原A文字\"},{\"key\":\"B\",\"text\":\"原B文字\"},{\"key\":\"C\",\"text\":\"原C文字\"},{\"key\":\"D\",\"text\":\"原D文字\"}]；示例仅说明结构，text 须用该题实际选项原文。不能写成以 A/B/C/D 为属性名的对象。answers 是恰4个对象的数组，每项含 questionId/optionKey/explanation/commonMistake/sourceUrls；questionId 引用对应 id，optionKey 选择该题可见 key；explanation/commonMistake 是非空字符串，最长400/200；sourceUrls 属于每个答案，是1–2项URL字符串数组，每项最长300，只用 https://docs.python.org/3/tutorial/introduction.html（可带fragment）。kind=\"exercise\" 时 knowledgePoints 必填，必须是恰6项非空字符串的数组，每项最长200，不能用对象；kind=\"self-test\" 时 knowledgePoints 可省略，若提供仍须满足同样规则。题干/选项/解析/提醒/知识点长度按Unicode code points，原始JSON最多24000。禁止额外字段、隐藏value、平台 runId 或签名，不用Markdown围栏。公开题原样保留： floor-division: 19 // 4 的结果是什么？ remainder: 19 % 4 的结果是什么？"
              - generic [ref=f4e390]: 当前任务 · 手动输入 · 已生效 · call ffae8baf-338f-49c4-aafb-18589397f1ef
            - article [ref=f4e391]:
              - paragraph [ref=f4e392]: "我要学习 Python 算术。请重新读取 https://docs.python.org/3/tutorial/introduction.html，整理6个知识点，先拟8道候选练习（含两道公开题），核对答案与资料。我会在运行中另行补充面向谁、保留几题的要求；收到后再完成最终练习。最终交付 kind=\"exercise\"，knowledgePoints 恰6项。输出完整纯 JSON 对象，顶层只允许 formatVersion/kind/topic/knowledgePoints/questions/answers；formatVersion=\"1.0.0\"，topic=\"arithmetic\"。exercise/self-test 只是 kind 的字符串取值，不是字段名，不要增加 exercise 或 self-test 字段。questions/answers 都直接放在顶层，不能嵌套在其他对象内。questions 是恰4个对象的数组，每题含 id/prompt/options；id 是匹配 /^[a-zA-Z0-9][a-zA-Z0-9_-]*$/ 的字符串，最长64；prompt 是非空字符串，最长400。options 是恰4个对象的数组，每项只含 key/text，key 为 A–D 各一个，text 为非空字符串，最长80。数组形状示例：[{\"key\":\"A\",\"text\":\"原A文字\"},{\"key\":\"B\",\"text\":\"原B文字\"},{\"key\":\"C\",\"text\":\"原C文字\"},{\"key\":\"D\",\"text\":\"原D文字\"}]；示例仅说明结构，text 须用该题实际选项原文。不能写成以 A/B/C/D 为属性名的对象。answers 是恰4个对象的数组，每项含 questionId/optionKey/explanation/commonMistake/sourceUrls；questionId 引用对应 id，optionKey 选择该题可见 key；explanation/commonMistake 是非空字符串，最长400/200；sourceUrls 属于每个答案，是1–2项URL字符串数组，每项最长300，只用 https://docs.python.org/3/tutorial/introduction.html（可带fragment）。kind=\"exercise\" 时 knowledgePoints 必填，必须是恰6项非空字符串的数组，每项最长200，不能用对象；kind=\"self-test\" 时 knowledgePoints 可省略，若提供仍须满足同样规则。题干/选项/解析/提醒/知识点长度按Unicode code points，原始JSON最多24000。禁止额外字段、隐藏value、平台 runId 或签名，不用Markdown围栏。公开题原样保留： floor-division: 19 // 4 的结果是什么？ remainder: 19 % 4 的结果是什么？"
              - generic [ref=f4e393]: 当前任务 · 手动输入 · 已生效 · call 8b3a778f-3ce4-449d-a3f1-9b6a13d1ed01
          - group [ref=f4e394]:
            - generic "完整有效历史与实际请求详情" [ref=f4e395] [cursor=pointer]
```

# Test source

```ts
  58  |       try { const response = await original.apply(this, args); record('fetch-response', { status: response.status }); return response; }
  59  |       catch (error) { record('fetch-error', { error: describe(error), aborted: signal?.aborted, reason: describe(signal?.reason) }); throw error; }
  60  |     };
  61  |   });
  62  | });
  63  | test.afterEach(async ({ page }, info) => {
  64  |   if (!process.env.LEVEL05_DIAGNOSE_DELIVERY) return;
  65  |   await mkdir(out, { recursive: true });
  66  |   // Preserve the forensic state before interacting with a possibly modal UI.
  67  |   await writeFile(out + '/delivery-diagnostics.json', JSON.stringify(diagnosticEvents, null, 2));
  68  |   await writeFile(out + '/final-storage.json.gz', gzipSync(JSON.stringify(await page.context().storageState({ indexedDB: true }))));
  69  |   if (info.status !== info.expectedStatus) {
  70  |     const dialog = page.getByRole('dialog', { name: '确认实际 A / B 交付' });
  71  |     if (await dialog.isVisible()) await dialog.getByRole('button', { name: '关闭', exact: true }).click();
  72  |     for (const summary of await page.locator('details > summary').filter({ hasText: '查看技术详情' }).all()) {
  73  |       if (await summary.isVisible() && !(await summary.evaluate(element => element.parentElement?.hasAttribute('open')))) await summary.click();
  74  |     }
  75  |     await page.screenshot({ path: out + '/failure-technical.png', fullPage: true });
  76  |     await writeFile(out + '/failure-visible.txt', await page.locator('body').innerText());
  77  |   }
  78  | });
  79  | async function stored(page: Page, table: string) {
  80  |   return page.evaluate(async name => { const db = await new Promise<IDBDatabase>((resolve, reject) => { const r = indexedDB.open('agent-learning-workspace-v2'); r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); }); const values = await new Promise<unknown[]>((resolve, reject) => { const r = db.transaction(name).objectStore(name).getAll(); r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); }); db.close(); return values; }, table);
  81  | }
  82  | const draft = async (page: Page) => DraftSchema.parse((await stored(page, 'drafts')).find(value => (value as { levelId: string }).levelId === 'session-control'));
  83  | async function open(page: Page) {
  84  |   await page.goto('/'); await readTutorial(page, 'connect-model');
  85  |   await page.getByRole('button', { name:'打开目录', exact:true }).click();
  86  |   await page.locator('#course-navigation button').filter({hasText:'会话与运行控制'}).click();
  87  |   await readTutorial(page, 'session-control');
  88  |   await expect(page.getByRole('region', {name:'第五关工作区'})).toBeVisible();
  89  |   const source = await (await page.request.get('/__level05/seed')).json() as CanvasLastPassedResponse;
  90  |   expect((await draft(page)).solution.bindings).toEqual(source.execution!.solution.bindings);
  91  |   expect((await draft(page)).editorState.fieldValues.canvasV2).toBeTruthy();
  92  |   return source;
  93  | }
  94  | async function capture(page: Page, name: string, widths = [1440, 420, 390]) { await mkdir(out, {recursive:true}); for (const width of widths) { await page.setViewportSize({width,height:1000}); await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true); await page.screenshot({path:out+'/'+name+'-'+width+'.png'}); } await page.setViewportSize({width:1440,height:1000}); }
  95  | const deliveryEvidence: unknown[] = [];
  96  | async function submitDelivery(page: Page, expected: string) {
  97  |   const dialog=page.getByRole('dialog',{name:'确认实际 A / B 交付'});
  98  |   const response=page.waitForResponse(r=>r.url().endsWith('/api/v1/submissions'),{timeout:30000}), at=Date.now();
  99  |   const button=dialog.getByRole('button',{name:'确认交付已有两份作品'}); await button.focus(); await page.keyboard.press('Enter');
  100 |   const http=await response, headersMs=Date.now()-at, bytes=Number(http.headers()['content-length']);
  101 |   expect(http.status()).toBe(200); await http.finished(); const bodyMs=Date.now()-at;
  102 |   await expect.poll(()=>page.evaluate(()=>(globalThis as unknown as {delivery:{phase:string}}).delivery.phase)).toBe('parsed');
  103 |   const parsed=await page.evaluate(()=>(globalThis as unknown as {delivery:{elapsed:number;report:{status:string}}}).delivery);
  104 |   expect(parsed.report.status).toBe(expected); await expect(dialog).not.toBeVisible(); await expect(page.getByRole('button',{name:'交付评测：确认 A / B 实际材料'})).toBeEnabled();
  105 |   const evidence={bytes,headersMs,bodyMs,parsedMs:parsed.elapsed,durableUiMs:Date.now()-at,report:parsed.report};
  106 |   console.log('actual delivery phases',JSON.stringify(evidence)); deliveryEvidence.push(evidence); await writeFile(out+'/capacity.json',JSON.stringify(deliveryEvidence,null,2));
  107 | }
  108 | async function tab(page: Page, name: string) { await page.getByRole('tab', { name, exact: true }).click(); }
  109 | async function create(page: Page, name: string, topic: string) {
  110 |   await page.getByRole('button', { name: '新建会话', exact: true }).click();
  111 |   const dialog = page.getByRole('dialog', { name: '新建独立会话' });
  112 |   await dialog.getByLabel('会话名称').fill(name); await dialog.getByLabel('主题').selectOption(topic);
  113 |   await dialog.getByRole('button', { name: '确认保存' }).click(); await expect(dialog).not.toBeVisible();
  114 |   await expect(page.locator('.session-main h3').first()).toHaveText(name);
  115 | }
  116 | async function wireRound(page: Page, round: SessionRound) {
  117 |   console.log('wire', round);
  118 |   await tab(page, '内核编辑');
  119 |   const current = await draft(page), solved = sessionRoundReference(SolutionSpecSchema.parse(current.solution), round), scope = sessionRoundScope(solved, round);
  120 |   await tab(page, '五轮教学'); if (process.env.LEVEL07_TEACHING_EVIDENCE && round >= 3) { await capture(page, 'round-'+round+'-ordinary', [1920]); await page.getByText('局部接线例子', { exact: true }).click(); await capture(page, 'round-'+round+'-local', [1920]); } await page.getByRole('button', { name: /帮助 4.*完整参考/ }).click(); if (process.env.LEVEL07_TEACHING_EVIDENCE && round >= 3) await capture(page, 'round-'+round+'-advanced', [1920]);
  121 |   expect(JSON.parse(await page.locator('.session-course details').filter({has:page.getByText('当前实际内核的完整接线参考（只读）',{exact:true})}).locator('pre').innerText())).toEqual(solved); expect((await draft(page)).solution).toEqual(current.solution); await tab(page, '内核编辑');
  122 |   const panel = page.locator('.session-kernel:visible').last();
  123 |   async function wire(from: string, to: string, reference = false) {
  124 |     const source = reference ? panel.getByRole('button', { name: from }).first() : panel.getByRole('button', { name: from, exact: true });
  125 |     const target = panel.getByRole('button', { name: to, exact: true });
  126 |     try { await expect(source).toBeEnabled(); } catch(e) { await mkdir(out,{recursive:true}); await writeFile(out+'/wire-disabled-dom.html',await page.content()); await writeFile(out+'/wire-disabled-state.json',JSON.stringify({from,to,round,draft:await draft(page),url:page.url(),body:await page.locator('body').innerText(),state:await page.evaluate(()=>({x:scrollX,y:scrollY,width:document.documentElement.scrollWidth,height:document.documentElement.scrollHeight}))},null,2)); throw e; } await source.focus(); await page.keyboard.press('Enter');
  127 |     await expect(source).toHaveAttribute('aria-pressed', 'true'); await expect(target).toBeEnabled();
  128 |     await target.focus(); await page.keyboard.press('Space'); await expect(source).toHaveAttribute('aria-pressed', 'false');
  129 |     await expect(panel.getByRole('checkbox', { name: '更换已有连接' })).toBeEnabled();
  130 |   }
  131 |   for (const node of solved.agents[0]!.flow.nodes) for (const [port, value] of Object.entries(node.inputs)) {
  132 |     const old = current.solution.agents[0]!.flow.nodes.find(n => n.id === node.id)?.inputs[port];
  133 |     if (JSON.stringify(old) === JSON.stringify(value)) continue;
  134 |     if (value.kind === 'output') await wire(`${value.nodeId} output ${value.port}`, `${node.id} input ${port}`);
  135 |     else { const ref = scope.references.find(r => JSON.stringify(r.ref) === JSON.stringify(value)); if (!ref) throw Error(JSON.stringify(value)); await wire(ref.label, `${node.id} input ${port}`, true); }
  136 |   }
  137 |   for (const edge of solved.agents[0]!.flow.edges) if (!current.solution.agents[0]!.flow.edges.some(e => e.from === edge.from && e.exit === edge.exit && e.to === edge.to)) {
  138 |     await wire(`${edge.from} exit ${edge.exit}`, `${edge.to} entry enter`);
  139 |   }
  140 |   await expect.poll(async () => (await draft(page)).solution).toEqual(solved);
  141 | }
  142 | async function select(page: Page, name: string) { await tab(page, 'Session 会话'); await page.locator('.session-list').getByRole('button', { name: new RegExp(name) }).click(); await expect(page.locator('.session-main h3').first()).toHaveText(name); }
  143 | async function run(page: Page, topic: 'arithmetic' | 'conditionals', round: number, preset = false, invalid = false) {
  144 |   console.log('run', round, topic);
  145 |   console.log('browser compiler', await page.evaluate(async encoded => { try { const path = '/src/levels/session/presentation.ts'; const mod = await import(path); const result = mod.compileSessionDraft(JSON.parse(encoded)); return { ok: result.ok, diagnostics: result.diagnostics }; } catch (error) { return String(error); } }, JSON.stringify(await draft(page))));
  146 |   const before = await (await page.request.get('/__level05/state')).json();
  147 |   await page.request.post('/__level05/plan', { data: { topic, round, hold: round >= 4, invalid } });
  148 |   if (!(await page.getByRole('textbox', { name: '当前任务文本' }).inputValue())) await applyTemplate(page, 'initial'); if (round === 4 && !(await page.getByRole('textbox', { name: '补充文本', exact: true }).inputValue())) await applyTemplate(page, 'supplement'); if (round === 5 && !(await page.getByRole('textbox', { name: '后续任务文本' }).inputValue())) await applyTemplate(page, 'followUp');
  149 |   const sentInitial = await page.getByRole('textbox', { name: '当前任务文本' }).inputValue();
  150 |   if (round >= 4) await page.getByRole('checkbox', { name: /准备教学预设/ }).setChecked(preset);
  151 |   await page.getByRole('button', { name: '提交并启动当前任务', exact: true }).click();
  152 |   await expect.poll(async () => (await (await page.request.get('/__level05/state')).json()).calls).toBeGreaterThan(before.calls);
  153 |   console.log('request-index', JSON.stringify({ cumulativeCalls: before.calls, currentInstanceRequests: before.requests.length, round, topic }));
  154 |   const firstMessages = (await (await page.request.get('/__level05/state')).json()).requests[before.requests.length] as {role:string;content:string}[]; expect(firstMessages.at(-1)?.content).toBe(sentInitial); if (round === 4) expect(firstMessages.some(message => message.content === sessionRoundInput(4, topic).supplement)).toBe(false);
  155 |   if (round >= 4) {
  156 |     if (preset) await expect(page.locator('.session-pending').filter({ hasText: '教学预设' }).last()).toContainText('待处理');
  157 |     else { const add=page.getByRole('button', { name: round === 4 ? '提交补充' : '加入后续队列', exact: true }); await expect(add).toBeEnabled(); await add.focus(); await page.keyboard.press('Enter'); }
> 158 |     await page.request.post('/__level05/release');
      |                        ^ Error: apiRequestContext.post: read ECONNRESET
  159 |   }
  160 |   // The chain has multiple real consumption/save barriers. Each must advance
  161 |   // within the backend's 30s durable window; 30s is not a whole-chain budget.
  162 |   const progress = async () => page.evaluate(async () => { const db=await new Promise<IDBDatabase>(resolve=>{const r=indexedDB.open('agent-learning-workspace-v2');r.onsuccess=()=>resolve(r.result);}); const get=<T,>(name:string)=>new Promise<T[]>(resolve=>{const r=db.transaction(name).objectStore(name).getAll();r.onsuccess=()=>resolve(r.result);}); const leases=await get<{ownerId:string;lease?:{runId:string}}>('workspaceLeases'), runs=await get<{runId:string;response:{state:{status:string;checkpoint?:{checkpointId:string};consumption?:{consumptionId:string}}}}>('sessionRuns'), heads=await get<{revision:number}>('sessionHeads');db.close();const lease=leases[0], state=runs.find(r=>r.runId===lease?.lease?.runId)?.response.state;return JSON.stringify({owner:lease?.ownerId,runId:lease?.lease?.runId,status:state?.status,checkpoint:state?.checkpoint?.checkpointId,consumption:state?.consumption?.consumptionId,revisions:heads.map(h=>h.revision)}); });
  163 |   while (await page.getByRole('button',{name:'停止当前工作区任务'}).isVisible()) { const marker=await progress(), barrierStarted=Date.now(); await expect.poll(async()=>await page.getByRole('button',{name:'停止当前工作区任务'}).isVisible() ? progress() : null,{timeout:30000}).not.toBe(marker); barrierEvidence.push({topic,round,invalid,elapsedMs:Date.now()-barrierStarted,before:JSON.parse(marker),after:JSON.parse(await progress())}); }
  164 |   await writeFile(out+'/barriers.json',JSON.stringify(barrierEvidence,null,2));
  165 |   const currentHeads=(await stored(page,'sessionHeads')) as {reports?:{status:string;createdAt:string}[]}[];
  166 |   expect(currentHeads.flatMap(h=>h.reports??[]).every(report=>report.status==='completed')).toBe(true);
  167 |   await expect(page.locator('.session-status')).toContainText('草稿已保存');
  168 |   await expect(page.locator('.session-status')).toContainText(/空闲|已保存 \/ 暂停待办/); console.log('saved run summary', JSON.stringify((await stored(page, 'sessionHeads')).flatMap(value => (value as { reports?: {runId:string;status:string;error:unknown;calls:{kind:string;status:string}[]}[] }).reports ?? []).map(report => ({runId:report.runId,status:report.status,error:report.error,calls:report.calls.map(call=>({kind:call.kind,status:call.status}))}))));
  169 | }
  170 | test('actual inherited five rounds, explicit keyboard wires, durable history, cross-session ownership and formal A/B delivery', async ({ page }) => {
  171 |   test.setTimeout(660000); // Includes three real 61-second rate-limit windows. await mkdir(out, { recursive: true });
  172 |   const initialCalls = (await (await page.request.get('/__level05/state')).json()).calls;
  173 |   const errors: string[] = []; page.on('pageerror', error => { errors.push(error.message); console.log('PAGE_ERROR',error.stack); });
  174 |   const source = await (await page.request.get('/__level05/seed')).json() as CanvasLastPassedResponse;
  175 |   if (process.env.LEVEL05_RESUME_SCENE) { await page.goto('/'); await page.getByRole('button', {name:'建立新会话',exact:true}).click(); await expect(page.getByRole('region',{name:'第五关工作区'})).toBeVisible(); await expect(page.locator('.session-status')).toContainText('已保存 / 暂停待办'); await tab(page,'内核编辑');  await page.getByLabel('API key',{exact:true}).fill('explicit-test-only-browser-key'); await page.getByRole('button',{name:'绑定当前会话',exact:true}).click(); } else {
  176 |   await open(page);
  177 |   await page.getByRole('button', { name: '我还不熟悉，逐轮学习' }).click();
  178 |   await tab(page, '内核编辑'); 
  179 |   await page.getByLabel('API key', {exact:true}).fill('explicit-test-only-browser-key'); await page.getByRole('button', { name: '绑定当前会话', exact: true }).click();
  180 |   await expect(page.locator('.session-settings')).toContainText('会话已绑定');
  181 |   await tab(page, 'Session 会话'); await create(page, 'A 待改名', 'arithmetic'); await applyTemplate(page, 'initial'); await page.getByRole('button', { name: '准备输入（不启动）', exact: true }).click();
  182 |   await page.getByRole('button',{name:'改名',exact:true}).click(); await page.getByRole('dialog').getByLabel('会话名称').fill('A 算术学习'); await page.getByRole('dialog').getByRole('button',{name:'确认保存'}).click(); await expect(page.getByRole('dialog')).not.toBeVisible();
  183 |   await create(page, 'B 条件分支学习', 'conditionals'); await applyTemplate(page, 'initial'); await page.getByRole('button', { name: '准备输入（不启动）', exact: true }).click();
  184 |   expect((await (await page.request.get('/__level05/state')).json()).calls).toBe(initialCalls);
  185 |   for (const round of [2, 3, 4, 5] as const) {
  186 |     // The real server permits 240 reads/minute. Pace this accelerated multi-round
  187 |     // fixture at idle boundaries; retain the production limiter and recovery semantics.
  188 |     if (round > 2) await page.waitForTimeout(61000);
  189 |     await tab(page, '五轮教学'); await page.getByRole('button', { name: `进入第 ${round} 轮，显式连接新能力` }).click();
  190 |     const missing = structuredClone((await draft(page)).solution); await page.reload();
  191 |     await expect(page.getByRole('region', { name: '第五关工作区' })).toBeVisible(); expect((await draft(page)).solution).toEqual(missing);
  192 |     await wireRound(page, round);
  193 |     // Reload intentionally clears in-memory credentials. Existing configuration and input history remain.
  194 |      await page.getByLabel('API key', {exact:true}).fill('explicit-test-only-browser-key'); await page.getByRole('button', { name: '绑定当前会话', exact: true }).click(); await expect(page.locator('.session-settings')).toContainText('会话已绑定');
  195 |     for (const topic of ['arithmetic', 'conditionals'] as const) { await select(page, topic === 'arithmetic' ? 'A 算术学习' : 'B 条件分支学习'); await run(page, topic, round, round === 4); }
  196 |     if (round === 3) {
  197 |       const actual = await (await page.request.get('/__level05/state')).json();
  198 |       expect(actual.requests.at(-1).some((message: { content: string }) => message.content?.includes('conditionals 实际保存的笔记'))).toBe(true);
  199 |     }
  200 |   }
  201 |   }
  202 |   if (process.env.LEVEL05_RETAIN_SCENE && !process.env.LEVEL05_RESUME_SCENE) await writeFile('test-results/level05-scene/storage.json.gz', gzipSync(JSON.stringify(await page.context().storageState({ indexedDB: true }))));
  203 |   await page.evaluate(async diagnose => { const path='/src/api/session-client.ts'; const {HttpSessionApiClient}=await import(path); const original=HttpSessionApiClient.prototype.submitWorks; HttpSessionApiClient.prototype.submitWorks=async function(...args: unknown[]) { const start=Date.now(); (globalThis as unknown as { delivery: unknown }).delivery={phase:'requested',start}; try { const response=await original.apply(this,args); (globalThis as unknown as { delivery: unknown }).delivery={phase:'parsed',elapsed:Date.now()-start,report:response.report}; return response; } catch(error) { if (diagnose) console.log('DELIVERY_TRACE '+JSON.stringify({event:'submitWorks-error',at:Date.now(),elapsedMs:Date.now()-start,error:error instanceof Error ? {name:error.name,message:error.message,stack:error.stack} : String(error)})); throw error; } }; }, !!process.env.LEVEL05_DIAGNOSE_DELIVERY);
  204 |   await tab(page, '作品与交付'); await page.getByRole('button', { name: '交付评测：确认 A / B 实际材料' }).click();
  205 |   const dialog = page.getByRole('dialog', { name: '确认实际 A / B 交付' }); await expect(dialog).toBeVisible();
  206 |   let before = (await (await page.request.get('/__level05/state')).json()).calls;
  207 |   await capture(page, 'delivery-confirmation'); await submitDelivery(page,'passed'); await expect(page.getByRole('heading',{name:'两份作品通过'})).toBeVisible();
  208 |   expect((await (await page.request.get('/__level05/state')).json()).calls).toBe(before);
  209 |   const completion = CompletionSnapshotSchema.parse((await stored(page, 'completionSnapshots')).find(value => (value as { levelId: string }).levelId === 'session-control'));
  210 |   expect(completion.evaluationSnapshot.sessionSubmission?.arithmetic.finalRunId).toBeTruthy();
  211 |   expect(completion.evaluationSnapshot.bindings).toEqual(source.execution!.solution.bindings);
  212 |   const completeBytes=Buffer.from(JSON.stringify(completion)), completeHash=createHash('sha256').update(completeBytes).digest('hex'); await writeFile(out+'/completion.json.gz',gzipSync(completeBytes));
  213 |   for (const invalid of [true, false]) {
  214 |     await select(page, 'A 算术学习'); await run(page, 'arithmetic', 5, false, invalid);
  215 |     await tab(page, '作品与交付'); if (invalid) await expect(page.getByRole('alert').filter({ hasText: /JSON/ }).first()).toBeVisible();
  216 |     await page.getByRole('button', { name: '交付评测：确认 A / B 实际材料' }).click(); await submitDelivery(page,invalid ? 'not_passed' : 'passed');
  217 |     await expect(page.getByRole('heading', { name: invalid ? '作品尚未通过' : '两份作品通过', exact: true })).toBeVisible();
  218 |     const finalRunId = await page.evaluate(async () => { const id=(globalThis as unknown as {delivery:{report:{submissionId:string}}}).delivery.report.submissionId; const db=await new Promise<IDBDatabase>(resolve=>{const r=indexedDB.open('agent-learning-workspace-v2');r.onsuccess=()=>resolve(r.result);}); const result=await new Promise<string>(resolve=>{const r=db.transaction('sessionSubmissions').objectStore('sessionSubmissions').get(id);r.onsuccess=()=>resolve(r.result.snapshot.conditionals.finalRunId);});db.close();return result;});
  219 |     expect(finalRunId).toBe(completion.evaluationSnapshot.sessionSubmission!.conditionals.finalRunId);
  220 |   }
  221 |   await page.getByText('展开实际通过的会话内核奖励',{exact:true}).click(); await page.getByRole('button',{name:/展开实际组件/}).click(); await expect(page.getByText(/实际组件 .*只读展开/)).toBeVisible(); await page.getByText('展开实际通过的会话内核奖励',{exact:true}).click();
  222 |   for (const [name, topic] of [['A 算术学习','arithmetic'],['B 条件分支学习','conditionals']]) {
  223 |     await select(page,name!); await tab(page,'作品与交付');
  224 |     if (process.env.LEVEL07_TEACHING_EVIDENCE) { await expect(page.getByRole('heading',{name:topic === 'arithmetic' ? '算术练习' : '条件分支练习',exact:true})).toBeVisible(); await expect(page.getByRole('heading',{name:topic === 'arithmetic' ? '算术最终自测卷' : '条件分支最终自测卷',exact:true})).toBeVisible(); await capture(page,'artifacts-'+topic,[1920]); await page.getByRole('button',{name:'全屏工作区',exact:true}).click(); await capture(page,'artifacts-fullscreen-'+topic,[1920]); await page.keyboard.press('Escape'); }
  225 |     await page.evaluate(()=>{window.print=()=>undefined;});
  226 |     await page.getByRole('button',{name:'打印本卷（题目与答案分区）'}).last().click();
  227 |     await expect(page.locator('.print-selected .answers')).toHaveAttribute('open','');
  228 |     const pdf=await page.pdf({path:out+'/paper-'+topic+'.pdf',format:'A4',printBackground:true});
  229 |     const pages=(pdf.toString('latin1').match(/\/Type \/Page\b/g)??[]).length; expect(pages).toBeGreaterThanOrEqual(2); expect(pages).toBeLessThanOrEqual(6);
  230 |     await page.evaluate(()=>window.dispatchEvent(new Event('afterprint'))); await expect(page.locator('.print-selected')).toHaveCount(0);
  231 |   }
  232 |   before = (await (await page.request.get('/__level05/state')).json()).calls;
  233 |   for (const width of [1440, 420, 390]) { await page.setViewportSize({ width, height: 1000 }); await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true); await page.screenshot({ path: `${out}/delivery-${width}.png`, fullPage: true }); }
  234 |   await page.setViewportSize({ width: 1440, height: 1000 });
  235 |   await tab(page, '内核编辑'); await page.getByLabel('本次模型调用上限').selectOption('7');
  236 |   await tab(page, '作品与交付'); await page.getByRole('button', { name: '交付评测：确认 A / B 实际材料' }).click();
  237 |   const changed = page.getByRole('dialog', { name: '确认实际 A / B 交付' }), old = completion.evaluationSnapshot.sessionSubmission!;
  238 |   await changed.getByLabel(/^实际前序练习 Run/).nth(0).selectOption(old.arithmetic.exerciseRunId!); await changed.getByLabel(/^实际最终自测卷 Run/).nth(0).selectOption(old.arithmetic.finalRunId);
  239 |   await changed.getByLabel(/^实际前序练习 Run/).nth(1).selectOption(old.conditionals.exerciseRunId!); await changed.getByLabel(/^实际最终自测卷 Run/).nth(1).selectOption(old.conditionals.finalRunId);
  240 |   await changed.getByRole('button', { name: '确认交付已有两份作品' }).click(); await expect(page.getByRole('alert').filter({hasText:'两份作品都需要用当前配置'})).toContainText('两份作品都需要用当前配置重新完成第五轮');
  241 |   expect((await (await page.request.get('/__level05/state')).json()).calls).toBe(before); await changed.getByRole('button', { name: '关闭', exact: true }).click();
  242 |   await tab(page, 'Session 会话'); await page.locator('.session-workspace').scrollIntoViewIfNeeded(); await capture(page,'session-long-history'); await page.getByText('完整有效历史与实际请求详情', { exact: true }).click(); const request = page.locator('.session-detail details').filter({ has: page.getByText(/实际模型请求 ·/) }).last(); await request.locator('summary').first().click(); if (process.env.LEVEL07_TEACHING_EVIDENCE) { await expect(request.locator('.captured-request')).toBeVisible(); await capture(page,'captured-actual-messages',[1920]); } await request.getByRole('button', { name: '定位内核与代码' }).click(); await expect(page.getByRole('heading', { name: /实际运行内核 ·/ })).toBeVisible(); await expect(page.getByText('LEVEL 05 · 第 5 / 5 轮')).toBeVisible(); await capture(page,'actual-kernel-detail'); await page.getByRole('button', { name: '返回当前草稿（保留会话与教学轮）' }).click(); await tab(page, 'Session 会话');
  243 |   await page.getByRole('button', { name: '全屏工作区', exact: true }).click(); await page.keyboard.press('Escape'); await expect(page.getByRole('button', { name: '全屏工作区', exact: true })).toBeFocused(); await capture(page,'fullscreen-return');
  244 |   await select(page,'B 条件分支学习'); await page.getByRole('button', { name: '删除会话', exact: true }).click(); await page.getByRole('dialog').getByRole('button', { name: '确认删除会话' }).click();
  245 |   const preservedHash=await page.evaluate(async id=>{const db=await new Promise<IDBDatabase>(resolve=>{const r=indexedDB.open('agent-learning-workspace-v2');r.onsuccess=()=>resolve(r.result);});const value=await new Promise<unknown>(resolve=>{const r=db.transaction('completionSnapshots').objectStore('completionSnapshots').get(id);r.onsuccess=()=>resolve(r.result);});db.close();return [...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(value))))].map(byte=>byte.toString(16).padStart(2,'0')).join('');},completion.snapshotId); expect(preservedHash).toBe(completeHash);
  246 |   expect(errors).toEqual([]);
  247 |   if (process.env.LEVEL07_TEACHING_EVIDENCE) await writeFile(out+'/teaching-templates.json',JSON.stringify({ templates:teachingEvidence, actualRequests:(await (await page.request.get('/__level05/state')).json()).requests.map((messages: {role:string;content:string}[]) => messages.map(message => ({role:message.role,sha256:createHash('sha256').update(JSON.stringify(message)).digest('hex'),contentCodePoints:[...(message.content ?? '')].length}))), oldCompletionShaPreserved:preservedHash===completeHash, realCalls:0 },null,2));
  248 |   await writeFile(`${out}/observations.json`, JSON.stringify({ sourceMethodHash: source.completion!.method.methodHash, completion: {snapshotId:completion.snapshotId,evaluationId:completion.evaluationId,archive:'completion.json.gz',bytes:completeBytes.length,sha256:completeHash,arithmeticRun:completion.evaluationSnapshot.sessionSubmission!.arithmetic.finalRunId,conditionalsRun:completion.evaluationSnapshot.sessionSubmission!.conditionals.finalRunId}, calls: before, errors, keyboardWiring: true, screenshotWidths: [1440, 420, 390], deletionPreservedCompletion: true }, null, 2));
  249 | });
  250 | 
  251 | test('actual browser recovery, global lease, stopped queue and write-only save retry', async ({ page, context }) => {
  252 |   test.setTimeout(180000);
  253 |   await open(page);
  254 |   // Fixed precondition for fault tests only. The preceding test constructs this
  255 |   // graph through all five visible rounds; no Run, evidence or grade is seeded.
  256 |   const prepared = await draft(page); prepared.solution = sessionRoundReference(SolutionSpecSchema.parse(prepared.solution), 5); prepared.editorState.fieldValues.sessionRound = 5;
  257 |   await page.evaluate(async encoded => { const value = JSON.parse(encoded); const db = await new Promise<IDBDatabase>(resolve => { const r = indexedDB.open('agent-learning-workspace-v2'); r.onsuccess = () => resolve(r.result); }); const tx = db.transaction('drafts', 'readwrite'); tx.objectStore('drafts').put(value); await new Promise<void>(resolve => { tx.oncomplete = () => resolve(); }); db.close(); }, JSON.stringify(prepared)); await page.reload();
  258 |   async function bind() {
```