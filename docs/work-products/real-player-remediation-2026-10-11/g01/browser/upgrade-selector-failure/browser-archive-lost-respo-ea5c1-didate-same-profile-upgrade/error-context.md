# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: browser.spec.ts >> archive lost-response baseline fault or candidate same-profile upgrade
- Location: docs\work-products\real-player-remediation-2026-10-11\g01\replay\browser.spec.ts:120:1

# Error details

```
Error: expect(locator).toBeVisible() failed

Locator: getByRole('button', { name: '重新查询会话状态', exact: true })
Expected: visible
Error: strict mode violation: getByRole('button', { name: '重新查询会话状态', exact: true }) resolved to 2 elements:
    1) <button>重新查询会话状态</button> aka getByRole('alert').filter({ hasText: '连接或响应未获确认，远端操作可能已经完成。 输入操作请查询原结果；运行状态请重新查询，不要重复启动或投递。重新查询会话状态' }).getByRole('button')
    2) <button>重新查询会话状态</button> aka getByRole('alert', { name: '会话操作反馈' }).getByRole('button', { name: '重新查询会话状态' })

Call log:
  - Expect "toBeVisible" getByRole('button', { name: '重新查询会话状态', exact: true }) with timeout 25000ms
  - waiting for getByRole('button', { name: '重新查询会话状态', exact: true })

```

# Page snapshot

```yaml
- main [ref=e3]:
  - generic [ref=e4]:
    - generic [ref=e9]:
      - heading "从零开始的 Agent 学习" [level=1] [ref=e10]
      - generic [ref=e11]: 当前关卡：会话与运行控制
    - generic [ref=e12]:
      - button "打开目录" [ref=e13] [cursor=pointer]
      - button "收起日志" [expanded] [ref=e16] [cursor=pointer]
      - generic [ref=e19]: v0.3.0
  - status [ref=e20]: 作品保存在当前浏览器。清除站点数据会删除本地存档。
  - status [ref=e21]: 会话恢复：核验并恢复已保存档案。上次恢复未完成，工作区仍保持锁定。
  - alert [ref=e22]:
    - paragraph [ref=e23]: 连接或响应未获确认，远端操作可能已经完成。 输入操作请查询原结果；运行状态请重新查询，不要重复启动或投递。
    - button "重新查询会话状态" [ref=e24] [cursor=pointer]
  - generic [ref=e26]:
    - group
    - region "第五关工作区" [ref=e28]:
      - generic [ref=e29]:
        - generic [ref=e30]:
          - generic [ref=e31]: LEVEL 05 · 第 5 / 5 轮
          - heading "会话与运行控制" [level=2] [ref=e32]
          - paragraph [ref=e33]: 同一内核，独立的算术与条件分支会话。
        - generic [ref=e34]:
          - button "课程目录" [ref=e35] [cursor=pointer]
          - button "全屏工作区" [ref=e36] [cursor=pointer]
      - status [ref=e37]: 状态待确认，请恢复连接 · 草稿已保存
      - alert "会话操作反馈" [ref=e38]:
        - paragraph [ref=e39]: 连接或响应未获确认，远端操作可能已经完成。
        - paragraph [ref=e40]: 输入操作请查询原结果；运行状态请重新查询，不要重复启动或投递。
        - button "重新查询会话状态" [ref=e41] [cursor=pointer]
        - group [ref=e42]:
          - generic "查看技术详情" [ref=e43] [cursor=pointer]
      - generic [ref=e44]:
        - button "恢复连接与已保存会话" [ref=e45] [cursor=pointer]
        - generic [ref=e46]: 刷新可接回原 Run，预算不重置；排队任务保持暂停。
      - tablist "第五关入口" [ref=e47]:
        - tab "五轮教学" [selected] [ref=e48] [cursor=pointer]
        - tab "内核编辑" [ref=e49] [cursor=pointer]
        - tab "Session 会话" [ref=e50] [cursor=pointer]
        - tab "作品与交付" [ref=e51] [cursor=pointer]
      - generic [ref=e52]:
        - heading "排队下一任务" [level=3] [ref=e53]
        - generic [ref=e54]:
          - paragraph [ref=e55]: 你熟悉多个会话、保存后继续、补充当前任务和排队下一任务的区别吗？可逐轮学习或回查全部教材。
          - button "我还不熟悉，逐轮学习" [disabled] [ref=e56]
          - button "我熟悉，仍按轮验证实际操作" [disabled] [ref=e57]
        - generic [ref=e58]:
          - heading "这轮要学什么" [level=3] [ref=e59]
          - paragraph [ref=e60]: 排队是否开启新 Run？后续任务使用同一会话、独立预算。
          - heading "最小操作" [level=3] [ref=e61]
          - paragraph [ref=e62]: 连接下一任务；启动前序练习，在它运行时另行加入最终自测卷任务。完成 A 与 B 后再确认交付版本。
          - heading "应观察什么" [level=3] [ref=e63]
          - paragraph [ref=e64]: 前序正常结束后，同会话出现新的 Run；新请求包含已保存练习和排队任务。停止、异常或刷新会暂停后续任务，需要手动继续。
          - paragraph [ref=e65]: 前四轮提供教学反馈，不生成通关成绩。第五轮运行结束后还需确认 A/B 实际交付。
        - group [ref=e66]:
          - generic "局部接线例子" [ref=e67] [cursor=pointer]
        - group [ref=e68]:
          - generic "运行前核对 A / B 任务与格式要求" [ref=e69] [cursor=pointer]
        - generic [ref=e70]:
          - generic [ref=e71]: A · 算术学习：待完成
          - generic [ref=e72]: B · 条件分支学习：本轮真实操作已观察
        - generic [ref=e73]:
          - button "连接本轮内核" [ref=e74] [cursor=pointer]
          - button "进入会话操作" [ref=e75] [cursor=pointer]
        - generic [ref=e76]:
          - button "帮助 1 · 定位" [ref=e77] [cursor=pointer]
          - button "帮助 2 · 概念" [ref=e78] [cursor=pointer]
          - button "帮助 3 · 局部示例" [ref=e79] [cursor=pointer]
          - button "帮助 4 · 完整参考" [ref=e80] [cursor=pointer]
```

# Test source

```ts
  36  | async function select(page: Page, name: string) { await tab(page, 'Session 会话'); await page.locator('.session-list').getByRole('button', { name: new RegExp(name) }).click(); await expect(page.locator('.session-main h3').first()).toHaveText(name); }
  37  | async function run(page: Page, topic: 'arithmetic' | 'conditionals', round: number, preset = false, invalid = false) {
  38  |   console.log('run', round, topic);
  39  |   console.log('browser compiler', await page.evaluate(async encoded => { try { const path = '/src/levels/session/presentation.ts'; const mod = await import(path); const result = mod.compileSessionDraft(JSON.parse(encoded)); return { ok: result.ok, diagnostics: result.diagnostics }; } catch (error) { return String(error); } }, JSON.stringify(await draft(page))));
  40  |   const before = await (await page.request.get('/__level05/state')).json();
  41  |   await page.request.post('/__level05/plan', { data: { topic, round, hold: round >= 4, invalid } });
  42  |   const preparedInput = sessionRoundInput(round as SessionRound, topic); if (!(await page.getByRole('textbox', { name: '当前任务文本' }).inputValue())) await page.getByRole('textbox', { name: '当前任务文本' }).fill(preparedInput.initial); if (round === 5 && !(await page.getByRole('textbox', { name: '后续任务文本' }).inputValue())) await page.getByRole('textbox', { name: '后续任务文本' }).fill(preparedInput.followUp);
  43  |   if (round >= 4) await page.getByRole('checkbox', { name: /准备教学预设/ }).setChecked(preset);
  44  |   await page.getByRole('button', { name: '提交并启动当前任务', exact: true }).click();
  45  |   await expect.poll(async () => (await (await page.request.get('/__level05/state')).json()).calls).toBeGreaterThan(before.calls);
  46  |   if (round >= 4) {
  47  |     if (preset) await expect(page.locator('.session-pending').filter({ hasText: 'teachingPreset' }).last()).toContainText('待处理');
  48  |     else { const add=page.getByRole('button', { name: round === 4 ? '提交补充' : '加入后续队列', exact: true }); await expect(add).toBeEnabled(); await add.focus(); await page.keyboard.press('Enter'); }
  49  |     await page.request.post('/__level05/release');
  50  |   }
  51  |   // The chain has multiple real consumption/save barriers. Each must advance
  52  |   // within the backend's 30s durable window; 30s is not a whole-chain budget.
  53  |   const progress = async () => page.evaluate(async () => { const db=await new Promise<IDBDatabase>(resolve=>{const r=indexedDB.open('agent-learning-workspace');r.onsuccess=()=>resolve(r.result);}); const get=<T,>(name:string)=>new Promise<T[]>(resolve=>{const r=db.transaction(name).objectStore(name).getAll();r.onsuccess=()=>resolve(r.result);}); const leases=await get<{ownerId:string;lease?:{runId:string}}>('workspaceLeases'), runs=await get<{runId:string;response:{state:{status:string;checkpoint?:{checkpointId:string};consumption?:{consumptionId:string}}}}>('sessionRuns'), heads=await get<{revision:number}>('sessionHeads');db.close();const lease=leases[0], state=runs.find(r=>r.runId===lease?.lease?.runId)?.response.state;return JSON.stringify({owner:lease?.ownerId,runId:lease?.lease?.runId,status:state?.status,checkpoint:state?.checkpoint?.checkpointId,consumption:state?.consumption?.consumptionId,revisions:heads.map(h=>h.revision)}); });
  54  |   while (await page.getByRole('button',{name:'停止当前工作区任务'}).isVisible()) { const marker=await progress(), barrierStarted=Date.now(); await expect.poll(async()=>await page.getByRole('button',{name:'停止当前工作区任务'}).isVisible() ? progress() : null,{timeout:30000}).not.toBe(marker); barrierEvidence.push({topic,round,invalid,elapsedMs:Date.now()-barrierStarted,before:JSON.parse(marker),after:JSON.parse(await progress())}); }
  55  |   await writeFile(out+'/barriers.json',JSON.stringify(barrierEvidence,null,2));
  56  |   const currentHeads=(await stored(page,'sessionHeads')) as {reports?:{status:string;createdAt:string}[]}[];
  57  |   expect(currentHeads.flatMap(h=>h.reports??[]).every(report=>report.status==='completed')).toBe(true);
  58  |   await expect(page.locator('.session-status')).toContainText('草稿已保存');
  59  |   await expect(page.locator('.session-status')).toContainText(/空闲|已保存 \/ 暂停待办/); console.log('saved run summary', JSON.stringify((await stored(page, 'sessionHeads')).flatMap(value => (value as { reports?: {runId:string;status:string;error:unknown;calls:{kind:string;status:string}[]}[] }).reports ?? []).map(report => ({runId:report.runId,status:report.status,error:report.error,calls:report.calls.map(call=>({kind:call.kind,status:call.status}))}))));
  60  | }
  61  | async function bind(page: Page) {
  62  |   await tab(page, '内核编辑'); await page.getByText('凭据与配置文件', { exact: true }).click();
  63  |   await page.getByRole('textbox', { name: 'API key model' }).fill('explicit-test-only-n01-key');
  64  |   await page.getByRole('button', { name: '绑定当前会话', exact: true }).click(); await expect(page.getByText('后端会话已绑定。')).toBeVisible(); await tab(page, 'Session 会话');
  65  | }
  66  | async function freeze(page: Page, name: string) {
  67  |   await mkdir(out, {recursive:true});
  68  |   await writeFile(`${out}/${name}-storage.json.gz`, gzipSync(JSON.stringify(await page.context().storageState({ indexedDB: true }))));
  69  |   const workspace=(await stored(page,'workspaceIdentity'))[0] as {workspaceId:string}; const remoteResponse=await page.request.get('/api/v1/workspaces/'+workspace.workspaceId+'/session-run',{headers:{origin:'http://127.0.0.1:30905','x-agent-workspace-id':workspace.workspaceId}}); const platformResponse=await page.request.get('/api/v1/session',{headers:{origin:'http://127.0.0.1:30905'}});
  70  |   expect(remoteResponse.status()).toBe(200);expect(platformResponse.status()).toBe(200);
  71  |   const summary = { remote:{status:remoteResponse.status(),body:await remoteResponse.json()},platformSessionId:(await platformResponse.json()).sessionId,url:page.url(), status:await page.locator('.session-status').textContent(), leases:await stored(page,'workspaceLeases'), identities:await stored(page,'workspaceIdentity'), sessions:await stored(page,'agentSessions'), runs:await stored(page,'sessionRuns'), ledger:await (await page.request.get('/__level05/state')).json() };
  72  |   await writeFile(`${out}/${name}-state.json`,JSON.stringify(summary,null,2));
  73  |   await page.screenshot({path:`${out}/${name}.png`}); return summary;
  74  | }
  75  | test('baseline full completed C queue delete reopen chain', async ({page,context}) => {
  76  |   await mkdir(out,{recursive:true}); const source = await open(page);
  77  |   const prepared = await draft(page); prepared.solution = sessionRoundReference(importBuildLoopToSession(source), 5); prepared.editorState.fieldValues.sessionRound = 5;
  78  |   await page.evaluate(async value => { const db=await new Promise<IDBDatabase>(resolve=>{const r=indexedDB.open('agent-learning-workspace');r.onsuccess=()=>resolve(r.result);});const tx=db.transaction('drafts','readwrite');tx.objectStore('drafts').put(value);await new Promise<void>(resolve=>{tx.oncomplete=()=>resolve();});db.close();},prepared); await page.reload(); await bind(page);
  79  |   for (const [name,topic] of [['A retained','arithmetic'],['B retained','conditionals']] as const) { await create(page,name,topic); await run(page,topic,5); }
  80  |   await tab(page,'作品与交付'); await page.getByRole('button',{name:'交付评测：确认 A / B 实际材料'}).click();
  81  |   await page.getByRole('dialog').getByRole('button',{name:'确认交付已有两份作品'}).click(); await expect(page.getByRole('heading',{name:'两份作品通过'})).toBeVisible();
  82  |   await freeze(page,'baseline-ab-passed'); await tab(page,'Session 会话'); await create(page,'C disposable','arithmetic');
  83  |   await page.request.post('/__level05/plan',{data:{topic:'arithmetic',round:3,hold:true}}); await page.getByRole('textbox',{name:'当前任务文本'}).fill('C initial');
  84  |   const initial=(await (await page.request.get('/__level05/state')).json()).calls;
  85  |   await page.getByRole('button',{name:'提交并启动当前任务',exact:true}).click(); await expect.poll(async()=>(await(await page.request.get('/__level05/state')).json()).calls).toBe(initial+1);
  86  |   await page.getByRole('textbox',{name:'后续任务文本'}).fill('C queue after reload'); await page.getByRole('button',{name:'加入后续队列',exact:true}).click(); await page.reload();
  87  |   await expect(page.locator('.session-status')).toContainText('连接代次 2'); await page.request.post('/__level05/release'); await expect(page.getByRole('button',{name:'停止当前工作区任务'})).not.toBeVisible({timeout:30000}); await bind(page); await select(page,'C disposable');
  88  |   const queue=page.locator('.session-pending').filter({hasText:'C queue after reload'}); await queue.getByRole('button',{name:'编辑此输入'}).click(); await queue.getByRole('textbox',{name:'编辑待处理输入'}).fill('C edited queue'); await queue.getByRole('button',{name:'保存输入修改'}).click();
  89  |   await page.locator('.session-pending').filter({hasText:'C edited queue'}).getByRole('button',{name:'预览并手动继续'}).click(); await page.request.post('/__level05/plan',{data:{topic:'arithmetic',round:3}}); await page.getByRole('dialog').getByRole('button',{name:'确认以当前配置手动继续'}).click(); await expect(page.getByRole('button',{name:'停止当前工作区任务'})).not.toBeVisible({timeout:30000});
  90  |   await page.getByRole('button',{name:'改名',exact:true}).click(); await page.getByRole('dialog').getByLabel('会话名称').fill('C completed'); await page.getByRole('dialog').getByRole('button',{name:'确认保存'}).click();
  91  |   await page.getByRole('button',{name:'删除会话',exact:true}).click(); await page.getByRole('dialog').getByRole('button',{name:'关闭',exact:true}).click();
  92  |   await page.getByRole('button',{name:'删除会话',exact:true}).click(); await page.getByRole('dialog').getByRole('button',{name:'确认删除会话'}).click(); await expect(page.getByRole('dialog')).not.toBeVisible(); await expect.poll(async()=> (await stored(page,'agentSessions')).length).toBe(2);
  93  |   await freeze(page,'baseline-after-delete'); const next=await context.newPage(); await page.close(); await next.goto('/'); await expect(next.locator('.session-status')).toBeVisible();
  94  |   await select(next,'A retained'); await select(next,'B retained'); await next.reload(); await expect(next.locator('.session-status')).toContainText(/已保存 \/ 暂停待办|状态待确认|正在重连/);
  95  |   await freeze(next,'baseline-delete-reopened');
  96  |   await expect(next.locator('.session-status')).toContainText('已保存 / 暂停待办',{timeout:30000}); await freeze(next,'baseline-delete-settled'); await next.getByRole('button',{name:'课程目录',exact:true}).click();await next.getByRole('button',{name:/01.*连接模型/}).click();await expect(next.locator('.legacy-session-lock')).not.toHaveAttribute('disabled','');
  97  | });
  98  | 
  99  | test('baseline actual CALL_TIMEOUT then reconnect and refresh freezes legacy fault', async ({browser}) => {
  100 |   const context = await browser.newContext({ storageState: JSON.parse(gunzipSync(await readFile(`${out}/baseline-ab-passed-storage.json.gz`)).toString()), viewport:{width:1920,height:1080} });
  101 |   const page=await context.newPage(); await page.goto('/');
  102 |   await expect(page.getByRole('button',{name:'建立新会话',exact:true})).toBeVisible(); await page.getByRole('button',{name:'建立新会话',exact:true}).click();
  103 |   await expect(page.locator('.session-status')).toContainText('已保存 / 暂停待办'); await bind(page); await select(page,'A retained');
  104 |   await page.request.post('/__level05/timeout-plan'); const before=(await(await page.request.get('/__level05/state')).json()).calls;
  105 |   await page.getByRole('textbox',{name:'当前任务文本'}).fill('N01 controlled genuine 120s CALL_TIMEOUT'); await page.getByRole('button',{name:'提交并启动当前任务',exact:true}).click();
  106 |   await expect.poll(async()=>(await(await page.request.get('/__level05/state')).json()).calls,{timeout:30000}).toBe(before+2);
  107 |   await expect.poll(async()=>JSON.stringify((await stored(page,'sessionRuns')).map((r)=> (r as {response:{report?:{diagnostics:unknown[]}}}).response.report?.diagnostics)),{timeout:150000,intervals:[1000]}).toContain('CALL_TIMEOUT');
  108 |   await page.getByRole('button',{name:'恢复连接与已保存会话'}).click(); await expect(page.getByRole('alert').filter({hasText:'SESSION_RUN_ENDED'}).first()).toBeVisible();
  109 |   await page.reload(); await expect(page.locator('.session-status')).toContainText('状态待确认'); await freeze(page,'baseline-timeout-fault');
  110 |   await page.request.post('/__level05/release'); await page.waitForTimeout(1000); await freeze(page,'baseline-timeout-cleanup-settled');
  111 |   await context.close();
  112 | });
  113 | 
  114 | const protectedTables = ['workspaceIdentity','agentSessions','sessionGroups','sessionInputs','sessionConsumptions','sessionRuns','sessionEvidence','sessionBlobs','sessionSubmissions','completionSnapshots','progress'];
  115 | async function contentHashes(page:Page) {
  116 |   const result:Record<string,{rows:number;sha256:string}>={};
  117 |   for (const table of protectedTables) { const rows=await stored(page,table);result[table]={rows:rows.length,sha256:createHash('sha256').update(JSON.stringify(rows)).digest('hex')}; }
  118 |   return result;
  119 | }
  120 | test('archive lost-response baseline fault or candidate same-profile upgrade', async({browser})=>{
  121 |   const candidate = process.env.N01_CANDIDATE === '1';
  122 |   const sourceName = candidate ? 'baseline-archive-fault' : 'baseline-after-delete';
  123 |   const sourceBytes=await readFile(`${source}/${sourceName}-storage.json.gz`);
  124 |   const context=await browser.newContext({storageState:JSON.parse(gunzipSync(sourceBytes).toString()),viewport:{width:1920,height:1080}});
  125 |   const page=await context.newPage(); let committed=false, first=true; let release!:()=>void; const held=new Promise<void>(resolve=>{release=resolve;});
  126 |   const requests:{url:string;commandId:string;requestSha256:string;status:number;responseBytes:number}[]=[];
  127 |   await page.route(/\/agent-sessions\/[^/]+\/(?:restore|archive-uploads\/[^/]+\/complete)$/, async route=>{
  128 |     const raw=route.request().postData()!, body=JSON.parse(raw); const response=await route.fetch();
  129 |     requests.push({url:route.request().url(),commandId:body.commandId,requestSha256:createHash('sha256').update(raw).digest('hex'),status:response.status(),responseBytes:(await response.body()).length});
  130 |     if(first){first=false;committed=true;await held;}
  131 |     await route.fulfill({response}).catch(()=>undefined);
  132 |   });
  133 |   await page.goto('/'); await expect(page.getByRole('button',{name:'建立新会话',exact:true})).toBeVisible(); await page.getByRole('button',{name:'建立新会话',exact:true}).click();
  134 |   await expect.poll(()=>committed,{timeout:30000}).toBe(true); const hashes=await contentHashes(page);
  135 |   if(candidate){
> 136 |     await expect(page.getByRole('button',{name:'重新查询会话状态',exact:true})).toBeVisible({timeout:25000});
      |                                                                         ^ Error: expect(locator).toBeVisible() failed
  137 |     await expect(page.locator('.session-status')).toContainText('状态待确认'); await freeze(page,'candidate-archive-unknown');
  138 |     await page.getByRole('button',{name:'重新查询会话状态',exact:true}).click(); await expect(page.locator('.session-status')).toContainText('已保存 / 暂停待办',{timeout:30000});
  139 |     expect(await contentHashes(page)).toEqual(hashes); expect((await(await page.request.get('/__level05/state')).json()).calls).toBe(0); await expect(page.locator('.banner')).not.toContainText('SESSION_REQUEST_TIMEOUT');
  140 |     expect(requests[0]!.commandId).toBe(requests[1]!.commandId);
  141 |     await freeze(page,'candidate-archive-recovered');
  142 |     await select(page,'A retained');await select(page,'B retained');
  143 |     await page.getByRole('button',{name:'课程目录',exact:true}).click();await page.getByRole('button',{name:/01.*连接模型/}).click();await expect(page.locator('.legacy-session-lock')).not.toHaveAttribute('disabled','');
  144 |   }else{
  145 |     await page.waitForTimeout(18000); await expect(page.locator('.session-status')).toContainText('正在重连原 Run'); await expect(page.getByRole('button',{name:'恢复连接与已保存会话'})).toBeDisabled();
  146 |     await freeze(page,'baseline-archive-fault');expect((await(await page.request.get('/__level05/state')).json()).calls).toBe(0);
  147 |   }
  148 |   await writeFile(`${out}/${candidate?'candidate':'baseline'}-archive-network.json`,JSON.stringify({sourceSha256:createHash('sha256').update(sourceBytes).digest('hex'),origin:'http://127.0.0.1:30905',fault:'first archive restore commits on server; response deliberately held at Playwright HTTP boundary',requests,hashes,dispatch:0},null,2));
  149 |   release(); if(candidate) await continueLegacy(page, 'archive', out); await context.close();
  150 | });
  151 | 
  152 | test('candidate timeout old profile upgrades with preserved results and no replay', async({browser})=>{
  153 |   test.skip(process.env.N01_CANDIDATE !== '1');
  154 |   const bytes=await readFile(`${source}/baseline-timeout-cleanup-settled-storage.json.gz`);
  155 |   const context=await browser.newContext({storageState:JSON.parse(gunzipSync(bytes).toString()),viewport:{width:1920,height:1080}});
  156 |   const page=await context.newPage();await page.request.post('/__level05/restart');const initialCalls=(await(await page.request.get('/__level05/state')).json()).calls;await page.goto('/');await expect(page.getByRole('button',{name:'建立新会话',exact:true})).toBeVisible(); const before=await contentHashes(page);
  157 |   await page.getByRole('button',{name:'建立新会话',exact:true}).click();await expect(page.locator('.session-status')).toContainText('已保存 / 暂停待办',{timeout:30000});
  158 |   const restored=await contentHashes(page);expect(restored).toEqual(before);expect((await(await page.request.get('/__level05/state')).json()).calls).toBe(initialCalls);
  159 |   const leases=await stored(page,'workspaceLeases');expect(leases).toHaveLength(1);expect(leases[0]).toMatchObject({ownerId:null,agentSessionId:null,commandId:null,lease:null});expect(leases[0]).not.toHaveProperty('startRequest');
  160 |   await freeze(page,'candidate-timeout-recovered');await select(page,'A retained');await select(page,'B retained');
  161 |   await bind(page); await page.request.post('/__level05/plan',{data:{topic:'conditionals',round:3}});await page.getByRole('textbox',{name:'当前任务文本'}).fill('Explicit new task after old timeout recovery');await page.getByRole('button',{name:'提交并启动当前任务',exact:true}).click();await expect.poll(async()=>(await(await page.request.get('/__level05/state')).json()).calls).toBe(initialCalls+1);await expect(page.getByRole('button',{name:'停止当前工作区任务'})).not.toBeVisible({timeout:30000});
  162 |   await page.getByRole('button',{name:'课程目录',exact:true}).click();await page.getByRole('button',{name:/04.*构建循环/}).click();await expect(page.locator('.legacy-session-lock')).not.toHaveAttribute('disabled','');
  163 |   await page.getByRole('button',{name:'打开目录',exact:true}).click();await page.getByRole('button',{name:/01.*连接模型/}).click();await expect(page.locator('.legacy-session-lock')).not.toHaveAttribute('disabled','');
  164 |   await writeFile(`${out}/candidate-timeout-upgrade.json`,JSON.stringify({sourceSha256:createHash('sha256').update(bytes).digest('hex'),before,after:restored,recoveryDispatch:0,explicitNewTaskDispatch:1,leases},null,2));await continueLegacy(page,'timeout',out);await context.close();
  165 | });
  166 | 
```