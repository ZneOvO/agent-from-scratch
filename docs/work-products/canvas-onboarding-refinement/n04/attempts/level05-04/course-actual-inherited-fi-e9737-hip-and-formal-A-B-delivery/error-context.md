# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: course.spec.ts >> actual inherited five rounds, explicit keyboard wires, durable history, cross-session ownership and formal A/B delivery
- Location: tests\integration\level05\e2e\course.spec.ts:170:1

# Error details

```
Error: expect(locator).toBeEnabled() failed

Locator:  locator('.session-kernel:visible').last().getByRole('button', { name: 'session-take-tool output messages', exact: true })
Expected: enabled
Received: disabled
Timeout:  15000ms

Call log:
  - Expect "toBeEnabled" locator('.session-kernel:visible').last().getByRole('button', { name: 'session-take-tool output messages', exact: true }) with timeout 15000ms
  - waiting for locator('.session-kernel:visible').last().getByRole('button', { name: 'session-take-tool output messages', exact: true })
    33 × locator resolved to <button disabled type="button" aria-pressed="false" class="loop-port output " aria-label="session-take-tool output messages">…</button>
       - unexpected value "disabled"

```

```yaml
- button "session-take-tool output messages" [disabled]: 历史消息 messages · messages
```

# Test source

```ts
  26  |   }
  27  |   await dialog.getByRole('button', { name: '应用到空白草稿', exact: true }).click(); await expect(input).toHaveValue(original);
  28  |   if (process.env.LEVEL07_TEACHING_EVIDENCE && teachingEvidence.length === 0) {
  29  |     await input.fill(original + '\n保留我已填写的文字'); const own = await input.inputValue();
  30  |     await page.getByRole('button', { name: '查看与编辑' + names[kind] + '模板', exact: true }).click();
  31  |     await expect(page.getByRole('button', { name: '应用到空白草稿', exact: true })).toBeDisabled();
  32  |     await page.getByRole('button', { name: '取消模板编辑' }).click(); await expect(input).toHaveValue(own);
  33  |   }
  34  |   const after = await (await page.request.get('/__level05/state')).json();
  35  |   expect(after.calls).toBe(before.calls); expect(after.tools.length).toBe(before.tools.length); expect(JSON.stringify(await draft(page))).toBe(beforeDraft);
  36  |   teachingEvidence.push({ kind, text: await input.inputValue(), modelDelta: after.calls - before.calls, toolDelta: after.tools.length - before.tools.length, graphAndSystemUnchanged: true });
  37  | }
  38  | 
  39  | const out = process.env.LEVEL05_EVIDENCE_DIR ?? 'docs/work-products/level-05-session-control/n06/browser';
  40  | const diagnosticEvents: unknown[] = [];
  41  | test.beforeEach(async ({ page }) => {
  42  |   if (!process.env.LEVEL05_DIAGNOSE_DELIVERY) return;
  43  |   const record = (event: unknown) => { diagnosticEvents.push(event); console.log('DELIVERY_DIAGNOSTIC', JSON.stringify(event)); };
  44  |   page.on('console', message => { if (message.text().startsWith('DELIVERY_TRACE ')) record(JSON.parse(message.text().slice(15))); });
  45  |   page.on('request', request => { if (request.url().endsWith('/api/v1/submissions')) { const body = request.postDataJSON(); record({ event: 'request', at: Date.now(), commandId: body.commandId ?? null, submissionId: body.submissionId ?? null }); } });
  46  |   page.on('requestfailed', request => { if (request.url().endsWith('/api/v1/submissions')) record({ event: 'requestfailed', at: Date.now(), error: request.failure() }); });
  47  |   page.on('response', response => { if (response.url().endsWith('/api/v1/submissions')) record({ event: 'response', at: Date.now(), status: response.status(), bytes: response.headers()['content-length'] }); });
  48  |   await page.addInitScript(() => {
  49  |     const original = globalThis.fetch;
  50  |     globalThis.fetch = async function (...args) {
  51  |       const [input, init] = args, url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  52  |       if (!url.endsWith('/api/v1/submissions')) return original.apply(this, args);
  53  |       const start = Date.now(), signal = init?.signal;
  54  |       const describe = (value: unknown) => value instanceof Error ? { name: value.name, message: value.message, stack: value.stack } : String(value);
  55  |       const record = (event: string, detail: object = {}) => console.log('DELIVERY_TRACE ' + JSON.stringify({ event, at: Date.now(), elapsedMs: Date.now() - start, ...detail }));
  56  |       signal?.addEventListener('abort', () => record('abort', { reason: describe(signal.reason) }), { once: true });
  57  |       record('fetch-start');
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
> 126 |     try { await expect(source).toBeEnabled(); } catch(e) { await mkdir(out,{recursive:true}); await writeFile(out+'/wire-disabled-dom.html',await page.content()); await writeFile(out+'/wire-disabled-state.json',JSON.stringify({from,to,round,draft:await draft(page),url:page.url(),body:await page.locator('body').innerText(),state:await page.evaluate(()=>({x:scrollX,y:scrollY,width:document.documentElement.scrollWidth,height:document.documentElement.scrollHeight}))},null,2)); throw e; } await source.focus(); await page.keyboard.press('Enter');
      |                                ^ Error: expect(locator).toBeEnabled() failed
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
  158 |     await page.request.post('/__level05/release');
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
  171 |   test.setTimeout(420000); await mkdir(out, { recursive: true });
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
```