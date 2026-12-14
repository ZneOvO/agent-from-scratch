# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: course.spec.ts >> actual browser recovery, global lease, stopped queue and write-only save retry
- Location: tests\integration\level05\e2e\course.spec.ts:251:1

# Error details

```
Error: expect(received).toBe(expected) // Object.is equality

Expected: 22
Received: 23
```

# Page snapshot

```yaml
- main [ref=f2e3]:
  - generic [ref=f2e4]:
    - generic [ref=f2e9]:
      - heading "从零开始的 Agent 学习" [level=1] [ref=f2e10]
      - generic [ref=f2e11]: 当前关卡：会话与运行控制
    - generic [ref=f2e12]:
      - button "打开目录" [ref=f2e13] [cursor=pointer]
      - button "收起日志" [expanded] [ref=f2e16] [cursor=pointer]
      - generic [ref=f2e19]: v0.3.0
  - complementary "本关教学" [ref=f2e20]:
    - strong [ref=f2e21]: 第五关 · 会话与运行控制
    - button "更多教学" [ref=f2e22] [cursor=pointer]
    - button "重看入场教学" [ref=f2e23] [cursor=pointer]
  - status [ref=f2e24]: 开发预览：作品保存在当前浏览器；正式使用请打开桌面应用。
  - generic [ref=f2e26]:
    - group [ref=f2e27]
    - region "第五关工作区" [ref=f2e29]:
      - generic [ref=f2e30]:
        - generic [ref=f2e31]:
          - generic [ref=f2e32]: LEVEL 05 · 第 5 / 5 轮
          - heading "会话与运行控制" [level=2] [ref=f2e33]
          - paragraph [ref=f2e34]: 同一内核，独立的算术与条件分支会话。
        - generic [ref=f2e35]:
          - button "课程目录" [ref=f2e36] [cursor=pointer]
          - button "全屏工作区" [ref=f2e37] [cursor=pointer]
      - status [ref=f2e38]:
        - text: 已保存 / 暂停待办 · 草稿已保存
        - generic [ref=f2e39]: · Run run-b81e224e-146a-49a5-b591-e77af20871a4 · 连接代次 2
      - generic [ref=f2e40]:
        - button "恢复连接与已保存会话" [ref=f2e41] [cursor=pointer]
        - generic [ref=f2e42]: 刷新可接回原 Run，预算不重置；排队任务保持暂停。
      - tablist "第五关入口" [ref=f2e43]:
        - tab "五轮教学" [ref=f2e44] [cursor=pointer]
        - tab "内核编辑" [ref=f2e45] [cursor=pointer]
        - tab "Session 会话" [selected] [ref=f2e46] [cursor=pointer]
        - tab "作品与交付" [ref=f2e47] [cursor=pointer]
      - generic [ref=f2e48]:
        - complementary [ref=f2e49]:
          - heading "独立会话" [level=3] [ref=f2e50]
          - button "故障 A · 算术" [active] [pressed] [ref=f2e51] [cursor=pointer]:
            - text: 故障 A
            - generic [ref=f2e52]: · 算术
          - button "查看 B · 条件分支" [ref=f2e53] [cursor=pointer]:
            - text: 查看 B
            - generic [ref=f2e54]: · 条件分支
          - button "新建会话" [ref=f2e55] [cursor=pointer]
        - generic [ref=f2e56]:
          - generic [ref=f2e57]:
            - heading "故障 A" [level=3] [ref=f2e58]
            - generic [ref=f2e59]:
              - button "改名" [ref=f2e60] [cursor=pointer]
              - button "删除会话" [ref=f2e61] [cursor=pointer]
              - button "返回内核" [ref=f2e62] [cursor=pointer]
          - paragraph [ref=f2e63]: 完整历史 3 组 · 保存 revision 3
          - generic "真实保存的聊天" [ref=f2e64]:
            - article [ref=f2e65]:
              - strong [ref=f2e66]: user
              - generic [ref=f2e67]:
                - generic [ref=f2e68]:
                  - generic [ref=f2e69]: user 原文 · 1,288 字符
                  - button "复制原文" [ref=f2e70] [cursor=pointer]
                - region "user 原文" [ref=f2e71]:
                  - generic [ref=f2e72]: "我要学习 Python 算术。请重新读取 https://docs.python.org/3/tutorial/introduction.html，整理6个知识点，先拟8道候选练习（含两道公开题），核对答案与资料。沿用已学要求：面向零基础，将候选收敛为4道选择题，每题给出常见错误提醒。最终交付 kind=\"exercise\"，knowledgePoints 恰6项。输出完整纯 JSON 对象，顶层只允许 formatVersion/kind/topic/knowledgePoints/questions/answers；formatVersion=\"1.0.0\"，topic=\"arithmetic\"。exercise/self-test 只是 kind 的字符串取值，不是字段名，不要增加 exercise 或 self-test 字段。questions/answers 都直接放在顶层，不能嵌套在其他对象内。questions 是恰4个对象的数组，每题含 id/prompt/options；id 是匹配 /^[a-zA-Z0-9][a-zA-Z0-9_-]*$/ 的字符串，最长64；prompt 是非空字符串，最长400。options 是恰4个对象的数组，每项只含 key/text，key 为 A–D 各一个，text 为非空字符串，最长80。数组形状示例：[{\"key\":\"A\",\"text\":\"原A文字\"},{\"key\":\"B\",\"text\":\"原B文字\"},{\"key\":\"C\",\"text\":\"原C文字\"},{\"key\":\"D\",\"text\":\"原D文字\"}]；示例仅说明结构，text 须用该题实际选项原文。不能写成以 A/B/C/D 为属性名的对象。answers 是恰4个对象的数组，每项含 questionId/optionKey/explanation/commonMistake/sourceUrls；questionId 引用对应 id，optionKey 选择该题可见 key；explanation/commonMistake 是非空字符串，最长400/200；sourceUrls 属于每个答案，是1–2项URL字符串数组，每项最长300，只用 https://docs.python.org/3/tutorial/introduction.html（可带fragment）。kind=\"exercise\" 时 knowledgePoints 必填，必须是恰6项非空字符串的数组，每项最长200，不能用对象；kind=\"self-test\" 时 knowledgePoints 可省略，若提供仍须满足同样规则。题干/选项/解析/提醒/知识点长度按Unicode code points，原始JSON最多24000。禁止额外字段、隐藏value、平台 runId 或签名，不用Markdown围栏。公开题原样保留： floor-division: 19 // 4 的结果是什么？ remainder: 19 % 4 的结果是什么？"
            - article [ref=f2e73]:
              - strong [ref=f2e74]: assistant
              - region "原始协议 / JSON" [ref=f2e75]:
                - generic [ref=f2e76]:
                  - strong [ref=f2e77]: 原始协议 / JSON
                  - button "根目录" [disabled] [ref=f2e78]
                  - button "返回上一级" [disabled] [ref=f2e79]
                  - button "下载完整 JSON" [ref=f2e80] [cursor=pointer]
                - paragraph [ref=f2e81]: 根目录 · 对象 · 3 字段
                - region "JSON 字段列表" [ref=f2e82]:
                  - list [ref=f2e83]:
                    - listitem [ref=f2e84]:
                      - button "role 文本 · 9 字符 · assistant" [ref=f2e85] [cursor=pointer]:
                        - strong [ref=f2e86]: role
                        - generic [ref=f2e87]: 文本 · 9 字符 · assistant
                    - listitem [ref=f2e88]:
                      - button "content null" [ref=f2e89] [cursor=pointer]:
                        - strong [ref=f2e90]: content
                        - generic [ref=f2e91]: "null"
                    - listitem [ref=f2e92]:
                      - button "tool_calls 数组 · 1 项" [ref=f2e93] [cursor=pointer]:
                        - strong [ref=f2e94]: tool_calls
                        - generic [ref=f2e95]: 数组 · 1 项
              - group [ref=f2e96]:
                - generic "助手工具调用协议" [ref=f2e97] [cursor=pointer]
            - article [ref=f2e98]:
              - strong [ref=f2e99]: tool
              - generic [ref=f2e100]:
                - generic [ref=f2e101]:
                  - generic [ref=f2e102]: tool 原文 · 2,907 字符
                  - button "复制原文" [ref=f2e103] [cursor=pointer]
                - region "tool 原文" [ref=f2e104]:
                  - generic [ref=f2e105]: "{\"sourceUrl\":\"https://docs.python.org/3/tutorial/introduction.html\",\"title\":\"Actual tutorial\",\"textContent\":\"Python arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\"}"
            - article [ref=f2e106]:
              - strong [ref=f2e107]: assistant
              - region "原始协议 / JSON" [ref=f2e108]:
                - generic [ref=f2e109]:
                  - strong [ref=f2e110]: 原始协议 / JSON
                  - button "根目录" [disabled] [ref=f2e111]
                  - button "返回上一级" [disabled] [ref=f2e112]
                  - button "下载完整 JSON" [ref=f2e113] [cursor=pointer]
                - paragraph [ref=f2e114]: 根目录 · 对象 · 3 字段
                - region "JSON 字段列表" [ref=f2e115]:
                  - list [ref=f2e116]:
                    - listitem [ref=f2e117]:
                      - button "role 文本 · 9 字符 · assistant" [ref=f2e118] [cursor=pointer]:
                        - strong [ref=f2e119]: role
                        - generic [ref=f2e120]: 文本 · 9 字符 · assistant
                    - listitem [ref=f2e121]:
                      - button "content null" [ref=f2e122] [cursor=pointer]:
                        - strong [ref=f2e123]: content
                        - generic [ref=f2e124]: "null"
                    - listitem [ref=f2e125]:
                      - button "tool_calls 数组 · 1 项" [ref=f2e126] [cursor=pointer]:
                        - strong [ref=f2e127]: tool_calls
                        - generic [ref=f2e128]: 数组 · 1 项
              - group [ref=f2e129]:
                - generic "助手工具调用协议" [ref=f2e130] [cursor=pointer]
            - article [ref=f2e131]:
              - strong [ref=f2e132]: tool
              - generic [ref=f2e133]:
                - generic [ref=f2e134]:
                  - generic [ref=f2e135]: tool 原文 · 2,907 字符
                  - button "复制原文" [ref=f2e136] [cursor=pointer]
                - region "tool 原文" [ref=f2e137]:
                  - generic [ref=f2e138]: "{\"sourceUrl\":\"https://docs.python.org/3/tutorial/introduction.html\",\"title\":\"Actual tutorial\",\"textContent\":\"Python arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\"}"
            - article [ref=f2e139]:
              - strong [ref=f2e140]: assistant
              - generic [ref=f2e141]:
                - generic [ref=f2e142]:
                  - generic [ref=f2e143]: 模型回复
                  - button "查看原文" [ref=f2e144] [cursor=pointer]
                - region "模型回复" [ref=f2e145]:
                  - paragraph [ref=f2e147]: arithmetic 实际保存的笔记
          - generic [ref=f2e148]:
            - generic [ref=f2e149]:
              - generic [ref=f2e150]:
                - text: 当前任务
                - textbox "当前任务文本" [ref=f2e151]:
                  - /placeholder: 先写学习意图，或打开可编辑模板
              - button "查看与编辑当前任务模板" [ref=f2e152] [cursor=pointer]
              - generic [ref=f2e153]: 0 / 2000 字符
              - generic [ref=f2e154]:
                - button "准备输入（不启动）" [disabled] [ref=f2e155]
                - button "提交并启动当前任务" [disabled] [ref=f2e156]
            - generic [ref=f2e157]:
              - generic [ref=f2e158]:
                - text: 补充当前任务
                - textbox "补充文本" [ref=f2e159]:
                  - /placeholder: 先写学习意图，或打开可编辑模板
              - button "查看与编辑补充模板" [ref=f2e160] [cursor=pointer]
              - generic [ref=f2e161]: 0 / 2000 字符
              - button "提交补充" [disabled] [ref=f2e163]
            - generic [ref=f2e164]:
              - generic [ref=f2e165]:
                - text: 排队下一任务
                - textbox "后续任务文本" [ref=f2e166]:
                  - /placeholder: 先写学习意图，或打开可编辑模板
              - button "查看与编辑后续任务模板" [ref=f2e167] [cursor=pointer]
              - generic [ref=f2e168]: 0 / 2000 字符
              - button "加入后续队列" [disabled] [ref=f2e170]
          - generic [ref=f2e171]:
            - checkbox "准备教学预设：首次真实模型请求发出后，按普通入口提交后续任务；过晚会保留原文" [ref=f2e172]
            - text: 准备教学预设：首次真实模型请求发出后，按普通入口提交后续任务；过晚会保留原文
          - paragraph [ref=f2e173]: 每会话最多 3 条待处理补充、3 项未开始后续任务；每次手动启动后最多自动接续 3 项。
          - region "输入操作账本" [ref=f2e174]:
            - heading "输入与暂停待办" [level=4] [ref=f2e175]
            - article [ref=f2e176]:
              - paragraph [ref=f2e177]: 刷新后必须暂停的后续任务
              - generic [ref=f2e178]: 后续任务 · 手动输入 · 暂停待处理 · 需手动选择继续
              - generic [ref=f2e179]:
                - button "编辑此输入" [ref=f2e180] [cursor=pointer]
                - button "撤回" [ref=f2e181] [cursor=pointer]
                - button "预览并手动继续" [ref=f2e182] [cursor=pointer]
            - article [ref=f2e183]:
              - paragraph [ref=f2e184]: "我要学习 Python 算术。请重新读取 https://docs.python.org/3/tutorial/introduction.html，整理6个知识点，先拟8道候选练习（含两道公开题），核对答案与资料。沿用已学要求：面向零基础，将候选收敛为4道选择题，每题给出常见错误提醒。最终交付 kind=\"exercise\"，knowledgePoints 恰6项。输出完整纯 JSON 对象，顶层只允许 formatVersion/kind/topic/knowledgePoints/questions/answers；formatVersion=\"1.0.0\"，topic=\"arithmetic\"。exercise/self-test 只是 kind 的字符串取值，不是字段名，不要增加 exercise 或 self-test 字段。questions/answers 都直接放在顶层，不能嵌套在其他对象内。questions 是恰4个对象的数组，每题含 id/prompt/options；id 是匹配 /^[a-zA-Z0-9][a-zA-Z0-9_-]*$/ 的字符串，最长64；prompt 是非空字符串，最长400。options 是恰4个对象的数组，每项只含 key/text，key 为 A–D 各一个，text 为非空字符串，最长80。数组形状示例：[{\"key\":\"A\",\"text\":\"原A文字\"},{\"key\":\"B\",\"text\":\"原B文字\"},{\"key\":\"C\",\"text\":\"原C文字\"},{\"key\":\"D\",\"text\":\"原D文字\"}]；示例仅说明结构，text 须用该题实际选项原文。不能写成以 A/B/C/D 为属性名的对象。answers 是恰4个对象的数组，每项含 questionId/optionKey/explanation/commonMistake/sourceUrls；questionId 引用对应 id，optionKey 选择该题可见 key；explanation/commonMistake 是非空字符串，最长400/200；sourceUrls 属于每个答案，是1–2项URL字符串数组，每项最长300，只用 https://docs.python.org/3/tutorial/introduction.html（可带fragment）。kind=\"exercise\" 时 knowledgePoints 必填，必须是恰6项非空字符串的数组，每项最长200，不能用对象；kind=\"self-test\" 时 knowledgePoints 可省略，若提供仍须满足同样规则。题干/选项/解析/提醒/知识点长度按Unicode code points，原始JSON最多24000。禁止额外字段、隐藏value、平台 runId 或签名，不用Markdown围栏。公开题原样保留： floor-division: 19 // 4 的结果是什么？ remainder: 19 % 4 的结果是什么？"
              - generic [ref=f2e185]: 当前任务 · 手动输入 · 已生效 · call cb3d32a1-abe8-4ae6-b325-a74531aaeb78
          - group [ref=f2e186]:
            - generic "完整有效历史与实际请求详情" [ref=f2e187] [cursor=pointer]
```

# Test source

```ts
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
  259 |     await tab(page, '内核编辑'); 
  260 |     await page.getByLabel('API key', {exact:true}).fill('explicit-test-browser-key'); await page.getByRole('button',{name:'绑定当前会话',exact:true}).click();
  261 |     await expect(page.locator('.session-settings')).toContainText('会话已绑定'); await tab(page, 'Session 会话');
  262 |   }
  263 |   await bind(); await create(page, '故障 A', 'arithmetic'); await create(page, '查看 B', 'conditionals'); await select(page, '故障 A'); await applyTemplate(page, 'initial');
  264 |   await page.request.post('/__level05/plan', { data: { topic: 'arithmetic', round: 2, hold: true } });
  265 |   const count = (await (await page.request.get('/__level05/state')).json()).calls;
  266 |   await page.getByRole('button', { name: '提交并启动当前任务', exact: true }).click(); await expect.poll(async () => (await (await page.request.get('/__level05/state')).json()).calls).toBe(count + 1);
  267 |   await page.getByRole('textbox', { name: '后续任务文本' }).fill('刷新后必须暂停的后续任务'); await page.getByRole('button', { name: '加入后续队列', exact: true }).click();
  268 |   const first = await stored(page, 'sessionRuns');
  269 |   await select(page, '查看 B'); await expect(page.locator('.session-status')).toContainText('故障 A'); await expect(page.getByRole('button', { name: '提交并启动当前任务', exact: true })).toBeDisabled();
  270 |   await page.getByRole('button',{name:'更多教学',exact:true}).click(); await expect(page.locator('.tutorial-player')).toBeVisible(); await page.keyboard.press('Escape'); await expect(page.getByRole('button',{name:'更多教学',exact:true})).toBeFocused();
  271 |   await expect(page.getByRole('button',{name:'停止当前工作区任务',exact:true})).toBeVisible(); expect((await (await page.request.get('/__level05/state')).json()).calls).toBe(count+1);
  272 |   expect((await stored(page,'sessionRuns')).map(value=>(value as {runId:string}).runId)).toEqual(first.map(value=>(value as {runId:string}).runId));
  273 |   await tab(page, '内核编辑'); await expect(page.getByLabel('模型 API ID', { exact: true })).toBeDisabled();
  274 |   await page.getByRole('button', { name: '课程目录', exact: true }).click(); await page.getByRole('button', { name: /01.*连接模型/ }).click(); await expect(page.locator('.legacy-session-lock')).toHaveAttribute('disabled', ''); await expect(page.locator('.legacy-session-lock input').first()).toBeDisabled();
  275 |   await page.getByRole('button', { name: '查看活动会话' }).click(); await expect(page.getByRole('region', {name:'第五关工作区'})).toBeVisible();
  276 |   // Simulate an existing workspace upgrading to this intro revision: remove only reading records.
  277 |   await page.evaluate(() => new Promise<void>(resolve => { const r=indexedDB.open('agent-learning-tutorial-progress-v1');r.onsuccess=()=>{const db=r.result,tx=db.transaction('progress','readwrite');tx.objectStore('progress').clear();tx.oncomplete=()=>{db.close();resolve();};};}));
  278 |   await page.reload();
  279 |   await expect(page.locator('.tutorial-entry')).toHaveAttribute('data-required','true'); await expect(page.locator('.tutorial-player')).not.toBeVisible();
  280 | 
  281 |   await expect(page.locator('.session-status')).toContainText('连接代次 2'); await tab(page, 'Session 会话'); await expect(page.locator('.session-main h3').first()).toHaveText('查看 B'); await expect(page.getByRole('button',{name:'新建会话',exact:true})).toBeDisabled();
  282 |   expect((await stored(page, 'sessionRuns')).map(value => (value as { runId: string }).runId)).toEqual(first.map(value => (value as { runId: string }).runId));
  283 |   await page.request.post('/__level05/release'); await expect(page.getByRole('button', { name: '停止当前工作区任务' })).not.toBeVisible({ timeout: 30000 }); await readTutorial(page,'session-control'); await select(page, '故障 A');
  284 |   const queued = page.locator('.session-pending').filter({ hasText: '刷新后必须暂停的后续任务' }); await expect(queued).toContainText('暂停待处理');
> 285 |   expect((await (await page.request.get('/__level05/state')).json()).calls).toBe(count + 2);
      |                                                                             ^ Error: expect(received).toBe(expected) // Object.is equality
  286 |   await queued.getByRole('button', { name: '编辑此输入' }).click(); await queued.getByRole('textbox', { name: '编辑待处理输入' }).fill('修改后仍不自动派发'); await queued.getByRole('button', { name: '保存输入修改' }).click();
  287 |   await page.locator('.session-pending').filter({ hasText: '修改后仍不自动派发' }).getByRole('button', { name: '撤回', exact: true }).click();
  288 |   await bind();
  289 |   // Fail exactly the durable group transaction. The real coordinator sees the
  290 |   // rejection; the browser must expose unsaved state and never repeat dispatch.
  291 |   await page.evaluate(async () => { const path = '/src/workspace/session-store.ts'; const { IndexedSessionStore } = await import(path); const original = IndexedSessionStore.prototype.persistBundle; IndexedSessionStore.prototype.persistBundle = async function (...args: unknown[]) { IndexedSessionStore.prototype.persistBundle = original; void args; throw new DOMException('explicit browser quota fault', 'QuotaExceededError'); }; });
  292 |   await page.request.post('/__level05/plan', { data: { topic: 'arithmetic', round: 2, hold: true } });
  293 |   await page.getByRole('textbox', { name: '当前任务文本' }).fill('验证只重写保存'); await page.getByRole('button', { name: '提交并启动当前任务', exact: true }).click();
  294 |   await expect.poll(async () => (await (await page.request.get('/__level05/state')).json()).calls).toBe(count + 3);
  295 |   await page.getByRole('textbox', { name: '后续任务文本' }).fill('保存后手动继续'); await page.getByRole('button', { name: '加入后续队列', exact: true }).click(); await page.request.post('/__level05/release');
  296 |   await expect(page.getByRole('button', { name: '仅重试保存已有结果' })).toBeVisible(); await expect(page.locator('.session-status')).toContainText('未保存'); await page.locator('.session-status').scrollIntoViewIfNeeded(); await capture(page,'save-failure');
  297 |   const workspaceId = (await stored(page, 'workspaceIdentity'))[0] as { workspaceId: string }; await expect.poll(() => page.evaluate(async id => (await (await fetch('/api/v1/workspaces/' + encodeURIComponent(id) + '/session-run')).json()).active, workspaceId.workspaceId)).toBeNull();
  298 |   await page.getByRole('button', { name: '仅重试保存已有结果' }).click(); await expect(page.getByRole('button', { name: '仅重试保存已有结果' })).not.toBeVisible();
  299 |   expect((await (await page.request.get('/__level05/state')).json()).calls).toBe(count + 3);
  300 |   const manual = page.locator('.session-pending').filter({ hasText: '保存后手动继续' }); await expect(manual).toContainText('暂停待处理');
  301 |   await manual.getByRole('button', { name: '预览并手动继续' }).click(); const confirm = page.getByRole('dialog', { name: '确认手动继续' }); await expect(confirm).toContainText('保存后手动继续'); await capture(page,'manual-continue-confirmation');
  302 |   await page.request.post('/__level05/plan', { data: { topic: 'arithmetic', round: 3, hold: true } });
  303 |   await confirm.getByRole('button', { name: '确认以当前配置手动继续' }).click(); await expect.poll(async () => (await (await page.request.get('/__level05/state')).json()).calls).toBe(count + 4); await expect(confirm).not.toBeVisible(); await expect(page.getByRole('textbox',{name:'编辑待处理输入'})).toHaveCount(0); await page.locator('.session-status').scrollIntoViewIfNeeded(); await capture(page,'running-queue');
  304 |   await page.getByRole('textbox', { name: '后续任务文本' }).fill('停止后不能接续'); await page.getByRole('button', { name: '加入后续队列', exact: true }).click();
  305 |   let acceptedStopInputId = '';
  306 |   await expect.poll(async () => {
  307 |     const input = (await stored(page, 'sessionInputs')).map(value => SessionInputSchema.parse(value)).find(value => value.text === '停止后不能接续');
  308 |     acceptedStopInputId = input?.inputId ?? '';
  309 |     return input ? { state: input.state, accepted: input.acceptedAt !== null, effective: input.effectiveCallId } : null;
  310 |   }).toEqual({ state: 'pending', accepted: true, effective: null });
  311 |   await page.locator('.session-pending').filter({ hasText: '停止后不能接续' }).scrollIntoViewIfNeeded(); await capture(page, 'accepted-queue');
  312 |   const other = await context.newPage(); await other.goto('/'); await expect(other.locator('.session-status')).toContainText('正在运行'); await expect(other.getByRole('button', { name: '我还不熟悉，逐轮学习' })).toBeDisabled(); await other.close();
  313 |   await page.getByRole('button', { name: '恢复连接与已保存会话' }).click(); await page.getByRole('button', { name: '停止当前工作区任务' }).click();
  314 |   await expect(page.getByRole('button', { name: '提交并启动当前任务', exact: true })).toBeDisabled(); await page.locator('.session-status').scrollIntoViewIfNeeded(); await capture(page,'stopping'); await page.request.post('/__level05/release'); await expect(page.getByRole('button', { name: '停止当前工作区任务' })).not.toBeVisible({ timeout: 30000 });
  315 |   await expect(page.locator('.session-pending').filter({ hasText: '停止后不能接续' })).toContainText('暂停待处理');
  316 |   const pausedStopInput = (await stored(page, 'sessionInputs')).map(value => SessionInputSchema.parse(value)).find(value => value.inputId === acceptedStopInputId)!;
  317 |   expect(pausedStopInput.state).toBe('paused'); expect(pausedStopInput.effectiveCallId).toBeNull();
  318 |   expect((await (await page.request.get('/__level05/state')).json()).calls).toBe(count + 4); expect((await stored(page, 'completionSnapshots')).filter(value => (value as { levelId: string }).levelId === 'session-control')).toEqual([]);
  319 |   for (const endpoint of ['/restart', '/restart-with-new-test-signer']) {
  320 |     await page.request.post('/__level05' + endpoint); await page.reload(); await page.getByRole('button', { name: '建立新会话', exact: true }).click(); await expect(page.getByRole('region', { name: '第五关工作区' })).toBeVisible(); await tab(page, 'Session 会话'); await select(page, '故障 A'); await expect(page.locator('.session-status')).toContainText('已保存 / 暂停待办'); if (endpoint.endsWith('signer')) await expect(page.getByRole('alert').filter({ hasText: '部分来源无法验证' })).toBeVisible();
  321 |     expect((await (await page.request.get('/__level05/state')).json()).calls).toBe(count + 4);
  322 |   }
  323 |   await mkdir(out, { recursive: true }); await writeFile(`${out}/recovery.json`, JSON.stringify({ initialCalls: count, finalCalls: count + 4, sameRunReconnect: true, activeAToBOptionalTeaching:true, returnFromReadOnlyL1:true, unreadUpgradeDefersUntilIdle:true, queuePaused: true, explicitManualContinue: true, twoTabsLocked: true, writeRetryDispatches: 0, stopDispatches: 0, acceptedStopInputId, acceptedStopInputPaused: true }));
  324 | });
  325 | 
```