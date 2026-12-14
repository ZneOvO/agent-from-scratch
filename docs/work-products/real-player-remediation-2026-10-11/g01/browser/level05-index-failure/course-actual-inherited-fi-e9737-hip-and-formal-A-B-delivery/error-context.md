# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: course.spec.ts >> actual inherited five rounds, explicit keyboard wires, durable history, cross-session ownership and formal A/B delivery
- Location: tests\integration\level05\e2e\course.spec.ts:166:1

# Error details

```
TypeError: Cannot read properties of undefined (reading 'at')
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
  - status [ref=f2e20]: 作品保存在当前浏览器。清除站点数据会删除本地存档。
  - generic [ref=f2e22]:
    - group
    - region "第五关工作区" [ref=f2e24]:
      - generic [ref=f2e25]:
        - generic [ref=f2e26]:
          - generic [ref=f2e27]: LEVEL 05 · 第 2 / 5 轮
          - heading "会话与运行控制" [level=2] [ref=f2e28]
          - paragraph [ref=f2e29]: 同一内核，独立的算术与条件分支会话。
        - generic [ref=f2e30]:
          - button "课程目录" [ref=f2e31] [cursor=pointer]
          - button "全屏工作区" [ref=f2e32] [cursor=pointer]
      - status [ref=f2e33]:
        - text: 正在运行 · 活动归属：A 算术学习 · 草稿已保存
        - generic [ref=f2e34]: · Run run-e0ae1a92-1495-49a8-9425-d70760fe829f · 连接代次 1
      - generic [ref=f2e35]:
        - button "停止当前工作区任务" [ref=f2e36] [cursor=pointer]
        - button "恢复连接与已保存会话" [ref=f2e37] [cursor=pointer]
        - generic [ref=f2e38]: 刷新可接回原 Run，预算不重置；排队任务保持暂停。
      - tablist "第五关入口" [ref=f2e39]:
        - tab "五轮教学" [ref=f2e40] [cursor=pointer]
        - tab "内核编辑" [ref=f2e41] [cursor=pointer]
        - tab "Session 会话" [selected] [ref=f2e42] [cursor=pointer]
        - tab "作品与交付" [ref=f2e43] [cursor=pointer]
      - generic [ref=f2e44]:
        - complementary [ref=f2e45]:
          - heading "独立会话" [level=3] [ref=f2e46]
          - button "B 条件分支学习 · 条件分支" [ref=f2e47] [cursor=pointer]:
            - text: B 条件分支学习
            - generic [ref=f2e48]: · 条件分支
          - button "A 算术学习 · 算术 · 正在执行" [pressed] [ref=f2e49] [cursor=pointer]:
            - text: A 算术学习
            - generic [ref=f2e50]: · 算术 · 正在执行
          - button "新建会话" [ref=f2e51] [cursor=pointer]
        - generic [ref=f2e52]:
          - generic [ref=f2e53]:
            - heading "A 算术学习" [level=3] [ref=f2e54]
            - generic [ref=f2e55]:
              - button "改名" [disabled] [ref=f2e56]
              - button "删除会话" [disabled] [ref=f2e57]
              - button "返回内核" [ref=f2e58] [cursor=pointer]
          - paragraph [ref=f2e59]: 完整历史 0 组 · 保存 revision 1
          - generic "真实保存的聊天" [ref=f2e60]:
            - paragraph [ref=f2e61]: 这里还没有保存的对话。输入账本不等于有效历史。
          - region "当前 Run 实时观察" [ref=f2e62]:
            - paragraph [ref=f2e63]: 运行轨迹已保存 · 观察文本尚未等同于有效历史
            - generic [ref=f2e64]:
              - generic [ref=f2e65]:
                - generic [ref=f2e66]: 模型回复 · 正在生成
                - button "查看原文" [ref=f2e67] [cursor=pointer]
              - region "模型回复"
          - generic [ref=f2e69]:
            - generic [ref=f2e70]:
              - text: 当前任务
              - textbox "当前任务文本" [ref=f2e71]:
                - /placeholder: 先写学习意图，或打开可编辑模板
            - button "查看与编辑当前任务模板" [ref=f2e72] [cursor=pointer]
            - generic [ref=f2e73]: 0 / 2000 字符
            - generic [ref=f2e74]:
              - button "准备输入（不启动）" [disabled] [ref=f2e75]
              - button "提交并启动当前任务" [disabled] [ref=f2e76]
          - paragraph [ref=f2e77]: 每会话最多 3 条待处理补充、3 项未开始后续任务；每次手动启动后最多自动接续 3 项。
          - region "输入操作账本" [ref=f2e78]:
            - heading "输入与暂停待办" [level=4] [ref=f2e79]
            - article [ref=f2e80]:
              - paragraph [ref=f2e81]: 请使用 read_webpage 读取 https://docs.python.org/3/tutorial/introduction.html，为我整理 Python 算术学习笔记，说明资料来源。 保留我已填写的文字
              - generic [ref=f2e82]: 当前任务 · 手动输入 · 暂停待处理 · 需手动选择继续
              - generic [ref=f2e83]:
                - button "编辑此输入" [disabled] [ref=f2e84]
                - button "撤回" [disabled] [ref=f2e85]
            - article [ref=f2e86]:
              - paragraph [ref=f2e87]: 请使用 read_webpage 读取 https://docs.python.org/3/tutorial/introduction.html，为我整理 Python 算术学习笔记，说明资料来源。
              - generic [ref=f2e88]: 当前任务 · 手动输入 · 已消费 · 尚未实际发出
          - group [ref=f2e89]:
            - generic "完整有效历史与实际请求详情" [ref=f2e90] [cursor=pointer]
```

# Test source

```ts
  50  |       const start = Date.now(), signal = init?.signal;
  51  |       const describe = (value: unknown) => value instanceof Error ? { name: value.name, message: value.message, stack: value.stack } : String(value);
  52  |       const record = (event: string, detail: object = {}) => console.log('DELIVERY_TRACE ' + JSON.stringify({ event, at: Date.now(), elapsedMs: Date.now() - start, ...detail }));
  53  |       signal?.addEventListener('abort', () => record('abort', { reason: describe(signal.reason) }), { once: true });
  54  |       record('fetch-start');
  55  |       try { const response = await original.apply(this, args); record('fetch-response', { status: response.status }); return response; }
  56  |       catch (error) { record('fetch-error', { error: describe(error), aborted: signal?.aborted, reason: describe(signal?.reason) }); throw error; }
  57  |     };
  58  |   });
  59  | });
  60  | test.afterEach(async ({ page }, info) => {
  61  |   if (!process.env.LEVEL05_DIAGNOSE_DELIVERY) return;
  62  |   await mkdir(out, { recursive: true });
  63  |   // Preserve the forensic state before interacting with a possibly modal UI.
  64  |   await writeFile(out + '/delivery-diagnostics.json', JSON.stringify(diagnosticEvents, null, 2));
  65  |   await writeFile(out + '/final-storage.json.gz', gzipSync(JSON.stringify(await page.context().storageState({ indexedDB: true }))));
  66  |   if (info.status !== info.expectedStatus) {
  67  |     const dialog = page.getByRole('dialog', { name: '确认实际 A / B 交付' });
  68  |     if (await dialog.isVisible()) await dialog.getByRole('button', { name: '关闭', exact: true }).click();
  69  |     for (const summary of await page.locator('details > summary').filter({ hasText: '查看技术详情' }).all()) {
  70  |       if (await summary.isVisible() && !(await summary.evaluate(element => element.parentElement?.hasAttribute('open')))) await summary.click();
  71  |     }
  72  |     await page.screenshot({ path: out + '/failure-technical.png', fullPage: true });
  73  |     await writeFile(out + '/failure-visible.txt', await page.locator('body').innerText());
  74  |   }
  75  | });
  76  | async function stored(page: Page, table: string) {
  77  |   return page.evaluate(async name => { const db = await new Promise<IDBDatabase>((resolve, reject) => { const r = indexedDB.open('agent-learning-workspace'); r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); }); const values = await new Promise<unknown[]>((resolve, reject) => { const r = db.transaction(name).objectStore(name).getAll(); r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); }); db.close(); return values; }, table);
  78  | }
  79  | const draft = async (page: Page) => DraftSchema.parse((await stored(page, 'drafts')).find(value => (value as { levelId: string }).levelId === 'session-control'));
  80  | async function open(page: Page) {
  81  |   console.log('open fifth'); page.on('response', async response => { if (response.url().includes('/api/v1/') && response.status() >= 400) console.log('HTTP FAILURE', response.url(), response.status(), await response.text()); });
  82  |   await page.goto('/'); await expect(page.getByRole('button', { name: '打开目录', exact: true })).toBeEnabled();
  83  |   await expect(page.getByRole('button', { name: '打开目录' })).toBeEnabled();
  84  |   const source = CompletionSnapshotSchema.parse(await (await page.request.get('/__level05/seed')).json());
  85  |   await page.evaluate(async encoded => { const snapshot = JSON.parse(encoded); const db = await new Promise<IDBDatabase>(resolve => { const r = indexedDB.open('agent-learning-workspace'); r.onsuccess = () => resolve(r.result); }); const tx = db.transaction(['completionSnapshots', 'progress'], 'readwrite'); tx.objectStore('completionSnapshots').put(snapshot); tx.objectStore('progress').put({ levelId: 'build-loop', completedSnapshotIds: [snapshot.snapshotId], acceptedEvaluationIds: [snapshot.evaluationId], unlockedCapabilities: snapshot.rewards, updatedAt: snapshot.createdAt }); await new Promise<void>((resolve, reject) => { tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error); }); db.close(); localStorage.setItem('agent-learning-selected-level', 'build-loop'); }, JSON.stringify(source));
  86  |   await page.reload(); await expect(page.getByRole('region', { name: '通关奖励' })).toHaveAttribute('data-completion', source.snapshotId); await page.getByRole('button', { name: '进入下一关：会话与运行控制', exact: true }).click(); await expect(page.getByRole('region', { name: '第五关工作区' })).toBeVisible();
  87  |   expect((await draft(page)).baseSnapshotId).toBe(source.snapshotId);
  88  |   expect((await draft(page)).solution).toEqual(importBuildLoopToSession(source));
  89  |   return source;
  90  | }
  91  | async function capture(page: Page, name: string, widths = [1440, 420, 390]) { await mkdir(out, {recursive:true}); for (const width of widths) { await page.setViewportSize({width,height:1000}); await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true); await page.screenshot({path:out+'/'+name+'-'+width+'.png'}); } await page.setViewportSize({width:1440,height:1000}); }
  92  | const deliveryEvidence: unknown[] = [];
  93  | async function submitDelivery(page: Page, expected: string) {
  94  |   const dialog=page.getByRole('dialog',{name:'确认实际 A / B 交付'});
  95  |   const response=page.waitForResponse(r=>r.url().endsWith('/api/v1/submissions'),{timeout:30000}), at=Date.now();
  96  |   const button=dialog.getByRole('button',{name:'确认交付已有两份作品'}); await button.focus(); await page.keyboard.press('Enter');
  97  |   const http=await response, headersMs=Date.now()-at, bytes=Number(http.headers()['content-length']);
  98  |   expect(http.status()).toBe(200); await http.finished(); const bodyMs=Date.now()-at;
  99  |   await expect.poll(()=>page.evaluate(()=>(globalThis as unknown as {delivery:{phase:string}}).delivery.phase)).toBe('parsed');
  100 |   const parsed=await page.evaluate(()=>(globalThis as unknown as {delivery:{elapsed:number;report:{status:string}}}).delivery);
  101 |   expect(parsed.report.status).toBe(expected); await expect(dialog).not.toBeVisible(); await expect(page.getByRole('button',{name:'交付评测：确认 A / B 实际材料'})).toBeEnabled();
  102 |   const evidence={bytes,headersMs,bodyMs,parsedMs:parsed.elapsed,durableUiMs:Date.now()-at,report:parsed.report};
  103 |   console.log('actual delivery phases',JSON.stringify(evidence)); deliveryEvidence.push(evidence); await writeFile(out+'/capacity.json',JSON.stringify(deliveryEvidence,null,2));
  104 | }
  105 | async function tab(page: Page, name: string) { await page.getByRole('tab', { name, exact: true }).click(); }
  106 | async function create(page: Page, name: string, topic: string) {
  107 |   await page.getByRole('button', { name: '新建会话', exact: true }).click();
  108 |   const dialog = page.getByRole('dialog', { name: '新建独立会话' });
  109 |   await dialog.getByLabel('会话名称').fill(name); await dialog.getByLabel('主题').selectOption(topic);
  110 |   await dialog.getByRole('button', { name: '确认保存' }).click(); await expect(dialog).not.toBeVisible();
  111 |   await expect(page.locator('.session-main h3').first()).toHaveText(name);
  112 | }
  113 | async function wireRound(page: Page, round: SessionRound) {
  114 |   console.log('wire', round);
  115 |   await tab(page, '内核编辑');
  116 |   const current = await draft(page), solved = sessionRoundReference(SolutionSpecSchema.parse(current.solution), round), scope = sessionRoundScope(solved, round);
  117 |   await tab(page, '五轮教学'); if (process.env.LEVEL07_TEACHING_EVIDENCE && round >= 3) { await capture(page, 'round-'+round+'-ordinary', [1920]); await page.getByText('局部接线例子', { exact: true }).click(); await capture(page, 'round-'+round+'-local', [1920]); } await page.getByRole('button', { name: /帮助 4.*完整参考/ }).click(); if (process.env.LEVEL07_TEACHING_EVIDENCE && round >= 3) await capture(page, 'round-'+round+'-advanced', [1920]);
  118 |   expect(JSON.parse(await page.locator('.session-course details').filter({has:page.getByText('当前实际内核的完整接线参考（只读）',{exact:true})}).locator('pre').innerText())).toEqual(solved); expect((await draft(page)).solution).toEqual(current.solution); await tab(page, '内核编辑');
  119 |   const panel = page.locator('.session-kernel:visible').last();
  120 |   async function wire(from: string, to: string, reference = false) {
  121 |     const source = reference ? panel.getByRole('button', { name: from }).first() : panel.getByRole('button', { name: from, exact: true });
  122 |     const target = panel.getByRole('button', { name: to, exact: true });
  123 |     await expect(source).toBeEnabled(); await source.focus(); await page.keyboard.press('Enter');
  124 |     await expect(source).toHaveAttribute('aria-pressed', 'true'); await expect(target).toBeEnabled();
  125 |     await target.focus(); await page.keyboard.press('Space'); await expect(source).toHaveAttribute('aria-pressed', 'false');
  126 |     await expect(panel.getByRole('checkbox', { name: '更换已有连接' })).toBeEnabled();
  127 |   }
  128 |   for (const node of solved.agents[0]!.flow.nodes) for (const [port, value] of Object.entries(node.inputs)) {
  129 |     const old = current.solution.agents[0]!.flow.nodes.find(n => n.id === node.id)?.inputs[port];
  130 |     if (JSON.stringify(old) === JSON.stringify(value)) continue;
  131 |     if (value.kind === 'output') await wire(`${value.nodeId} output ${value.port}`, `${node.id} input ${port}`);
  132 |     else { const ref = scope.references.find(r => JSON.stringify(r.ref) === JSON.stringify(value)); if (!ref) throw Error(JSON.stringify(value)); await wire(ref.label, `${node.id} input ${port}`, true); }
  133 |   }
  134 |   for (const edge of solved.agents[0]!.flow.edges) if (!current.solution.agents[0]!.flow.edges.some(e => e.from === edge.from && e.exit === edge.exit && e.to === edge.to)) {
  135 |     await wire(`${edge.from} exit ${edge.exit}`, `${edge.to} entry enter`);
  136 |   }
  137 |   await expect.poll(async () => (await draft(page)).solution).toEqual(solved);
  138 | }
  139 | async function select(page: Page, name: string) { await tab(page, 'Session 会话'); await page.locator('.session-list').getByRole('button', { name: new RegExp(name) }).click(); await expect(page.locator('.session-main h3').first()).toHaveText(name); }
  140 | async function run(page: Page, topic: 'arithmetic' | 'conditionals', round: number, preset = false, invalid = false) {
  141 |   console.log('run', round, topic);
  142 |   console.log('browser compiler', await page.evaluate(async encoded => { try { const path = '/src/levels/session/presentation.ts'; const mod = await import(path); const result = mod.compileSessionDraft(JSON.parse(encoded)); return { ok: result.ok, diagnostics: result.diagnostics }; } catch (error) { return String(error); } }, JSON.stringify(await draft(page))));
  143 |   const before = await (await page.request.get('/__level05/state')).json();
  144 |   await page.request.post('/__level05/plan', { data: { topic, round, hold: round >= 4, invalid } });
  145 |   if (!(await page.getByRole('textbox', { name: '当前任务文本' }).inputValue())) await applyTemplate(page, 'initial'); if (round === 4 && !(await page.getByRole('textbox', { name: '补充文本', exact: true }).inputValue())) await applyTemplate(page, 'supplement'); if (round === 5 && !(await page.getByRole('textbox', { name: '后续任务文本' }).inputValue())) await applyTemplate(page, 'followUp');
  146 |   const sentInitial = await page.getByRole('textbox', { name: '当前任务文本' }).inputValue();
  147 |   if (round >= 4) await page.getByRole('checkbox', { name: /准备教学预设/ }).setChecked(preset);
  148 |   await page.getByRole('button', { name: '提交并启动当前任务', exact: true }).click();
  149 |   await expect.poll(async () => (await (await page.request.get('/__level05/state')).json()).calls).toBeGreaterThan(before.calls);
> 150 |   const firstMessages = (await (await page.request.get('/__level05/state')).json()).requests[before.calls] as {role:string;content:string}[]; expect(firstMessages.at(-1)?.content).toBe(sentInitial); if (round === 4) expect(firstMessages.some(message => message.content === sessionRoundInput(4, topic).supplement)).toBe(false);
      |                                                                                                                                                                    ^ TypeError: Cannot read properties of undefined (reading 'at')
  151 |   if (round >= 4) {
  152 |     if (preset) await expect(page.locator('.session-pending').filter({ hasText: '教学预设' }).last()).toContainText('待处理');
  153 |     else { const add=page.getByRole('button', { name: round === 4 ? '提交补充' : '加入后续队列', exact: true }); await expect(add).toBeEnabled(); await add.focus(); await page.keyboard.press('Enter'); }
  154 |     await page.request.post('/__level05/release');
  155 |   }
  156 |   // The chain has multiple real consumption/save barriers. Each must advance
  157 |   // within the backend's 30s durable window; 30s is not a whole-chain budget.
  158 |   const progress = async () => page.evaluate(async () => { const db=await new Promise<IDBDatabase>(resolve=>{const r=indexedDB.open('agent-learning-workspace');r.onsuccess=()=>resolve(r.result);}); const get=<T,>(name:string)=>new Promise<T[]>(resolve=>{const r=db.transaction(name).objectStore(name).getAll();r.onsuccess=()=>resolve(r.result);}); const leases=await get<{ownerId:string;lease?:{runId:string}}>('workspaceLeases'), runs=await get<{runId:string;response:{state:{status:string;checkpoint?:{checkpointId:string};consumption?:{consumptionId:string}}}}>('sessionRuns'), heads=await get<{revision:number}>('sessionHeads');db.close();const lease=leases[0], state=runs.find(r=>r.runId===lease?.lease?.runId)?.response.state;return JSON.stringify({owner:lease?.ownerId,runId:lease?.lease?.runId,status:state?.status,checkpoint:state?.checkpoint?.checkpointId,consumption:state?.consumption?.consumptionId,revisions:heads.map(h=>h.revision)}); });
  159 |   while (await page.getByRole('button',{name:'停止当前工作区任务'}).isVisible()) { const marker=await progress(), barrierStarted=Date.now(); await expect.poll(async()=>await page.getByRole('button',{name:'停止当前工作区任务'}).isVisible() ? progress() : null,{timeout:30000}).not.toBe(marker); barrierEvidence.push({topic,round,invalid,elapsedMs:Date.now()-barrierStarted,before:JSON.parse(marker),after:JSON.parse(await progress())}); }
  160 |   await writeFile(out+'/barriers.json',JSON.stringify(barrierEvidence,null,2));
  161 |   const currentHeads=(await stored(page,'sessionHeads')) as {reports?:{status:string;createdAt:string}[]}[];
  162 |   expect(currentHeads.flatMap(h=>h.reports??[]).every(report=>report.status==='completed')).toBe(true);
  163 |   await expect(page.locator('.session-status')).toContainText('草稿已保存');
  164 |   await expect(page.locator('.session-status')).toContainText(/空闲|已保存 \/ 暂停待办/); console.log('saved run summary', JSON.stringify((await stored(page, 'sessionHeads')).flatMap(value => (value as { reports?: {runId:string;status:string;error:unknown;calls:{kind:string;status:string}[]}[] }).reports ?? []).map(report => ({runId:report.runId,status:report.status,error:report.error,calls:report.calls.map(call=>({kind:call.kind,status:call.status}))}))));
  165 | }
  166 | test('actual inherited five rounds, explicit keyboard wires, durable history, cross-session ownership and formal A/B delivery', async ({ page }) => {
  167 |   test.setTimeout(420000); await mkdir(out, { recursive: true });
  168 |   const initialCalls = (await (await page.request.get('/__level05/state')).json()).calls;
  169 |   const errors: string[] = []; page.on('pageerror', error => errors.push(error.message));
  170 |   const source = CompletionSnapshotSchema.parse(await (await page.request.get('/__level05/seed')).json());
  171 |   if (process.env.LEVEL05_RESUME_SCENE) { await page.goto('/'); await page.getByRole('button', {name:'建立新会话',exact:true}).click(); await expect(page.getByRole('region',{name:'第五关工作区'})).toBeVisible(); await expect(page.locator('.session-status')).toContainText('已保存 / 暂停待办'); await tab(page,'内核编辑'); await page.getByText('凭据与配置文件',{exact:true}).click(); await page.getByRole('textbox',{name:'API key model'}).fill('explicit-test-only-browser-key'); await page.getByRole('button',{name:'绑定当前会话',exact:true}).click(); } else {
  172 |   await open(page);
  173 |   await page.getByRole('button', { name: '我还不熟悉，逐轮学习' }).click();
  174 |   await tab(page, '内核编辑'); await page.getByText('凭据与配置文件', { exact: true }).click();
  175 |   await page.getByRole('textbox', { name: 'API key model' }).fill('explicit-test-only-browser-key'); await page.getByRole('button', { name: '绑定当前会话', exact: true }).click();
  176 |   await expect(page.getByText('后端会话已绑定。')).toBeVisible();
  177 |   await tab(page, 'Session 会话'); await create(page, 'A 待改名', 'arithmetic'); await applyTemplate(page, 'initial'); await page.getByRole('button', { name: '准备输入（不启动）', exact: true }).click();
  178 |   await page.getByRole('button',{name:'改名',exact:true}).click(); await page.getByRole('dialog').getByLabel('会话名称').fill('A 算术学习'); await page.getByRole('dialog').getByRole('button',{name:'确认保存'}).click(); await expect(page.getByRole('dialog')).not.toBeVisible();
  179 |   await create(page, 'B 条件分支学习', 'conditionals'); await applyTemplate(page, 'initial'); await page.getByRole('button', { name: '准备输入（不启动）', exact: true }).click();
  180 |   expect((await (await page.request.get('/__level05/state')).json()).calls).toBe(initialCalls);
  181 |   for (const round of [2, 3, 4, 5] as const) {
  182 |     await tab(page, '五轮教学'); await page.getByRole('button', { name: `进入第 ${round} 轮，显式连接新能力` }).click();
  183 |     const missing = structuredClone((await draft(page)).solution); await page.reload();
  184 |     await expect(page.getByRole('region', { name: '第五关工作区' })).toBeVisible(); expect((await draft(page)).solution).toEqual(missing);
  185 |     await wireRound(page, round);
  186 |     // Reload intentionally clears in-memory credentials. Existing configuration and input history remain.
  187 |     await page.getByText('凭据与配置文件', { exact: true }).click(); await page.getByRole('textbox', { name: 'API key model' }).fill('explicit-test-only-browser-key'); await page.getByRole('button', { name: '绑定当前会话', exact: true }).click(); await expect(page.getByText('后端会话已绑定。')).toBeVisible();
  188 |     for (const topic of ['arithmetic', 'conditionals'] as const) { await select(page, topic === 'arithmetic' ? 'A 算术学习' : 'B 条件分支学习'); await run(page, topic, round, round === 4); }
  189 |     if (round === 3) {
  190 |       const actual = await (await page.request.get('/__level05/state')).json();
  191 |       expect(actual.requests.at(-1).some((message: { content: string }) => message.content?.includes('conditionals 实际保存的笔记'))).toBe(true);
  192 |     }
  193 |   }
  194 |   }
  195 |   if (process.env.LEVEL05_RETAIN_SCENE && !process.env.LEVEL05_RESUME_SCENE) await writeFile('test-results/level05-scene/storage.json.gz', gzipSync(JSON.stringify(await page.context().storageState({ indexedDB: true }))));
  196 |   await page.evaluate(async diagnose => { const path='/src/api/session-client.ts'; const {HttpSessionApiClient}=await import(path); const original=HttpSessionApiClient.prototype.submitWorks; HttpSessionApiClient.prototype.submitWorks=async function(...args: unknown[]) { const start=Date.now(); (globalThis as unknown as { delivery: unknown }).delivery={phase:'requested',start}; try { const response=await original.apply(this,args); (globalThis as unknown as { delivery: unknown }).delivery={phase:'parsed',elapsed:Date.now()-start,report:response.report}; return response; } catch(error) { if (diagnose) console.log('DELIVERY_TRACE '+JSON.stringify({event:'submitWorks-error',at:Date.now(),elapsedMs:Date.now()-start,error:error instanceof Error ? {name:error.name,message:error.message,stack:error.stack} : String(error)})); throw error; } }; }, !!process.env.LEVEL05_DIAGNOSE_DELIVERY);
  197 |   await tab(page, '作品与交付'); await page.getByRole('button', { name: '交付评测：确认 A / B 实际材料' }).click();
  198 |   const dialog = page.getByRole('dialog', { name: '确认实际 A / B 交付' }); await expect(dialog).toBeVisible();
  199 |   let before = (await (await page.request.get('/__level05/state')).json()).calls;
  200 |   await capture(page, 'delivery-confirmation'); await submitDelivery(page,'passed'); await expect(page.getByRole('heading',{name:'两份作品通过'})).toBeVisible();
  201 |   expect((await (await page.request.get('/__level05/state')).json()).calls).toBe(before);
  202 |   const completion = CompletionSnapshotSchema.parse((await stored(page, 'completionSnapshots')).find(value => (value as { levelId: string }).levelId === 'session-control'));
  203 |   expect(completion.evaluationSnapshot.sessionSubmission?.arithmetic.finalRunId).toBeTruthy();
  204 |   expect(completion.evaluationSnapshot.bindings).toEqual(source.evaluationSnapshot.bindings);
  205 |   const completeBytes=Buffer.from(JSON.stringify(completion)), completeHash=createHash('sha256').update(completeBytes).digest('hex'); await writeFile(out+'/completion.json.gz',gzipSync(completeBytes));
  206 |   for (const invalid of [true, false]) {
  207 |     await select(page, 'A 算术学习'); await run(page, 'arithmetic', 5, false, invalid);
  208 |     await tab(page, '作品与交付'); if (invalid) await expect(page.getByRole('alert').filter({ hasText: /JSON/ }).first()).toBeVisible();
  209 |     await page.getByRole('button', { name: '交付评测：确认 A / B 实际材料' }).click(); await submitDelivery(page,invalid ? 'not_passed' : 'passed');
  210 |     await expect(page.getByRole('heading', { name: invalid ? '作品尚未通过' : '两份作品通过', exact: true })).toBeVisible();
  211 |     const finalRunId = await page.evaluate(async () => { const id=(globalThis as unknown as {delivery:{report:{submissionId:string}}}).delivery.report.submissionId; const db=await new Promise<IDBDatabase>(resolve=>{const r=indexedDB.open('agent-learning-workspace');r.onsuccess=()=>resolve(r.result);}); const result=await new Promise<string>(resolve=>{const r=db.transaction('sessionSubmissions').objectStore('sessionSubmissions').get(id);r.onsuccess=()=>resolve(r.result.snapshot.conditionals.finalRunId);});db.close();return result;});
  212 |     expect(finalRunId).toBe(completion.evaluationSnapshot.sessionSubmission!.conditionals.finalRunId);
  213 |   }
  214 |   await page.getByText('展开实际通过的会话内核奖励',{exact:true}).click(); await page.getByRole('button',{name:/展开实际组件/}).click(); await expect(page.getByText(/实际组件 .*只读展开/)).toBeVisible(); await page.getByText('展开实际通过的会话内核奖励',{exact:true}).click();
  215 |   for (const [name, topic] of [['A 算术学习','arithmetic'],['B 条件分支学习','conditionals']]) {
  216 |     await select(page,name!); await tab(page,'作品与交付');
  217 |     if (process.env.LEVEL07_TEACHING_EVIDENCE) { await expect(page.getByRole('heading',{name:topic === 'arithmetic' ? '算术练习' : '条件分支练习',exact:true})).toBeVisible(); await expect(page.getByRole('heading',{name:topic === 'arithmetic' ? '算术最终自测卷' : '条件分支最终自测卷',exact:true})).toBeVisible(); await capture(page,'artifacts-'+topic,[1920]); await page.getByRole('button',{name:'全屏工作区',exact:true}).click(); await capture(page,'artifacts-fullscreen-'+topic,[1920]); await page.keyboard.press('Escape'); }
  218 |     await page.evaluate(()=>{window.print=()=>undefined;});
  219 |     await page.getByRole('button',{name:'打印本卷（题目与答案分区）'}).last().click();
  220 |     await expect(page.locator('.print-selected .answers')).toHaveAttribute('open','');
  221 |     const pdf=await page.pdf({path:out+'/paper-'+topic+'.pdf',format:'A4',printBackground:true});
  222 |     const pages=(pdf.toString('latin1').match(/\/Type \/Page\b/g)??[]).length; expect(pages).toBeGreaterThanOrEqual(2); expect(pages).toBeLessThanOrEqual(6);
  223 |     await page.evaluate(()=>window.dispatchEvent(new Event('afterprint'))); await expect(page.locator('.print-selected')).toHaveCount(0);
  224 |   }
  225 |   before = (await (await page.request.get('/__level05/state')).json()).calls;
  226 |   for (const width of [1440, 420, 390]) { await page.setViewportSize({ width, height: 1000 }); await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true); await page.screenshot({ path: `${out}/delivery-${width}.png`, fullPage: true }); }
  227 |   await page.setViewportSize({ width: 1440, height: 1000 });
  228 |   await tab(page, '内核编辑'); await page.getByLabel('本次模型调用上限').selectOption('7');
  229 |   await tab(page, '作品与交付'); await page.getByRole('button', { name: '交付评测：确认 A / B 实际材料' }).click();
  230 |   const changed = page.getByRole('dialog', { name: '确认实际 A / B 交付' }), old = completion.evaluationSnapshot.sessionSubmission!;
  231 |   await changed.getByLabel(/^实际前序练习 Run/).nth(0).selectOption(old.arithmetic.exerciseRunId!); await changed.getByLabel(/^实际最终自测卷 Run/).nth(0).selectOption(old.arithmetic.finalRunId);
  232 |   await changed.getByLabel(/^实际前序练习 Run/).nth(1).selectOption(old.conditionals.exerciseRunId!); await changed.getByLabel(/^实际最终自测卷 Run/).nth(1).selectOption(old.conditionals.finalRunId);
  233 |   await changed.getByRole('button', { name: '确认交付已有两份作品' }).click(); await expect(page.getByRole('alert').filter({hasText:'两份作品都需要用当前配置'})).toContainText('两份作品都需要用当前配置重新完成第五轮');
  234 |   expect((await (await page.request.get('/__level05/state')).json()).calls).toBe(before); await changed.getByRole('button', { name: '关闭', exact: true }).click();
  235 |   await tab(page, 'Session 会话'); await page.locator('.session-workspace').scrollIntoViewIfNeeded(); await capture(page,'session-long-history'); await page.getByText('完整有效历史与实际请求详情', { exact: true }).click(); const request = page.locator('.session-detail details').filter({ has: page.getByText(/实际模型请求 ·/) }).last(); await request.locator('summary').first().click(); if (process.env.LEVEL07_TEACHING_EVIDENCE) { await expect(request.locator('.captured-request')).toBeVisible(); await capture(page,'captured-actual-messages',[1920]); } await request.getByRole('button', { name: '定位内核与代码' }).click(); await expect(page.getByRole('heading', { name: /实际运行内核 ·/ })).toBeVisible(); await expect(page.getByText('LEVEL 05 · 第 5 / 5 轮')).toBeVisible(); await capture(page,'actual-kernel-detail'); await page.getByRole('button', { name: '返回当前草稿（保留会话与教学轮）' }).click(); await tab(page, 'Session 会话');
  236 |   await page.getByRole('button', { name: '全屏工作区', exact: true }).click(); await page.keyboard.press('Escape'); await expect(page.getByRole('button', { name: '全屏工作区', exact: true })).toBeFocused(); await capture(page,'fullscreen-return');
  237 |   await select(page,'B 条件分支学习'); await page.getByRole('button', { name: '删除会话', exact: true }).click(); await page.getByRole('dialog').getByRole('button', { name: '确认删除会话' }).click();
  238 |   const preservedHash=await page.evaluate(async id=>{const db=await new Promise<IDBDatabase>(resolve=>{const r=indexedDB.open('agent-learning-workspace');r.onsuccess=()=>resolve(r.result);});const value=await new Promise<unknown>(resolve=>{const r=db.transaction('completionSnapshots').objectStore('completionSnapshots').get(id);r.onsuccess=()=>resolve(r.result);});db.close();return [...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(value))))].map(byte=>byte.toString(16).padStart(2,'0')).join('');},completion.snapshotId); expect(preservedHash).toBe(completeHash);
  239 |   expect(errors).toEqual([]);
  240 |   if (process.env.LEVEL07_TEACHING_EVIDENCE) await writeFile(out+'/teaching-templates.json',JSON.stringify({ templates:teachingEvidence, actualRequests:(await (await page.request.get('/__level05/state')).json()).requests.map((messages: {role:string;content:string}[]) => messages.map(message => ({role:message.role,sha256:createHash('sha256').update(JSON.stringify(message)).digest('hex'),contentCodePoints:[...(message.content ?? '')].length}))), oldCompletionShaPreserved:preservedHash===completeHash, realCalls:0 },null,2));
  241 |   await writeFile(`${out}/observations.json`, JSON.stringify({ sourceSnapshotId: source.snapshotId, completion: {snapshotId:completion.snapshotId,evaluationId:completion.evaluationId,archive:'completion.json.gz',bytes:completeBytes.length,sha256:completeHash,arithmeticRun:completion.evaluationSnapshot.sessionSubmission!.arithmetic.finalRunId,conditionalsRun:completion.evaluationSnapshot.sessionSubmission!.conditionals.finalRunId}, calls: before, errors, keyboardWiring: true, screenshotWidths: [1440, 420, 390], deletionPreservedCompletion: true }, null, 2));
  242 | });
  243 | 
  244 | test('actual browser recovery, global lease, stopped queue and write-only save retry', async ({ page, context }) => {
  245 |   test.setTimeout(180000);
  246 |   const source = await open(page);
  247 |   // Fixed precondition for fault tests only. The preceding test constructs this
  248 |   // graph through all five visible rounds; no Run, evidence or grade is seeded.
  249 |   const prepared = await draft(page); prepared.solution = sessionRoundReference(importBuildLoopToSession(source), 5); prepared.editorState.fieldValues.sessionRound = 5;
  250 |   await page.evaluate(async encoded => { const value = JSON.parse(encoded); const db = await new Promise<IDBDatabase>(resolve => { const r = indexedDB.open('agent-learning-workspace'); r.onsuccess = () => resolve(r.result); }); const tx = db.transaction('drafts', 'readwrite'); tx.objectStore('drafts').put(value); await new Promise<void>(resolve => { tx.oncomplete = () => resolve(); }); db.close(); }, JSON.stringify(prepared)); await page.reload();
```