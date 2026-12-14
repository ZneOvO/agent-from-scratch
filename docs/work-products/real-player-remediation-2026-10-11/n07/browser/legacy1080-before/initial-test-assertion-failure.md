# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: teaching-reading.spec.ts >> n07 retained old messages and works at 1080p without model or tool calls
- Location: tests\integration\level05\e2e\teaching-reading.spec.ts:26:1

# Error details

```
Error: expect(received).toBe(expected) // Object.is equality

Expected: 1
Received: 0
```

# Page snapshot

```yaml
- main [ref=f3e3]:
  - generic [ref=f3e4]:
    - generic [ref=f3e9]:
      - heading "从零开始的 Agent 学习" [level=1] [ref=f3e10]
      - generic [ref=f3e11]: 当前关卡：会话与运行控制
    - generic [ref=f3e12]:
      - button "打开目录" [ref=f3e13] [cursor=pointer]
      - button "收起日志" [expanded] [ref=f3e16] [cursor=pointer]
      - generic [ref=f3e19]: v0.3.0
  - status [ref=f3e20]: 作品保存在当前浏览器。清除站点数据会删除本地存档。
  - generic [ref=f3e22]:
    - group
    - region "第五关工作区" [ref=f3e24]:
      - generic [ref=f3e25]:
        - generic [ref=f3e26]:
          - generic [ref=f3e27]: LEVEL 05 · 第 5 / 5 轮
          - heading "会话与运行控制" [level=2] [ref=f3e28]
          - paragraph [ref=f3e29]: 同一内核，独立的算术与条件分支会话。
        - generic [ref=f3e30]:
          - button "课程目录" [ref=f3e31] [cursor=pointer]
          - button "全屏工作区" [ref=f3e32] [cursor=pointer]
      - status [ref=f3e33]: 已保存 / 暂停待办 · 草稿已保存
      - generic [ref=f3e34]:
        - button "恢复连接与已保存会话" [ref=f3e35] [cursor=pointer]
        - generic [ref=f3e36]: 刷新可接回原 Run，预算不重置；排队任务保持暂停。
      - tablist "第五关入口" [ref=f3e37]:
        - tab "五轮教学" [ref=f3e38] [cursor=pointer]
        - tab "内核编辑" [ref=f3e39] [cursor=pointer]
        - tab "Session 会话" [selected] [ref=f3e40] [cursor=pointer]
        - tab "作品与交付" [ref=f3e41] [cursor=pointer]
      - generic [ref=f3e42]:
        - complementary [ref=f3e43]:
          - heading "独立会话" [level=3] [ref=f3e44]
          - button "A 算术学习 · 算术" [pressed] [ref=f3e45] [cursor=pointer]:
            - text: A 算术学习
            - generic [ref=f3e46]: · 算术
          - button "B 条件分支学习 · 条件分支" [ref=f3e47] [cursor=pointer]:
            - text: B 条件分支学习
            - generic [ref=f3e48]: · 条件分支
          - button "新建会话" [ref=f3e49] [cursor=pointer]
        - generic [ref=f3e50]:
          - generic [ref=f3e51]:
            - heading "A 算术学习" [level=3] [ref=f3e52]
            - generic [ref=f3e53]:
              - button "改名" [ref=f3e54] [cursor=pointer]
              - button "删除会话" [ref=f3e55] [cursor=pointer]
              - button "返回内核" [ref=f3e56] [cursor=pointer]
          - paragraph [ref=f3e57]: 完整历史 8 组 · 保存 revision 9
          - generic "真实保存的聊天" [ref=f3e58]:
            - article [ref=f3e59]:
              - strong [ref=f3e60]: user
              - generic [ref=f3e61]:
                - generic [ref=f3e62]:
                  - generic [ref=f3e63]: user 原文 · 79 字符
                  - button "复制原文" [ref=f3e64] [cursor=pointer]
                - region "user 原文" [ref=f3e65]:
                  - generic [ref=f3e66]: 使用 read_webpage 读取 https://docs.python.org/3/tutorial/introduction.html，整理算术笔记。
            - article [ref=f3e67]:
              - strong [ref=f3e68]: assistant
              - region "原始协议 / JSON" [ref=f3e69]:
                - generic [ref=f3e70]:
                  - strong [ref=f3e71]: 原始协议 / JSON
                  - button "根目录" [disabled] [ref=f3e72]
                  - button "返回上一级" [disabled] [ref=f3e73]
                  - button "下载完整 JSON" [ref=f3e74] [cursor=pointer]
                - paragraph [ref=f3e75]: 根目录 · 对象 · 3 字段
                - region "JSON 字段列表" [ref=f3e76]:
                  - list [ref=f3e77]:
                    - listitem [ref=f3e78]:
                      - button "role 文本 · 9 字符 · assistant" [ref=f3e79] [cursor=pointer]:
                        - strong [ref=f3e80]: role
                        - generic [ref=f3e81]: 文本 · 9 字符 · assistant
                    - listitem [ref=f3e82]:
                      - button "content null" [ref=f3e83] [cursor=pointer]:
                        - strong [ref=f3e84]: content
                        - generic [ref=f3e85]: "null"
                    - listitem [ref=f3e86]:
                      - button "tool_calls 数组 · 1 项" [ref=f3e87] [cursor=pointer]:
                        - strong [ref=f3e88]: tool_calls
                        - generic [ref=f3e89]: 数组 · 1 项
              - group [ref=f3e90]:
                - generic "助手工具调用协议" [ref=f3e91] [cursor=pointer]
            - article [ref=f3e92]:
              - strong [ref=f3e93]: tool
              - generic [ref=f3e94]:
                - generic [ref=f3e95]:
                  - generic [ref=f3e96]: tool 原文 · 2,907 字符
                  - button "复制原文" [ref=f3e97] [cursor=pointer]
                - region "tool 原文" [ref=f3e98]:
                  - generic [ref=f3e99]: "{\"sourceUrl\":\"https://docs.python.org/3/tutorial/introduction.html\",\"title\":\"Actual tutorial\",\"textContent\":\"Python arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\"}"
            - article [ref=f3e100]:
              - strong [ref=f3e101]: assistant
              - generic [ref=f3e102]:
                - generic [ref=f3e103]:
                  - generic [ref=f3e104]: 模型回复
                  - button "查看原文" [ref=f3e105] [cursor=pointer]
                - region "模型回复" [ref=f3e106]:
                  - paragraph [ref=f3e108]: arithmetic 实际保存的笔记
            - article [ref=f3e109]:
              - strong [ref=f3e110]: user
              - generic [ref=f3e111]:
                - generic [ref=f3e112]:
                  - generic [ref=f3e113]: user 原文 · 26 字符
                  - button "复制原文" [ref=f3e114] [cursor=pointer]
                - region "user 原文" [ref=f3e115]:
                  - generic [ref=f3e116]: 把刚才的笔记改成速查版，使用本会话已保存的真实资料。
            - article [ref=f3e117]:
              - strong [ref=f3e118]: assistant
              - generic [ref=f3e119]:
                - generic [ref=f3e120]:
                  - generic [ref=f3e121]: 模型回复
                  - button "查看原文" [ref=f3e122] [cursor=pointer]
                - region "模型回复" [ref=f3e123]:
                  - paragraph [ref=f3e125]: arithmetic 实际保存的笔记
            - article [ref=f3e126]:
              - strong [ref=f3e127]: user
              - generic [ref=f3e128]:
                - generic [ref=f3e129]:
                  - generic [ref=f3e130]: user 原文 · 1,060 字符
                  - button "复制原文" [ref=f3e131] [cursor=pointer]
                - region "user 原文" [ref=f3e132]:
                  - generic [ref=f3e133]: "重新读取 https://docs.python.org/3/tutorial/introduction.html，先整理6个知识点，编写8道算术练习（保留两道公开题）并核对答案来源。补充要求到达后保留4题，kind=\"exercise\"，knowledgePoints 恰有6项。输出完整纯 JSON 对象，顶层只允许 formatVersion/kind/topic/knowledgePoints/questions/answers；formatVersion=\"1.0.0\"，topic=\"arithmetic\"。exercise/self-test 只是 kind 的字符串取值，不是字段名，不要增加 exercise 或 self-test 字段。questions/answers 都直接放在顶层，不能嵌套在其他对象内。questions 恰4个对象，每题含 id/prompt/options；id 是匹配 /^[a-zA-Z0-9][a-zA-Z0-9_-]*$/ 的字符串，最长64；prompt 是非空字符串，最长400。options 恰4个对象，key 为 A–D 各一个，text 为非空字符串，最长80。answers 恰4个对象，每项含 questionId/optionKey/explanation/commonMistake/sourceUrls；questionId 引用对应 id，optionKey 选择该题可见 key；explanation/commonMistake 是非空字符串，最长400/200；sourceUrls 属于每个答案，是1–2项URL字符串数组，每项最长300，只用 https://docs.python.org/3/tutorial/introduction.html（可带fragment）。kind=\"exercise\" 时 knowledgePoints 必填，必须是恰6项非空字符串的数组，每项最长200，不能用对象；kind=\"self-test\" 时 knowledgePoints 可省略，若提供仍须满足同样规则。题干/选项/解析/提醒/知识点长度按Unicode code points，原始JSON最多24000。禁止额外字段、隐藏value、平台 runId 或签名，不用Markdown围栏。公开题原样保留： floor-division: 19 // 4 的结果是什么？ remainder: 19 % 4 的结果是什么？"
            - article [ref=f3e134]:
              - strong [ref=f3e135]: assistant
              - region "原始协议 / JSON" [ref=f3e136]:
                - generic [ref=f3e137]:
                  - strong [ref=f3e138]: 原始协议 / JSON
                  - button "根目录" [disabled] [ref=f3e139]
                  - button "返回上一级" [disabled] [ref=f3e140]
                  - button "下载完整 JSON" [ref=f3e141] [cursor=pointer]
                - paragraph [ref=f3e142]: 根目录 · 对象 · 3 字段
                - region "JSON 字段列表" [ref=f3e143]:
                  - list [ref=f3e144]:
                    - listitem [ref=f3e145]:
                      - button "role 文本 · 9 字符 · assistant" [ref=f3e146] [cursor=pointer]:
                        - strong [ref=f3e147]: role
                        - generic [ref=f3e148]: 文本 · 9 字符 · assistant
                    - listitem [ref=f3e149]:
                      - button "content null" [ref=f3e150] [cursor=pointer]:
                        - strong [ref=f3e151]: content
                        - generic [ref=f3e152]: "null"
                    - listitem [ref=f3e153]:
                      - button "tool_calls 数组 · 1 项" [ref=f3e154] [cursor=pointer]:
                        - strong [ref=f3e155]: tool_calls
                        - generic [ref=f3e156]: 数组 · 1 项
              - group [ref=f3e157]:
                - generic "助手工具调用协议" [ref=f3e158] [cursor=pointer]
            - article [ref=f3e159]:
              - strong [ref=f3e160]: tool
              - generic [ref=f3e161]:
                - generic [ref=f3e162]:
                  - generic [ref=f3e163]: tool 原文 · 2,907 字符
                  - button "复制原文" [ref=f3e164] [cursor=pointer]
                - region "tool 原文" [ref=f3e165]:
                  - generic [ref=f3e166]: "{\"sourceUrl\":\"https://docs.python.org/3/tutorial/introduction.html\",\"title\":\"Actual tutorial\",\"textContent\":\"Python arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\"}"
            - article [ref=f3e167]:
              - strong [ref=f3e168]: user
              - generic [ref=f3e169]:
                - generic [ref=f3e170]:
                  - generic [ref=f3e171]: user 原文 · 52 字符
                  - button "复制原文" [ref=f3e172] [cursor=pointer]
                - region "user 原文" [ref=f3e173]:
                  - generic [ref=f3e174]: 改为面向零基础学习者，只保留4道选择题，其中保留任务已公开的两道必保留题，并为每题增加一条常见错误提醒。
            - article [ref=f3e175]:
              - strong [ref=f3e176]: assistant
              - generic [ref=f3e177]:
                - generic [ref=f3e178]:
                  - generic [ref=f3e179]: 模型回复
                  - button "查看原文" [ref=f3e180] [cursor=pointer]
                - region "模型回复" [ref=f3e181]:
                  - paragraph [ref=f3e183]:
                    - text: "{\"formatVersion\":\"1.0.0\",\"kind\":\"exercise\",\"topic\":\"arithmetic\",\"knowledgePoints\":[\"知识点 1\",\"知识点 2\",\"知识点 3\",\"知识点 4\",\"知识点 5\",\"知识点 6\"],\"questions\":[{\"id\":\"floor-division\",\"prompt\":\"19 // 4 的结果是什么？\",\"options\":[{\"key\":\"A\",\"text\":\"other-1\"},{\"key\":\"B\",\"text\":\"4\"},{\"key\":\"C\",\"text\":\"other-2\"},{\"key\":\"D\",\"text\":\"other-3\"}]},{\"id\":\"remainder\",\"prompt\":\"19 % 4 的结果是什么？\",\"options\":[{\"key\":\"A\",\"text\":\"other-1\"},{\"key\":\"B\",\"text\":\"3\"},{\"key\":\"C\",\"text\":\"other-2\"},{\"key\":\"D\",\"text\":\"other-3\"}]},{\"id\":\"free-one\",\"prompt\":\"arithmetic 自由练习 free-one\",\"options\":[{\"key\":\"A\",\"text\":\"选项一\"},{\"key\":\"B\",\"text\":\"选项二\"},{\"key\":\"C\",\"text\":\"选项三\"},{\"key\":\"D\",\"text\":\"选项四\"}]},{\"id\":\"free-two\",\"prompt\":\"arithmetic 自由练习 free-two\",\"options\":[{\"key\":\"A\",\"text\":\"选项一\"},{\"key\":\"B\",\"text\":\"选项二\"},{\"key\":\"C\",\"text\":\"选项三\"},{\"key\":\"D\",\"text\":\"选项四\"}]}],\"answers\":[{\"questionId\":\"floor-division\",\"optionKey\":\"B\",\"explanation\":\"公开题解释由确定性样本提供；自由题语义不宣称验证。\",\"commonMistake\":\"注意实际结果与显示选项。\",\"sourceUrls\":[\""
                    - 'link "https://docs.python.org/3/tutorial/introduction.html\"]},{\"questionId\":\"remainder\",\"optionKey\":\"B\",\"explanation\":\"公开题解释由确定性样本提供；自由题语义不宣称验证。\",\"commonMistake\":\"注意实际结果与显示选项。\",\"sourceUrls\":[\"https://docs.python.org/3/tutorial/introduction.html\"]},{\"questionId\":\"free-one\",\"optionKey\":\"B\",\"explanation\":\"公开题解释由确定性样本提供；自由题语义不宣称验证。\",\"commonMistake\":\"注意实际结果与显示选项。\",\"sourceUrls\":[\"https://docs.python.org/3/tutorial/introduction.html\"]},{\"questionId\":\"free-two\",\"optionKey\":\"B\",\"explanation\":\"公开题解释由确定性样本提供；自由题语义不宣称验证。\",\"commonMistake\":\"注意实际结果与显示选项。\",\"sourceUrls\":[\"https://docs.python.org/3/tutorial/introduction.html" [ref=f3e184] [cursor=pointer]':
                      - /url: https://docs.python.org/3/tutorial/introduction.html%22%5D%7D,%7B%22questionId%22:%22remainder%22,%22optionKey%22:%22B%22,%22explanation%22:%22%E5%85%AC%E5%BC%80%E9%A2%98%E8%A7%A3%E9%87%8A%E7%94%B1%E7%A1%AE%E5%AE%9A%E6%80%A7%E6%A0%B7%E6%9C%AC%E6%8F%90%E4%BE%9B%EF%BC%9B%E8%87%AA%E7%94%B1%E9%A2%98%E8%AF%AD%E4%B9%89%E4%B8%8D%E5%AE%A3%E7%A7%B0%E9%AA%8C%E8%AF%81%E3%80%82%22,%22commonMistake%22:%22%E6%B3%A8%E6%84%8F%E5%AE%9E%E9%99%85%E7%BB%93%E6%9E%9C%E4%B8%8E%E6%98%BE%E7%A4%BA%E9%80%89%E9%A1%B9%E3%80%82%22,%22sourceUrls%22:%5B%22https://docs.python.org/3/tutorial/introduction.html%22%5D%7D,%7B%22questionId%22:%22free-one%22,%22optionKey%22:%22B%22,%22explanation%22:%22%E5%85%AC%E5%BC%80%E9%A2%98%E8%A7%A3%E9%87%8A%E7%94%B1%E7%A1%AE%E5%AE%9A%E6%80%A7%E6%A0%B7%E6%9C%AC%E6%8F%90%E4%BE%9B%EF%BC%9B%E8%87%AA%E7%94%B1%E9%A2%98%E8%AF%AD%E4%B9%89%E4%B8%8D%E5%AE%A3%E7%A7%B0%E9%AA%8C%E8%AF%81%E3%80%82%22,%22commonMistake%22:%22%E6%B3%A8%E6%84%8F%E5%AE%9E%E9%99%85%E7%BB%93%E6%9E%9C%E4%B8%8E%E6%98%BE%E7%A4%BA%E9%80%89%E9%A1%B9%E3%80%82%22,%22sourceUrls%22:%5B%22https://docs.python.org/3/tutorial/introduction.html%22%5D%7D,%7B%22questionId%22:%22free-two%22,%22optionKey%22:%22B%22,%22explanation%22:%22%E5%85%AC%E5%BC%80%E9%A2%98%E8%A7%A3%E9%87%8A%E7%94%B1%E7%A1%AE%E5%AE%9A%E6%80%A7%E6%A0%B7%E6%9C%AC%E6%8F%90%E4%BE%9B%EF%BC%9B%E8%87%AA%E7%94%B1%E9%A2%98%E8%AF%AD%E4%B9%89%E4%B8%8D%E5%AE%A3%E7%A7%B0%E9%AA%8C%E8%AF%81%E3%80%82%22,%22commonMistake%22:%22%E6%B3%A8%E6%84%8F%E5%AE%9E%E9%99%85%E7%BB%93%E6%9E%9C%E4%B8%8E%E6%98%BE%E7%A4%BA%E9%80%89%E9%A1%B9%E3%80%82%22,%22sourceUrls%22:%5B%22https://docs.python.org/3/tutorial/introduction.html
                    - text: "\"]}]}"
            - article [ref=f3e185]:
              - strong [ref=f3e186]: user
              - generic [ref=f3e187]:
                - generic [ref=f3e188]:
                  - generic [ref=f3e189]: user 原文 · 1,082 字符
                  - button "复制原文" [ref=f3e190] [cursor=pointer]
                - region "user 原文" [ref=f3e191]:
                  - generic [ref=f3e192]: "重新读取 https://docs.python.org/3/tutorial/introduction.html，先整理6个知识点，编写8道算术练习（保留两道公开题）并核对答案来源。再按已学习要求面向零基础保留4道选择题，每题增加常见错误提醒；最终 kind=\"exercise\"，knowledgePoints 恰有6项。输出完整纯 JSON 对象，顶层只允许 formatVersion/kind/topic/knowledgePoints/questions/answers；formatVersion=\"1.0.0\"，topic=\"arithmetic\"。exercise/self-test 只是 kind 的字符串取值，不是字段名，不要增加 exercise 或 self-test 字段。questions/answers 都直接放在顶层，不能嵌套在其他对象内。questions 恰4个对象，每题含 id/prompt/options；id 是匹配 /^[a-zA-Z0-9][a-zA-Z0-9_-]*$/ 的字符串，最长64；prompt 是非空字符串，最长400。options 恰4个对象，key 为 A–D 各一个，text 为非空字符串，最长80。answers 恰4个对象，每项含 questionId/optionKey/explanation/commonMistake/sourceUrls；questionId 引用对应 id，optionKey 选择该题可见 key；explanation/commonMistake 是非空字符串，最长400/200；sourceUrls 属于每个答案，是1–2项URL字符串数组，每项最长300，只用 https://docs.python.org/3/tutorial/introduction.html（可带fragment）。kind=\"exercise\" 时 knowledgePoints 必填，必须是恰6项非空字符串的数组，每项最长200，不能用对象；kind=\"self-test\" 时 knowledgePoints 可省略，若提供仍须满足同样规则。题干/选项/解析/提醒/知识点长度按Unicode code points，原始JSON最多24000。禁止额外字段、隐藏value、平台 runId 或签名，不用Markdown围栏。公开题原样保留： floor-division: 19 // 4 的结果是什么？ remainder: 19 % 4 的结果是什么？"
            - article [ref=f3e193]:
              - strong [ref=f3e194]: assistant
              - region "原始协议 / JSON" [ref=f3e195]:
                - generic [ref=f3e196]:
                  - strong [ref=f3e197]: 原始协议 / JSON
                  - button "根目录" [disabled] [ref=f3e198]
                  - button "返回上一级" [disabled] [ref=f3e199]
                  - button "下载完整 JSON" [ref=f3e200] [cursor=pointer]
                - paragraph [ref=f3e201]: 根目录 · 对象 · 3 字段
                - region "JSON 字段列表" [ref=f3e202]:
                  - list [ref=f3e203]:
                    - listitem [ref=f3e204]:
                      - button "role 文本 · 9 字符 · assistant" [ref=f3e205] [cursor=pointer]:
                        - strong [ref=f3e206]: role
                        - generic [ref=f3e207]: 文本 · 9 字符 · assistant
                    - listitem [ref=f3e208]:
                      - button "content null" [ref=f3e209] [cursor=pointer]:
                        - strong [ref=f3e210]: content
                        - generic [ref=f3e211]: "null"
                    - listitem [ref=f3e212]:
                      - button "tool_calls 数组 · 1 项" [ref=f3e213] [cursor=pointer]:
                        - strong [ref=f3e214]: tool_calls
                        - generic [ref=f3e215]: 数组 · 1 项
              - group [ref=f3e216]:
                - generic "助手工具调用协议" [ref=f3e217] [cursor=pointer]
            - article [ref=f3e218]:
              - strong [ref=f3e219]: tool
              - generic [ref=f3e220]:
                - generic [ref=f3e221]:
                  - generic [ref=f3e222]: tool 原文 · 2,907 字符
                  - button "复制原文" [ref=f3e223] [cursor=pointer]
                - region "tool 原文" [ref=f3e224]:
                  - generic [ref=f3e225]: "{\"sourceUrl\":\"https://docs.python.org/3/tutorial/introduction.html\",\"title\":\"Actual tutorial\",\"textContent\":\"Python arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\"}"
            - article [ref=f3e226]:
              - strong [ref=f3e227]: assistant
              - generic [ref=f3e228]:
                - generic [ref=f3e229]:
                  - generic [ref=f3e230]: 模型回复
                  - button "查看原文" [ref=f3e231] [cursor=pointer]
                - region "模型回复" [ref=f3e232]:
                  - paragraph [ref=f3e234]:
                    - text: "{\"formatVersion\":\"1.0.0\",\"kind\":\"exercise\",\"topic\":\"arithmetic\",\"knowledgePoints\":[\"知识点 1\",\"知识点 2\",\"知识点 3\",\"知识点 4\",\"知识点 5\",\"知识点 6\"],\"questions\":[{\"id\":\"floor-division\",\"prompt\":\"19 // 4 的结果是什么？\",\"options\":[{\"key\":\"A\",\"text\":\"other-1\"},{\"key\":\"B\",\"text\":\"4\"},{\"key\":\"C\",\"text\":\"other-2\"},{\"key\":\"D\",\"text\":\"other-3\"}]},{\"id\":\"remainder\",\"prompt\":\"19 % 4 的结果是什么？\",\"options\":[{\"key\":\"A\",\"text\":\"other-1\"},{\"key\":\"B\",\"text\":\"3\"},{\"key\":\"C\",\"text\":\"other-2\"},{\"key\":\"D\",\"text\":\"other-3\"}]},{\"id\":\"free-one\",\"prompt\":\"arithmetic 自由练习 free-one\",\"options\":[{\"key\":\"A\",\"text\":\"选项一\"},{\"key\":\"B\",\"text\":\"选项二\"},{\"key\":\"C\",\"text\":\"选项三\"},{\"key\":\"D\",\"text\":\"选项四\"}]},{\"id\":\"free-two\",\"prompt\":\"arithmetic 自由练习 free-two\",\"options\":[{\"key\":\"A\",\"text\":\"选项一\"},{\"key\":\"B\",\"text\":\"选项二\"},{\"key\":\"C\",\"text\":\"选项三\"},{\"key\":\"D\",\"text\":\"选项四\"}]}],\"answers\":[{\"questionId\":\"floor-division\",\"optionKey\":\"B\",\"explanation\":\"公开题解释由确定性样本提供；自由题语义不宣称验证。\",\"commonMistake\":\"注意实际结果与显示选项。\",\"sourceUrls\":[\""
                    - 'link "https://docs.python.org/3/tutorial/introduction.html\"]},{\"questionId\":\"remainder\",\"optionKey\":\"B\",\"explanation\":\"公开题解释由确定性样本提供；自由题语义不宣称验证。\",\"commonMistake\":\"注意实际结果与显示选项。\",\"sourceUrls\":[\"https://docs.python.org/3/tutorial/introduction.html\"]},{\"questionId\":\"free-one\",\"optionKey\":\"B\",\"explanation\":\"公开题解释由确定性样本提供；自由题语义不宣称验证。\",\"commonMistake\":\"注意实际结果与显示选项。\",\"sourceUrls\":[\"https://docs.python.org/3/tutorial/introduction.html\"]},{\"questionId\":\"free-two\",\"optionKey\":\"B\",\"explanation\":\"公开题解释由确定性样本提供；自由题语义不宣称验证。\",\"commonMistake\":\"注意实际结果与显示选项。\",\"sourceUrls\":[\"https://docs.python.org/3/tutorial/introduction.html" [ref=f3e235] [cursor=pointer]':
                      - /url: https://docs.python.org/3/tutorial/introduction.html%22%5D%7D,%7B%22questionId%22:%22remainder%22,%22optionKey%22:%22B%22,%22explanation%22:%22%E5%85%AC%E5%BC%80%E9%A2%98%E8%A7%A3%E9%87%8A%E7%94%B1%E7%A1%AE%E5%AE%9A%E6%80%A7%E6%A0%B7%E6%9C%AC%E6%8F%90%E4%BE%9B%EF%BC%9B%E8%87%AA%E7%94%B1%E9%A2%98%E8%AF%AD%E4%B9%89%E4%B8%8D%E5%AE%A3%E7%A7%B0%E9%AA%8C%E8%AF%81%E3%80%82%22,%22commonMistake%22:%22%E6%B3%A8%E6%84%8F%E5%AE%9E%E9%99%85%E7%BB%93%E6%9E%9C%E4%B8%8E%E6%98%BE%E7%A4%BA%E9%80%89%E9%A1%B9%E3%80%82%22,%22sourceUrls%22:%5B%22https://docs.python.org/3/tutorial/introduction.html%22%5D%7D,%7B%22questionId%22:%22free-one%22,%22optionKey%22:%22B%22,%22explanation%22:%22%E5%85%AC%E5%BC%80%E9%A2%98%E8%A7%A3%E9%87%8A%E7%94%B1%E7%A1%AE%E5%AE%9A%E6%80%A7%E6%A0%B7%E6%9C%AC%E6%8F%90%E4%BE%9B%EF%BC%9B%E8%87%AA%E7%94%B1%E9%A2%98%E8%AF%AD%E4%B9%89%E4%B8%8D%E5%AE%A3%E7%A7%B0%E9%AA%8C%E8%AF%81%E3%80%82%22,%22commonMistake%22:%22%E6%B3%A8%E6%84%8F%E5%AE%9E%E9%99%85%E7%BB%93%E6%9E%9C%E4%B8%8E%E6%98%BE%E7%A4%BA%E9%80%89%E9%A1%B9%E3%80%82%22,%22sourceUrls%22:%5B%22https://docs.python.org/3/tutorial/introduction.html%22%5D%7D,%7B%22questionId%22:%22free-two%22,%22optionKey%22:%22B%22,%22explanation%22:%22%E5%85%AC%E5%BC%80%E9%A2%98%E8%A7%A3%E9%87%8A%E7%94%B1%E7%A1%AE%E5%AE%9A%E6%80%A7%E6%A0%B7%E6%9C%AC%E6%8F%90%E4%BE%9B%EF%BC%9B%E8%87%AA%E7%94%B1%E9%A2%98%E8%AF%AD%E4%B9%89%E4%B8%8D%E5%AE%A3%E7%A7%B0%E9%AA%8C%E8%AF%81%E3%80%82%22,%22commonMistake%22:%22%E6%B3%A8%E6%84%8F%E5%AE%9E%E9%99%85%E7%BB%93%E6%9E%9C%E4%B8%8E%E6%98%BE%E7%A4%BA%E9%80%89%E9%A1%B9%E3%80%82%22,%22sourceUrls%22:%5B%22https://docs.python.org/3/tutorial/introduction.html
                    - text: "\"]}]}"
            - article [ref=f3e236]:
              - strong [ref=f3e237]: user
              - generic [ref=f3e238]:
                - generic [ref=f3e239]:
                  - generic [ref=f3e240]: user 原文 · 1,025 字符
                  - button "复制原文" [ref=f3e241] [cursor=pointer]
                - region "user 原文" [ref=f3e242]:
                  - generic [ref=f3e243]: "将本会话完成的练习整理成可打印自测卷，kind=\"self-test\"；沿用前序的题号、题干、选项，题目区与答案解析分别列为顶层 questions/answers 数组，knowledgePoints 可省略。输出完整纯 JSON 对象，顶层只允许 formatVersion/kind/topic/knowledgePoints/questions/answers；formatVersion=\"1.0.0\"，topic=\"arithmetic\"。exercise/self-test 只是 kind 的字符串取值，不是字段名，不要增加 exercise 或 self-test 字段。questions/answers 都直接放在顶层，不能嵌套在其他对象内。questions 恰4个对象，每题含 id/prompt/options；id 是匹配 /^[a-zA-Z0-9][a-zA-Z0-9_-]*$/ 的字符串，最长64；prompt 是非空字符串，最长400。options 恰4个对象，key 为 A–D 各一个，text 为非空字符串，最长80。answers 恰4个对象，每项含 questionId/optionKey/explanation/commonMistake/sourceUrls；questionId 引用对应 id，optionKey 选择该题可见 key；explanation/commonMistake 是非空字符串，最长400/200；sourceUrls 属于每个答案，是1–2项URL字符串数组，每项最长300，只用 https://docs.python.org/3/tutorial/introduction.html（可带fragment）。kind=\"exercise\" 时 knowledgePoints 必填，必须是恰6项非空字符串的数组，每项最长200，不能用对象；kind=\"self-test\" 时 knowledgePoints 可省略，若提供仍须满足同样规则。题干/选项/解析/提醒/知识点长度按Unicode code points，原始JSON最多24000。禁止额外字段、隐藏value、平台 runId 或签名，不用Markdown围栏。公开题原样保留： floor-division: 19 // 4 的结果是什么？ remainder: 19 % 4 的结果是什么？"
            - article [ref=f3e244]:
              - strong [ref=f3e245]: assistant
              - generic [ref=f3e246]:
                - generic [ref=f3e247]:
                  - generic [ref=f3e248]: 模型回复
                  - button "查看原文" [ref=f3e249] [cursor=pointer]
                - region "模型回复" [ref=f3e250]:
                  - paragraph [ref=f3e252]:
                    - text: "{\"formatVersion\":\"1.0.0\",\"kind\":\"self-test\",\"topic\":\"arithmetic\",\"questions\":[{\"id\":\"floor-division\",\"prompt\":\"19 // 4 的结果是什么？\",\"options\":[{\"key\":\"A\",\"text\":\"other-1\"},{\"key\":\"B\",\"text\":\"4\"},{\"key\":\"C\",\"text\":\"other-2\"},{\"key\":\"D\",\"text\":\"other-3\"}]},{\"id\":\"remainder\",\"prompt\":\"19 % 4 的结果是什么？\",\"options\":[{\"key\":\"A\",\"text\":\"other-1\"},{\"key\":\"B\",\"text\":\"3\"},{\"key\":\"C\",\"text\":\"other-2\"},{\"key\":\"D\",\"text\":\"other-3\"}]},{\"id\":\"free-one\",\"prompt\":\"arithmetic 自由练习 free-one\",\"options\":[{\"key\":\"A\",\"text\":\"选项一\"},{\"key\":\"B\",\"text\":\"选项二\"},{\"key\":\"C\",\"text\":\"选项三\"},{\"key\":\"D\",\"text\":\"选项四\"}]},{\"id\":\"free-two\",\"prompt\":\"arithmetic 自由练习 free-two\",\"options\":[{\"key\":\"A\",\"text\":\"选项一\"},{\"key\":\"B\",\"text\":\"选项二\"},{\"key\":\"C\",\"text\":\"选项三\"},{\"key\":\"D\",\"text\":\"选项四\"}]}],\"answers\":[{\"questionId\":\"floor-division\",\"optionKey\":\"B\",\"explanation\":\"公开题解释由确定性样本提供；自由题语义不宣称验证。\",\"commonMistake\":\"注意实际结果与显示选项。\",\"sourceUrls\":[\""
                    - 'link "https://docs.python.org/3/tutorial/introduction.html\"]},{\"questionId\":\"remainder\",\"optionKey\":\"B\",\"explanation\":\"公开题解释由确定性样本提供；自由题语义不宣称验证。\",\"commonMistake\":\"注意实际结果与显示选项。\",\"sourceUrls\":[\"https://docs.python.org/3/tutorial/introduction.html\"]},{\"questionId\":\"free-one\",\"optionKey\":\"B\",\"explanation\":\"公开题解释由确定性样本提供；自由题语义不宣称验证。\",\"commonMistake\":\"注意实际结果与显示选项。\",\"sourceUrls\":[\"https://docs.python.org/3/tutorial/introduction.html\"]},{\"questionId\":\"free-two\",\"optionKey\":\"B\",\"explanation\":\"公开题解释由确定性样本提供；自由题语义不宣称验证。\",\"commonMistake\":\"注意实际结果与显示选项。\",\"sourceUrls\":[\"https://docs.python.org/3/tutorial/introduction.html" [ref=f3e253] [cursor=pointer]':
                      - /url: https://docs.python.org/3/tutorial/introduction.html%22%5D%7D,%7B%22questionId%22:%22remainder%22,%22optionKey%22:%22B%22,%22explanation%22:%22%E5%85%AC%E5%BC%80%E9%A2%98%E8%A7%A3%E9%87%8A%E7%94%B1%E7%A1%AE%E5%AE%9A%E6%80%A7%E6%A0%B7%E6%9C%AC%E6%8F%90%E4%BE%9B%EF%BC%9B%E8%87%AA%E7%94%B1%E9%A2%98%E8%AF%AD%E4%B9%89%E4%B8%8D%E5%AE%A3%E7%A7%B0%E9%AA%8C%E8%AF%81%E3%80%82%22,%22commonMistake%22:%22%E6%B3%A8%E6%84%8F%E5%AE%9E%E9%99%85%E7%BB%93%E6%9E%9C%E4%B8%8E%E6%98%BE%E7%A4%BA%E9%80%89%E9%A1%B9%E3%80%82%22,%22sourceUrls%22:%5B%22https://docs.python.org/3/tutorial/introduction.html%22%5D%7D,%7B%22questionId%22:%22free-one%22,%22optionKey%22:%22B%22,%22explanation%22:%22%E5%85%AC%E5%BC%80%E9%A2%98%E8%A7%A3%E9%87%8A%E7%94%B1%E7%A1%AE%E5%AE%9A%E6%80%A7%E6%A0%B7%E6%9C%AC%E6%8F%90%E4%BE%9B%EF%BC%9B%E8%87%AA%E7%94%B1%E9%A2%98%E8%AF%AD%E4%B9%89%E4%B8%8D%E5%AE%A3%E7%A7%B0%E9%AA%8C%E8%AF%81%E3%80%82%22,%22commonMistake%22:%22%E6%B3%A8%E6%84%8F%E5%AE%9E%E9%99%85%E7%BB%93%E6%9E%9C%E4%B8%8E%E6%98%BE%E7%A4%BA%E9%80%89%E9%A1%B9%E3%80%82%22,%22sourceUrls%22:%5B%22https://docs.python.org/3/tutorial/introduction.html%22%5D%7D,%7B%22questionId%22:%22free-two%22,%22optionKey%22:%22B%22,%22explanation%22:%22%E5%85%AC%E5%BC%80%E9%A2%98%E8%A7%A3%E9%87%8A%E7%94%B1%E7%A1%AE%E5%AE%9A%E6%80%A7%E6%A0%B7%E6%9C%AC%E6%8F%90%E4%BE%9B%EF%BC%9B%E8%87%AA%E7%94%B1%E9%A2%98%E8%AF%AD%E4%B9%89%E4%B8%8D%E5%AE%A3%E7%A7%B0%E9%AA%8C%E8%AF%81%E3%80%82%22,%22commonMistake%22:%22%E6%B3%A8%E6%84%8F%E5%AE%9E%E9%99%85%E7%BB%93%E6%9E%9C%E4%B8%8E%E6%98%BE%E7%A4%BA%E9%80%89%E9%A1%B9%E3%80%82%22,%22sourceUrls%22:%5B%22https://docs.python.org/3/tutorial/introduction.html
                    - text: "\"]}]}"
          - generic [ref=f3e254]:
            - generic [ref=f3e255]:
              - generic [ref=f3e256]:
                - text: 当前任务
                - textbox "当前任务文本" [ref=f3e257]:
                  - /placeholder: 先写学习意图，或打开可编辑模板
              - button "查看与编辑当前任务模板" [ref=f3e258] [cursor=pointer]
              - generic [ref=f3e259]: 0 / 2000 字符
              - generic [ref=f3e260]:
                - button "准备输入（不启动）" [disabled] [ref=f3e261]
                - button "提交并启动当前任务" [disabled] [ref=f3e262]
            - generic [ref=f3e263]:
              - generic [ref=f3e264]:
                - text: 补充当前任务
                - textbox "补充文本" [ref=f3e265]:
                  - /placeholder: 先写学习意图，或打开可编辑模板
              - button "查看与编辑补充模板" [ref=f3e266] [cursor=pointer]
              - generic [ref=f3e267]: 0 / 2000 字符
              - button "提交补充" [disabled] [ref=f3e269]
            - generic [ref=f3e270]:
              - generic [ref=f3e271]:
                - text: 排队下一任务
                - textbox "后续任务文本" [ref=f3e272]:
                  - /placeholder: 先写学习意图，或打开可编辑模板
              - button "查看与编辑后续任务模板" [ref=f3e273] [cursor=pointer]
              - generic [ref=f3e274]: 0 / 2000 字符
              - button "加入后续队列" [disabled] [ref=f3e276]
          - generic [ref=f3e277]:
            - checkbox "准备教学预设：首次真实模型请求发出后，按普通入口提交后续任务；过晚会保留原文" [ref=f3e278]
            - text: 准备教学预设：首次真实模型请求发出后，按普通入口提交后续任务；过晚会保留原文
          - paragraph [ref=f3e279]: 每会话最多 3 条待处理补充、3 项未开始后续任务；每次手动启动后最多自动接续 3 项。
          - region "输入操作账本" [ref=f3e280]:
            - heading "输入与暂停待办" [level=4] [ref=f3e281]
            - article [ref=f3e282]:
              - paragraph [ref=f3e283]: "重新读取 https://docs.python.org/3/tutorial/introduction.html，先整理6个知识点，编写8道算术练习（保留两道公开题）并核对答案来源。再按已学习要求面向零基础保留4道选择题，每题增加常见错误提醒；最终 kind=\"exercise\"，knowledgePoints 恰有6项。输出完整纯 JSON 对象，顶层只允许 formatVersion/kind/topic/knowledgePoints/questions/answers；formatVersion=\"1.0.0\"，topic=\"arithmetic\"。exercise/self-test 只是 kind 的字符串取值，不是字段名，不要增加 exercise 或 self-test 字段。questions/answers 都直接放在顶层，不能嵌套在其他对象内。questions 恰4个对象，每题含 id/prompt/options；id 是匹配 /^[a-zA-Z0-9][a-zA-Z0-9_-]*$/ 的字符串，最长64；prompt 是非空字符串，最长400。options 恰4个对象，key 为 A–D 各一个，text 为非空字符串，最长80。answers 恰4个对象，每项含 questionId/optionKey/explanation/commonMistake/sourceUrls；questionId 引用对应 id，optionKey 选择该题可见 key；explanation/commonMistake 是非空字符串，最长400/200；sourceUrls 属于每个答案，是1–2项URL字符串数组，每项最长300，只用 https://docs.python.org/3/tutorial/introduction.html（可带fragment）。kind=\"exercise\" 时 knowledgePoints 必填，必须是恰6项非空字符串的数组，每项最长200，不能用对象；kind=\"self-test\" 时 knowledgePoints 可省略，若提供仍须满足同样规则。题干/选项/解析/提醒/知识点长度按Unicode code points，原始JSON最多24000。禁止额外字段、隐藏value、平台 runId 或签名，不用Markdown围栏。公开题原样保留： floor-division: 19 // 4 的结果是什么？ remainder: 19 % 4 的结果是什么？"
              - generic [ref=f3e284]: 当前任务 · 手动输入 · 已生效 · call 51ec0660-c7e9-42fc-bcb9-5aa5aebdd21f
            - article [ref=f3e285]:
              - paragraph [ref=f3e286]: "将本会话完成的练习整理成可打印自测卷，kind=\"self-test\"；沿用前序的题号、题干、选项，题目区与答案解析分别列为顶层 questions/answers 数组，knowledgePoints 可省略。输出完整纯 JSON 对象，顶层只允许 formatVersion/kind/topic/knowledgePoints/questions/answers；formatVersion=\"1.0.0\"，topic=\"arithmetic\"。exercise/self-test 只是 kind 的字符串取值，不是字段名，不要增加 exercise 或 self-test 字段。questions/answers 都直接放在顶层，不能嵌套在其他对象内。questions 恰4个对象，每题含 id/prompt/options；id 是匹配 /^[a-zA-Z0-9][a-zA-Z0-9_-]*$/ 的字符串，最长64；prompt 是非空字符串，最长400。options 恰4个对象，key 为 A–D 各一个，text 为非空字符串，最长80。answers 恰4个对象，每项含 questionId/optionKey/explanation/commonMistake/sourceUrls；questionId 引用对应 id，optionKey 选择该题可见 key；explanation/commonMistake 是非空字符串，最长400/200；sourceUrls 属于每个答案，是1–2项URL字符串数组，每项最长300，只用 https://docs.python.org/3/tutorial/introduction.html（可带fragment）。kind=\"exercise\" 时 knowledgePoints 必填，必须是恰6项非空字符串的数组，每项最长200，不能用对象；kind=\"self-test\" 时 knowledgePoints 可省略，若提供仍须满足同样规则。题干/选项/解析/提醒/知识点长度按Unicode code points，原始JSON最多24000。禁止额外字段、隐藏value、平台 runId 或签名，不用Markdown围栏。公开题原样保留： floor-division: 19 // 4 的结果是什么？ remainder: 19 % 4 的结果是什么？"
              - generic [ref=f3e287]: 后续任务 · 手动输入 · 已生效 · call 9f9553ef-e7cd-47c9-a144-d6c3d3a491d2
            - article [ref=f3e288]:
              - paragraph [ref=f3e289]: 改为面向零基础学习者，只保留4道选择题，其中保留任务已公开的两道必保留题，并为每题增加一条常见错误提醒。
              - generic [ref=f3e290]: 当前任务补充 · 教学预设 · 已生效 · call 71199fa8-b5ef-4dab-8c2a-5f1015bf2ba0
            - article [ref=f3e291]:
              - paragraph [ref=f3e292]: 使用 read_webpage 读取 https://docs.python.org/3/tutorial/introduction.html，整理算术笔记。
              - generic [ref=f3e293]: 当前任务 · 手动输入 · 已生效 · call 27d4efd1-3e93-42a8-8cf1-a44146ba6900
            - article [ref=f3e294]:
              - paragraph [ref=f3e295]: "重新读取 https://docs.python.org/3/tutorial/introduction.html，先整理6个知识点，编写8道算术练习（保留两道公开题）并核对答案来源。补充要求到达后保留4题，kind=\"exercise\"，knowledgePoints 恰有6项。输出完整纯 JSON 对象，顶层只允许 formatVersion/kind/topic/knowledgePoints/questions/answers；formatVersion=\"1.0.0\"，topic=\"arithmetic\"。exercise/self-test 只是 kind 的字符串取值，不是字段名，不要增加 exercise 或 self-test 字段。questions/answers 都直接放在顶层，不能嵌套在其他对象内。questions 恰4个对象，每题含 id/prompt/options；id 是匹配 /^[a-zA-Z0-9][a-zA-Z0-9_-]*$/ 的字符串，最长64；prompt 是非空字符串，最长400。options 恰4个对象，key 为 A–D 各一个，text 为非空字符串，最长80。answers 恰4个对象，每项含 questionId/optionKey/explanation/commonMistake/sourceUrls；questionId 引用对应 id，optionKey 选择该题可见 key；explanation/commonMistake 是非空字符串，最长400/200；sourceUrls 属于每个答案，是1–2项URL字符串数组，每项最长300，只用 https://docs.python.org/3/tutorial/introduction.html（可带fragment）。kind=\"exercise\" 时 knowledgePoints 必填，必须是恰6项非空字符串的数组，每项最长200，不能用对象；kind=\"self-test\" 时 knowledgePoints 可省略，若提供仍须满足同样规则。题干/选项/解析/提醒/知识点长度按Unicode code points，原始JSON最多24000。禁止额外字段、隐藏value、平台 runId 或签名，不用Markdown围栏。公开题原样保留： floor-division: 19 // 4 的结果是什么？ remainder: 19 % 4 的结果是什么？"
              - generic [ref=f3e296]: 当前任务 · 手动输入 · 已生效 · call be8dbe36-171c-400f-85b0-0c7d5cd4d066
            - article [ref=f3e297]:
              - paragraph [ref=f3e298]: 使用 read_webpage 读取 https://docs.python.org/3/tutorial/introduction.html，整理算术笔记。
              - generic [ref=f3e299]: 当前任务 · 手动输入 · 暂停待处理 · 需手动选择继续
              - generic [ref=f3e300]:
                - button "编辑此输入" [ref=f3e301] [cursor=pointer]
                - button "撤回" [ref=f3e302] [cursor=pointer]
                - button "预览并手动继续" [ref=f3e303] [cursor=pointer]
            - article [ref=f3e304]:
              - paragraph [ref=f3e305]: 把刚才的笔记改成速查版，使用本会话已保存的真实资料。
              - generic [ref=f3e306]: 当前任务 · 手动输入 · 已生效 · call d4280c74-5d74-44dc-b9e5-c660a63e6434
          - group [ref=f3e307]:
            - generic "完整有效历史与实际请求详情" [ref=f3e308] [cursor=pointer]
            - group [ref=f3e309]:
              - generic "完整工具组 · run-582a8e67-bbb7-487e-aeaf-255c3f64d17c" [ref=f3e310] [cursor=pointer]
            - group [ref=f3e311]:
              - generic "完整回答 · run-582a8e67-bbb7-487e-aeaf-255c3f64d17c" [ref=f3e312] [cursor=pointer]
            - group [ref=f3e313]:
              - generic "完整回答 · run-e77d7217-176f-4cff-95e6-fb83eec6b35b" [ref=f3e314] [cursor=pointer]
            - group [ref=f3e315]:
              - generic "完整工具组 · run-f5ccc62a-9ef8-4d7a-92c3-6e37e0adab51" [ref=f3e316] [cursor=pointer]
            - group [ref=f3e317]:
              - generic "完整回答 · run-f5ccc62a-9ef8-4d7a-92c3-6e37e0adab51" [ref=f3e318] [cursor=pointer]
            - group [ref=f3e319]:
              - generic "完整工具组 · run-f68bb833-e406-4d63-9cfd-7d71782c956c" [ref=f3e320] [cursor=pointer]
            - group [ref=f3e321]:
              - generic "完整回答 · run-f68bb833-e406-4d63-9cfd-7d71782c956c" [ref=f3e322] [cursor=pointer]
            - group [ref=f3e323]:
              - generic "完整回答 · run-11005818-e450-4de2-9c36-b908a392cbde" [ref=f3e324] [cursor=pointer]
            - group [ref=f3e325]:
              - generic "实际模型请求 · dea4b74b-fefe-4f2b-bb84-a4ce03bd6e76" [active] [ref=f3e326] [cursor=pointer]
              - region "实际发送消息 dea4b74b-fefe-4f2b-bb84-a4ce03bd6e76" [ref=f3e327]:
                - paragraph [ref=f3e328]: 以下按当时发送顺序展示捕获的消息；不会用当前草稿重建。
                - region "按发送顺序阅读实际消息" [ref=f3e329]:
                  - article [ref=f3e330]:
                    - heading "1 · 用户（user）" [level=4] [ref=f3e331]
                    - generic [ref=f3e332]:
                      - generic [ref=f3e333]:
                        - generic [ref=f3e334]: 1 user 原文 · 79 字符
                        - button "复制原文" [ref=f3e335] [cursor=pointer]
                      - region "1 user 原文" [ref=f3e336]:
                        - generic [ref=f3e337]: 使用 read_webpage 读取 https://docs.python.org/3/tutorial/introduction.html，整理算术笔记。
                  - article [ref=f3e338]:
                    - heading "2 · 助手（assistant）" [level=4] [ref=f3e339]
                    - paragraph [ref=f3e340]: 无文本内容
                    - group [ref=f3e341]:
                      - generic "本条助手的工具调用" [ref=f3e342] [cursor=pointer]
                  - article [ref=f3e343]:
                    - heading "3 · 工具结果（tool）" [level=4] [ref=f3e344]
                    - generic [ref=f3e345]:
                      - generic [ref=f3e346]:
                        - generic [ref=f3e347]: 3 tool 原文 · 2,907 字符
                        - button "复制原文" [ref=f3e348] [cursor=pointer]
                      - region "3 tool 原文" [ref=f3e349]:
                        - generic [ref=f3e350]: "{\"sourceUrl\":\"https://docs.python.org/3/tutorial/introduction.html\",\"title\":\"Actual tutorial\",\"textContent\":\"Python arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\"}"
                    - generic [ref=f3e351]: 对应工具调用 request-1-0
                  - article [ref=f3e352]:
                    - heading "4 · 助手（assistant）" [level=4] [ref=f3e353]
                    - generic [ref=f3e354]:
                      - generic [ref=f3e355]:
                        - generic [ref=f3e356]: 模型回复
                        - button "查看原文" [ref=f3e357] [cursor=pointer]
                      - region "模型回复" [ref=f3e358]:
                        - paragraph [ref=f3e360]: arithmetic 实际保存的笔记
                  - article [ref=f3e361]:
                    - heading "5 · 用户（user）" [level=4] [ref=f3e362]
                    - generic [ref=f3e363]:
                      - generic [ref=f3e364]:
                        - generic [ref=f3e365]: 5 user 原文 · 26 字符
                        - button "复制原文" [ref=f3e366] [cursor=pointer]
                      - region "5 user 原文" [ref=f3e367]:
                        - generic [ref=f3e368]: 把刚才的笔记改成速查版，使用本会话已保存的真实资料。
                  - article [ref=f3e369]:
                    - heading "6 · 助手（assistant）" [level=4] [ref=f3e370]
                    - generic [ref=f3e371]:
                      - generic [ref=f3e372]:
                        - generic [ref=f3e373]: 模型回复
                        - button "查看原文" [ref=f3e374] [cursor=pointer]
                      - region "模型回复" [ref=f3e375]:
                        - paragraph [ref=f3e377]: arithmetic 实际保存的笔记
                  - article [ref=f3e378]:
                    - heading "7 · 用户（user）" [level=4] [ref=f3e379]
                    - generic [ref=f3e380]:
                      - generic [ref=f3e381]:
                        - generic [ref=f3e382]: 7 user 原文 · 1,060 字符
                        - button "复制原文" [ref=f3e383] [cursor=pointer]
                      - region "7 user 原文" [ref=f3e384]:
                        - generic [ref=f3e385]: "重新读取 https://docs.python.org/3/tutorial/introduction.html，先整理6个知识点，编写8道算术练习（保留两道公开题）并核对答案来源。补充要求到达后保留4题，kind=\"exercise\"，knowledgePoints 恰有6项。输出完整纯 JSON 对象，顶层只允许 formatVersion/kind/topic/knowledgePoints/questions/answers；formatVersion=\"1.0.0\"，topic=\"arithmetic\"。exercise/self-test 只是 kind 的字符串取值，不是字段名，不要增加 exercise 或 self-test 字段。questions/answers 都直接放在顶层，不能嵌套在其他对象内。questions 恰4个对象，每题含 id/prompt/options；id 是匹配 /^[a-zA-Z0-9][a-zA-Z0-9_-]*$/ 的字符串，最长64；prompt 是非空字符串，最长400。options 恰4个对象，key 为 A–D 各一个，text 为非空字符串，最长80。answers 恰4个对象，每项含 questionId/optionKey/explanation/commonMistake/sourceUrls；questionId 引用对应 id，optionKey 选择该题可见 key；explanation/commonMistake 是非空字符串，最长400/200；sourceUrls 属于每个答案，是1–2项URL字符串数组，每项最长300，只用 https://docs.python.org/3/tutorial/introduction.html（可带fragment）。kind=\"exercise\" 时 knowledgePoints 必填，必须是恰6项非空字符串的数组，每项最长200，不能用对象；kind=\"self-test\" 时 knowledgePoints 可省略，若提供仍须满足同样规则。题干/选项/解析/提醒/知识点长度按Unicode code points，原始JSON最多24000。禁止额外字段、隐藏value、平台 runId 或签名，不用Markdown围栏。公开题原样保留： floor-division: 19 // 4 的结果是什么？ remainder: 19 % 4 的结果是什么？"
                  - article [ref=f3e386]:
                    - heading "8 · 助手（assistant）" [level=4] [ref=f3e387]
                    - paragraph [ref=f3e388]: 无文本内容
                    - group [ref=f3e389]:
                      - generic "本条助手的工具调用" [ref=f3e390] [cursor=pointer]
                  - article [ref=f3e391]:
                    - heading "9 · 工具结果（tool）" [level=4] [ref=f3e392]
                    - generic [ref=f3e393]:
                      - generic [ref=f3e394]:
                        - generic [ref=f3e395]: 9 tool 原文 · 2,907 字符
                        - button "复制原文" [ref=f3e396] [cursor=pointer]
                      - region "9 tool 原文" [ref=f3e397]:
                        - generic [ref=f3e398]: "{\"sourceUrl\":\"https://docs.python.org/3/tutorial/introduction.html\",\"title\":\"Actual tutorial\",\"textContent\":\"Python arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\"}"
                    - generic [ref=f3e399]: 对应工具调用 request-7-0
                  - article [ref=f3e400]:
                    - heading "10 · 用户（user）" [level=4] [ref=f3e401]
                    - generic [ref=f3e402]:
                      - generic [ref=f3e403]:
                        - generic [ref=f3e404]: 10 user 原文 · 52 字符
                        - button "复制原文" [ref=f3e405] [cursor=pointer]
                      - region "10 user 原文" [ref=f3e406]:
                        - generic [ref=f3e407]: 改为面向零基础学习者，只保留4道选择题，其中保留任务已公开的两道必保留题，并为每题增加一条常见错误提醒。
                  - article [ref=f3e408]:
                    - heading "11 · 助手（assistant）" [level=4] [ref=f3e409]
                    - generic [ref=f3e410]:
                      - generic [ref=f3e411]:
                        - generic [ref=f3e412]: 模型回复
                        - button "查看原文" [ref=f3e413] [cursor=pointer]
                      - region "模型回复" [ref=f3e414]:
                        - paragraph [ref=f3e416]:
                          - text: "{\"formatVersion\":\"1.0.0\",\"kind\":\"exercise\",\"topic\":\"arithmetic\",\"knowledgePoints\":[\"知识点 1\",\"知识点 2\",\"知识点 3\",\"知识点 4\",\"知识点 5\",\"知识点 6\"],\"questions\":[{\"id\":\"floor-division\",\"prompt\":\"19 // 4 的结果是什么？\",\"options\":[{\"key\":\"A\",\"text\":\"other-1\"},{\"key\":\"B\",\"text\":\"4\"},{\"key\":\"C\",\"text\":\"other-2\"},{\"key\":\"D\",\"text\":\"other-3\"}]},{\"id\":\"remainder\",\"prompt\":\"19 % 4 的结果是什么？\",\"options\":[{\"key\":\"A\",\"text\":\"other-1\"},{\"key\":\"B\",\"text\":\"3\"},{\"key\":\"C\",\"text\":\"other-2\"},{\"key\":\"D\",\"text\":\"other-3\"}]},{\"id\":\"free-one\",\"prompt\":\"arithmetic 自由练习 free-one\",\"options\":[{\"key\":\"A\",\"text\":\"选项一\"},{\"key\":\"B\",\"text\":\"选项二\"},{\"key\":\"C\",\"text\":\"选项三\"},{\"key\":\"D\",\"text\":\"选项四\"}]},{\"id\":\"free-two\",\"prompt\":\"arithmetic 自由练习 free-two\",\"options\":[{\"key\":\"A\",\"text\":\"选项一\"},{\"key\":\"B\",\"text\":\"选项二\"},{\"key\":\"C\",\"text\":\"选项三\"},{\"key\":\"D\",\"text\":\"选项四\"}]}],\"answers\":[{\"questionId\":\"floor-division\",\"optionKey\":\"B\",\"explanation\":\"公开题解释由确定性样本提供；自由题语义不宣称验证。\",\"commonMistake\":\"注意实际结果与显示选项。\",\"sourceUrls\":[\""
                          - 'link "https://docs.python.org/3/tutorial/introduction.html\"]},{\"questionId\":\"remainder\",\"optionKey\":\"B\",\"explanation\":\"公开题解释由确定性样本提供；自由题语义不宣称验证。\",\"commonMistake\":\"注意实际结果与显示选项。\",\"sourceUrls\":[\"https://docs.python.org/3/tutorial/introduction.html\"]},{\"questionId\":\"free-one\",\"optionKey\":\"B\",\"explanation\":\"公开题解释由确定性样本提供；自由题语义不宣称验证。\",\"commonMistake\":\"注意实际结果与显示选项。\",\"sourceUrls\":[\"https://docs.python.org/3/tutorial/introduction.html\"]},{\"questionId\":\"free-two\",\"optionKey\":\"B\",\"explanation\":\"公开题解释由确定性样本提供；自由题语义不宣称验证。\",\"commonMistake\":\"注意实际结果与显示选项。\",\"sourceUrls\":[\"https://docs.python.org/3/tutorial/introduction.html" [ref=f3e417] [cursor=pointer]':
                            - /url: https://docs.python.org/3/tutorial/introduction.html%22%5D%7D,%7B%22questionId%22:%22remainder%22,%22optionKey%22:%22B%22,%22explanation%22:%22%E5%85%AC%E5%BC%80%E9%A2%98%E8%A7%A3%E9%87%8A%E7%94%B1%E7%A1%AE%E5%AE%9A%E6%80%A7%E6%A0%B7%E6%9C%AC%E6%8F%90%E4%BE%9B%EF%BC%9B%E8%87%AA%E7%94%B1%E9%A2%98%E8%AF%AD%E4%B9%89%E4%B8%8D%E5%AE%A3%E7%A7%B0%E9%AA%8C%E8%AF%81%E3%80%82%22,%22commonMistake%22:%22%E6%B3%A8%E6%84%8F%E5%AE%9E%E9%99%85%E7%BB%93%E6%9E%9C%E4%B8%8E%E6%98%BE%E7%A4%BA%E9%80%89%E9%A1%B9%E3%80%82%22,%22sourceUrls%22:%5B%22https://docs.python.org/3/tutorial/introduction.html%22%5D%7D,%7B%22questionId%22:%22free-one%22,%22optionKey%22:%22B%22,%22explanation%22:%22%E5%85%AC%E5%BC%80%E9%A2%98%E8%A7%A3%E9%87%8A%E7%94%B1%E7%A1%AE%E5%AE%9A%E6%80%A7%E6%A0%B7%E6%9C%AC%E6%8F%90%E4%BE%9B%EF%BC%9B%E8%87%AA%E7%94%B1%E9%A2%98%E8%AF%AD%E4%B9%89%E4%B8%8D%E5%AE%A3%E7%A7%B0%E9%AA%8C%E8%AF%81%E3%80%82%22,%22commonMistake%22:%22%E6%B3%A8%E6%84%8F%E5%AE%9E%E9%99%85%E7%BB%93%E6%9E%9C%E4%B8%8E%E6%98%BE%E7%A4%BA%E9%80%89%E9%A1%B9%E3%80%82%22,%22sourceUrls%22:%5B%22https://docs.python.org/3/tutorial/introduction.html%22%5D%7D,%7B%22questionId%22:%22free-two%22,%22optionKey%22:%22B%22,%22explanation%22:%22%E5%85%AC%E5%BC%80%E9%A2%98%E8%A7%A3%E9%87%8A%E7%94%B1%E7%A1%AE%E5%AE%9A%E6%80%A7%E6%A0%B7%E6%9C%AC%E6%8F%90%E4%BE%9B%EF%BC%9B%E8%87%AA%E7%94%B1%E9%A2%98%E8%AF%AD%E4%B9%89%E4%B8%8D%E5%AE%A3%E7%A7%B0%E9%AA%8C%E8%AF%81%E3%80%82%22,%22commonMistake%22:%22%E6%B3%A8%E6%84%8F%E5%AE%9E%E9%99%85%E7%BB%93%E6%9E%9C%E4%B8%8E%E6%98%BE%E7%A4%BA%E9%80%89%E9%A1%B9%E3%80%82%22,%22sourceUrls%22:%5B%22https://docs.python.org/3/tutorial/introduction.html
                          - text: "\"]}]}"
                  - article [ref=f3e418]:
                    - heading "12 · 用户（user）" [level=4] [ref=f3e419]
                    - generic [ref=f3e420]:
                      - generic [ref=f3e421]:
                        - generic [ref=f3e422]: 12 user 原文 · 1,082 字符
                        - button "复制原文" [ref=f3e423] [cursor=pointer]
                      - region "12 user 原文" [ref=f3e424]:
                        - generic [ref=f3e425]: "重新读取 https://docs.python.org/3/tutorial/introduction.html，先整理6个知识点，编写8道算术练习（保留两道公开题）并核对答案来源。再按已学习要求面向零基础保留4道选择题，每题增加常见错误提醒；最终 kind=\"exercise\"，knowledgePoints 恰有6项。输出完整纯 JSON 对象，顶层只允许 formatVersion/kind/topic/knowledgePoints/questions/answers；formatVersion=\"1.0.0\"，topic=\"arithmetic\"。exercise/self-test 只是 kind 的字符串取值，不是字段名，不要增加 exercise 或 self-test 字段。questions/answers 都直接放在顶层，不能嵌套在其他对象内。questions 恰4个对象，每题含 id/prompt/options；id 是匹配 /^[a-zA-Z0-9][a-zA-Z0-9_-]*$/ 的字符串，最长64；prompt 是非空字符串，最长400。options 恰4个对象，key 为 A–D 各一个，text 为非空字符串，最长80。answers 恰4个对象，每项含 questionId/optionKey/explanation/commonMistake/sourceUrls；questionId 引用对应 id，optionKey 选择该题可见 key；explanation/commonMistake 是非空字符串，最长400/200；sourceUrls 属于每个答案，是1–2项URL字符串数组，每项最长300，只用 https://docs.python.org/3/tutorial/introduction.html（可带fragment）。kind=\"exercise\" 时 knowledgePoints 必填，必须是恰6项非空字符串的数组，每项最长200，不能用对象；kind=\"self-test\" 时 knowledgePoints 可省略，若提供仍须满足同样规则。题干/选项/解析/提醒/知识点长度按Unicode code points，原始JSON最多24000。禁止额外字段、隐藏value、平台 runId 或签名，不用Markdown围栏。公开题原样保留： floor-division: 19 // 4 的结果是什么？ remainder: 19 % 4 的结果是什么？"
                  - article [ref=f3e426]:
                    - heading "13 · 助手（assistant）" [level=4] [ref=f3e427]
                    - paragraph [ref=f3e428]: 无文本内容
                    - group [ref=f3e429]:
                      - generic "本条助手的工具调用" [ref=f3e430] [cursor=pointer]
                  - article [ref=f3e431]:
                    - heading "14 · 工具结果（tool）" [level=4] [ref=f3e432]
                    - generic [ref=f3e433]:
                      - generic [ref=f3e434]:
                        - generic [ref=f3e435]: 14 tool 原文 · 2,907 字符
                        - button "复制原文" [ref=f3e436] [cursor=pointer]
                      - region "14 tool 原文" [ref=f3e437]:
                        - generic [ref=f3e438]: "{\"sourceUrl\":\"https://docs.python.org/3/tutorial/introduction.html\",\"title\":\"Actual tutorial\",\"textContent\":\"Python arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\"}"
                    - generic [ref=f3e439]: 对应工具调用 request-11-0
                - group [ref=f3e440]:
                  - generic "配置、编译槽位、来源与完整请求协议" [ref=f3e441] [cursor=pointer]
              - button "定位内核与代码" [ref=f3e442] [cursor=pointer]
            - group [ref=f3e443]:
              - generic "实际模型请求 · 51ec0660-c7e9-42fc-bcb9-5aa5aebdd21f" [ref=f3e444] [cursor=pointer]
            - group [ref=f3e445]:
              - generic "实际模型请求 · d4280c74-5d74-44dc-b9e5-c660a63e6434" [ref=f3e446] [cursor=pointer]
            - group [ref=f3e447]:
              - generic "实际模型请求 · 52cb0678-2b92-4ec8-974e-83f09ef19d84" [ref=f3e448] [cursor=pointer]
            - group [ref=f3e449]:
              - generic "实际模型请求 · be8dbe36-171c-400f-85b0-0c7d5cd4d066" [ref=f3e450] [cursor=pointer]
            - group [ref=f3e451]:
              - generic "实际模型请求 · 71199fa8-b5ef-4dab-8c2a-5f1015bf2ba0" [ref=f3e452] [cursor=pointer]
            - group [ref=f3e453]:
              - generic "实际模型请求 · 9f9553ef-e7cd-47c9-a144-d6c3d3a491d2" [ref=f3e454] [cursor=pointer]
            - group [ref=f3e455]:
              - generic "实际模型请求 · 27d4efd1-3e93-42a8-8cf1-a44146ba6900" [ref=f3e456] [cursor=pointer]
            - group [ref=f3e457]:
              - generic "实际 Run / 未完成记录 · completed" [ref=f3e458] [cursor=pointer]
            - group [ref=f3e459]:
              - generic "实际 Run / 未完成记录 · completed" [ref=f3e460] [cursor=pointer]
            - group [ref=f3e461]:
              - generic "实际 Run / 未完成记录 · completed" [ref=f3e462] [cursor=pointer]
            - group [ref=f3e463]:
              - generic "实际 Run / 未完成记录 · completed" [ref=f3e464] [cursor=pointer]
            - group [ref=f3e465]:
              - generic "实际 Run / 未完成记录 · completed" [ref=f3e466] [cursor=pointer]
```

# Test source

```ts
  1  | import { test, expect } from '@playwright/test';
  2  | import type { Page } from '@playwright/test';
  3  | import { mkdir, writeFile } from 'node:fs/promises';
  4  | 
  5  | const out = process.env.LEVEL05_EVIDENCE_DIR ?? 'test-results/level05-teaching-reading';
  6  | test.use({ viewport: { width: 1920, height: 1080 } });
  7  | async function stable(page: Page) {
  8  |   await expect(page.getByRole('region', { name: '第五关工作区' })).toBeVisible();
  9  |   await expect(page.getByRole('button', { name: '恢复连接与已保存会话' })).toBeEnabled();
  10 |   await expect(page.locator('.session-status')).toContainText(/空闲|已保存 \/ 暂停待办/);
  11 |   await expect(page.locator('.session-status')).not.toContainText(/正在重连|状态待确认|核验并恢复/);
  12 | }
  13 | async function immutable(page: Page) {
  14 |   return page.evaluate(async () => {
  15 |     const db = await new Promise<IDBDatabase>(resolve => { const r = indexedDB.open('agent-learning-workspace'); r.onsuccess = () => resolve(r.result); });
  16 |     const result: Record<string, { count: number; sha256: string }> = {};
  17 |     for (const name of ['sessionGroups', 'sessionBlobs', 'sessionEvidence', 'sessionConsumptions', 'sessionInputs', 'sessionRuns', 'completionSnapshots']) {
  18 |       const values = await new Promise<unknown[]>(resolve => { const r = db.transaction(name).objectStore(name).getAll(); r.onsuccess = () => resolve(r.result); });
  19 |       const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(values)));
  20 |       result[name] = { count: values.length, sha256: [...new Uint8Array(digest)].map(x => x.toString(16).padStart(2, '0')).join('') };
  21 |     }
  22 |     db.close(); return result;
  23 |   });
  24 | }
  25 | async function top(page: Page) { await page.evaluate(() => { window.scrollTo(0, 0); document.querySelector('.session-workspace')?.scrollTo(0, 0); }); }
  26 | test('n07 retained old messages and works at 1080p without model or tool calls', async ({ page }) => {
  27 |   await mkdir(out, { recursive: true });
  28 |   await page.goto('/');
  29 |   const establish = page.getByRole('button', { name: '建立新会话', exact: true });
  30 |   if (await establish.isVisible()) await establish.click();
  31 |   await stable(page);
  32 |   const before = await immutable(page), initial = await (await page.request.get('/__level05/state')).json();
  33 |   const evidence: Record<string, unknown> = { viewport: { width: 1920, height: 1080 }, source: 'retained n02 pre-delivery profile; only editor teaching-round fixture changed', before };
  34 |   for (const round of [3, 4, 5]) {
  35 |     await page.evaluate(async value => {
  36 |       const db = await new Promise<IDBDatabase>(resolve => { const r = indexedDB.open('agent-learning-workspace'); r.onsuccess = () => resolve(r.result); });
  37 |       const rows = await new Promise<{ levelId: string; editorState: { fieldValues: Record<string, unknown> } }[]>(resolve => { const r = db.transaction('drafts').objectStore('drafts').getAll(); r.onsuccess = () => resolve(r.result); });
  38 |       const draft = rows.find(row => row.levelId === 'session-control')!; draft.editorState.fieldValues.sessionRound = value;
  39 |       const tx = db.transaction('drafts', 'readwrite'); tx.objectStore('drafts').put(draft); await new Promise<void>(resolve => { tx.oncomplete = () => resolve(); }); db.close();
  40 |     }, round);
  41 |     await page.reload(); await stable(page); await page.getByRole('tab', { name: '五轮教学', exact: true }).click(); await top(page);
  42 |     await page.screenshot({ path: `${out}/round-${round}-ordinary.png` });
  43 |     await page.getByText('局部接线例子', { exact: true }).click(); await page.getByRole('button', { name: /帮助 4.*完整参考/ }).click();
  44 |     await page.locator('.session-course').scrollIntoViewIfNeeded(); await page.screenshot({ path: `${out}/round-${round}-advanced.png` });
  45 |   }
  46 |   await page.getByRole('tab', { name: 'Session 会话', exact: true }).click();
  47 |   await page.locator('.session-list').getByRole('button', { name: /A 算术学习/ }).click(); await stable(page);
  48 |   await page.getByRole('button', { name: '查看与编辑当前任务模板', exact: true }).click();
  49 |   const dialog = page.getByRole('dialog', { name: '编辑并预览任务模板' });
  50 |   await dialog.getByRole('textbox', { name: '可编辑模板文本' }).fill('只编辑学习意图；不发送，不改变旧历史。');
  51 |   await dialog.getByText('发送前原文预览', { exact: true }).click(); await page.screenshot({ path: out + '/template-edit-preview.png' });
  52 |   await dialog.getByRole('button', { name: '取消模板编辑' }).click();
  53 |   await page.getByText('完整有效历史与实际请求详情', { exact: true }).click();
  54 |   expect(await page.locator('.captured-request').count()).toBe(0);
  55 |   const request = page.locator('summary').filter({ hasText: /^实际模型请求 ·/ }).first(); await request.click();
> 56 |   expect(await page.locator('.captured-request').count()).toBe(1);
     |                                                           ^ Error: expect(received).toBe(expected) // Object.is equality
  57 |   evidence.firstOldRequestRoles = await page.locator('.captured-request article').evaluateAll(nodes => nodes.map(node => node.getAttribute('data-role')));
  58 |   await page.locator('.captured-request').scrollIntoViewIfNeeded(); await page.screenshot({ path: out + '/old-actual-request.png' });
  59 |   const positions: unknown[] = [];
  60 |   for (const topic of ['A 算术学习', 'B 条件分支学习']) {
  61 |     await page.getByRole('tab', { name: 'Session 会话', exact: true }).click(); await page.locator('.session-list').getByRole('button', { name: new RegExp(topic) }).click(); await stable(page);
  62 |     const deliveryTab = page.getByRole('tab', { name: '作品与交付', exact: true }); await deliveryTab.click();
  63 |     for (const full of [false, true]) {
  64 |       if (full) await page.getByRole('button', { name: '全屏工作区', exact: true }).click();
  65 |       await top(page);
  66 |       const button = page.getByRole('button', { name: '交付评测：确认 A / B 实际材料', exact: true });
  67 |       const rect = await button.boundingBox(), artifactCount = await page.locator('.session-artifact').count();
  68 |       await page.screenshot({ path: `${out}/${topic.startsWith('A') ? 'arithmetic' : 'conditionals'}-${full ? 'fullscreen' : 'ordinary'}.png` });
  69 |       await deliveryTab.focus(); let tabs = 0;
  70 |       while (!(await button.evaluate(node => node === document.activeElement)) && tabs < 120) { await page.keyboard.press('Tab'); tabs++; }
  71 |       const focused = await button.evaluate(node => node === document.activeElement);
  72 |       positions.push({ topic, full, artifactCount, initialRect: rect, tabsFromDeliveryTab: tabs, focused, focusedRect: await button.boundingBox() });
  73 |       if (process.env.LEVEL07_EXPECT_REACHABLE) { expect(rect!.y).toBeLessThan(1080); expect(tabs).toBe(1); expect(focused).toBe(true); }
  74 |       if (full) await page.getByRole('button', { name: '退出全屏', exact: true }).click();
  75 |     }
  76 |   }
  77 |   const after = await immutable(page), final = await (await page.request.get('/__level05/state')).json();
  78 |   evidence.positions = positions; evidence.after = after; evidence.modelDelta = final.calls - initial.calls; evidence.toolDelta = final.tools.length - initial.tools.length;
  79 |   await writeFile(out + '/observations.json', JSON.stringify(evidence, null, 2));
  80 |   expect(after).toEqual(before); expect(evidence.modelDelta).toBe(0); expect(evidence.toolDelta).toBe(0);
  81 | });
  82 | 
```