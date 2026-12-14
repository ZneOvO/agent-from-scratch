# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: course.spec.ts >> actual inherited five rounds, explicit keyboard wires, durable history, cross-session ownership and formal A/B delivery
- Location: tests\integration\level05\e2e\course.spec.ts:170:1

# Error details

```
Error: expect(locator).toBeVisible() failed

Locator: getByText(/实际组件 .*只读展开/)
Expected: visible
Timeout: 15000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" getByText(/实际组件 .*只读展开/) with timeout 15000ms
  - waiting for getByText(/实际组件 .*只读展开/)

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
    - status: 已保存 / 暂停待办 · 草稿已保存 · Run run-8b7f2535-281d-464b-8e84-36290ae27bf5 · 连接代次 1
    - status: 运行已启动；保存与生效由真实确认决定。
    - button "恢复连接与已保存会话"
    - text: 刷新可接回原 Run，预算不重置；排队任务保持暂停。
    - tablist "第五关入口":
      - tab "五轮教学"
      - tab "内核编辑"
      - tab "Session 会话"
      - tab "作品与交付" [selected]
    - heading "作品与交付" [level=3]
    - paragraph: 只检查已有实际作品，交付不会再次调用模型。自由题及解析的语义未完整验证。
    - button "交付评测：确认 A / B 实际材料"
    - article:
      - heading "算术练习" [level=3]
      - paragraph: A 算术学习 · 2026-11-02T07:46:26.241Z · 测试来源 · 配置 5518d1dd7479
      - group: 运行与来源标识
      - group: 原始 JSON · 完整、未改写
      - heading "题目区" [level=4]
      - heading "第 1 题" [level=5]
      - paragraph: 19 // 4 的结果是什么？
      - list:
        - listitem: A other-1
        - listitem: B 4
        - listitem: C other-2
        - listitem: D other-3
      - heading "第 2 题" [level=5]
      - paragraph: 19 % 4 的结果是什么？
      - list:
        - listitem: A other-1
        - listitem: B 3
        - listitem: C other-2
        - listitem: D other-3
      - heading "第 3 题" [level=5]
      - paragraph: arithmetic 自由练习 free-one
      - list:
        - listitem: A 选项一
        - listitem: B 选项二
        - listitem: C 选项三
        - listitem: D 选项四
      - heading "第 4 题" [level=5]
      - paragraph: arithmetic 自由练习 free-two
      - list:
        - listitem: A 选项一
        - listitem: B 选项二
        - listitem: C 选项三
        - listitem: D 选项四
      - group: 答案与解析区
      - paragraph: 公开题核验可见选项值；两道自由题及解析只校结构，语义未完整验证。
      - button "打印本卷（题目与答案分区）"
    - article:
      - heading "算术最终自测卷" [level=3]
      - strong: 首选最终交付版本 · 仍需确认评测
      - paragraph: A 算术学习 · 2026-11-02T07:46:47.085Z · 测试来源 · 配置 5518d1dd7479
      - group: 运行与来源标识
      - group: 原始 JSON · 完整、未改写
      - heading "题目区" [level=4]
      - heading "第 1 题" [level=5]
      - paragraph: 19 // 4 的结果是什么？
      - list:
        - listitem: A other-1
        - listitem: B 4
        - listitem: C other-2
        - listitem: D other-3
      - heading "第 2 题" [level=5]
      - paragraph: 19 % 4 的结果是什么？
      - list:
        - listitem: A other-1
        - listitem: B 3
        - listitem: C other-2
        - listitem: D other-3
      - heading "第 3 题" [level=5]
      - paragraph: arithmetic 自由练习 free-one
      - list:
        - listitem: A 选项一
        - listitem: B 选项二
        - listitem: C 选项三
        - listitem: D 选项四
      - heading "第 4 题" [level=5]
      - paragraph: arithmetic 自由练习 free-two
      - list:
        - listitem: A 选项一
        - listitem: B 选项二
        - listitem: C 选项三
        - listitem: D 选项四
      - group: 答案与解析区
      - paragraph: 公开题核验可见选项值；两道自由题及解析只校结构，语义未完整验证。
      - button "打印本卷（题目与答案分区）"
    - region "双作品交付报告":
      - heading "两份作品通过" [level=3]
      - paragraph: 版本 8c8ea008-49fa-4836-831c-a3451be72efa · 指纹 5518d1dd74791e41a3ee2eb9cdae35c36e0b980f04cb4b8df003b3a5791c3e27
      - strong: A · 算术学习 · passed
      - button "返回对应会话"
      - strong: B · 条件分支学习 · passed
      - button "返回对应会话"
      - paragraph: 同配置可只修失败侧；改配置需 A / B 同时重新完成第五轮。
      - group: 不可变交付快照与来源
      - region "通关奖励":
        - heading "当前课程已完成！" [level=3]
        - paragraph: 你完成了本关挑战。被测方案与进度已保存。
        - paragraph:
          - text: 已解锁组件：
          - strong: 会话与运行控制 · session.control
        - button "继续尝试"
        - button "查看运行记录"
        - button "返回课程目录"
      - group:
        - text: 展开实际通过的会话内核奖励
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
            - text: 只读方案
            - checkbox "显示数据线"
            - text: 显示数据线 实线：执行顺序 虚线：数据
            - button "取消 / Esc" [disabled]
            - checkbox "更换已有连接" [disabled]
            - text: 更换已有连接
            - status: 此方案不可编辑；所有连线与数据来源仍可查看。
            - article:
              - heading "实际通过的会话与运行控制（可展开）" [level=3]
              - text: session-control · session.control@1.0.0
              - button "session-control entry enter" [disabled]: 进入 enter
              - button "session-control exit done" [disabled]: 结束 done
              - heading "数据输入" [level=4]
              - heading "数据输出" [level=4]
              - button "session-control output result" [disabled]: result result · json
              - group: 数据来源 · 0
              - button "↑ 上移布局" [disabled]
            - complementary "真实方案连线":
              - heading "执行连线" [level=3]
              - paragraph: 每个出口只指向一个组件。回边也保存在方案中。
              - heading "编译诊断 · 0" [level=3]
              - paragraph: 暂无诊断。运行资格以调用方真实编译结果为准。
            - strong: 如何接线
            - paragraph: 点击源 → 目标；键盘用 Tab 移动、Enter 或空格选择，Escape 取消。数据来源中可以断开输入，右侧可以断开控制线。勾选“更换”后重新连接。上移只调整布局，不改变执行方案。缺线可保存，但不会自动补线或自动运行。
          - heading "诊断与详情定位" [level=2]
          - paragraph: 选择诊断或节点，定位实际投影。
          - navigation "节点定位":
            - button "session-control"
          - button "展开实际组件 session-control" [expanded]
          - region "真实运行状态":
            - heading "运行事实" [level=2]
            - paragraph: 没有注入运行证据；不推断执行状态。
          - alert: "[ { \"code\": \"custom\", \"message\": \"SESSION_CONTROL_FLOW: supported primitives and actual finish required\", \"path\": [] } ]"
        - paragraph: 第六关尚未发布；已保留实际通关方案与独立双卷证据。
      - button "重新保存这份正式通关报告"
    - group: 历史交付记录（不会覆盖）
```

# Test source

```ts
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
  158 |     await page.request.post('/__level05/release', { maxRetries: 1 });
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
  171 |   test.setTimeout(660000); // Includes three real 61-second rate-limit windows.
  172 |   await mkdir(out, { recursive: true });
  173 |   const initialCalls = (await (await page.request.get('/__level05/state')).json()).calls;
  174 |   const errors: string[] = []; page.on('pageerror', error => { errors.push(error.message); console.log('PAGE_ERROR',error.stack); });
  175 |   const source = await (await page.request.get('/__level05/seed')).json() as CanvasLastPassedResponse;
  176 |   if (process.env.LEVEL05_RESUME_SCENE) { await page.goto('/'); await page.getByRole('button', {name:'建立新会话',exact:true}).click(); await expect(page.getByRole('region',{name:'第五关工作区'})).toBeVisible(); await expect(page.locator('.session-status')).toContainText('已保存 / 暂停待办'); await tab(page,'内核编辑');  await page.getByLabel('API key',{exact:true}).fill('explicit-test-only-browser-key'); await page.getByRole('button',{name:'绑定当前会话',exact:true}).click(); } else {
  177 |   await open(page);
  178 |   await page.getByRole('button', { name: '我还不熟悉，逐轮学习' }).click();
  179 |   await tab(page, '内核编辑'); 
  180 |   await page.getByLabel('API key', {exact:true}).fill('explicit-test-only-browser-key'); await page.getByRole('button', { name: '绑定当前会话', exact: true }).click();
  181 |   await expect(page.locator('.session-settings')).toContainText('会话已绑定');
  182 |   await tab(page, 'Session 会话'); await create(page, 'A 待改名', 'arithmetic'); await applyTemplate(page, 'initial'); await page.getByRole('button', { name: '准备输入（不启动）', exact: true }).click();
  183 |   await page.getByRole('button',{name:'改名',exact:true}).click(); await page.getByRole('dialog').getByLabel('会话名称').fill('A 算术学习'); await page.getByRole('dialog').getByRole('button',{name:'确认保存'}).click(); await expect(page.getByRole('dialog')).not.toBeVisible();
  184 |   await create(page, 'B 条件分支学习', 'conditionals'); await applyTemplate(page, 'initial'); await page.getByRole('button', { name: '准备输入（不启动）', exact: true }).click();
  185 |   expect((await (await page.request.get('/__level05/state')).json()).calls).toBe(initialCalls);
  186 |   for (const round of [2, 3, 4, 5] as const) {
  187 |     // The real server permits 240 reads/minute. Pace this accelerated multi-round
  188 |     // fixture at idle boundaries; retain the production limiter and recovery semantics.
  189 |     if (round > 2) await page.waitForTimeout(61000);
  190 |     await tab(page, '五轮教学'); await page.getByRole('button', { name: `进入第 ${round} 轮，显式连接新能力` }).click();
  191 |     const missing = structuredClone((await draft(page)).solution); await page.reload();
  192 |     await expect(page.getByRole('region', { name: '第五关工作区' })).toBeVisible(); expect((await draft(page)).solution).toEqual(missing);
  193 |     await wireRound(page, round);
  194 |     // Reload intentionally clears in-memory credentials. Existing configuration and input history remain.
  195 |      await page.getByLabel('API key', {exact:true}).fill('explicit-test-only-browser-key'); await page.getByRole('button', { name: '绑定当前会话', exact: true }).click(); await expect(page.locator('.session-settings')).toContainText('会话已绑定');
  196 |     for (const topic of ['arithmetic', 'conditionals'] as const) { await select(page, topic === 'arithmetic' ? 'A 算术学习' : 'B 条件分支学习'); await run(page, topic, round, round === 4); }
  197 |     if (round === 3) {
  198 |       const actual = await (await page.request.get('/__level05/state')).json();
  199 |       expect(actual.requests.at(-1).some((message: { content: string }) => message.content?.includes('conditionals 实际保存的笔记'))).toBe(true);
  200 |     }
  201 |   }
  202 |   }
  203 |   if (process.env.LEVEL05_RETAIN_SCENE && !process.env.LEVEL05_RESUME_SCENE) await writeFile('test-results/level05-scene/storage.json.gz', gzipSync(JSON.stringify(await page.context().storageState({ indexedDB: true }))));
  204 |   await page.evaluate(async diagnose => { const path='/src/api/session-client.ts'; const {HttpSessionApiClient}=await import(path); const original=HttpSessionApiClient.prototype.submitWorks; HttpSessionApiClient.prototype.submitWorks=async function(...args: unknown[]) { const start=Date.now(); (globalThis as unknown as { delivery: unknown }).delivery={phase:'requested',start}; try { const response=await original.apply(this,args); (globalThis as unknown as { delivery: unknown }).delivery={phase:'parsed',elapsed:Date.now()-start,report:response.report}; return response; } catch(error) { if (diagnose) console.log('DELIVERY_TRACE '+JSON.stringify({event:'submitWorks-error',at:Date.now(),elapsedMs:Date.now()-start,error:error instanceof Error ? {name:error.name,message:error.message,stack:error.stack} : String(error)})); throw error; } }; }, !!process.env.LEVEL05_DIAGNOSE_DELIVERY);
  205 |   await tab(page, '作品与交付'); await page.getByRole('button', { name: '交付评测：确认 A / B 实际材料' }).click();
  206 |   const dialog = page.getByRole('dialog', { name: '确认实际 A / B 交付' }); await expect(dialog).toBeVisible();
  207 |   let before = (await (await page.request.get('/__level05/state')).json()).calls;
  208 |   await capture(page, 'delivery-confirmation'); await submitDelivery(page,'passed'); await expect(page.getByRole('heading',{name:'两份作品通过'})).toBeVisible();
  209 |   expect((await (await page.request.get('/__level05/state')).json()).calls).toBe(before);
  210 |   const completion = CompletionSnapshotSchema.parse((await stored(page, 'completionSnapshots')).find(value => (value as { levelId: string }).levelId === 'session-control'));
  211 |   expect(completion.evaluationSnapshot.sessionSubmission?.arithmetic.finalRunId).toBeTruthy();
  212 |   expect(completion.evaluationSnapshot.bindings).toEqual(source.execution!.solution.bindings);
  213 |   const completeBytes=Buffer.from(JSON.stringify(completion)), completeHash=createHash('sha256').update(completeBytes).digest('hex'); await writeFile(out+'/completion.json.gz',gzipSync(completeBytes));
  214 |   for (const invalid of [true, false]) {
  215 |     await select(page, 'A 算术学习'); await run(page, 'arithmetic', 5, false, invalid);
  216 |     await tab(page, '作品与交付'); if (invalid) await expect(page.getByRole('alert').filter({ hasText: /JSON/ }).first()).toBeVisible();
  217 |     await page.getByRole('button', { name: '交付评测：确认 A / B 实际材料' }).click(); await submitDelivery(page,invalid ? 'not_passed' : 'passed');
  218 |     await expect(page.getByRole('heading', { name: invalid ? '作品尚未通过' : '两份作品通过', exact: true })).toBeVisible();
  219 |     const finalRunId = await page.evaluate(async () => { const id=(globalThis as unknown as {delivery:{report:{submissionId:string}}}).delivery.report.submissionId; const db=await new Promise<IDBDatabase>(resolve=>{const r=indexedDB.open('agent-learning-workspace-v2');r.onsuccess=()=>resolve(r.result);}); const result=await new Promise<string>(resolve=>{const r=db.transaction('sessionSubmissions').objectStore('sessionSubmissions').get(id);r.onsuccess=()=>resolve(r.result.snapshot.conditionals.finalRunId);});db.close();return result;});
  220 |     expect(finalRunId).toBe(completion.evaluationSnapshot.sessionSubmission!.conditionals.finalRunId);
  221 |   }
> 222 |   await page.getByText('展开实际通过的会话内核奖励',{exact:true}).click(); await page.getByRole('button',{name:/展开实际组件/}).click(); await expect(page.getByText(/实际组件 .*只读展开/)).toBeVisible(); await page.getByText('展开实际通过的会话内核奖励',{exact:true}).click();
      |                                                                                                                                                                   ^ Error: expect(locator).toBeVisible() failed
  223 |   for (const [name, topic] of [['A 算术学习','arithmetic'],['B 条件分支学习','conditionals']]) {
  224 |     await select(page,name!); await tab(page,'作品与交付');
  225 |     if (process.env.LEVEL07_TEACHING_EVIDENCE) { await expect(page.getByRole('heading',{name:topic === 'arithmetic' ? '算术练习' : '条件分支练习',exact:true})).toBeVisible(); await expect(page.getByRole('heading',{name:topic === 'arithmetic' ? '算术最终自测卷' : '条件分支最终自测卷',exact:true})).toBeVisible(); await capture(page,'artifacts-'+topic,[1920]); await page.getByRole('button',{name:'全屏工作区',exact:true}).click(); await capture(page,'artifacts-fullscreen-'+topic,[1920]); await page.keyboard.press('Escape'); }
  226 |     await page.evaluate(()=>{window.print=()=>undefined;});
  227 |     await page.getByRole('button',{name:'打印本卷（题目与答案分区）'}).last().click();
  228 |     await expect(page.locator('.print-selected .answers')).toHaveAttribute('open','');
  229 |     const pdf=await page.pdf({path:out+'/paper-'+topic+'.pdf',format:'A4',printBackground:true});
  230 |     const pages=(pdf.toString('latin1').match(/\/Type \/Page\b/g)??[]).length; expect(pages).toBeGreaterThanOrEqual(2); expect(pages).toBeLessThanOrEqual(6);
  231 |     await page.evaluate(()=>window.dispatchEvent(new Event('afterprint'))); await expect(page.locator('.print-selected')).toHaveCount(0);
  232 |   }
  233 |   before = (await (await page.request.get('/__level05/state')).json()).calls;
  234 |   for (const width of [1440, 420, 390]) { await page.setViewportSize({ width, height: 1000 }); await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true); await page.screenshot({ path: `${out}/delivery-${width}.png`, fullPage: true }); }
  235 |   await page.setViewportSize({ width: 1440, height: 1000 });
  236 |   await tab(page, '内核编辑'); await page.getByLabel('本次模型调用上限').selectOption('7');
  237 |   await tab(page, '作品与交付'); await page.getByRole('button', { name: '交付评测：确认 A / B 实际材料' }).click();
  238 |   const changed = page.getByRole('dialog', { name: '确认实际 A / B 交付' }), old = completion.evaluationSnapshot.sessionSubmission!;
  239 |   await changed.getByLabel(/^实际前序练习 Run/).nth(0).selectOption(old.arithmetic.exerciseRunId!); await changed.getByLabel(/^实际最终自测卷 Run/).nth(0).selectOption(old.arithmetic.finalRunId);
  240 |   await changed.getByLabel(/^实际前序练习 Run/).nth(1).selectOption(old.conditionals.exerciseRunId!); await changed.getByLabel(/^实际最终自测卷 Run/).nth(1).selectOption(old.conditionals.finalRunId);
  241 |   await changed.getByRole('button', { name: '确认交付已有两份作品' }).click(); await expect(page.getByRole('alert').filter({hasText:'两份作品都需要用当前配置'})).toContainText('两份作品都需要用当前配置重新完成第五轮');
  242 |   expect((await (await page.request.get('/__level05/state')).json()).calls).toBe(before); await changed.getByRole('button', { name: '关闭', exact: true }).click();
  243 |   await tab(page, 'Session 会话'); await page.locator('.session-workspace').scrollIntoViewIfNeeded(); await capture(page,'session-long-history'); await page.getByText('完整有效历史与实际请求详情', { exact: true }).click(); const request = page.locator('.session-detail details').filter({ has: page.getByText(/实际模型请求 ·/) }).last(); await request.locator('summary').first().click(); if (process.env.LEVEL07_TEACHING_EVIDENCE) { await expect(request.locator('.captured-request')).toBeVisible(); await capture(page,'captured-actual-messages',[1920]); } await request.getByRole('button', { name: '定位内核与代码' }).click(); await expect(page.getByRole('heading', { name: /实际运行内核 ·/ })).toBeVisible(); await expect(page.getByText('LEVEL 05 · 第 5 / 5 轮')).toBeVisible(); await capture(page,'actual-kernel-detail'); await page.getByRole('button', { name: '返回当前草稿（保留会话与教学轮）' }).click(); await tab(page, 'Session 会话');
  244 |   await page.getByRole('button', { name: '全屏工作区', exact: true }).click(); await page.keyboard.press('Escape'); await expect(page.getByRole('button', { name: '全屏工作区', exact: true })).toBeFocused(); await capture(page,'fullscreen-return');
  245 |   await select(page,'B 条件分支学习'); await page.getByRole('button', { name: '删除会话', exact: true }).click(); await page.getByRole('dialog').getByRole('button', { name: '确认删除会话' }).click();
  246 |   const preservedHash=await page.evaluate(async id=>{const db=await new Promise<IDBDatabase>(resolve=>{const r=indexedDB.open('agent-learning-workspace-v2');r.onsuccess=()=>resolve(r.result);});const value=await new Promise<unknown>(resolve=>{const r=db.transaction('completionSnapshots').objectStore('completionSnapshots').get(id);r.onsuccess=()=>resolve(r.result);});db.close();return [...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(value))))].map(byte=>byte.toString(16).padStart(2,'0')).join('');},completion.snapshotId); expect(preservedHash).toBe(completeHash);
  247 |   expect(errors).toEqual([]);
  248 |   if (process.env.LEVEL07_TEACHING_EVIDENCE) await writeFile(out+'/teaching-templates.json',JSON.stringify({ templates:teachingEvidence, actualRequests:(await (await page.request.get('/__level05/state')).json()).requests.map((messages: {role:string;content:string}[]) => messages.map(message => ({role:message.role,sha256:createHash('sha256').update(JSON.stringify(message)).digest('hex'),contentCodePoints:[...(message.content ?? '')].length}))), oldCompletionShaPreserved:preservedHash===completeHash, realCalls:0 },null,2));
  249 |   await writeFile(`${out}/observations.json`, JSON.stringify({ sourceMethodHash: source.completion!.method.methodHash, completion: {snapshotId:completion.snapshotId,evaluationId:completion.evaluationId,archive:'completion.json.gz',bytes:completeBytes.length,sha256:completeHash,arithmeticRun:completion.evaluationSnapshot.sessionSubmission!.arithmetic.finalRunId,conditionalsRun:completion.evaluationSnapshot.sessionSubmission!.conditionals.finalRunId}, calls: before, errors, keyboardWiring: true, screenshotWidths: [1440, 420, 390], deletionPreservedCompletion: true }, null, 2));
  250 | });
  251 | 
  252 | test('actual browser recovery, global lease, stopped queue and write-only save retry', async ({ page, context }) => {
  253 |   test.setTimeout(180000);
  254 |   await open(page);
  255 |   // Fixed precondition for fault tests only. The preceding test constructs this
  256 |   // graph through all five visible rounds; no Run, evidence or grade is seeded.
  257 |   const prepared = await draft(page); prepared.solution = sessionRoundReference(SolutionSpecSchema.parse(prepared.solution), 5); prepared.editorState.fieldValues.sessionRound = 5;
  258 |   await page.evaluate(async encoded => { const value = JSON.parse(encoded); const db = await new Promise<IDBDatabase>(resolve => { const r = indexedDB.open('agent-learning-workspace-v2'); r.onsuccess = () => resolve(r.result); }); const tx = db.transaction('drafts', 'readwrite'); tx.objectStore('drafts').put(value); await new Promise<void>(resolve => { tx.oncomplete = () => resolve(); }); db.close(); }, JSON.stringify(prepared)); await page.reload();
  259 |   async function bind() {
  260 |     await tab(page, '内核编辑'); 
  261 |     await page.getByLabel('API key', {exact:true}).fill('explicit-test-browser-key'); await page.getByRole('button',{name:'绑定当前会话',exact:true}).click();
  262 |     await expect(page.locator('.session-settings')).toContainText('会话已绑定'); await tab(page, 'Session 会话');
  263 |   }
  264 |   await bind(); await create(page, '故障 A', 'arithmetic'); await create(page, '查看 B', 'conditionals'); await select(page, '故障 A'); await applyTemplate(page, 'initial');
  265 |   await page.request.post('/__level05/plan', { data: { topic: 'arithmetic', round: 2, hold: true } });
  266 |   const count = (await (await page.request.get('/__level05/state')).json()).calls;
  267 |   await page.getByRole('button', { name: '提交并启动当前任务', exact: true }).click(); await expect.poll(async () => (await (await page.request.get('/__level05/state')).json()).calls).toBe(count + 1);
  268 |   await page.getByRole('textbox', { name: '后续任务文本' }).fill('刷新后必须暂停的后续任务'); await page.getByRole('button', { name: '加入后续队列', exact: true }).click();
  269 |   const first = await stored(page, 'sessionRuns');
  270 |   await select(page, '查看 B'); await expect(page.locator('.session-status')).toContainText('故障 A'); await expect(page.getByRole('button', { name: '提交并启动当前任务', exact: true })).toBeDisabled();
  271 |   await page.getByRole('button',{name:'更多教学',exact:true}).click(); await expect(page.locator('.tutorial-player')).toBeVisible(); await page.keyboard.press('Escape'); await expect(page.getByRole('button',{name:'更多教学',exact:true})).toBeFocused();
  272 |   await expect(page.getByRole('button',{name:'停止当前工作区任务',exact:true})).toBeVisible(); expect((await (await page.request.get('/__level05/state')).json()).calls).toBe(count+1);
  273 |   expect((await stored(page,'sessionRuns')).map(value=>(value as {runId:string}).runId)).toEqual(first.map(value=>(value as {runId:string}).runId));
  274 |   await tab(page, '内核编辑'); await expect(page.getByLabel('模型 API ID', { exact: true })).toBeDisabled();
  275 |   await page.getByRole('button', { name: '课程目录', exact: true }).click(); await page.getByRole('button', { name: /01.*连接模型/ }).click(); await expect(page.locator('.legacy-session-lock')).toHaveAttribute('disabled', ''); await expect(page.locator('.legacy-session-lock input').first()).toBeDisabled();
  276 |   await page.getByRole('button', { name: '查看活动会话' }).click(); await expect(page.getByRole('region', {name:'第五关工作区'})).toBeVisible();
  277 |   // Simulate an existing workspace upgrading to this intro revision: remove only reading records.
  278 |   await page.evaluate(() => new Promise<void>(resolve => { const r=indexedDB.open('agent-learning-tutorial-progress-v1');r.onsuccess=()=>{const db=r.result,tx=db.transaction('progress','readwrite');tx.objectStore('progress').clear();tx.oncomplete=()=>{db.close();resolve();};};}));
  279 |   await page.reload();
  280 |   await expect(page.locator('.tutorial-entry')).toHaveAttribute('data-required','true'); await expect(page.locator('.tutorial-player')).not.toBeVisible();
  281 | 
  282 |   await expect(page.locator('.session-status')).toContainText('连接代次 2'); await tab(page, 'Session 会话'); await expect(page.locator('.session-main h3').first()).toHaveText('查看 B'); await expect(page.getByRole('button',{name:'新建会话',exact:true})).toBeDisabled();
  283 |   expect((await stored(page, 'sessionRuns')).map(value => (value as { runId: string }).runId)).toEqual(first.map(value => (value as { runId: string }).runId));
  284 |   await page.request.post('/__level05/release', { maxRetries: 1 }); await expect(page.getByRole('button', { name: '停止当前工作区任务' })).not.toBeVisible({ timeout: 30000 }); await readTutorial(page,'session-control'); await select(page, '故障 A');
  285 |   const queued = page.locator('.session-pending').filter({ hasText: '刷新后必须暂停的后续任务' }); await expect(queued).toContainText('暂停待处理');
  286 |   expect((await (await page.request.get('/__level05/state')).json()).calls).toBe(count + 2);
  287 |   await queued.getByRole('button', { name: '编辑此输入' }).click(); await queued.getByRole('textbox', { name: '编辑待处理输入' }).fill('修改后仍不自动派发'); await queued.getByRole('button', { name: '保存输入修改' }).click();
  288 |   await page.locator('.session-pending').filter({ hasText: '修改后仍不自动派发' }).getByRole('button', { name: '撤回', exact: true }).click();
  289 |   await bind();
  290 |   // Fail exactly the durable group transaction. The real coordinator sees the
  291 |   // rejection; the browser must expose unsaved state and never repeat dispatch.
  292 |   await page.evaluate(async () => { const path = '/src/workspace/session-store.ts'; const { IndexedSessionStore } = await import(path); const original = IndexedSessionStore.prototype.persistBundle; IndexedSessionStore.prototype.persistBundle = async function (...args: unknown[]) { IndexedSessionStore.prototype.persistBundle = original; void args; throw new DOMException('explicit browser quota fault', 'QuotaExceededError'); }; });
  293 |   await page.request.post('/__level05/plan', { data: { topic: 'arithmetic', round: 2, hold: true } });
  294 |   await page.getByRole('textbox', { name: '当前任务文本' }).fill('验证只重写保存'); await page.getByRole('button', { name: '提交并启动当前任务', exact: true }).click();
  295 |   await expect.poll(async () => (await (await page.request.get('/__level05/state')).json()).calls).toBe(count + 3);
  296 |   await page.getByRole('textbox', { name: '后续任务文本' }).fill('保存后手动继续'); await page.getByRole('button', { name: '加入后续队列', exact: true }).click(); await page.request.post('/__level05/release', { maxRetries: 1 });
  297 |   await expect(page.getByRole('button', { name: '仅重试保存已有结果' })).toBeVisible(); await expect(page.locator('.session-status')).toContainText('未保存'); await page.locator('.session-status').scrollIntoViewIfNeeded(); await capture(page,'save-failure');
  298 |   const workspaceId = (await stored(page, 'workspaceIdentity'))[0] as { workspaceId: string }; await expect.poll(() => page.evaluate(async id => (await (await fetch('/api/v1/workspaces/' + encodeURIComponent(id) + '/session-run')).json()).active, workspaceId.workspaceId)).toBeNull();
  299 |   await page.getByRole('button', { name: '仅重试保存已有结果' }).click(); await expect(page.getByRole('button', { name: '仅重试保存已有结果' })).not.toBeVisible();
  300 |   expect((await (await page.request.get('/__level05/state')).json()).calls).toBe(count + 3);
  301 |   const manual = page.locator('.session-pending').filter({ hasText: '保存后手动继续' }); await expect(manual).toContainText('暂停待处理');
  302 |   await manual.getByRole('button', { name: '预览并手动继续' }).click(); const confirm = page.getByRole('dialog', { name: '确认手动继续' }); await expect(confirm).toContainText('保存后手动继续'); await capture(page,'manual-continue-confirmation');
  303 |   await page.request.post('/__level05/plan', { data: { topic: 'arithmetic', round: 3, hold: true } });
  304 |   await confirm.getByRole('button', { name: '确认以当前配置手动继续' }).click(); await expect.poll(async () => (await (await page.request.get('/__level05/state')).json()).calls).toBe(count + 4); await expect(confirm).not.toBeVisible(); await expect(page.getByRole('textbox',{name:'编辑待处理输入'})).toHaveCount(0); await page.locator('.session-status').scrollIntoViewIfNeeded(); await capture(page,'running-queue');
  305 |   await page.getByRole('textbox', { name: '后续任务文本' }).fill('停止后不能接续'); await page.getByRole('button', { name: '加入后续队列', exact: true }).click();
  306 |   let acceptedStopInputId = '';
  307 |   await expect.poll(async () => {
  308 |     const input = (await stored(page, 'sessionInputs')).map(value => SessionInputSchema.parse(value)).find(value => value.text === '停止后不能接续');
  309 |     acceptedStopInputId = input?.inputId ?? '';
  310 |     return input ? { state: input.state, accepted: input.acceptedAt !== null, effective: input.effectiveCallId } : null;
  311 |   }).toEqual({ state: 'pending', accepted: true, effective: null });
  312 |   await page.locator('.session-pending').filter({ hasText: '停止后不能接续' }).scrollIntoViewIfNeeded(); await capture(page, 'accepted-queue');
  313 |   const other = await context.newPage(); await other.goto('/'); await expect(other.locator('.session-status')).toContainText('正在运行'); await expect(other.getByRole('button', { name: '我还不熟悉，逐轮学习' })).toBeDisabled(); await other.close();
  314 |   await page.getByRole('button', { name: '恢复连接与已保存会话' }).click(); await page.getByRole('button', { name: '停止当前工作区任务' }).click();
  315 |   await expect(page.getByRole('button', { name: '提交并启动当前任务', exact: true })).toBeDisabled(); await page.locator('.session-status').scrollIntoViewIfNeeded(); await capture(page,'stopping'); await page.request.post('/__level05/release', { maxRetries: 1 }); await expect(page.getByRole('button', { name: '停止当前工作区任务' })).not.toBeVisible({ timeout: 30000 });
  316 |   await expect(page.locator('.session-pending').filter({ hasText: '停止后不能接续' })).toContainText('暂停待处理');
  317 |   const pausedStopInput = (await stored(page, 'sessionInputs')).map(value => SessionInputSchema.parse(value)).find(value => value.inputId === acceptedStopInputId)!;
  318 |   expect(pausedStopInput.state).toBe('paused'); expect(pausedStopInput.effectiveCallId).toBeNull();
  319 |   expect((await (await page.request.get('/__level05/state')).json()).calls).toBe(count + 4); expect((await stored(page, 'completionSnapshots')).filter(value => (value as { levelId: string }).levelId === 'session-control')).toEqual([]);
  320 |   for (const endpoint of ['/restart', '/restart-with-new-test-signer']) {
  321 |     await page.request.post('/__level05' + endpoint); await page.reload(); const establish=page.getByRole('button', { name: '建立新会话', exact: true }); if(await establish.isVisible()) await establish.click(); await expect(page.getByRole('region', { name: '第五关工作区' })).toBeVisible(); await tab(page, 'Session 会话'); await select(page, '故障 A'); await expect(page.locator('.session-status')).toContainText('已保存 / 暂停待办'); if (endpoint.endsWith('signer')) await expect(page.getByRole('alert').filter({ hasText: '部分来源无法验证' })).toBeVisible();
  322 |     expect((await (await page.request.get('/__level05/state')).json()).calls).toBe(count + 4);
```