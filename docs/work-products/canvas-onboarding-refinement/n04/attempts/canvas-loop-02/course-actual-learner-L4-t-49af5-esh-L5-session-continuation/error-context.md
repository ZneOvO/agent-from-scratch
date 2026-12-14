# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: course.spec.ts >> actual learner L4 three rounds, two cases and fresh L5 session continuation
- Location: tests\integration\canvas-loop\course.spec.ts:7:1

# Error details

```
TimeoutError: locator.click: Timeout 15000ms exceeded.
Call log:
  - waiting for locator('.react-flow__node[data-id="output-cf0d9956"]')
    - locator resolved to <div tabindex="0" role="group" data-id="output-cf0d9956" aria-roledescription="node" data-testid="rf__node-output-cf0d9956" aria-describedby="react-flow__node-desc-1" class="react-flow__node react-flow__node-teaching nopan selectable draggable">…</div>
  - attempting click action
    2 × waiting for element to be visible, enabled and stable
      - element is visible, enabled and stable
      - scrolling into view if needed
      - done scrolling
      - <button>适配画布</button> from <div class="canvas-toolbar">…</div> subtree intercepts pointer events
    - retrying click action
    - waiting 20ms
    - waiting for element to be visible, enabled and stable
    - element is visible, enabled and stable
    - scrolling into view if needed
    - done scrolling
    - <button>适配画布</button> from <div class="canvas-toolbar">…</div> subtree intercepts pointer events
  - retrying click action
    - waiting 100ms
    - waiting for element to be visible, enabled and stable
    - element is visible, enabled and stable
    - scrolling into view if needed
    - done scrolling
    - <button disabled>重做</button> from <div class="canvas-toolbar">…</div> subtree intercepts pointer events
  - retrying click action
    - waiting 100ms
    7 × waiting for element to be visible, enabled and stable
      - element is visible, enabled and stable
      - scrolling into view if needed
      - done scrolling
      - <button>适配画布</button> from <div class="canvas-toolbar">…</div> subtree intercepts pointer events
    - retrying click action
      - waiting 500ms
      - waiting for element to be visible, enabled and stable
      - element is visible, enabled and stable
      - scrolling into view if needed
      - done scrolling
      - <button>适配画布</button> from <div class="canvas-toolbar">…</div> subtree intercepts pointer events
    - retrying click action
      - waiting 500ms
      - waiting for element to be visible, enabled and stable
      - element is visible, enabled and stable
      - scrolling into view if needed
      - done scrolling
      - <button>适配画布</button> from <div class="canvas-toolbar">…</div> subtree intercepts pointer events
    - retrying click action
      - waiting 500ms
      - waiting for element to be visible, enabled and stable
      - element is visible, enabled and stable
      - scrolling into view if needed
      - done scrolling
      - <button disabled>重做</button> from <div class="canvas-toolbar">…</div> subtree intercepts pointer events
    - retrying click action
      - waiting 500ms

```

# Page snapshot

```yaml
- main [ref=f1e3]:
  - generic [ref=f1e4]:
    - generic [ref=f1e9]:
      - heading "从零开始的 Agent 学习" [level=1] [ref=f1e10]
      - generic [ref=f1e11]: 当前关卡：构建循环
    - generic [ref=f1e12]:
      - button "打开目录" [ref=f1e13] [cursor=pointer]
      - generic [ref=f1e16]: v0.3.0
  - complementary "本关教学" [ref=f1e17]:
    - strong [ref=f1e18]: 第四关 · 搭出循环
    - button "更多教学" [ref=f1e19] [cursor=pointer]
    - button "重看入场教学" [ref=f1e20] [cursor=pointer]
  - group [ref=f1e23]:
    - region "搭出循环工作台" [ref=f1e24]:
      - generic [ref=f1e25]:
        - generic [ref=f1e26]:
          - generic [ref=f1e27]: 第 4 关 · 教学 3/3
          - heading "搭出循环" [level=1] [ref=f1e28]
        - generic [ref=f1e29]:
          - text: 当前任务
          - combobox "选择任务" [ref=f1e30]:
            - option "教学流程" [selected]
            - option "两页知识卡片" [disabled]
            - option "三页知识卡片" [disabled]
        - generic [ref=f1e31]:
          - strong [ref=f1e32]: 此方法 0/2
          - generic [ref=f1e33]: 本关尚未通关
          - generic [ref=f1e34]: 已保存
        - generic [ref=f1e35]:
          - button "运行" [ref=f1e36] [cursor=pointer]
          - button "停止" [disabled] [ref=f1e37]
          - button "评测本次结果" [disabled] [ref=f1e38]
      - status [ref=f1e39]:
        - strong [ref=f1e40]: 运行完成
        - generic [ref=f1e41]: × 本轮教学未通过
        - generic "方法已修改；新方法需逐题验收，已有通过版仍可恢复。" [ref=f1e42]
        - generic [ref=f1e43]: Fixture 测试课程
      - generic [ref=f1e44]:
        - group [ref=f1e45]:
          - generic "本关目标与提示" [ref=f1e46] [cursor=pointer]
        - group [ref=f1e47]:
          - generic "连接与共同设置 · 已绑定" [ref=f1e48] [cursor=pointer]
          - option "2"
          - option "3"
          - option "4" [selected]
          - option "5"
          - option "6"
        - group [ref=f1e49]:
          - generic "教学第 3 轮 · 方法 0/2" [ref=f1e50] [cursor=pointer]
        - group [ref=f1e51]:
          - generic "教学输入与历史" [ref=f1e52] [cursor=pointer]
        - group [ref=f1e53]:
          - generic "read_webpage 用途与参数声明" [ref=f1e54] [cursor=pointer]
          - option "string · 字符串" [selected]
          - option "number · 数字"
      - region "自由搭建画布" [ref=f1e56]:
        - generic [ref=f1e57]:
          - generic "连线视图" [ref=f1e58]:
            - button "全部" [pressed] [ref=f1e59] [cursor=pointer]
            - button "数据" [ref=f1e60] [cursor=pointer]
            - button "执行" [ref=f1e61] [cursor=pointer]
          - button "撤销" [ref=f1e62] [cursor=pointer]
          - button "重做" [disabled] [ref=f1e63]
          - button "删除所选" [disabled] [ref=f1e64]
          - button "整理布局" [ref=f1e65] [cursor=pointer]
          - button "适配画布" [ref=f1e66] [cursor=pointer]
          - button "全图概览" [ref=f1e67] [cursor=pointer]
          - button "配置详情" [disabled] [ref=f1e68]
          - generic [ref=f1e69]:
            - checkbox "显示控制端口" [checked] [ref=f1e70]
            - text: 显示控制端口
          - generic [ref=f1e71]:
            - checkbox "紧凑端口" [checked] [ref=f1e72]
            - text: 紧凑端口
          - generic [ref=f1e73]: 可编辑
        - generic [ref=f1e74]:
          - complementary "组件架" [ref=f1e75]:
            - heading "组件箱 ＋" [level=2] [ref=f1e76]:
              - text: 组件箱
              - generic [ref=f1e77]: ＋
            - paragraph [ref=f1e78]: 可反复加入 · 每次独立实例
            - button "本轮用户消息" [ref=f1e79] [cursor=pointer]
            - button "历史消息" [ref=f1e84] [cursor=pointer]
            - button "系统提示" [ref=f1e89] [cursor=pointer]
            - button "消息组装" [ref=f1e94] [cursor=pointer]
            - button "LLM Call" [ref=f1e99] [cursor=pointer]
            - button "工具定义" [ref=f1e104] [cursor=pointer]
            - button "Tool Use" [ref=f1e109] [cursor=pointer]
            - button "历史回传" [ref=f1e114] [cursor=pointer]
            - button "循环历史" [ref=f1e119] [cursor=pointer]
            - button "是否有工具请求" [ref=f1e124] [cursor=pointer]
            - button "实际输出 / 结束" [ref=f1e129] [cursor=pointer]
            - generic [ref=f1e134]:
              - strong [ref=f1e135]: 搭建小提示
              - text: 拖出添加组件选中后可明确删除双击查看详情圆点传数据 · 方点控顺序
          - application [ref=f1e137]:
            - generic [ref=f1e139]:
              - generic:
                - generic:
                  - img:
                    - group "数据 input-current-523a5441.text 到 messages-build-b3cda297.currentInput" [ref=f1e140] [cursor=pointer]
                  - img:
                    - group "数据 input-history-f563c5a3.messages 到 messages-build-b3cda297.history" [ref=f1e143] [cursor=pointer]
                  - img:
                    - group "数据 llm-call-006bc7ad.toolRequests 到 tools-execute-c2463cd3.toolRequests" [ref=f1e146] [cursor=pointer]
                  - img:
                    - group "数据 messages-build-b3cda297.messages 到 llm-call-006bc7ad.messages" [ref=f1e149] [cursor=pointer]
                  - img:
                    - group "数据 system-prompt-a0702fa2.text 到 messages-build-b3cda297.system" [ref=f1e152] [cursor=pointer]
                  - img:
                    - group "数据 tools-define-2dbe74b4.tools 到 llm-call-006bc7ad.tools" [ref=f1e155] [cursor=pointer]
                  - img:
                    - group "数据 llm-call-006bc7ad.response 到 messages-appendToolResults-4cbac456.response" [ref=f1e158] [cursor=pointer]
                  - img:
                    - group "数据 tools-execute-c2463cd3.results 到 messages-appendToolResults-4cbac456.results" [ref=f1e161] [cursor=pointer]
                  - img:
                    - group "控制 input-current-523a5441.next 到 input-history-f563c5a3.enter" [ref=f1e164] [cursor=pointer]
                  - img:
                    - group "控制 input-history-f563c5a3.next 到 system-prompt-a0702fa2.enter" [ref=f1e167] [cursor=pointer]
                  - img:
                    - group "控制 system-prompt-a0702fa2.next 到 messages-build-b3cda297.enter" [ref=f1e170] [cursor=pointer]
                  - img:
                    - group "控制 messages-build-b3cda297.next 到 tools-define-2dbe74b4.enter" [ref=f1e173] [cursor=pointer]
                  - img:
                    - group "控制 tools-define-2dbe74b4.next 到 llm-call-006bc7ad.enter" [ref=f1e176] [cursor=pointer]
                  - img:
                    - group "控制 tools-execute-c2463cd3.next 到 messages-appendToolResults-4cbac456.enter" [ref=f1e179] [cursor=pointer]
                  - img:
                    - group "数据 messages-build-b3cda297.messages 到 messages-appendToolResults-4cbac456.messages" [ref=f1e182] [cursor=pointer]
                  - img:
                    - group "数据 llm-call-006bc7ad.toolRequests 到 branch-tools-fe82007f.toolRequests" [ref=f1e185] [cursor=pointer]
                  - img:
                    - group "控制 llm-call-006bc7ad.next 到 branch-tools-fe82007f.enter" [ref=f1e188] [cursor=pointer]
                  - img:
                    - group "控制 branch-tools-fe82007f.true 到 tools-execute-c2463cd3.enter" [ref=f1e191] [cursor=pointer]
                  - img:
                    - group "控制 branch-tools-fe82007f.false 到 output-5769d08a.enter" [ref=f1e194] [cursor=pointer]
                  - img:
                    - group "数据 llm-call-006bc7ad.text 到 output-5769d08a.text" [ref=f1e197] [cursor=pointer]
                - generic:
                  - group [ref=f1e200]:
                    - article [ref=f1e201]:
                      - generic [ref=f1e202]:
                        - generic:
                          - generic: ↳ 入口
                          - generic: ✓ 已执行
                      - generic [ref=f1e211]:
                        - strong [ref=f1e212]: 本轮用户消息
                        - generic [ref=f1e213]: 本轮的用户输入
                      - button "配置 本轮用户消息" [ref=f1e214] [cursor=pointer]: ⋯
                      - button "删除 本轮用户消息" [ref=f1e215] [cursor=pointer]: ×
                      - generic:
                        - generic "input-current-523a5441 output text" [ref=f1e216]
                        - button "input-current-523a5441 输出 text": 文本
                      - generic:
                        - generic "input-current-523a5441 input enter" [ref=f1e217]
                        - button "input-current-523a5441 输入 enter": 进入
                      - generic:
                        - generic "input-current-523a5441 output next" [ref=f1e218]
                        - button "input-current-523a5441 输出 next": 继续
                  - group [ref=f1e219]:
                    - article [ref=f1e220]:
                      - generic [ref=f1e221]: ✓ 已执行
                      - generic [ref=f1e230]:
                        - strong [ref=f1e231]: 历史消息
                        - generic [ref=f1e232]: 已有的对话消息
                      - button "配置 历史消息" [ref=f1e233] [cursor=pointer]: ⋯
                      - button "删除 历史消息" [ref=f1e234] [cursor=pointer]: ×
                      - generic:
                        - generic "input-history-f563c5a3 output messages" [ref=f1e235]
                        - button "input-history-f563c5a3 输出 messages": 消息列表
                      - generic:
                        - generic "input-history-f563c5a3 input enter" [ref=f1e236]
                        - button "input-history-f563c5a3 输入 enter": 进入
                      - generic:
                        - generic "input-history-f563c5a3 output next" [ref=f1e237]
                        - button "input-history-f563c5a3 输出 next": 继续
                  - group [ref=f1e238]:
                    - article [ref=f1e239]:
                      - generic [ref=f1e240]: ✓ 已执行
                      - generic [ref=f1e254]:
                        - strong [ref=f1e255]: LLM Call
                        - generic [ref=f1e256]: 回复 · 提出工具请求
                      - button "配置 LLM Call" [ref=f1e257] [cursor=pointer]: ⋯
                      - button "删除 LLM Call" [ref=f1e258] [cursor=pointer]: ×
                      - generic:
                        - generic "llm-call-006bc7ad input messages" [ref=f1e259]
                        - button "llm-call-006bc7ad 输入 messages": 消息列表
                      - generic:
                        - generic "llm-call-006bc7ad input text" [ref=f1e260]
                        - button "llm-call-006bc7ad 输入 text": 文本
                      - generic:
                        - generic "llm-call-006bc7ad input tools" [ref=f1e261]
                        - button "llm-call-006bc7ad 输入 tools": 工具定义
                      - generic:
                        - generic "llm-call-006bc7ad output text" [ref=f1e262]
                        - button "llm-call-006bc7ad 输出 text": 文本
                      - generic:
                        - generic "llm-call-006bc7ad output response" [ref=f1e263]
                        - button "llm-call-006bc7ad 输出 response": 原始响应
                      - generic:
                        - generic "llm-call-006bc7ad output toolRequests" [ref=f1e264]
                        - button "llm-call-006bc7ad 输出 toolRequests": 工具请求
                      - generic:
                        - generic "llm-call-006bc7ad input enter" [ref=f1e265]
                        - button "llm-call-006bc7ad 输入 enter": 进入
                      - generic:
                        - generic "llm-call-006bc7ad output next" [ref=f1e266]
                        - button "llm-call-006bc7ad 输出 next": 继续
                  - group [ref=f1e267]:
                    - article [ref=f1e268]:
                      - generic [ref=f1e269]: ✓ 已执行
                      - generic [ref=f1e281]:
                        - strong [ref=f1e282]: 消息组装
                        - generic [ref=f1e283]: 按角色组织消息
                      - button "配置 消息组装" [ref=f1e284] [cursor=pointer]: ⋯
                      - button "删除 消息组装" [ref=f1e285] [cursor=pointer]: ×
                      - generic:
                        - generic "messages-build-b3cda297 input system" [ref=f1e286]
                        - button "messages-build-b3cda297 输入 system": 系统提示
                      - generic:
                        - generic "messages-build-b3cda297 input history" [ref=f1e287]
                        - button "messages-build-b3cda297 输入 history": 历史消息
                      - generic:
                        - generic "messages-build-b3cda297 input currentInput" [ref=f1e288]
                        - button "messages-build-b3cda297 输入 currentInput": 本轮输入
                      - generic:
                        - generic "messages-build-b3cda297 output messages" [ref=f1e289]
                        - button "messages-build-b3cda297 输出 messages": 消息列表
                      - generic:
                        - generic "messages-build-b3cda297 input enter" [ref=f1e290]
                        - button "messages-build-b3cda297 输入 enter": 进入
                      - generic:
                        - generic "messages-build-b3cda297 output next" [ref=f1e291]
                        - button "messages-build-b3cda297 输出 next": 继续
                  - group [ref=f1e292]:
                    - article [ref=f1e293]:
                      - generic [ref=f1e294]: ✓ 已执行
                      - generic [ref=f1e304]:
                        - strong [ref=f1e305]: 实际输出 / 结束
                        - generic [ref=f1e306]: 查看实际接入的值
                      - button "配置 实际输出 / 结束" [ref=f1e307] [cursor=pointer]: ⋯
                      - button "删除 实际输出 / 结束" [ref=f1e308] [cursor=pointer]: ×
                      - generic:
                        - generic "output-cf0d9956 input text" [ref=f1e309]
                        - button "output-cf0d9956 输入 text": 文本
                      - generic:
                        - generic "output-cf0d9956 input toolResults" [ref=f1e310]
                        - button "output-cf0d9956 输入 toolResults": 工具结果
                      - generic:
                        - generic "output-cf0d9956 input messages" [ref=f1e311]
                        - button "output-cf0d9956 输入 messages": 消息列表
                      - generic:
                        - generic "output-cf0d9956 input enter" [ref=f1e312]
                        - button "output-cf0d9956 输入 enter": 进入
                  - group [ref=f1e313]:
                    - article [ref=f1e314]:
                      - generic [ref=f1e315]: ✓ 已执行
                      - generic [ref=f1e324]:
                        - strong [ref=f1e325]: 系统提示
                        - generic [ref=f1e326]: 给模型的通用规则
                      - button "配置 系统提示" [ref=f1e327] [cursor=pointer]: ⋯
                      - button "删除 系统提示" [ref=f1e328] [cursor=pointer]: ×
                      - generic:
                        - generic "system-prompt-a0702fa2 output text" [ref=f1e329]
                        - button "system-prompt-a0702fa2 输出 text": 文本
                      - generic:
                        - generic "system-prompt-a0702fa2 input enter" [ref=f1e330]
                        - button "system-prompt-a0702fa2 输入 enter": 进入
                      - generic:
                        - generic "system-prompt-a0702fa2 output next" [ref=f1e331]
                        - button "system-prompt-a0702fa2 输出 next": 继续
                  - group [ref=f1e332]:
                    - article [ref=f1e333]:
                      - generic [ref=f1e334]: ✓ 已执行
                      - generic [ref=f1e343]:
                        - strong [ref=f1e344]: 工具定义
                        - generic [ref=f1e345]: 工具用途与参数
                      - button "配置 工具定义" [ref=f1e346] [cursor=pointer]: ⋯
                      - button "删除 工具定义" [ref=f1e347] [cursor=pointer]: ×
                      - generic:
                        - generic "tools-define-2dbe74b4 output tools" [ref=f1e348]
                        - button "tools-define-2dbe74b4 输出 tools": 工具定义
                      - generic:
                        - generic "tools-define-2dbe74b4 input enter" [ref=f1e349]
                        - button "tools-define-2dbe74b4 输入 enter": 进入
                      - generic:
                        - generic "tools-define-2dbe74b4 output next" [ref=f1e350]
                        - button "tools-define-2dbe74b4 输出 next": 继续
                  - group [ref=f1e351]:
                    - article [ref=f1e352]:
                      - generic [ref=f1e353]: ✓ 已执行
                      - generic [ref=f1e363]:
                        - strong [ref=f1e364]: Tool Use
                        - generic [ref=f1e365]: 执行模型的工具请求
                      - button "配置 Tool Use" [ref=f1e366] [cursor=pointer]: ⋯
                      - button "删除 Tool Use" [ref=f1e367] [cursor=pointer]: ×
                      - generic:
                        - generic "tools-execute-c2463cd3 input toolRequests" [ref=f1e368]
                        - button "tools-execute-c2463cd3 输入 toolRequests": 工具请求
                      - generic:
                        - generic "tools-execute-c2463cd3 output results" [ref=f1e369]
                        - button "tools-execute-c2463cd3 输出 results": 工具结果
                      - generic:
                        - generic "tools-execute-c2463cd3 input enter" [ref=f1e370]
                        - button "tools-execute-c2463cd3 输入 enter": 进入
                      - generic:
                        - generic "tools-execute-c2463cd3 output next" [ref=f1e371]
                        - button "tools-execute-c2463cd3 输出 next": 继续
                  - group [ref=f1e372]:
                    - article [ref=f1e373]:
                      - generic [ref=f1e374]: ✓ 已执行
                      - generic [ref=f1e386]:
                        - strong [ref=f1e387]: 历史回传
                        - generic [ref=f1e388]: 带着真实结果回来
                      - button "配置 历史回传" [ref=f1e389] [cursor=pointer]: ⋯
                      - button "删除 历史回传" [ref=f1e390] [cursor=pointer]: ×
                      - generic:
                        - generic "messages-appendToolResults-4cbac456 input messages" [ref=f1e391]
                        - button "messages-appendToolResults-4cbac456 输入 messages": 消息列表
                      - generic:
                        - generic "messages-appendToolResults-4cbac456 input response" [ref=f1e392]
                        - button "messages-appendToolResults-4cbac456 输入 response": 原始响应
                      - generic:
                        - generic "messages-appendToolResults-4cbac456 input results" [ref=f1e393]
                        - button "messages-appendToolResults-4cbac456 输入 results": 工具结果
                      - generic:
                        - generic "messages-appendToolResults-4cbac456 output messages" [ref=f1e394]
                        - button "messages-appendToolResults-4cbac456 输出 messages": 消息列表
                      - generic:
                        - generic "messages-appendToolResults-4cbac456 input enter" [ref=f1e395]
                        - button "messages-appendToolResults-4cbac456 输入 enter": 进入
                      - generic:
                        - generic "messages-appendToolResults-4cbac456 output next" [ref=f1e396]
                        - button "messages-appendToolResults-4cbac456 输出 next": 继续
                  - group [ref=f1e397]:
                    - article [ref=f1e398]:
                      - generic [ref=f1e399]: ✓ 已执行
                      - generic [ref=f1e409]:
                        - strong [ref=f1e410]: 是否有工具请求
                        - generic [ref=f1e411]: 有请求 / 无请求
                      - button "配置 是否有工具请求" [ref=f1e412] [cursor=pointer]: ⋯
                      - button "删除 是否有工具请求" [ref=f1e413] [cursor=pointer]: ×
                      - generic:
                        - generic "branch-tools-fe82007f input toolRequests" [ref=f1e414]
                        - button "branch-tools-fe82007f 输入 toolRequests": 工具请求
                      - generic:
                        - generic "branch-tools-fe82007f output true" [ref=f1e415]
                        - button "branch-tools-fe82007f 输出 true": 有请求
                      - generic:
                        - generic "branch-tools-fe82007f output false" [ref=f1e416]
                        - button "branch-tools-fe82007f 输出 false": 无请求
                      - generic:
                        - generic "branch-tools-fe82007f input enter" [ref=f1e417]
                        - button "branch-tools-fe82007f 输入 enter": 进入
                  - group [ref=f1e418]:
                    - article [ref=f1e419]:
                      - generic [ref=f1e430]:
                        - strong [ref=f1e431]: 实际输出 / 结束
                        - generic [ref=f1e432]: 查看实际接入的值
                      - button "配置 实际输出 / 结束" [ref=f1e433] [cursor=pointer]: ⋯
                      - button "删除 实际输出 / 结束" [ref=f1e434] [cursor=pointer]: ×
                      - generic:
                        - generic "output-5769d08a input text" [ref=f1e435]
                        - button "output-5769d08a 输入 text": 文本
                      - generic:
                        - generic "output-5769d08a input toolResults" [ref=f1e436]
                        - button "output-5769d08a 输入 toolResults": 工具结果
                      - generic:
                        - generic "output-5769d08a input messages" [ref=f1e437]
                        - button "output-5769d08a 输入 messages": 消息列表
                      - generic:
                        - generic "output-5769d08a input enter" [ref=f1e438]
                        - button "output-5769d08a 输入 enter": 进入
            - generic "Control Panel" [ref=f1e439]:
              - button "Zoom In" [ref=f1e440] [cursor=pointer]
              - button "Zoom Out" [ref=f1e443] [cursor=pointer]
              - button "Fit View" [ref=f1e446] [cursor=pointer]
            - link "React Flow attribution" [ref=f1e450] [cursor=pointer]:
              - /url: https://reactflow.dev
              - text: React Flow
        - status [ref=f1e452]: 已删除所选组件和关联连线，可一步撤销。 部分路线受重叠组件或控制点限制；可移动组件、控制点或重置路线。
      - generic [ref=f1e453]:
        - group [ref=f1e454]:
          - generic "实际输出 · 运行完成 · 完整证据已保存" [ref=f1e455] [cursor=pointer]
        - generic [ref=f1e456]:
          - button "重新搭建 · 清空图" [ref=f1e457] [cursor=pointer]
          - button "恢复最后通过版" [ref=f1e458] [cursor=pointer]
      - text: ✓
```

# Test source

```ts
  1  | /* global indexedDB, fetch */
  2  | import { expect } from '@playwright/test';
  3  | import { readTutorial } from '../canvas-onboarding-gate/read-tutorial.mjs';
  4  | export async function loopJourney(page, checkpoint = async () => {}) {
  5  |   const button = name => page.getByRole('button', { name, exact: true });
  6  |   const getJSON = path => page.evaluate(async path => { const r = await fetch(path); if (!r.ok) throw Error(`${path}: ${r.status}`); return r.json(); }, path);
  7  |   const counts = () => getJSON('/fixture-counts');
  8  |   const stored = (database, table) => page.evaluate(({ database, table }) => new Promise((resolve, reject) => { const request = indexedDB.open(database); request.onerror = () => reject(request.error); request.onsuccess = () => { const db = request.result, tx = db.transaction(table); const rows = tx.objectStore(table).getAll(); rows.onsuccess = () => { db.close(); resolve(rows.result); }; rows.onerror = () => reject(rows.error); }; }), { database, table });
  9  |   const draft = async () => (await stored('agent-learning-workbench-v2', 'drafts')).find(d => d.graph.nodes.some(n => n.kind === 'messages.appendToolResults'));
  10 |   const sessionDraft = async () => (await stored('agent-learning-workspace-v2', 'drafts')).find(d => d.levelId === 'session-control');
  11 |   const collapse = async () => { if (await button('关闭组件详情').count()) await button('关闭组件详情').click(); for (const d of await page.locator('.workbench-controls>details[open], .workbench-diagnostics[open]').all()) await d.locator(':scope>summary').click(); };
  12 |   const add = async kind => { await collapse(); await page.locator(`[data-add="${kind}"]`).click(); await button('适配画布').click(); return page.locator(`[data-node-id^="${kind.replaceAll('.', '-')}-"]`).last().getAttribute('data-node-id'); };
  13 |   const wire = async (from, output, to, input) => { await collapse(); await button('适配画布').click(); await button(`${from} 输出 ${output}`).focus(); await page.keyboard.press('Enter'); await expect(button(`${from} 输出 ${output}`)).toHaveAttribute('aria-pressed', 'true'); await button(`${to} 输入 ${input}`).focus(); await page.keyboard.press('Enter'); };
  14 |   const removeEdge = async (from, to) => { await collapse(); await button('适配画布').click(); const edge = page.locator(`.react-flow__edge[aria-label*="${from}"][aria-label*="${to}"]`); while (await edge.count()) { await edge.first().press('Enter'); await button('删除所选').click(); } await expect(edge).toHaveCount(0); };
  15 |   const readInputs = async () => { const d = page.locator('.workbench-controls>details').filter({ has: page.getByLabel('本轮用户消息', { exact: true }) }); if (await d.getAttribute('open') === null) await d.locator(':scope>summary').click(); };
  16 |   const runs = [], evaluations = [], transitions = [];
  17 |   const run = async (status = 'completed') => { console.log('L4 RUN', await page.locator('.workbench-heading').innerText()); const sent = page.waitForResponse(r => r.url().endsWith('/api/v1/runs') && r.request().method() === 'POST'); await button('运行').click(); const response = await sent; expect(response.ok(), await response.text()).toBe(true); const id = (await response.json()).handle.runId; await expect(page.locator('.workbench-output')).toContainText(id); await expect(page.locator('.workbench-output summary').first()).toContainText('完整证据已保存'); if (status === 'completed') await expect(button('评测本次结果')).toBeEnabled(); else await expect(button('评测本次结果')).toBeDisabled(); const view = await getJSON(`/api/v1/runs/${id}/evidence`); expect(view.run.status).toBe(status); runs.push(view); return view; };
  18 |   const evaluate = async (outcome = 'success') => { const before = await counts(), sent = page.waitForResponse(r => /\/runs\/[^/]+\/evaluate$/.test(r.url())); await button('评测本次结果').click(); const response = await sent, result = await response.json(); expect(response.ok(), JSON.stringify(result)).toBe(true); expect(result.judgment.outcome, JSON.stringify(result.judgment)).toBe(outcome); expect(await counts()).toEqual(before); evaluations.push(result); return result; };
  19 |   await button('打开目录').click(); await page.locator('nav').getByRole('button').filter({ hasText: '构建循环' }).click(); await readTutorial(page, 'build-loop');
  20 |   await expect(page.getByRole('heading', { name: '搭出循环', exact: true })).toBeVisible();
  21 |   const inherited = await getJSON('/api/v1/canvas/levels/call-tools/last-passed');
  22 |   await expect(page.locator('[data-node-id]')).toHaveCount(inherited.completion.method.canonicalSolution.nodes.length);
  23 |   const ids = Object.fromEntries(inherited.completion.method.canonicalSolution.nodes.map(n => [n.kind, n.id]));
  24 |   const current = ids['input.current'], past = ids['input.history'], system = ids['system.prompt'], compose = ids['messages.build'], model = ids['llm.call'], output = ids.output, defs = ids['tools.define'], tool = ids['tools.execute'];
  25 |   if (await button('运行').isDisabled()) { await page.getByText('连接与共同设置 · 待绑定', { exact: true }).click(); await page.getByLabel('API key', { exact: true }).fill('dummy-canvas-ui-only'); await button('绑定当前会话').click(); await collapse(); }
  26 |   await expect(page.locator('[data-add="history.loop"]')).toHaveCount(0);
  27 |   const append = await add('messages.appendToolResults');
  28 |   await wire(compose, 'messages', append, 'messages'); await wire(model, 'response', append, 'response'); await wire(tool, 'results', append, 'results'); await removeEdge(tool, output); await wire(append, 'messages', output, 'messages');
  29 |   const initialOrder = [current, past, system, compose, defs, model, tool, append, output];
  30 |   for (let i = 0; i < initialOrder.length - 1; i++) await wire(initialOrder[i], 'next', initialOrder[i + 1], 'enter');
  31 |   await page.locator(`[data-node-id="${current}"] header`).dblclick(); await page.getByLabel('设为控制入口', { exact: false }).check(); await button('应用配置').click(); await button('关闭组件详情').click();
  32 |   await wire(past, 'messages', append, 'messages'); await run('interrupted');
  33 |   await page.locator('.workbench-diagnostics>summary').click(); const returnFailure = page.locator('.workbench-diagnostics button').filter({ hasText: 'TOOL_GROUP_HISTORY' }); await expect(returnFailure).toContainText(append); await returnFailure.click(); await expect(page.locator('.component-details')).toBeVisible(); await checkpoint('00-wrong-return-located');
  34 |   await wire(compose, 'messages', append, 'messages');
  35 |   await run(); await evaluate(); await expect(button('教学完成 · 开始公开验收题')).toHaveCount(0); await checkpoint('01-loop-return');
  36 |   await readInputs(); await expect(page.locator('.workbench-progress small')).toHaveText('已保存'); const before1 = await draft(); await button('保留作品 · 进入第 2 轮').click(); await expect(page.locator('.workbench-heading')).toContainText('教学 2/3'); await expect(page.locator('.workbench-progress small')).toHaveText('已保存'); const after1 = await draft(); expect(after1.graph).toEqual(before1.graph); expect(after1.editorState).toEqual(before1.editorState); transitions.push({ before: before1, after: after1 });
  37 |   const branch = await add('branch.tools'), finalOutput = await add('output');
  38 |   await wire(model, 'toolRequests', branch, 'toolRequests'); await wire(model, 'next', branch, 'enter'); await wire(branch, 'true', tool, 'enter'); await wire(branch, 'false', finalOutput, 'enter');
  39 |   await wire(tool, 'results', finalOutput, 'toolResults');
  40 |   const beforeWrongExit = await counts(), rejected = page.waitForResponse(r => r.url().endsWith('/canvas/compile'));
  41 |   await button('运行').click(); expect((await (await rejected).json()).ok).toBe(false);
  42 |   await page.locator('.workbench-diagnostics>summary').click(); const exitFailure = page.locator('.workbench-diagnostics button').filter({ hasText: 'INPUT_NOT_AVAILABLE' }); await expect(exitFailure).toContainText(finalOutput); await exitFailure.click(); await expect(page.locator('.component-details')).toContainText('未启动，未产生本轮证据'); expect(await counts()).toEqual(beforeWrongExit); await checkpoint('01b-wrong-exit-located');
  43 |   await removeEdge(tool, finalOutput); await wire(model, 'text', finalOutput, 'text'); const beforeResume = await counts(); const resumed = await run(); await evaluate(); expect((await counts()).tool).toBe(beforeResume.tool); expect(resumed.run.target.sourceRunId).toBe(runs[1].run.runId); expect(resumed.evidence.modelCalls[0].request.messages.some(m => m.role === 'tool')).toBe(true); await checkpoint('02-loop-resume');
  44 |   await readInputs(); const before2 = await draft(); await button('保留作品 · 进入第 3 轮').click(); await expect(page.locator('.workbench-heading')).toContainText('教学 3/3'); await expect(page.locator('.workbench-progress small')).toHaveText('已保存'); const after2 = await draft(); expect(after2.graph).toEqual(before2.graph); expect(after2.editorState).toEqual(before2.editorState); transitions.push({ before: before2, after: after2 });
  45 |   // Legal static expansion executes, even with a correct answer; it cannot satisfy the loop mechanism.
  46 |   const second = await add('llm.call'); await wire(append, 'messages', second, 'messages'); await removeEdge(append, output); await wire(second, 'text', output, 'text'); await wire(append, 'next', second, 'enter'); await wire(second, 'next', output, 'enter');
  47 |   await run(); const staticResult = await evaluate('failure'); expect(staticResult.judgment.diagnostics.some(d => d.code === 'LOOP_BACKEDGE_REQUIRED')).toBe(true); await checkpoint('03-static-chain-rejected');
> 48 |   await page.locator(`.react-flow__node[data-id="${second}"]`).click(); await button('删除所选').click(); await page.locator(`.react-flow__node[data-id="${output}"]`).click(); await button('删除所选').click();
     |                                                                                                                                                                    ^ TimeoutError: locator.click: Timeout 15000ms exceeded.
  49 |   const history = await add('history.loop');
  50 |   await wire(compose, 'messages', history, 'initial'); await wire(append, 'messages', history, 'update'); await wire(history, 'messages', model, 'messages'); await wire(history, 'messages', append, 'messages'); await wire(model, 'toolRequests', branch, 'toolRequests');
  51 |   for (const [from, to] of [[current, past], [past, system], [system, compose], [compose, defs], [defs, history], [history, model], [model, branch], [tool, append]]) await wire(from, 'next', to, 'enter');
  52 |   await wire(branch, 'true', tool, 'enter'); await wire(branch, 'false', finalOutput, 'enter'); await wire(append, 'next', history, 'repeat');
  53 |   await page.locator(`[data-node-id="${current}"] header`).dblclick(); await page.getByLabel('设为控制入口', { exact: false }).check(); await button('应用配置').click(); await button('关闭组件详情').click();
  54 |   await run(); await evaluate(); await button('教学完成 · 开始公开验收题').click();
  55 |   for (const [index, id] of ['loop-two-pages', 'loop-three-pages'].entries()) {
  56 |     await page.getByLabel('选择任务').selectOption(id);
  57 |     const view = await run(); expect(view.evidence.controlEdges.some(e => e.backEdge)).toBe(true); expect(view.evidence.toolCalls).toHaveLength(index + 2); await evaluate(); await expect(page.locator('.workbench-progress strong')).toHaveText(`此方法 ${index + 1}/2`);
  58 |     if (!index) { await expect(page.locator('.workbench-result')).not.toBeVisible(); const beforeNext = await getJSON('/api/v1/canvas/levels/build-loop/last-passed'); expect(beforeNext.completion).toBeNull(); }
  59 |   }
  60 |   expect(runs.at(-1).run.method.methodHash).toBe(runs.at(-2).run.method.methodHash); await checkpoint('04-loop-complete');
  61 |   const passed = await getJSON('/api/v1/canvas/levels/build-loop/last-passed'); await button('进入下一关').click(); await readTutorial(page, 'session-control'); await expect(page.getByRole('region', { name: '第五关工作区' })).toBeVisible();
  62 |   const imported = await sessionDraft(); expect(imported.solution.bindings).toEqual(passed.execution.solution.bindings); expect(imported.solution.agents[0].flow.edges).toEqual(passed.execution.solution.agents[0].flow.edges); expect(imported.editorState.fieldValues.canvasV2.graph).toEqual(passed.completion.method.canonicalSolution); expect(imported.editorState.fieldValues.sessionRound).toBe(1);
  63 |   await button('我还不熟悉，逐轮学习').click(); await expect(page.locator('.session-status')).toContainText('草稿已保存');
  64 |   await page.getByRole('tab', { name: 'Session 会话', exact: true }).click();
  65 |   for (const [name, topic] of [['A 新版循环', 'arithmetic'], ['B 新版循环', 'conditionals']]) { await button('新建会话').click(); const dialog = page.getByRole('dialog', { name: '新建独立会话' }); await dialog.getByLabel('会话名称').fill(name); await dialog.getByLabel('主题').selectOption(topic); await dialog.getByRole('button', { name: '确认保存' }).click(); await expect(dialog).not.toBeVisible(); await page.getByLabel('当前任务文本').fill('准备我的独立学习任务'); await button('准备输入（不启动）').click(); await expect(page.getByLabel('当前任务文本')).toHaveValue(''); }
  66 |   await page.getByRole('tab', { name: '五轮教学', exact: true }).click(); await button('进入第 2 轮，显式连接新能力').click();
  67 |   const unfinished = await sessionDraft(); await page.getByRole('tab', { name: '五轮教学', exact: true }).click(); await page.getByRole('button', { name: /帮助 4.*完整参考/ }).click();
  68 |   const solved = JSON.parse(await page.locator('.session-course details').filter({ has: page.getByText('当前实际内核的完整接线参考（只读）', { exact: true }) }).locator('pre').innerText());
  69 |   await page.getByRole('tab', { name: '内核编辑', exact: true }).click(); const panel = page.locator('.session-kernel:visible');
  70 |   const sessionWire = async (from, to) => { const source = panel.getByRole('button', { name: from, exact: true }), target = panel.getByRole('button', { name: to, exact: true }); await source.focus(); await page.keyboard.press('Enter'); await expect(source).toHaveAttribute('aria-pressed', 'true'); await target.focus(); await page.keyboard.press('Space'); await expect(source).toHaveAttribute('aria-pressed', 'false'); await expect(panel.getByRole('checkbox', { name: '更换已有连接' })).toBeEnabled(); };
  71 |   for (const node of solved.agents[0].flow.nodes) for (const [port, value] of Object.entries(node.inputs)) if (JSON.stringify(unfinished.solution.agents[0].flow.nodes.find(n => n.id === node.id)?.inputs[port]) !== JSON.stringify(value)) { expect(value.kind).toBe('output'); await sessionWire(`${value.nodeId} output ${value.port}`, `${node.id} input ${port}`); }
  72 |   for (const edge of solved.agents[0].flow.edges) if (!unfinished.solution.agents[0].flow.edges.some(e => e.from === edge.from && e.to === edge.to && e.exit === edge.exit)) await sessionWire(`${edge.from} exit ${edge.exit}`, `${edge.to} entry enter`);
  73 |   await expect.poll(async () => (await sessionDraft()).solution).toEqual(solved); await button('检查当前方案与配置身份').click(); await checkpoint('05-session-import');
  74 |   await page.getByRole('tab', { name: 'Session 会话', exact: true }).click(); await page.getByLabel('当前任务文本').fill('请使用 read_webpage 读取 https://docs.python.org/3/tutorial/controlflow.html 并整理笔记。'); await button('提交并启动当前任务').click();
  75 |   await expect(page.getByLabel('当前任务文本')).toHaveValue(''); await expect(button('停止当前工作区任务')).not.toBeVisible({ timeout: 30000 }); await expect(page.getByLabel('真实保存的聊天')).toContainText('Fixture complete answer.');
  76 |   await page.evaluate(() => fetch('/fixture-hold', { method: 'POST' })); await page.getByLabel('当前任务文本').fill('请再次整理资料'); await button('提交并启动当前任务').click(); await expect(button('停止当前工作区任务')).toBeVisible(); await button('停止当前工作区任务').click(); await expect(button('停止当前工作区任务')).not.toBeVisible({ timeout: 30000 }); await button('恢复连接与已保存会话').click(); await expect(page.locator('.session-status')).toContainText(/空闲|已保存 \/ 暂停待办/); await checkpoint('06-session-stopped-restored');
  77 |   return { runs, evaluations, transitions, inherited, passed, imported, sessionDraft: await sessionDraft(), sessionHeads: await stored('agent-learning-workspace-v2', 'sessionHeads'), counts: await counts() };
  78 | }
  79 | 
```