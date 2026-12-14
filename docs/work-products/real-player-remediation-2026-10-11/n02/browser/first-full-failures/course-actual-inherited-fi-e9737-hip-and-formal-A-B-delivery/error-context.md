# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: course.spec.ts >> actual inherited five rounds, explicit keyboard wires, durable history, cross-session ownership and formal A/B delivery
- Location: tests\integration\level05\e2e\course.spec.ts:99:1

# Error details

```
Error: expect(received).toBe(expected) // Object.is equality

Expected: 0
Received: 13
```

# Page snapshot

```yaml
- main [ref=f1e3]:
  - generic [ref=f1e4]:
    - generic [ref=f1e9]:
      - heading "从零开始的 Agent 学习" [level=1] [ref=f1e10]
      - generic [ref=f1e11]: 当前关卡：会话与运行控制
    - generic [ref=f1e12]:
      - button "打开目录" [ref=f1e13] [cursor=pointer]
      - button "收起日志" [expanded] [ref=f1e16] [cursor=pointer]
      - generic [ref=f1e19]: v0.3.0
  - status [ref=f1e20]: 作品保存在当前浏览器。清除站点数据会删除本地存档。
  - generic [ref=f1e22]:
    - group
    - region "第五关工作区" [ref=f1e24]:
      - generic [ref=f1e25]:
        - generic [ref=f1e26]:
          - generic [ref=f1e27]: LEVEL 05 · 第 1 / 5 轮
          - heading "会话与运行控制" [level=2] [ref=f1e28]
          - paragraph [ref=f1e29]: 同一内核，独立的算术与条件分支会话。
        - generic [ref=f1e30]:
          - button "课程目录" [ref=f1e31] [cursor=pointer]
          - button "全屏工作区" [ref=f1e32] [cursor=pointer]
      - status [ref=f1e33]: 已保存 / 暂停待办 · 草稿已保存
      - generic [ref=f1e34]:
        - button "恢复连接与已保存会话" [ref=f1e35] [cursor=pointer]
        - generic [ref=f1e36]: 刷新可接回原 Run，预算不重置；排队任务保持暂停。
      - tablist "第五关入口" [ref=f1e37]:
        - tab "五轮教学" [ref=f1e38] [cursor=pointer]
        - tab "内核编辑" [ref=f1e39] [cursor=pointer]
        - tab "Session 会话" [selected] [ref=f1e40] [cursor=pointer]
        - tab "作品与交付" [ref=f1e41] [cursor=pointer]
      - generic [ref=f1e42]:
        - complementary [ref=f1e43]:
          - heading "独立会话" [level=3] [ref=f1e44]
          - button "B 条件分支学习 · 条件分支" [pressed] [ref=f1e45] [cursor=pointer]:
            - text: B 条件分支学习
            - generic [ref=f1e46]: · 条件分支
          - button "A 算术学习 · 算术" [ref=f1e47] [cursor=pointer]:
            - text: A 算术学习
            - generic [ref=f1e48]: · 算术
          - button "新建会话" [ref=f1e49] [cursor=pointer]
        - generic [ref=f1e50]:
          - generic [ref=f1e51]:
            - heading "B 条件分支学习" [level=3] [ref=f1e52]
            - generic [ref=f1e53]:
              - button "改名" [ref=f1e54] [cursor=pointer]
              - button "删除会话" [ref=f1e55] [cursor=pointer]
              - button "返回内核" [ref=f1e56] [cursor=pointer]
          - paragraph [ref=f1e57]: 完整历史 0 组 · 保存 revision 0
          - generic "真实保存的聊天" [ref=f1e58]:
            - paragraph [ref=f1e59]: 这里还没有保存的对话。输入账本不等于有效历史。
          - generic [ref=f1e61]:
            - generic [ref=f1e62]:
              - text: 当前任务
              - textbox "当前任务文本" [ref=f1e63]
            - generic [ref=f1e64]: 0 / 2000 字符
            - button "准备输入（不启动）" [disabled] [ref=f1e66]
          - paragraph [ref=f1e67]: 每会话最多 3 条待处理补充、3 项未开始后续任务；每次手动启动后最多自动接续 3 项。
          - region "输入操作账本" [ref=f1e68]:
            - heading "输入与暂停待办" [level=4] [ref=f1e69]
            - article [ref=f1e70]:
              - paragraph [ref=f1e71]: 使用 read_webpage 读取 https://docs.python.org/3/tutorial/controlflow.html，整理条件分支笔记。
              - generic [ref=f1e72]: 当前任务 · 手动输入 · 已接受 · 待处理
              - generic [ref=f1e73]:
                - button "编辑此输入" [ref=f1e74] [cursor=pointer]
                - button "撤回" [ref=f1e75] [cursor=pointer]
                - button "预览并手动继续" [disabled] [ref=f1e76]
          - group [ref=f1e77]:
            - generic "完整有效历史与实际请求详情" [ref=f1e78] [cursor=pointer]
```

# Test source

```ts
  12  |   return page.evaluate(async name => { const db = await new Promise<IDBDatabase>((resolve, reject) => { const r = indexedDB.open('agent-learning-workspace'); r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); }); const values = await new Promise<unknown[]>((resolve, reject) => { const r = db.transaction(name).objectStore(name).getAll(); r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); }); db.close(); return values; }, table);
  13  | }
  14  | const draft = async (page: Page) => DraftSchema.parse((await stored(page, 'drafts')).find(value => (value as { levelId: string }).levelId === 'session-control'));
  15  | async function open(page: Page) {
  16  |   console.log('open fifth'); page.on('response', async response => { if (response.url().includes('/api/v1/') && response.status() >= 400) console.log('HTTP FAILURE', response.url(), response.status(), await response.text()); });
  17  |   await page.goto('/'); await page.getByRole('button', { name: '建立新会话' }).click();
  18  |   await expect(page.getByRole('button', { name: '打开目录' })).toBeEnabled();
  19  |   const source = CompletionSnapshotSchema.parse(await (await page.request.get('/__level05/seed')).json());
  20  |   await page.evaluate(async encoded => { const snapshot = JSON.parse(encoded); const db = await new Promise<IDBDatabase>(resolve => { const r = indexedDB.open('agent-learning-workspace'); r.onsuccess = () => resolve(r.result); }); const tx = db.transaction(['completionSnapshots', 'progress'], 'readwrite'); tx.objectStore('completionSnapshots').put(snapshot); tx.objectStore('progress').put({ levelId: 'build-loop', completedSnapshotIds: [snapshot.snapshotId], acceptedEvaluationIds: [snapshot.evaluationId], unlockedCapabilities: snapshot.rewards, updatedAt: snapshot.createdAt }); await new Promise<void>((resolve, reject) => { tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error); }); db.close(); localStorage.setItem('agent-learning-selected-level', 'build-loop'); }, JSON.stringify(source));
  21  |   await page.reload(); await expect(page.getByRole('region', { name: '通关奖励' })).toHaveAttribute('data-completion', source.snapshotId); await page.getByRole('button', { name: '进入下一关：会话与运行控制', exact: true }).click(); await expect(page.getByRole('region', { name: '第五关工作区' })).toBeVisible();
  22  |   expect((await draft(page)).baseSnapshotId).toBe(source.snapshotId);
  23  |   expect((await draft(page)).solution).toEqual(importBuildLoopToSession(source));
  24  |   return source;
  25  | }
  26  | async function capture(page: Page, name: string, widths = [1440, 420, 390]) { await mkdir(out, {recursive:true}); for (const width of widths) { await page.setViewportSize({width,height:1000}); await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true); await page.screenshot({path:out+'/'+name+'-'+width+'.png'}); } await page.setViewportSize({width:1440,height:1000}); }
  27  | const deliveryEvidence: unknown[] = [];
  28  | async function submitDelivery(page: Page, expected: string) {
  29  |   const dialog=page.getByRole('dialog',{name:'确认实际 A / B 交付'});
  30  |   const response=page.waitForResponse(r=>r.url().endsWith('/api/v1/submissions'),{timeout:30000}), at=Date.now();
  31  |   const button=dialog.getByRole('button',{name:'确认交付已有两份作品'}); await button.focus(); await page.keyboard.press('Enter');
  32  |   const http=await response, headersMs=Date.now()-at, bytes=Number(http.headers()['content-length']);
  33  |   expect(http.status()).toBe(200); await http.finished(); const bodyMs=Date.now()-at;
  34  |   await expect.poll(()=>page.evaluate(()=>(globalThis as unknown as {delivery:{phase:string}}).delivery.phase)).toBe('parsed');
  35  |   const parsed=await page.evaluate(()=>(globalThis as unknown as {delivery:{elapsed:number;report:{status:string}}}).delivery);
  36  |   expect(parsed.report.status).toBe(expected); await expect(dialog).not.toBeVisible(); await expect(page.getByRole('button',{name:'交付评测：确认 A / B 实际材料'})).toBeEnabled();
  37  |   const evidence={bytes,headersMs,bodyMs,parsedMs:parsed.elapsed,durableUiMs:Date.now()-at,report:parsed.report};
  38  |   console.log('actual delivery phases',JSON.stringify(evidence)); deliveryEvidence.push(evidence); await writeFile(out+'/capacity.json',JSON.stringify(deliveryEvidence,null,2));
  39  | }
  40  | async function tab(page: Page, name: string) { await page.getByRole('tab', { name, exact: true }).click(); }
  41  | async function create(page: Page, name: string, topic: string) {
  42  |   await page.getByRole('button', { name: '新建会话', exact: true }).click();
  43  |   const dialog = page.getByRole('dialog', { name: '新建独立会话' });
  44  |   await dialog.getByLabel('会话名称').fill(name); await dialog.getByLabel('主题').selectOption(topic);
  45  |   await dialog.getByRole('button', { name: '确认保存' }).click(); await expect(dialog).not.toBeVisible();
  46  |   await expect(page.locator('.session-main h3').first()).toHaveText(name);
  47  | }
  48  | async function wireRound(page: Page, round: SessionRound) {
  49  |   console.log('wire', round);
  50  |   await tab(page, '内核编辑');
  51  |   const current = await draft(page), solved = sessionRoundReference(SolutionSpecSchema.parse(current.solution), round), scope = sessionRoundScope(solved, round);
  52  |   await tab(page, '五轮教学'); await page.getByRole('button', { name: /帮助 4.*完整参考/ }).click();
  53  |   expect(JSON.parse(await page.locator('.session-course details pre').innerText())).toEqual(solved); expect((await draft(page)).solution).toEqual(current.solution); await tab(page, '内核编辑');
  54  |   const panel = page.locator('.session-kernel:visible').last();
  55  |   async function wire(from: string, to: string, reference = false) {
  56  |     const source = reference ? panel.getByRole('button', { name: from }).first() : panel.getByRole('button', { name: from, exact: true });
  57  |     const target = panel.getByRole('button', { name: to, exact: true });
  58  |     await expect(source).toBeEnabled(); await source.focus(); await page.keyboard.press('Enter');
  59  |     await expect(source).toHaveAttribute('aria-pressed', 'true'); await expect(target).toBeEnabled();
  60  |     await target.focus(); await page.keyboard.press('Space'); await expect(source).toHaveAttribute('aria-pressed', 'false');
  61  |     await expect(panel.getByRole('checkbox', { name: '更换已有连接' })).toBeEnabled();
  62  |   }
  63  |   for (const node of solved.agents[0]!.flow.nodes) for (const [port, value] of Object.entries(node.inputs)) {
  64  |     const old = current.solution.agents[0]!.flow.nodes.find(n => n.id === node.id)?.inputs[port];
  65  |     if (JSON.stringify(old) === JSON.stringify(value)) continue;
  66  |     if (value.kind === 'output') await wire(`${value.nodeId} output ${value.port}`, `${node.id} input ${port}`);
  67  |     else { const ref = scope.references.find(r => JSON.stringify(r.ref) === JSON.stringify(value)); if (!ref) throw Error(JSON.stringify(value)); await wire(ref.label, `${node.id} input ${port}`, true); }
  68  |   }
  69  |   for (const edge of solved.agents[0]!.flow.edges) if (!current.solution.agents[0]!.flow.edges.some(e => e.from === edge.from && e.exit === edge.exit && e.to === edge.to)) {
  70  |     await wire(`${edge.from} exit ${edge.exit}`, `${edge.to} entry enter`);
  71  |   }
  72  |   await expect.poll(async () => (await draft(page)).solution).toEqual(solved);
  73  | }
  74  | async function select(page: Page, name: string) { await tab(page, 'Session 会话'); await page.locator('.session-list').getByRole('button', { name: new RegExp(name) }).click(); await expect(page.locator('.session-main h3').first()).toHaveText(name); }
  75  | async function run(page: Page, topic: 'arithmetic' | 'conditionals', round: number, preset = false, invalid = false) {
  76  |   console.log('run', round, topic);
  77  |   console.log('browser compiler', await page.evaluate(async encoded => { try { const path = '/src/levels/session/presentation.ts'; const mod = await import(path); const result = mod.compileSessionDraft(JSON.parse(encoded)); return { ok: result.ok, diagnostics: result.diagnostics }; } catch (error) { return String(error); } }, JSON.stringify(await draft(page))));
  78  |   const before = await (await page.request.get('/__level05/state')).json();
  79  |   await page.request.post('/__level05/plan', { data: { topic, round, hold: round >= 4, invalid } });
  80  |   const preparedInput = sessionRoundInput(round as SessionRound, topic); if (!(await page.getByRole('textbox', { name: '当前任务文本' }).inputValue())) await page.getByRole('textbox', { name: '当前任务文本' }).fill(preparedInput.initial); if (round === 5 && !(await page.getByRole('textbox', { name: '后续任务文本' }).inputValue())) await page.getByRole('textbox', { name: '后续任务文本' }).fill(preparedInput.followUp);
  81  |   if (round >= 4) await page.getByRole('checkbox', { name: /准备教学预设/ }).setChecked(preset);
  82  |   await page.getByRole('button', { name: '提交并启动当前任务', exact: true }).click();
  83  |   await expect.poll(async () => (await (await page.request.get('/__level05/state')).json()).calls).toBeGreaterThan(before.calls);
  84  |   if (round >= 4) {
  85  |     if (preset) await expect(page.locator('.session-pending').filter({ hasText: 'teachingPreset' }).last()).toContainText('待处理');
  86  |     else { const add=page.getByRole('button', { name: round === 4 ? '提交补充' : '加入后续队列', exact: true }); await expect(add).toBeEnabled(); await add.focus(); await page.keyboard.press('Enter'); }
  87  |     await page.request.post('/__level05/release');
  88  |   }
  89  |   // The chain has multiple real consumption/save barriers. Each must advance
  90  |   // within the backend's 30s durable window; 30s is not a whole-chain budget.
  91  |   const progress = async () => page.evaluate(async () => { const db=await new Promise<IDBDatabase>(resolve=>{const r=indexedDB.open('agent-learning-workspace');r.onsuccess=()=>resolve(r.result);}); const get=<T,>(name:string)=>new Promise<T[]>(resolve=>{const r=db.transaction(name).objectStore(name).getAll();r.onsuccess=()=>resolve(r.result);}); const leases=await get<{ownerId:string;lease?:{runId:string}}>('workspaceLeases'), runs=await get<{runId:string;response:{state:{status:string;checkpoint?:{checkpointId:string};consumption?:{consumptionId:string}}}}>('sessionRuns'), heads=await get<{revision:number}>('sessionHeads');db.close();const lease=leases[0], state=runs.find(r=>r.runId===lease?.lease?.runId)?.response.state;return JSON.stringify({owner:lease?.ownerId,runId:lease?.lease?.runId,status:state?.status,checkpoint:state?.checkpoint?.checkpointId,consumption:state?.consumption?.consumptionId,revisions:heads.map(h=>h.revision)}); });
  92  |   while (await page.getByRole('button',{name:'停止当前工作区任务'}).isVisible()) { const marker=await progress(), barrierStarted=Date.now(); await expect.poll(async()=>await page.getByRole('button',{name:'停止当前工作区任务'}).isVisible() ? progress() : null,{timeout:30000}).not.toBe(marker); barrierEvidence.push({topic,round,invalid,elapsedMs:Date.now()-barrierStarted,before:JSON.parse(marker),after:JSON.parse(await progress())}); }
  93  |   await writeFile(out+'/barriers.json',JSON.stringify(barrierEvidence,null,2));
  94  |   const currentHeads=(await stored(page,'sessionHeads')) as {reports?:{status:string;createdAt:string}[]}[];
  95  |   expect(currentHeads.flatMap(h=>h.reports??[]).every(report=>report.status==='completed')).toBe(true);
  96  |   await expect(page.locator('.session-status')).toContainText('草稿已保存');
  97  |   await expect(page.locator('.session-status')).toContainText(/空闲|已保存 \/ 暂停待办/); console.log('saved run summary', JSON.stringify((await stored(page, 'sessionHeads')).flatMap(value => (value as { reports?: {runId:string;status:string;error:unknown;calls:{kind:string;status:string}[]}[] }).reports ?? []).map(report => ({runId:report.runId,status:report.status,error:report.error,calls:report.calls.map(call=>({kind:call.kind,status:call.status}))}))));
  98  | }
  99  | test('actual inherited five rounds, explicit keyboard wires, durable history, cross-session ownership and formal A/B delivery', async ({ page }) => {
  100 |   test.setTimeout(420000); await mkdir(out, { recursive: true });
  101 |   const errors: string[] = []; page.on('pageerror', error => errors.push(error.message));
  102 |   const source = CompletionSnapshotSchema.parse(await (await page.request.get('/__level05/seed')).json());
  103 |   if (process.env.LEVEL05_RESUME_SCENE) { await page.goto('/'); await page.getByRole('button', {name:'建立新会话',exact:true}).click(); await expect(page.getByRole('region',{name:'第五关工作区'})).toBeVisible(); await expect(page.locator('.session-status')).toContainText('已保存 / 暂停待办'); await tab(page,'内核编辑'); await page.getByText('凭据与配置文件',{exact:true}).click(); await page.getByRole('textbox',{name:'API key model'}).fill('explicit-test-only-browser-key'); await page.getByRole('button',{name:'绑定当前会话',exact:true}).click(); } else {
  104 |   await open(page);
  105 |   await page.getByRole('button', { name: '我还不熟悉，逐轮学习' }).click();
  106 |   await tab(page, '内核编辑'); await page.getByText('凭据与配置文件', { exact: true }).click();
  107 |   await page.getByRole('textbox', { name: 'API key model' }).fill('explicit-test-only-browser-key'); await page.getByRole('button', { name: '绑定当前会话', exact: true }).click();
  108 |   await expect(page.getByText('后端会话已绑定。')).toBeVisible();
  109 |   await tab(page, 'Session 会话'); await create(page, 'A 待改名', 'arithmetic'); await page.getByRole('button', { name: '准备输入（不启动）', exact: true }).click();
  110 |   await page.getByRole('button',{name:'改名',exact:true}).click(); await page.getByRole('dialog').getByLabel('会话名称').fill('A 算术学习'); await page.getByRole('dialog').getByRole('button',{name:'确认保存'}).click(); await expect(page.getByRole('dialog')).not.toBeVisible();
  111 |   await create(page, 'B 条件分支学习', 'conditionals'); await page.getByRole('button', { name: '准备输入（不启动）', exact: true }).click();
> 112 |   expect((await (await page.request.get('/__level05/state')).json()).calls).toBe(0);
      |                                                                             ^ Error: expect(received).toBe(expected) // Object.is equality
  113 |   for (const round of [2, 3, 4, 5] as const) {
  114 |     await tab(page, '五轮教学'); await page.getByRole('button', { name: `进入第 ${round} 轮，显式连接新能力` }).click();
  115 |     const missing = structuredClone((await draft(page)).solution); await page.reload();
  116 |     await expect(page.getByRole('region', { name: '第五关工作区' })).toBeVisible(); expect((await draft(page)).solution).toEqual(missing);
  117 |     await wireRound(page, round);
  118 |     // Reload intentionally clears in-memory credentials. Existing configuration and input history remain.
  119 |     await page.getByText('凭据与配置文件', { exact: true }).click(); await page.getByRole('textbox', { name: 'API key model' }).fill('explicit-test-only-browser-key'); await page.getByRole('button', { name: '绑定当前会话', exact: true }).click(); await expect(page.getByText('后端会话已绑定。')).toBeVisible();
  120 |     for (const topic of ['arithmetic', 'conditionals'] as const) { await select(page, topic === 'arithmetic' ? 'A 算术学习' : 'B 条件分支学习'); await run(page, topic, round, round === 4); }
  121 |     if (round === 3) {
  122 |       const actual = await (await page.request.get('/__level05/state')).json();
  123 |       expect(actual.requests.at(-1).some((message: { content: string }) => message.content?.includes('conditionals 实际保存的笔记'))).toBe(true);
  124 |     }
  125 |   }
  126 |   }
  127 |   if (process.env.LEVEL05_RETAIN_SCENE && !process.env.LEVEL05_RESUME_SCENE) await writeFile('test-results/level05-scene/storage.json.gz', gzipSync(JSON.stringify(await page.context().storageState({ indexedDB: true }))));
  128 |   await page.evaluate(async () => { const path='/src/api/session-client.ts'; const {HttpSessionApiClient}=await import(path); const original=HttpSessionApiClient.prototype.submitWorks; HttpSessionApiClient.prototype.submitWorks=async function(...args: unknown[]) { const start=Date.now(); (globalThis as unknown as { delivery: unknown }).delivery={phase:'requested',start}; const response=await original.apply(this,args); (globalThis as unknown as { delivery: unknown }).delivery={phase:'parsed',elapsed:Date.now()-start,report:response.report}; return response; }; });
  129 |   await tab(page, '作品与交付'); await page.getByRole('button', { name: '交付评测：确认 A / B 实际材料' }).click();
  130 |   const dialog = page.getByRole('dialog', { name: '确认实际 A / B 交付' }); await expect(dialog).toBeVisible();
  131 |   let before = (await (await page.request.get('/__level05/state')).json()).calls;
  132 |   await capture(page, 'delivery-confirmation'); await submitDelivery(page,'passed'); await expect(page.getByRole('heading',{name:'两份作品通过'})).toBeVisible();
  133 |   expect((await (await page.request.get('/__level05/state')).json()).calls).toBe(before);
  134 |   const completion = CompletionSnapshotSchema.parse((await stored(page, 'completionSnapshots')).find(value => (value as { levelId: string }).levelId === 'session-control'));
  135 |   expect(completion.evaluationSnapshot.sessionSubmission?.arithmetic.finalRunId).toBeTruthy();
  136 |   expect(completion.evaluationSnapshot.bindings).toEqual(source.evaluationSnapshot.bindings);
  137 |   const completeBytes=Buffer.from(JSON.stringify(completion)), completeHash=createHash('sha256').update(completeBytes).digest('hex'); await writeFile(out+'/completion.json.gz',gzipSync(completeBytes));
  138 |   for (const invalid of [true, false]) {
  139 |     await select(page, 'A 算术学习'); await run(page, 'arithmetic', 5, false, invalid);
  140 |     await tab(page, '作品与交付'); if (invalid) await expect(page.getByRole('alert').filter({ hasText: /JSON/ }).first()).toBeVisible();
  141 |     await page.getByRole('button', { name: '交付评测：确认 A / B 实际材料' }).click(); await submitDelivery(page,invalid ? 'not_passed' : 'passed');
  142 |     await expect(page.getByRole('heading', { name: invalid ? '作品尚未通过' : '两份作品通过', exact: true })).toBeVisible();
  143 |     const finalRunId = await page.evaluate(async () => { const id=(globalThis as unknown as {delivery:{report:{submissionId:string}}}).delivery.report.submissionId; const db=await new Promise<IDBDatabase>(resolve=>{const r=indexedDB.open('agent-learning-workspace');r.onsuccess=()=>resolve(r.result);}); const result=await new Promise<string>(resolve=>{const r=db.transaction('sessionSubmissions').objectStore('sessionSubmissions').get(id);r.onsuccess=()=>resolve(r.result.snapshot.conditionals.finalRunId);});db.close();return result;});
  144 |     expect(finalRunId).toBe(completion.evaluationSnapshot.sessionSubmission!.conditionals.finalRunId);
  145 |   }
  146 |   await page.getByText('展开实际通过的会话内核奖励',{exact:true}).click(); await page.getByRole('button',{name:/展开实际组件/}).click(); await expect(page.getByText(/实际组件 .*只读展开/)).toBeVisible(); await page.getByText('展开实际通过的会话内核奖励',{exact:true}).click();
  147 |   for (const [name, topic] of [['A 算术学习','arithmetic'],['B 条件分支学习','conditionals']]) {
  148 |     await select(page,name!); await tab(page,'作品与交付');
  149 |     await page.evaluate(()=>{window.print=()=>undefined;});
  150 |     await page.getByRole('button',{name:'打印本卷（题目与答案分区）'}).last().click();
  151 |     await expect(page.locator('.print-selected .answers')).toHaveAttribute('open','');
  152 |     const pdf=await page.pdf({path:out+'/paper-'+topic+'.pdf',format:'A4',printBackground:true});
  153 |     const pages=(pdf.toString('latin1').match(/\/Type \/Page\b/g)??[]).length; expect(pages).toBeGreaterThanOrEqual(2); expect(pages).toBeLessThanOrEqual(6);
  154 |     await page.evaluate(()=>window.dispatchEvent(new Event('afterprint'))); await expect(page.locator('.print-selected')).toHaveCount(0);
  155 |   }
  156 |   before = (await (await page.request.get('/__level05/state')).json()).calls;
  157 |   for (const width of [1440, 420, 390]) { await page.setViewportSize({ width, height: 1000 }); await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true); await page.screenshot({ path: `${out}/delivery-${width}.png`, fullPage: true }); }
  158 |   await page.setViewportSize({ width: 1440, height: 1000 });
  159 |   await tab(page, '内核编辑'); await page.getByLabel('本次模型调用上限').selectOption('7');
  160 |   await tab(page, '作品与交付'); await page.getByRole('button', { name: '交付评测：确认 A / B 实际材料' }).click();
  161 |   const changed = page.getByRole('dialog', { name: '确认实际 A / B 交付' }), old = completion.evaluationSnapshot.sessionSubmission!;
  162 |   await changed.getByLabel(/^实际前序练习 Run/).nth(0).selectOption(old.arithmetic.exerciseRunId!); await changed.getByLabel(/^实际最终自测卷 Run/).nth(0).selectOption(old.arithmetic.finalRunId);
  163 |   await changed.getByLabel(/^实际前序练习 Run/).nth(1).selectOption(old.conditionals.exerciseRunId!); await changed.getByLabel(/^实际最终自测卷 Run/).nth(1).selectOption(old.conditionals.finalRunId);
  164 |   await changed.getByRole('button', { name: '确认交付已有两份作品' }).click(); await expect(page.getByRole('alert').filter({hasText:'两份作品都需要用当前配置'})).toContainText('两份作品都需要用当前配置重新完成第五轮');
  165 |   expect((await (await page.request.get('/__level05/state')).json()).calls).toBe(before); await changed.getByRole('button', { name: '关闭', exact: true }).click();
  166 |   await tab(page, 'Session 会话'); await page.locator('.session-workspace').scrollIntoViewIfNeeded(); await capture(page,'session-long-history'); await page.getByText('完整有效历史与实际请求详情', { exact: true }).click(); const request = page.locator('.session-detail details').filter({ has: page.getByText(/实际模型请求 ·/) }).last(); await request.locator('summary').click(); await request.getByRole('button', { name: '定位内核与代码' }).click(); await expect(page.getByRole('heading', { name: /实际运行内核 ·/ })).toBeVisible(); await expect(page.getByText('LEVEL 05 · 第 5 / 5 轮')).toBeVisible(); await capture(page,'actual-kernel-detail'); await page.getByRole('button', { name: '返回当前草稿（保留会话与教学轮）' }).click(); await tab(page, 'Session 会话');
  167 |   await page.getByRole('button', { name: '全屏工作区', exact: true }).click(); await page.keyboard.press('Escape'); await expect(page.getByRole('button', { name: '全屏工作区', exact: true })).toBeFocused(); await capture(page,'fullscreen-return');
  168 |   await select(page,'B 条件分支学习'); await page.getByRole('button', { name: '删除会话', exact: true }).click(); await page.getByRole('dialog').getByRole('button', { name: '确认删除会话' }).click();
  169 |   const preservedHash=await page.evaluate(async id=>{const db=await new Promise<IDBDatabase>(resolve=>{const r=indexedDB.open('agent-learning-workspace');r.onsuccess=()=>resolve(r.result);});const value=await new Promise<unknown>(resolve=>{const r=db.transaction('completionSnapshots').objectStore('completionSnapshots').get(id);r.onsuccess=()=>resolve(r.result);});db.close();return [...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(value))))].map(byte=>byte.toString(16).padStart(2,'0')).join('');},completion.snapshotId); expect(preservedHash).toBe(completeHash);
  170 |   expect(errors).toEqual([]);
  171 |   await writeFile(`${out}/observations.json`, JSON.stringify({ sourceSnapshotId: source.snapshotId, completion: {snapshotId:completion.snapshotId,evaluationId:completion.evaluationId,archive:'completion.json.gz',bytes:completeBytes.length,sha256:completeHash,arithmeticRun:completion.evaluationSnapshot.sessionSubmission!.arithmetic.finalRunId,conditionalsRun:completion.evaluationSnapshot.sessionSubmission!.conditionals.finalRunId}, calls: before, errors, keyboardWiring: true, screenshotWidths: [1440, 420, 390], deletionPreservedCompletion: true }, null, 2));
  172 | });
  173 | 
  174 | test('actual browser recovery, global lease, stopped queue and write-only save retry', async ({ page, context }) => {
  175 |   test.setTimeout(180000);
  176 |   const source = await open(page);
  177 |   // Fixed precondition for fault tests only. The preceding test constructs this
  178 |   // graph through all five visible rounds; no Run, evidence or grade is seeded.
  179 |   const prepared = await draft(page); prepared.solution = sessionRoundReference(importBuildLoopToSession(source), 5); prepared.editorState.fieldValues.sessionRound = 5;
  180 |   await page.evaluate(async encoded => { const value = JSON.parse(encoded); const db = await new Promise<IDBDatabase>(resolve => { const r = indexedDB.open('agent-learning-workspace'); r.onsuccess = () => resolve(r.result); }); const tx = db.transaction('drafts', 'readwrite'); tx.objectStore('drafts').put(value); await new Promise<void>(resolve => { tx.oncomplete = () => resolve(); }); db.close(); }, JSON.stringify(prepared)); await page.reload();
  181 |   async function bind() {
  182 |     await tab(page, '内核编辑'); await page.getByText('凭据与配置文件', { exact: true }).click();
  183 |     await page.locator('.session-workspace input[type=file]').setInputFiles({ name: 'explicit-test-credentials.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ configVersion: '1.0.0', connections: [{ bindingId: 'model', endpoint: 'https://api.deepseek.com', model: 'deepseek-v4-flash', options: {}, secret: 'explicit-test-browser-file-key' }] })) });
  184 |     await expect(page.getByText('已读取凭据文件并重新绑定当前后端会话。')).toBeVisible(); await tab(page, 'Session 会话');
  185 |   }
  186 |   await bind(); await create(page, '故障 A', 'arithmetic'); await create(page, '查看 B', 'conditionals'); await select(page, '故障 A');
  187 |   await page.request.post('/__level05/plan', { data: { topic: 'arithmetic', round: 2, hold: true } });
  188 |   const count = (await (await page.request.get('/__level05/state')).json()).calls;
  189 |   await page.getByRole('button', { name: '提交并启动当前任务', exact: true }).click(); await expect.poll(async () => (await (await page.request.get('/__level05/state')).json()).calls).toBe(count + 1);
  190 |   await page.getByRole('textbox', { name: '后续任务文本' }).fill('刷新后必须暂停的后续任务'); await page.getByRole('button', { name: '加入后续队列', exact: true }).click();
  191 |   const first = await stored(page, 'sessionRuns');
  192 |   await select(page, '查看 B'); await expect(page.locator('.session-status')).toContainText('故障 A'); await expect(page.getByRole('button', { name: '提交并启动当前任务', exact: true })).toBeDisabled();
  193 |   await tab(page, '内核编辑'); await expect(page.getByLabel('模型名称', { exact: true })).toBeDisabled();
  194 |   await page.getByRole('button', { name: '课程目录', exact: true }).click(); await page.getByRole('button', { name: /01.*连接模型/ }).click(); await expect(page.locator('.legacy-session-lock')).toHaveAttribute('disabled', ''); await expect(page.locator('.legacy-session-lock input').first()).toBeDisabled();
  195 |   await page.getByRole('button', { name: '查看活动会话' }).click(); await page.reload();
  196 |   await expect(page.locator('.session-status')).toContainText('连接代次 2'); await tab(page, 'Session 会话'); await expect(page.locator('.session-main h3').first()).toHaveText('查看 B');
  197 |   expect((await stored(page, 'sessionRuns')).map(value => (value as { runId: string }).runId)).toEqual(first.map(value => (value as { runId: string }).runId));
  198 |   await page.request.post('/__level05/release'); await expect(page.getByRole('button', { name: '停止当前工作区任务' })).not.toBeVisible({ timeout: 30000 }); await select(page, '故障 A');
  199 |   const queued = page.locator('.session-pending').filter({ hasText: '刷新后必须暂停的后续任务' }); await expect(queued).toContainText('暂停待处理');
  200 |   expect((await (await page.request.get('/__level05/state')).json()).calls).toBe(count + 2);
  201 |   await queued.getByRole('button', { name: '编辑此输入' }).click(); await queued.getByRole('textbox', { name: '编辑待处理输入' }).fill('修改后仍不自动派发'); await queued.getByRole('button', { name: '保存输入修改' }).click();
  202 |   await page.locator('.session-pending').filter({ hasText: '修改后仍不自动派发' }).getByRole('button', { name: '撤回', exact: true }).click();
  203 |   await bind();
  204 |   // Fail exactly the durable group transaction. The real coordinator sees the
  205 |   // rejection; the browser must expose unsaved state and never repeat dispatch.
  206 |   await page.evaluate(async () => { const path = '/src/workspace/session-store.ts'; const { IndexedSessionStore } = await import(path); const original = IndexedSessionStore.prototype.persistBundle; IndexedSessionStore.prototype.persistBundle = async function (...args: unknown[]) { IndexedSessionStore.prototype.persistBundle = original; void args; throw new DOMException('explicit browser quota fault', 'QuotaExceededError'); }; });
  207 |   await page.request.post('/__level05/plan', { data: { topic: 'arithmetic', round: 2, hold: true } });
  208 |   await page.getByRole('textbox', { name: '当前任务文本' }).fill('验证只重写保存'); await page.getByRole('button', { name: '提交并启动当前任务', exact: true }).click();
  209 |   await expect.poll(async () => (await (await page.request.get('/__level05/state')).json()).calls).toBe(count + 3);
  210 |   await page.getByRole('textbox', { name: '后续任务文本' }).fill('保存后手动继续'); await page.getByRole('button', { name: '加入后续队列', exact: true }).click(); await page.request.post('/__level05/release');
  211 |   await expect(page.getByRole('button', { name: '仅重试保存已有结果' })).toBeVisible(); await expect(page.locator('.session-status')).toContainText('未保存'); await page.locator('.session-status').scrollIntoViewIfNeeded(); await capture(page,'save-failure');
  212 |   const workspaceId = (await stored(page, 'workspaceIdentity'))[0] as { workspaceId: string }; await expect.poll(() => page.evaluate(async id => (await (await fetch('/api/v1/workspaces/' + encodeURIComponent(id) + '/session-run')).json()).active, workspaceId.workspaceId)).toBeNull();
```