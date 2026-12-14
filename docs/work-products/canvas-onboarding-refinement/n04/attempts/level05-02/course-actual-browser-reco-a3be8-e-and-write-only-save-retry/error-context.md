# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: course.spec.ts >> actual browser recovery, global lease, stopped queue and write-only save retry
- Location: tests\integration\level05\e2e\course.spec.ts:248:1

# Error details

```
Error: expect(locator).toBeDisabled() failed

Locator: getByLabel('模型名称', { exact: true })
Expected: disabled
Timeout: 15000ms
Error: element(s) not found

Call log:
  - Expect "toBeDisabled" getByLabel('模型名称', { exact: true }) with timeout 15000ms
  - waiting for getByLabel('模型名称', { exact: true })

```

```yaml
- main:
  - heading "从零开始的 Agent 学习" [level=1]
  - text: 当前关卡：会话与运行控制
  - button "打开目录"
  - button "收起日志" [expanded]
  - text: v0.3.0
  - complementary "本关教学":
    - strong: 第五关 · 会话与运行控制
    - button "更多教学"
    - button "重看入场教学"
  - status: 开发预览：作品保存在当前浏览器；正式使用请打开桌面应用。
  - group
  - region "第五关工作区":
    - text: LEVEL 05 · 第 5 / 5 轮
    - heading "会话与运行控制" [level=2]
    - paragraph: 同一内核，独立的算术与条件分支会话。
    - button "课程目录"
    - button "全屏工作区"
    - status: 正在运行 · 活动归属：故障 A · 草稿已保存 · Run run-692b4e86-a2f1-4043-93b7-1887041e3a79 · 连接代次 1
    - status: 运行已启动；保存与生效由真实确认决定。
    - button "停止当前工作区任务"
    - button "恢复连接与已保存会话"
    - text: 刷新可接回原 Run，预算不重置；排队任务保持暂停。
    - tablist "第五关入口":
      - tab "五轮教学"
      - tab "内核编辑" [selected]
      - tab "Session 会话"
      - tab "作品与交付"
    - paragraph: 工作区执行 / 确认期间，所有方案入口只读。
    - paragraph: 继承来源： · 未导入第四关对话
    - region "Session 内核":
      - text: SESSION KERNEL / 第 5 轮
      - heading "会话与运行控制" [level=1]
      - paragraph: 在继承的工具循环中连接会话能力。每一条线都来自当前方案。
      - text: 方案已锁定
      - group: 本轮能力与真实端口
      - paragraph: history：所选会话完整历史；response + results：完整响应及工具组；acknowledgement：保存确认。supplements 表示消费补充后继续，empty 的去向由实际连线决定；task 只产生下一任务意图，当前 Run 完成后才可接续。
      - region "显式 Session 接线":
        - text: FLOW / 显式接线
        - heading "显式 Session 接线" [level=2]
        - text: 运行固定图 · 已锁定
        - checkbox "显示数据线"
        - text: 显示数据线 实线：执行顺序 虚线：数据
        - button "取消 / Esc" [disabled]
        - checkbox "更换已有连接" [disabled]
        - text: 更换已有连接
        - status: 此方案不可编辑；所有连线与数据来源仍可查看。
        - article:
          - heading "按原始身份回传历史" [level=3]
          - text: append · messages.appendToolResults@2.0.0
          - button "append entry enter" [disabled]: 进入 enter
          - button "append exit next" [disabled]: 下一步 next
          - heading "数据输入" [level=4]
          - button "append input messages" [disabled]: 历史消息 messages · messages
          - button "append input response" [disabled]: 原始模型响应 response · modelResponse
          - button "append input results" [disabled]: 工具结果 results · toolResults
          - heading "数据输出" [level=4]
          - button "append output messages" [disabled]: 历史消息 messages · messages
          - group: 数据来源 · 3
          - button "↑ 上移布局" [disabled]
        - article:
          - heading "调用模型一次（消息或单轮文本）" [level=3]
          - text: call · llm.call@2.0.0
          - button "call entry enter" [disabled]: 进入 enter
          - button "call exit next" [disabled]: 下一步 next
          - heading "数据输入" [level=4]
          - button "call input messages" [disabled]: 历史消息 messages · messages
          - button "call input text" [disabled]: 回答文本 text · string
          - button "call input tools" [disabled]: tools tools · json
          - heading "数据输出" [level=4]
          - button "call output text" [disabled]: 回答文本 text · string
          - button "call output response" [disabled]: 原始模型响应 response · modelResponse
          - button "call output toolRequests" [disabled]: toolRequests toolRequests · modelResponse
          - group: 数据来源 · 2
          - button "↑ 上移布局"
        - article:
          - heading "按角色顺序组装消息" [level=3]
          - text: compose · messages.build@2.0.0
          - button "compose entry enter" [disabled]: 进入 enter
          - button "compose exit next" [disabled]: 下一步 next
          - heading "数据输入" [level=4]
          - button "compose input system" [disabled]: system system · string
          - button "compose input history" [disabled]: history history · messages
          - button "compose input currentInput" [disabled]: currentInput currentInput · string
          - heading "数据输出" [level=4]
          - button "compose output messages" [disabled]: 历史消息 messages · messages
          - group: 数据来源 · 3
          - button "↑ 上移布局"
        - article:
          - heading "本轮用户消息" [level=3]
          - text: current · input.current@2.0.0
          - button "current entry enter" [disabled]: 进入 enter
          - button "current exit next" [disabled]: 下一步 next
          - heading "数据输入" [level=4]
          - button "current input text" [disabled]: 回答文本 text · string
          - heading "数据输出" [level=4]
          - button "current output text" [disabled]: 回答文本 text · string
          - group: 数据来源 · 1
          - button "↑ 上移布局"
        - article:
          - heading "工具定义" [level=3]
          - text: definitions · tools.define@2.0.0
          - button "definitions entry enter" [disabled]: 进入 enter
          - button "definitions exit next" [disabled]: 下一步 next
          - heading "数据输入" [level=4]
          - heading "数据输出" [level=4]
          - button "definitions output tools" [disabled]: tools tools · json
          - group: 数据来源 · 0
          - button "↑ 上移布局"
        - article:
          - heading "显式写入当前角色状态" [level=3]
          - text: history/init · state.write@1.0.0
          - button "history/init entry enter" [disabled]: 进入 enter
          - button "history/init exit next" [disabled]: 下一步 next
          - heading "数据输入" [level=4]
          - button "history/init input value" [disabled]: 数据 value · json
          - heading "数据输出" [level=4]
          - button "history/init output value" [disabled]: 数据 value · json
          - group: 数据来源 · 1
          - button "↑ 上移布局"
        - article:
          - heading "显式写入当前角色状态" [level=3]
          - text: history/update · state.write@1.0.0
          - button "history/update entry enter" [disabled]: 进入 enter
          - button "history/update exit next" [disabled]: 下一步 next
          - heading "数据输入" [level=4]
          - button "history/update input value" [disabled]: 数据 value · json
          - heading "数据输出" [level=4]
          - button "history/update output value" [disabled]: 数据 value · json
          - group: 数据来源 · 1
          - button "↑ 上移布局"
        - article:
          - heading "读取显式循环历史" [level=3]
          - text: history · history.read@2.0.0
          - button "history entry enter" [disabled]: 进入 enter
          - button "history exit next" [disabled]: 下一步 next
          - heading "数据输入" [level=4]
          - button "history input messages" [disabled]: 历史消息 messages · messages
          - heading "数据输出" [level=4]
          - button "history output messages" [disabled]: 历史消息 messages · messages
          - group: 数据来源 · 1
          - button "↑ 上移布局"
        - article:
          - heading "结束并提供产物" [level=3]
          - text: output · finish@1.0.0
          - button "output entry enter" [disabled]: 进入 enter
          - button "output exit done" [disabled]: 结束 done
          - heading "数据输入" [level=4]
          - button "output input value" [disabled]: 数据 value · json
          - heading "数据输出" [level=4]
          - button "output output result" [disabled]: result result · json
          - group: 数据来源 · 1
          - button "↑ 上移布局"
        - article:
          - heading "明确的历史消息" [level=3]
          - text: past · input.history@2.0.0
          - button "past entry enter" [disabled]: 进入 enter
          - button "past exit next" [disabled]: 下一步 next
          - heading "数据输入" [level=4]
          - button "past input messages" [disabled]: 历史消息 messages · messages
          - heading "数据输出" [level=4]
          - button "past output messages" [disabled]: 历史消息 messages · messages
          - group: 数据来源 · 1
          - button "↑ 上移布局"
        - article:
          - heading "是否有工具请求" [level=3]
          - text: predicate · branch.tools@2.0.0
          - button "predicate entry enter" [disabled]: 进入 enter
          - button "predicate exit true" [disabled]: 有 / 条件成立 true
          - button "predicate exit false" [disabled]: 无 / 条件不成立 false
          - heading "数据输入" [level=4]
          - button "predicate input toolRequests" [disabled]: toolRequests toolRequests · modelResponse
          - heading "数据输出" [level=4]
          - group: 数据来源 · 1
          - button "↑ 上移布局"
        - article:
          - heading "系统提示" [level=3]
          - text: system · system.prompt@2.0.0
          - button "system entry enter" [disabled]: 进入 enter
          - button "system exit next" [disabled]: 下一步 next
          - heading "数据输入" [level=4]
          - heading "数据输出" [level=4]
          - button "system output text" [disabled]: 回答文本 text · string
          - group: 数据来源 · 0
          - button "↑ 上移布局"
        - article:
          - heading "执行带模型响应身份的完整请求" [level=3]
          - text: tool · tools.execute@2.0.0
          - button "tool entry enter" [disabled]: 进入 enter
          - button "tool exit next" [disabled]: 下一步 next
          - heading "数据输入" [level=4]
          - button "tool input toolRequests" [disabled]: toolRequests toolRequests · modelResponse
          - heading "数据输出" [level=4]
          - button "tool output results" [disabled]: 工具结果 results · toolResults
          - group: 数据来源 · 1
          - button "↑ 上移布局"
        - article:
          - heading "持久保存完整问答或完整工具组" [level=3]
          - text: session-save-tool · session.save@1.0.0
          - button "session-save-tool entry enter" [disabled]: 进入 enter
          - button "session-save-tool exit next" [disabled]: 下一步 next
          - heading "数据输入" [level=4]
          - button "session-save-tool input response" [disabled]: 原始模型响应 response · modelResponse
          - button "session-save-tool input results" [disabled]: 工具结果 results · toolResults
          - heading "数据输出" [level=4]
          - button "session-save-tool output acknowledgement" [disabled]: acknowledgement acknowledgement · json
          - button "session-save-tool output revision" [disabled]: revision revision · number
          - group: 数据来源 · 2
          - button "↑ 上移布局"
        - article:
          - heading "持久保存完整问答或完整工具组" [level=3]
          - text: session-save-answer · session.save@1.0.0
          - button "session-save-answer entry enter" [disabled]: 进入 enter
          - button "session-save-answer exit next" [disabled]: 下一步 next
          - heading "数据输入" [level=4]
          - button "session-save-answer input response" [disabled]: 原始模型响应 response · modelResponse
          - button "session-save-answer input results" [disabled]: 工具结果 results · toolResults
          - heading "数据输出" [level=4]
          - button "session-save-answer output acknowledgement" [disabled]: acknowledgement acknowledgement · json
          - button "session-save-answer output revision" [disabled]: revision revision · number
          - group: 数据来源 · 1
          - button "↑ 上移布局"
        - article:
          - heading "载入所选会话完整历史" [level=3]
          - text: session-load · session.load@1.0.0
          - button "session-load entry enter" [disabled]: 进入 enter
          - button "session-load exit next" [disabled]: 下一步 next
          - heading "数据输入" [level=4]
          - heading "数据输出" [level=4]
          - button "session-load output history" [disabled]: history history · messages
          - button "session-load output head" [disabled]: head head · json
          - group: 数据来源 · 0
          - button "↑ 上移布局"
        - article:
          - heading "在完整响应及工具批次后消费补充" [level=3]
          - text: session-take-tool · session.takeSupplements@1.0.0
          - button "session-take-tool entry enter" [disabled]: 进入 enter
          - button "session-take-tool exit supplements" [disabled]: supplements supplements
          - button "session-take-tool exit empty" [disabled]: empty empty
          - heading "数据输入" [level=4]
          - button "session-take-tool input messages" [disabled]: 历史消息 messages · messages
          - button "session-take-tool input response" [disabled]: 原始模型响应 response · modelResponse
          - heading "数据输出" [level=4]
          - button "session-take-tool output messages" [disabled]: 历史消息 messages · messages
          - button "session-take-tool output inputs" [disabled]: inputs inputs · json
          - button "session-take-tool output consumption" [disabled]: consumption consumption · json
          - group: 数据来源 · 2
          - button "↑ 上移布局"
        - article:
          - heading "在完整响应及工具批次后消费补充" [level=3]
          - text: session-take-answer · session.takeSupplements@1.0.0
          - button "session-take-answer entry enter" [disabled]: 进入 enter
          - button "session-take-answer exit supplements" [disabled]: supplements supplements
          - button "session-take-answer exit empty" [disabled]: empty empty
          - heading "数据输入" [level=4]
          - button "session-take-answer input messages" [disabled]: 历史消息 messages · messages
          - button "session-take-answer input response" [disabled]: 原始模型响应 response · modelResponse
          - heading "数据输出" [level=4]
          - button "session-take-answer output messages" [disabled]: 历史消息 messages · messages
          - button "session-take-answer output inputs" [disabled]: inputs inputs · json
          - button "session-take-answer output consumption" [disabled]: consumption consumption · json
          - group: 数据来源 · 2
          - button "↑ 上移布局"
        - article:
          - heading "显式写入当前角色状态" [level=3]
          - text: session-write-supplements · state.write@1.0.0
          - button "session-write-supplements entry enter" [disabled]: 进入 enter
          - button "session-write-supplements exit next" [disabled]: 下一步 next
          - heading "数据输入" [level=4]
          - button "session-write-supplements input value" [disabled]: 数据 value · json
          - heading "数据输出" [level=4]
          - button "session-write-supplements output value" [disabled]: 数据 value · json
          - group: 数据来源 · 1
          - button "↑ 上移布局"
        - article:
          - heading "正常完成且保存确认后产生接续意图" [level=3]
          - text: session-next · session.nextTask@1.0.0
          - button "session-next entry enter" [disabled]: 进入 enter
          - button "session-next exit task" [disabled]: task task
          - button "session-next exit empty" [disabled]: empty empty
          - heading "数据输入" [level=4]
          - button "session-next input response" [disabled]: 原始模型响应 response · modelResponse
          - heading "数据输出" [level=4]
          - button "session-next output intent" [disabled]: intent intent · json
          - group: 数据来源 · 1
          - button "↑ 上移布局"
        - complementary "真实方案连线":
          - heading "执行连线" [level=3]
          - paragraph: 每个出口只指向一个组件。回边也保存在方案中。
          - text: history/init · 下一步 history
          - button "断开 history/init.next" [disabled]: 断开
          - text: history/update · 下一步 history
          - button "断开 history/update.next" [disabled]: 断开
          - text: call · 下一步 predicate
          - button "断开 call.next" [disabled]: 断开
          - text: compose · 下一步 definitions
          - button "断开 compose.next" [disabled]: 断开
          - text: current · 下一步 past
          - button "断开 current.next" [disabled]: 断开
          - text: definitions · 下一步 history/init
          - button "断开 definitions.next" [disabled]: 断开
          - text: history · 下一步 call
          - button "断开 history.next" [disabled]: 断开
          - text: past · 下一步 system
          - button "断开 past.next" [disabled]: 断开
          - text: predicate · 有 / 条件成立 tool
          - button "断开 predicate.true" [disabled]: 断开
          - text: system · 下一步 compose
          - button "断开 system.next" [disabled]: 断开
          - text: tool · 下一步 append
          - button "断开 tool.next" [disabled]: 断开
          - text: append · 下一步 session-save-tool
          - button "断开 append.next" [disabled]: 断开
          - text: predicate · 无 / 条件不成立 session-save-answer
          - button "断开 predicate.false" [disabled]: 断开
          - text: session-load · 下一步 current
          - button "断开 session-load.next" [disabled]: 断开
          - text: session-save-tool · 下一步 session-take-tool
          - button "断开 session-save-tool.next" [disabled]: 断开
          - text: session-take-tool · empty history/update
          - button "断开 session-take-tool.empty" [disabled]: 断开
          - text: session-take-tool · supplements history/update
          - button "断开 session-take-tool.supplements" [disabled]: 断开
          - text: session-save-answer · 下一步 session-take-answer
          - button "断开 session-save-answer.next" [disabled]: 断开
          - text: session-take-answer · supplements session-write-supplements
          - button "断开 session-take-answer.supplements" [disabled]: 断开
          - text: session-write-supplements · 下一步 history
          - button "断开 session-write-supplements.next" [disabled]: 断开
          - text: session-take-answer · empty session-next
          - button "断开 session-take-answer.empty" [disabled]: 断开
          - text: session-next · empty output
          - button "断开 session-next.empty" [disabled]: 断开
          - text: session-next · task output
          - button "断开 session-next.task" [disabled]: 断开
          - heading "编译诊断 · 0" [level=3]
          - paragraph: 暂无诊断。运行资格以调用方真实编译结果为准。
        - strong: 如何接线
        - paragraph: 点击源 → 目标；键盘用 Tab 移动、Enter 或空格选择，Escape 取消。数据来源中可以断开输入，右侧可以断开控制线。勾选“更换”后重新连接。上移只调整布局，不改变执行方案。缺线可保存，但不会自动补线或自动运行。
      - heading "诊断与详情定位" [level=2]
      - paragraph: 选择诊断或节点，定位实际投影。
      - navigation "节点定位":
        - button "append"
        - button "call"
        - button "compose"
        - button "current"
        - button "definitions"
        - button "history/init"
        - button "history/update"
        - button "history"
        - button "output"
        - button "past"
        - button "predicate"
        - button "system"
        - button "tool"
        - button "session-save-tool"
        - button "session-save-answer"
        - button "session-load"
        - button "session-take-tool"
        - button "session-take-answer"
        - button "session-write-supplements"
        - button "session-next"
      - region "真实运行状态":
        - heading "运行事实" [level=2]
        - paragraph: 没有注入运行证据；不推断执行状态。
      - group: 只读执行代码 · authoring 当前方案投影
      - group "方案设置":
        - text: 方案设置
        - group "沿用的模型、工具与限制":
          - text: 沿用的模型、工具与限制
          - region "模型连接":
            - heading "模型连接" [level=2]
            - paragraph:
              - text: DeepSeek Flash · 官方 API ID：
              - code: deepseek-flash
              - text: 。旧别名
              - code: deepseek-v4-flash
              - text: 仍被官方接受。
            - paragraph: 绑定与启动恢复不会调用模型。只有运行才验证密钥和模型是否可用。
            - group "连接配置":
              - text: 连接配置 服务商标识
              - textbox "服务商标识" [disabled]: deepseek
              - text: 服务地址
              - textbox "服务地址" [disabled]: https://api.deepseek.com
              - text: 模型 API ID
              - textbox "模型 API ID" [disabled]: deepseek-flash
              - button "应用连接配置" [disabled]
              - button "使用官方预设…" [disabled]
              - paragraph: 应用配置会清空当前密钥。更换服务商或地址还会移除旧的记住连接，请为新地址重新输入密钥。
            - group "当前会话凭据":
              - text: 当前会话凭据 API key
              - textbox "API key" [disabled]
              - checkbox "记住连接（仅此 Windows 用户，加密保存）" [disabled]
              - text: 记住连接（仅此 Windows 用户，加密保存）
              - button "绑定当前会话" [disabled]
              - button "撤销并忘记连接" [disabled]
              - paragraph: 会话已绑定 · 代次 1
            - group: 独立凭据文件
            - paragraph: 当前为浏览器开发环境；记住连接与桌面文件选择需要正式桌面宿主。
            - status: 当前会话已绑定，尚未调用模型；密钥和模型是否可用将在运行时验证。
          - text: 本次模型调用上限
          - combobox "本次模型调用上限" [disabled]:
            - option "2" [disabled]
            - option "3" [disabled]
            - option "4" [disabled]
            - option "5" [disabled]
            - option "6" [disabled] [selected]
            - option "7" [disabled]
            - option "8" [disabled]
          - paragraph: 修改实际配置后，两份第五轮作品都需重新验证；旧报告保留。
        - group: 实际绑定与完整参数
    - button "检查当前方案与配置身份" [disabled]
    - button "返回当前 Session"
```

# Test source

```ts
  167 |   await expect(page.locator('.session-status')).toContainText('草稿已保存');
  168 |   await expect(page.locator('.session-status')).toContainText(/空闲|已保存 \/ 暂停待办/); console.log('saved run summary', JSON.stringify((await stored(page, 'sessionHeads')).flatMap(value => (value as { reports?: {runId:string;status:string;error:unknown;calls:{kind:string;status:string}[]}[] }).reports ?? []).map(report => ({runId:report.runId,status:report.status,error:report.error,calls:report.calls.map(call=>({kind:call.kind,status:call.status}))}))));
  169 | }
  170 | test('actual inherited five rounds, explicit keyboard wires, durable history, cross-session ownership and formal A/B delivery', async ({ page }) => {
  171 |   test.setTimeout(420000); await mkdir(out, { recursive: true });
  172 |   const initialCalls = (await (await page.request.get('/__level05/state')).json()).calls;
  173 |   const errors: string[] = []; page.on('pageerror', error => errors.push(error.message));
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
  186 |     await tab(page, '五轮教学'); await page.getByRole('button', { name: `进入第 ${round} 轮，显式连接新能力` }).click();
  187 |     const missing = structuredClone((await draft(page)).solution); await page.reload();
  188 |     await expect(page.getByRole('region', { name: '第五关工作区' })).toBeVisible(); expect((await draft(page)).solution).toEqual(missing);
  189 |     await wireRound(page, round);
  190 |     // Reload intentionally clears in-memory credentials. Existing configuration and input history remain.
  191 |      await page.getByLabel('API key', {exact:true}).fill('explicit-test-only-browser-key'); await page.getByRole('button', { name: '绑定当前会话', exact: true }).click(); await expect(page.locator('.session-settings')).toContainText('会话已绑定');
  192 |     for (const topic of ['arithmetic', 'conditionals'] as const) { await select(page, topic === 'arithmetic' ? 'A 算术学习' : 'B 条件分支学习'); await run(page, topic, round, round === 4); }
  193 |     if (round === 3) {
  194 |       const actual = await (await page.request.get('/__level05/state')).json();
  195 |       expect(actual.requests.at(-1).some((message: { content: string }) => message.content?.includes('conditionals 实际保存的笔记'))).toBe(true);
  196 |     }
  197 |   }
  198 |   }
  199 |   if (process.env.LEVEL05_RETAIN_SCENE && !process.env.LEVEL05_RESUME_SCENE) await writeFile('test-results/level05-scene/storage.json.gz', gzipSync(JSON.stringify(await page.context().storageState({ indexedDB: true }))));
  200 |   await page.evaluate(async diagnose => { const path='/src/api/session-client.ts'; const {HttpSessionApiClient}=await import(path); const original=HttpSessionApiClient.prototype.submitWorks; HttpSessionApiClient.prototype.submitWorks=async function(...args: unknown[]) { const start=Date.now(); (globalThis as unknown as { delivery: unknown }).delivery={phase:'requested',start}; try { const response=await original.apply(this,args); (globalThis as unknown as { delivery: unknown }).delivery={phase:'parsed',elapsed:Date.now()-start,report:response.report}; return response; } catch(error) { if (diagnose) console.log('DELIVERY_TRACE '+JSON.stringify({event:'submitWorks-error',at:Date.now(),elapsedMs:Date.now()-start,error:error instanceof Error ? {name:error.name,message:error.message,stack:error.stack} : String(error)})); throw error; } }; }, !!process.env.LEVEL05_DIAGNOSE_DELIVERY);
  201 |   await tab(page, '作品与交付'); await page.getByRole('button', { name: '交付评测：确认 A / B 实际材料' }).click();
  202 |   const dialog = page.getByRole('dialog', { name: '确认实际 A / B 交付' }); await expect(dialog).toBeVisible();
  203 |   let before = (await (await page.request.get('/__level05/state')).json()).calls;
  204 |   await capture(page, 'delivery-confirmation'); await submitDelivery(page,'passed'); await expect(page.getByRole('heading',{name:'两份作品通过'})).toBeVisible();
  205 |   expect((await (await page.request.get('/__level05/state')).json()).calls).toBe(before);
  206 |   const completion = CompletionSnapshotSchema.parse((await stored(page, 'completionSnapshots')).find(value => (value as { levelId: string }).levelId === 'session-control'));
  207 |   expect(completion.evaluationSnapshot.sessionSubmission?.arithmetic.finalRunId).toBeTruthy();
  208 |   expect(completion.evaluationSnapshot.bindings).toEqual(source.execution!.solution.bindings);
  209 |   const completeBytes=Buffer.from(JSON.stringify(completion)), completeHash=createHash('sha256').update(completeBytes).digest('hex'); await writeFile(out+'/completion.json.gz',gzipSync(completeBytes));
  210 |   for (const invalid of [true, false]) {
  211 |     await select(page, 'A 算术学习'); await run(page, 'arithmetic', 5, false, invalid);
  212 |     await tab(page, '作品与交付'); if (invalid) await expect(page.getByRole('alert').filter({ hasText: /JSON/ }).first()).toBeVisible();
  213 |     await page.getByRole('button', { name: '交付评测：确认 A / B 实际材料' }).click(); await submitDelivery(page,invalid ? 'not_passed' : 'passed');
  214 |     await expect(page.getByRole('heading', { name: invalid ? '作品尚未通过' : '两份作品通过', exact: true })).toBeVisible();
  215 |     const finalRunId = await page.evaluate(async () => { const id=(globalThis as unknown as {delivery:{report:{submissionId:string}}}).delivery.report.submissionId; const db=await new Promise<IDBDatabase>(resolve=>{const r=indexedDB.open('agent-learning-workspace-v2');r.onsuccess=()=>resolve(r.result);}); const result=await new Promise<string>(resolve=>{const r=db.transaction('sessionSubmissions').objectStore('sessionSubmissions').get(id);r.onsuccess=()=>resolve(r.result.snapshot.conditionals.finalRunId);});db.close();return result;});
  216 |     expect(finalRunId).toBe(completion.evaluationSnapshot.sessionSubmission!.conditionals.finalRunId);
  217 |   }
  218 |   await page.getByText('展开实际通过的会话内核奖励',{exact:true}).click(); await page.getByRole('button',{name:/展开实际组件/}).click(); await expect(page.getByText(/实际组件 .*只读展开/)).toBeVisible(); await page.getByText('展开实际通过的会话内核奖励',{exact:true}).click();
  219 |   for (const [name, topic] of [['A 算术学习','arithmetic'],['B 条件分支学习','conditionals']]) {
  220 |     await select(page,name!); await tab(page,'作品与交付');
  221 |     if (process.env.LEVEL07_TEACHING_EVIDENCE) { await expect(page.getByRole('heading',{name:topic === 'arithmetic' ? '算术练习' : '条件分支练习',exact:true})).toBeVisible(); await expect(page.getByRole('heading',{name:topic === 'arithmetic' ? '算术最终自测卷' : '条件分支最终自测卷',exact:true})).toBeVisible(); await capture(page,'artifacts-'+topic,[1920]); await page.getByRole('button',{name:'全屏工作区',exact:true}).click(); await capture(page,'artifacts-fullscreen-'+topic,[1920]); await page.keyboard.press('Escape'); }
  222 |     await page.evaluate(()=>{window.print=()=>undefined;});
  223 |     await page.getByRole('button',{name:'打印本卷（题目与答案分区）'}).last().click();
  224 |     await expect(page.locator('.print-selected .answers')).toHaveAttribute('open','');
  225 |     const pdf=await page.pdf({path:out+'/paper-'+topic+'.pdf',format:'A4',printBackground:true});
  226 |     const pages=(pdf.toString('latin1').match(/\/Type \/Page\b/g)??[]).length; expect(pages).toBeGreaterThanOrEqual(2); expect(pages).toBeLessThanOrEqual(6);
  227 |     await page.evaluate(()=>window.dispatchEvent(new Event('afterprint'))); await expect(page.locator('.print-selected')).toHaveCount(0);
  228 |   }
  229 |   before = (await (await page.request.get('/__level05/state')).json()).calls;
  230 |   for (const width of [1440, 420, 390]) { await page.setViewportSize({ width, height: 1000 }); await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true); await page.screenshot({ path: `${out}/delivery-${width}.png`, fullPage: true }); }
  231 |   await page.setViewportSize({ width: 1440, height: 1000 });
  232 |   await tab(page, '内核编辑'); await page.getByLabel('本次模型调用上限').selectOption('7');
  233 |   await tab(page, '作品与交付'); await page.getByRole('button', { name: '交付评测：确认 A / B 实际材料' }).click();
  234 |   const changed = page.getByRole('dialog', { name: '确认实际 A / B 交付' }), old = completion.evaluationSnapshot.sessionSubmission!;
  235 |   await changed.getByLabel(/^实际前序练习 Run/).nth(0).selectOption(old.arithmetic.exerciseRunId!); await changed.getByLabel(/^实际最终自测卷 Run/).nth(0).selectOption(old.arithmetic.finalRunId);
  236 |   await changed.getByLabel(/^实际前序练习 Run/).nth(1).selectOption(old.conditionals.exerciseRunId!); await changed.getByLabel(/^实际最终自测卷 Run/).nth(1).selectOption(old.conditionals.finalRunId);
  237 |   await changed.getByRole('button', { name: '确认交付已有两份作品' }).click(); await expect(page.getByRole('alert').filter({hasText:'两份作品都需要用当前配置'})).toContainText('两份作品都需要用当前配置重新完成第五轮');
  238 |   expect((await (await page.request.get('/__level05/state')).json()).calls).toBe(before); await changed.getByRole('button', { name: '关闭', exact: true }).click();
  239 |   await tab(page, 'Session 会话'); await page.locator('.session-workspace').scrollIntoViewIfNeeded(); await capture(page,'session-long-history'); await page.getByText('完整有效历史与实际请求详情', { exact: true }).click(); const request = page.locator('.session-detail details').filter({ has: page.getByText(/实际模型请求 ·/) }).last(); await request.locator('summary').first().click(); if (process.env.LEVEL07_TEACHING_EVIDENCE) { await expect(request.locator('.captured-request')).toBeVisible(); await capture(page,'captured-actual-messages',[1920]); } await request.getByRole('button', { name: '定位内核与代码' }).click(); await expect(page.getByRole('heading', { name: /实际运行内核 ·/ })).toBeVisible(); await expect(page.getByText('LEVEL 05 · 第 5 / 5 轮')).toBeVisible(); await capture(page,'actual-kernel-detail'); await page.getByRole('button', { name: '返回当前草稿（保留会话与教学轮）' }).click(); await tab(page, 'Session 会话');
  240 |   await page.getByRole('button', { name: '全屏工作区', exact: true }).click(); await page.keyboard.press('Escape'); await expect(page.getByRole('button', { name: '全屏工作区', exact: true })).toBeFocused(); await capture(page,'fullscreen-return');
  241 |   await select(page,'B 条件分支学习'); await page.getByRole('button', { name: '删除会话', exact: true }).click(); await page.getByRole('dialog').getByRole('button', { name: '确认删除会话' }).click();
  242 |   const preservedHash=await page.evaluate(async id=>{const db=await new Promise<IDBDatabase>(resolve=>{const r=indexedDB.open('agent-learning-workspace-v2');r.onsuccess=()=>resolve(r.result);});const value=await new Promise<unknown>(resolve=>{const r=db.transaction('completionSnapshots').objectStore('completionSnapshots').get(id);r.onsuccess=()=>resolve(r.result);});db.close();return [...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(value))))].map(byte=>byte.toString(16).padStart(2,'0')).join('');},completion.snapshotId); expect(preservedHash).toBe(completeHash);
  243 |   expect(errors).toEqual([]);
  244 |   if (process.env.LEVEL07_TEACHING_EVIDENCE) await writeFile(out+'/teaching-templates.json',JSON.stringify({ templates:teachingEvidence, actualRequests:(await (await page.request.get('/__level05/state')).json()).requests.map((messages: {role:string;content:string}[]) => messages.map(message => ({role:message.role,sha256:createHash('sha256').update(JSON.stringify(message)).digest('hex'),contentCodePoints:[...(message.content ?? '')].length}))), oldCompletionShaPreserved:preservedHash===completeHash, realCalls:0 },null,2));
  245 |   await writeFile(`${out}/observations.json`, JSON.stringify({ sourceMethodHash: source.completion!.method.methodHash, completion: {snapshotId:completion.snapshotId,evaluationId:completion.evaluationId,archive:'completion.json.gz',bytes:completeBytes.length,sha256:completeHash,arithmeticRun:completion.evaluationSnapshot.sessionSubmission!.arithmetic.finalRunId,conditionalsRun:completion.evaluationSnapshot.sessionSubmission!.conditionals.finalRunId}, calls: before, errors, keyboardWiring: true, screenshotWidths: [1440, 420, 390], deletionPreservedCompletion: true }, null, 2));
  246 | });
  247 | 
  248 | test('actual browser recovery, global lease, stopped queue and write-only save retry', async ({ page, context }) => {
  249 |   test.setTimeout(180000);
  250 |   await open(page);
  251 |   // Fixed precondition for fault tests only. The preceding test constructs this
  252 |   // graph through all five visible rounds; no Run, evidence or grade is seeded.
  253 |   const prepared = await draft(page); prepared.solution = sessionRoundReference(prepared.solution, 5); prepared.editorState.fieldValues.sessionRound = 5;
  254 |   await page.evaluate(async encoded => { const value = JSON.parse(encoded); const db = await new Promise<IDBDatabase>(resolve => { const r = indexedDB.open('agent-learning-workspace-v2'); r.onsuccess = () => resolve(r.result); }); const tx = db.transaction('drafts', 'readwrite'); tx.objectStore('drafts').put(value); await new Promise<void>(resolve => { tx.oncomplete = () => resolve(); }); db.close(); }, JSON.stringify(prepared)); await page.reload();
  255 |   async function bind() {
  256 |     await tab(page, '内核编辑'); 
  257 |     await page.getByLabel('API key', {exact:true}).fill('explicit-test-browser-key'); await page.getByRole('button',{name:'绑定当前会话',exact:true}).click();
  258 |     await expect(page.locator('.session-settings')).toContainText('会话已绑定'); await tab(page, 'Session 会话');
  259 |   }
  260 |   await bind(); await create(page, '故障 A', 'arithmetic'); await create(page, '查看 B', 'conditionals'); await select(page, '故障 A'); await applyTemplate(page, 'initial');
  261 |   await page.request.post('/__level05/plan', { data: { topic: 'arithmetic', round: 2, hold: true } });
  262 |   const count = (await (await page.request.get('/__level05/state')).json()).calls;
  263 |   await page.getByRole('button', { name: '提交并启动当前任务', exact: true }).click(); await expect.poll(async () => (await (await page.request.get('/__level05/state')).json()).calls).toBe(count + 1);
  264 |   await page.getByRole('textbox', { name: '后续任务文本' }).fill('刷新后必须暂停的后续任务'); await page.getByRole('button', { name: '加入后续队列', exact: true }).click();
  265 |   const first = await stored(page, 'sessionRuns');
  266 |   await select(page, '查看 B'); await expect(page.locator('.session-status')).toContainText('故障 A'); await expect(page.getByRole('button', { name: '提交并启动当前任务', exact: true })).toBeDisabled();
> 267 |   await tab(page, '内核编辑'); await expect(page.getByLabel('模型名称', { exact: true })).toBeDisabled();
      |                                                                                   ^ Error: expect(locator).toBeDisabled() failed
  268 |   await page.getByRole('button', { name: '课程目录', exact: true }).click(); await page.getByRole('button', { name: /01.*连接模型/ }).click(); await expect(page.locator('.legacy-session-lock')).toHaveAttribute('disabled', ''); await expect(page.locator('.legacy-session-lock input').first()).toBeDisabled();
  269 |   await page.getByRole('button', { name: '查看活动会话' }).click(); await page.reload();
  270 |   await expect(page.locator('.session-status')).toContainText('连接代次 2'); await tab(page, 'Session 会话'); await expect(page.locator('.session-main h3').first()).toHaveText('查看 B');
  271 |   expect((await stored(page, 'sessionRuns')).map(value => (value as { runId: string }).runId)).toEqual(first.map(value => (value as { runId: string }).runId));
  272 |   await page.request.post('/__level05/release'); await expect(page.getByRole('button', { name: '停止当前工作区任务' })).not.toBeVisible({ timeout: 30000 }); await select(page, '故障 A');
  273 |   const queued = page.locator('.session-pending').filter({ hasText: '刷新后必须暂停的后续任务' }); await expect(queued).toContainText('暂停待处理');
  274 |   expect((await (await page.request.get('/__level05/state')).json()).calls).toBe(count + 2);
  275 |   await queued.getByRole('button', { name: '编辑此输入' }).click(); await queued.getByRole('textbox', { name: '编辑待处理输入' }).fill('修改后仍不自动派发'); await queued.getByRole('button', { name: '保存输入修改' }).click();
  276 |   await page.locator('.session-pending').filter({ hasText: '修改后仍不自动派发' }).getByRole('button', { name: '撤回', exact: true }).click();
  277 |   await bind();
  278 |   // Fail exactly the durable group transaction. The real coordinator sees the
  279 |   // rejection; the browser must expose unsaved state and never repeat dispatch.
  280 |   await page.evaluate(async () => { const path = '/src/workspace/session-store.ts'; const { IndexedSessionStore } = await import(path); const original = IndexedSessionStore.prototype.persistBundle; IndexedSessionStore.prototype.persistBundle = async function (...args: unknown[]) { IndexedSessionStore.prototype.persistBundle = original; void args; throw new DOMException('explicit browser quota fault', 'QuotaExceededError'); }; });
  281 |   await page.request.post('/__level05/plan', { data: { topic: 'arithmetic', round: 2, hold: true } });
  282 |   await page.getByRole('textbox', { name: '当前任务文本' }).fill('验证只重写保存'); await page.getByRole('button', { name: '提交并启动当前任务', exact: true }).click();
  283 |   await expect.poll(async () => (await (await page.request.get('/__level05/state')).json()).calls).toBe(count + 3);
  284 |   await page.getByRole('textbox', { name: '后续任务文本' }).fill('保存后手动继续'); await page.getByRole('button', { name: '加入后续队列', exact: true }).click(); await page.request.post('/__level05/release');
  285 |   await expect(page.getByRole('button', { name: '仅重试保存已有结果' })).toBeVisible(); await expect(page.locator('.session-status')).toContainText('未保存'); await page.locator('.session-status').scrollIntoViewIfNeeded(); await capture(page,'save-failure');
  286 |   const workspaceId = (await stored(page, 'workspaceIdentity'))[0] as { workspaceId: string }; await expect.poll(() => page.evaluate(async id => (await (await fetch('/api/v1/workspaces/' + encodeURIComponent(id) + '/session-run')).json()).active, workspaceId.workspaceId)).toBeNull();
  287 |   await page.getByRole('button', { name: '仅重试保存已有结果' }).click(); await expect(page.getByRole('button', { name: '仅重试保存已有结果' })).not.toBeVisible();
  288 |   expect((await (await page.request.get('/__level05/state')).json()).calls).toBe(count + 3);
  289 |   const manual = page.locator('.session-pending').filter({ hasText: '保存后手动继续' }); await expect(manual).toContainText('暂停待处理');
  290 |   await manual.getByRole('button', { name: '预览并手动继续' }).click(); const confirm = page.getByRole('dialog', { name: '确认手动继续' }); await expect(confirm).toContainText('保存后手动继续'); await capture(page,'manual-continue-confirmation');
  291 |   await page.request.post('/__level05/plan', { data: { topic: 'arithmetic', round: 3, hold: true } });
  292 |   await confirm.getByRole('button', { name: '确认以当前配置手动继续' }).click(); await expect.poll(async () => (await (await page.request.get('/__level05/state')).json()).calls).toBe(count + 4); await expect(confirm).not.toBeVisible(); await expect(page.getByRole('textbox',{name:'编辑待处理输入'})).toHaveCount(0); await page.locator('.session-status').scrollIntoViewIfNeeded(); await capture(page,'running-queue');
  293 |   await page.getByRole('textbox', { name: '后续任务文本' }).fill('停止后不能接续'); await page.getByRole('button', { name: '加入后续队列', exact: true }).click();
  294 |   let acceptedStopInputId = '';
  295 |   await expect.poll(async () => {
  296 |     const input = (await stored(page, 'sessionInputs')).map(value => SessionInputSchema.parse(value)).find(value => value.text === '停止后不能接续');
  297 |     acceptedStopInputId = input?.inputId ?? '';
  298 |     return input ? { state: input.state, accepted: input.acceptedAt !== null, effective: input.effectiveCallId } : null;
  299 |   }).toEqual({ state: 'pending', accepted: true, effective: null });
  300 |   await page.locator('.session-pending').filter({ hasText: '停止后不能接续' }).scrollIntoViewIfNeeded(); await capture(page, 'accepted-queue');
  301 |   const other = await context.newPage(); await other.goto('/'); await expect(other.locator('.session-status')).toContainText('正在运行'); await expect(other.getByRole('button', { name: '我还不熟悉，逐轮学习' })).toBeDisabled(); await other.close();
  302 |   await page.getByRole('button', { name: '恢复连接与已保存会话' }).click(); await page.getByRole('button', { name: '停止当前工作区任务' }).click();
  303 |   await expect(page.getByRole('button', { name: '提交并启动当前任务', exact: true })).toBeDisabled(); await page.locator('.session-status').scrollIntoViewIfNeeded(); await capture(page,'stopping'); await page.request.post('/__level05/release'); await expect(page.getByRole('button', { name: '停止当前工作区任务' })).not.toBeVisible({ timeout: 30000 });
  304 |   await expect(page.locator('.session-pending').filter({ hasText: '停止后不能接续' })).toContainText('暂停待处理');
  305 |   const pausedStopInput = (await stored(page, 'sessionInputs')).map(value => SessionInputSchema.parse(value)).find(value => value.inputId === acceptedStopInputId)!;
  306 |   expect(pausedStopInput.state).toBe('paused'); expect(pausedStopInput.effectiveCallId).toBeNull();
  307 |   expect((await (await page.request.get('/__level05/state')).json()).calls).toBe(count + 4); expect((await stored(page, 'completionSnapshots')).filter(value => (value as { levelId: string }).levelId === 'session-control')).toEqual([]);
  308 |   for (const endpoint of ['/restart', '/restart-with-new-test-signer']) {
  309 |     await page.request.post('/__level05' + endpoint); await page.reload(); await page.getByRole('button', { name: '建立新会话', exact: true }).click(); await expect(page.getByRole('region', { name: '第五关工作区' })).toBeVisible(); await tab(page, 'Session 会话'); await select(page, '故障 A'); await expect(page.locator('.session-status')).toContainText('已保存 / 暂停待办'); if (endpoint.endsWith('signer')) await expect(page.getByRole('alert').filter({ hasText: '部分来源无法验证' })).toBeVisible();
  310 |     expect((await (await page.request.get('/__level05/state')).json()).calls).toBe(count + 4);
  311 |   }
  312 |   await mkdir(out, { recursive: true }); await writeFile(`${out}/recovery.json`, JSON.stringify({ initialCalls: count, finalCalls: count + 4, sameRunReconnect: true, queuePaused: true, explicitManualContinue: true, twoTabsLocked: true, writeRetryDispatches: 0, stopDispatches: 0, acceptedStopInputId, acceptedStopInputPaused: true }));
  313 | });
  314 | 
```