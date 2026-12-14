# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: course.spec.ts >> actual inherited five rounds, explicit keyboard wires, durable history, cross-session ownership and formal A/B delivery
- Location: tests\integration\level05\e2e\course.spec.ts:99:1

# Error details

```
Error: expect(locator).toContainText(expected) failed

Locator: locator('.session-pending').filter({ hasText: 'teachingPreset' }).last()
Expected substring: "待处理"
Timeout: 15000ms
Error: element(s) not found

Call log:
  - Expect "toContainText" locator('.session-pending').filter({ hasText: 'teachingPreset' }).last() with timeout 15000ms
  - waiting for locator('.session-pending').filter({ hasText: 'teachingPreset' }).last()

```

```yaml
- main:
  - heading "从零开始的 Agent 学习" [level=1]
  - text: 当前关卡：会话与运行控制
  - button "打开目录"
  - button "收起日志" [expanded]
  - text: v0.3.0
  - status: 作品保存在当前浏览器。清除站点数据会删除本地存档。
  - group
  - region "第五关工作区":
    - text: LEVEL 05 · 第 4 / 5 轮
    - heading "会话与运行控制" [level=2]
    - paragraph: 同一内核，独立的算术与条件分支会话。
    - button "课程目录"
    - button "全屏工作区"
    - status: 正在运行 · 活动归属：A 算术学习 · 草稿已保存 · Run run-253acd5e-68b5-46a4-98e3-177ce89556eb · 连接代次 1
    - status: 教学预设已按普通输入协议接受；是否生效以实际 callId 为准。
    - button "停止当前工作区任务"
    - button "恢复连接与已保存会话"
    - text: 刷新可接回原 Run，预算不重置；排队任务保持暂停。
    - tablist "第五关入口":
      - tab "五轮教学"
      - tab "内核编辑"
      - tab "Session 会话" [selected]
      - tab "作品与交付"
    - complementary:
      - heading "独立会话" [level=3]
      - button "B 条件分支学习 · 条件分支"
      - button "A 算术学习 · 算术 · 正在执行" [pressed]
      - button "新建会话"
    - heading "A 算术学习" [level=3]
    - button "改名" [disabled]
    - button "删除会话" [disabled]
    - button "返回内核"
    - paragraph: 完整历史 3 组 · 保存 revision 4
    - article:
      - strong: user
      - paragraph: 使用 read_webpage 读取 https://docs.python.org/3/tutorial/introduction.html，整理算术笔记。
    - article:
      - strong: assistant
      - paragraph: "{\"role\":\"assistant\",\"content\":null,\"tool_calls\":[{\"id\":\"request-4-0\",\"type\":\"function\",\"function\":{\"name\":\"read_webpage\",\"arguments\":\"{\\\"url\\\":\\\"https://docs.python.org/3/tutorial/introduction.html\\\"}\"}}]}"
    - article:
      - strong: tool
      - paragraph: "{\"sourceUrl\":\"https://docs.python.org/3/tutorial/introduction.html\",\"title\":\"Actual tutorial\",\"textContent\":\"Python arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\\n\\nPython arithmetic and conditionals tutorial content.\"}"
    - article:
      - strong: assistant
      - paragraph: arithmetic 实际保存的笔记
    - article:
      - strong: user
      - paragraph: 把刚才的笔记改成速查版，使用本会话已保存的真实资料。
    - article:
      - strong: assistant
      - paragraph: arithmetic 实际保存的笔记
    - region "当前 Run 实时观察":
      - paragraph: 运行轨迹已保存 · 观察文本尚未等同于有效历史
    - text: 当前任务
    - textbox "当前任务文本"
    - text: 0 / 2000 字符
    - button "准备输入（不启动）" [disabled]
    - button "提交并启动当前任务" [disabled]
    - text: 补充当前任务
    - textbox "补充文本"
    - text: 0 / 2000 字符
    - button "提交补充" [disabled]
    - checkbox "准备教学预设：首次真实模型请求发出后，按普通入口提交补充；过晚会保留原文" [checked] [disabled]
    - text: 准备教学预设：首次真实模型请求发出后，按普通入口提交补充；过晚会保留原文
    - paragraph: 每会话最多 3 条待处理补充、3 项未开始后续任务；每次手动启动后最多自动接续 3 项。
    - region "输入操作账本":
      - heading "输入与暂停待办" [level=4]
      - article:
        - paragraph: 使用 read_webpage 读取 https://docs.python.org/3/tutorial/introduction.html，整理算术笔记。
        - text: 当前任务 · 手动输入 · 暂停待处理 · 需手动选择继续
        - button "编辑此输入"
        - button "撤回"
      - article:
        - paragraph: "重新读取 https://docs.python.org/3/tutorial/introduction.html，先整理6个知识点，编写8道算术练习（保留两道公开题）并核对答案来源。补充要求到达后保留4题，kind=\"exercise\"，knowledgePoints 恰有6项。输出完整纯 JSON 对象，顶层只允许 formatVersion/kind/topic/knowledgePoints/questions/answers；formatVersion=\"1.0.0\"，topic=\"arithmetic\"。exercise/self-test 只是 kind 的字符串取值，不是字段名，不要增加 exercise 或 self-test 字段。questions/answers 都直接放在顶层，不能嵌套在其他对象内。questions 恰4个对象，每题含 id/prompt/options；id 是匹配 /^[a-zA-Z0-9][a-zA-Z0-9_-]*$/ 的字符串，最长64；prompt 是非空字符串，最长400。options 恰4个对象，key 为 A–D 各一个，text 为非空字符串，最长80。answers 恰4个对象，每项含 questionId/optionKey/explanation/commonMistake/sourceUrls；questionId 引用对应 id，optionKey 选择该题可见 key；explanation/commonMistake 是非空字符串，最长400/200；sourceUrls 属于每个答案，是1–2项URL字符串数组，每项最长300，只用 https://docs.python.org/3/tutorial/introduction.html（可带fragment）。kind=\"exercise\" 时 knowledgePoints 必填，必须是恰6项非空字符串的数组，每项最长200，不能用对象；kind=\"self-test\" 时 knowledgePoints 可省略，若提供仍须满足同样规则。题干/选项/解析/提醒/知识点长度按Unicode code points，原始JSON最多24000。禁止额外字段、隐藏value、平台 runId 或签名，不用Markdown围栏。公开题原样保留： floor-division: 19 // 4 的结果是什么？ remainder: 19 % 4 的结果是什么？"
        - text: 当前任务 · 手动输入 · 已生效 · call 8e8ea871-bd1b-4560-bf63-c14e395df4ce
      - article:
        - paragraph: 使用 read_webpage 读取 https://docs.python.org/3/tutorial/introduction.html，整理算术笔记。
        - text: 当前任务 · 手动输入 · 已生效 · call c1157a26-8136-4fb9-b90b-d48aa4bfaaae
      - article:
        - paragraph: 改为面向零基础学习者，只保留4道选择题，其中保留任务已公开的两道必保留题，并为每题增加一条常见错误提醒。
        - text: 当前任务补充 · 教学预设 · 已接受 · 待处理
        - button "编辑此输入"
        - button "撤回"
      - article:
        - paragraph: 把刚才的笔记改成速查版，使用本会话已保存的真实资料。
        - text: 当前任务 · 手动输入 · 已生效 · call 436f0945-09ca-4cdf-8417-9a343b1c4b97
    - group: 完整有效历史与实际请求详情
```

# Test source

```ts
  1   | import { test, expect } from '@playwright/test';
  2   | import type { Page } from '@playwright/test';
  3   | import { createHash } from 'node:crypto';
  4   | import { gzipSync } from 'node:zlib';
  5   | import { mkdir, writeFile } from 'node:fs/promises';
  6   | import { CompletionSnapshotSchema, DraftSchema, SolutionSpecSchema, SessionInputSchema } from '@agent-learning/contracts';
  7   | import { importBuildLoopToSession, sessionRoundReference, sessionRoundScope, sessionRoundInput } from '../../../../packages/levels/src';
  8   | import type { SessionRound } from '../../../../packages/levels/src';
  9   | const barrierEvidence: unknown[] = [];
  10  | const out = process.env.LEVEL05_EVIDENCE_DIR ?? 'docs/work-products/level-05-session-control/n06/browser';
  11  | async function stored(page: Page, table: string) {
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
> 85  |     if (preset) await expect(page.locator('.session-pending').filter({ hasText: 'teachingPreset' }).last()).toContainText('待处理');
      |                                                                                                             ^ Error: expect(locator).toContainText(expected) failed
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
  101 |   const initialCalls = (await (await page.request.get('/__level05/state')).json()).calls;
  102 |   const errors: string[] = []; page.on('pageerror', error => errors.push(error.message));
  103 |   const source = CompletionSnapshotSchema.parse(await (await page.request.get('/__level05/seed')).json());
  104 |   if (process.env.LEVEL05_RESUME_SCENE) { await page.goto('/'); await page.getByRole('button', {name:'建立新会话',exact:true}).click(); await expect(page.getByRole('region',{name:'第五关工作区'})).toBeVisible(); await expect(page.locator('.session-status')).toContainText('已保存 / 暂停待办'); await tab(page,'内核编辑'); await page.getByText('凭据与配置文件',{exact:true}).click(); await page.getByRole('textbox',{name:'API key model'}).fill('explicit-test-only-browser-key'); await page.getByRole('button',{name:'绑定当前会话',exact:true}).click(); } else {
  105 |   await open(page);
  106 |   await page.getByRole('button', { name: '我还不熟悉，逐轮学习' }).click();
  107 |   await tab(page, '内核编辑'); await page.getByText('凭据与配置文件', { exact: true }).click();
  108 |   await page.getByRole('textbox', { name: 'API key model' }).fill('explicit-test-only-browser-key'); await page.getByRole('button', { name: '绑定当前会话', exact: true }).click();
  109 |   await expect(page.getByText('后端会话已绑定。')).toBeVisible();
  110 |   await tab(page, 'Session 会话'); await create(page, 'A 待改名', 'arithmetic'); await page.getByRole('button', { name: '准备输入（不启动）', exact: true }).click();
  111 |   await page.getByRole('button',{name:'改名',exact:true}).click(); await page.getByRole('dialog').getByLabel('会话名称').fill('A 算术学习'); await page.getByRole('dialog').getByRole('button',{name:'确认保存'}).click(); await expect(page.getByRole('dialog')).not.toBeVisible();
  112 |   await create(page, 'B 条件分支学习', 'conditionals'); await page.getByRole('button', { name: '准备输入（不启动）', exact: true }).click();
  113 |   expect((await (await page.request.get('/__level05/state')).json()).calls).toBe(initialCalls);
  114 |   for (const round of [2, 3, 4, 5] as const) {
  115 |     await tab(page, '五轮教学'); await page.getByRole('button', { name: `进入第 ${round} 轮，显式连接新能力` }).click();
  116 |     const missing = structuredClone((await draft(page)).solution); await page.reload();
  117 |     await expect(page.getByRole('region', { name: '第五关工作区' })).toBeVisible(); expect((await draft(page)).solution).toEqual(missing);
  118 |     await wireRound(page, round);
  119 |     // Reload intentionally clears in-memory credentials. Existing configuration and input history remain.
  120 |     await page.getByText('凭据与配置文件', { exact: true }).click(); await page.getByRole('textbox', { name: 'API key model' }).fill('explicit-test-only-browser-key'); await page.getByRole('button', { name: '绑定当前会话', exact: true }).click(); await expect(page.getByText('后端会话已绑定。')).toBeVisible();
  121 |     for (const topic of ['arithmetic', 'conditionals'] as const) { await select(page, topic === 'arithmetic' ? 'A 算术学习' : 'B 条件分支学习'); await run(page, topic, round, round === 4); }
  122 |     if (round === 3) {
  123 |       const actual = await (await page.request.get('/__level05/state')).json();
  124 |       expect(actual.requests.at(-1).some((message: { content: string }) => message.content?.includes('conditionals 实际保存的笔记'))).toBe(true);
  125 |     }
  126 |   }
  127 |   }
  128 |   if (process.env.LEVEL05_RETAIN_SCENE && !process.env.LEVEL05_RESUME_SCENE) await writeFile('test-results/level05-scene/storage.json.gz', gzipSync(JSON.stringify(await page.context().storageState({ indexedDB: true }))));
  129 |   await page.evaluate(async () => { const path='/src/api/session-client.ts'; const {HttpSessionApiClient}=await import(path); const original=HttpSessionApiClient.prototype.submitWorks; HttpSessionApiClient.prototype.submitWorks=async function(...args: unknown[]) { const start=Date.now(); (globalThis as unknown as { delivery: unknown }).delivery={phase:'requested',start}; const response=await original.apply(this,args); (globalThis as unknown as { delivery: unknown }).delivery={phase:'parsed',elapsed:Date.now()-start,report:response.report}; return response; }; });
  130 |   await tab(page, '作品与交付'); await page.getByRole('button', { name: '交付评测：确认 A / B 实际材料' }).click();
  131 |   const dialog = page.getByRole('dialog', { name: '确认实际 A / B 交付' }); await expect(dialog).toBeVisible();
  132 |   let before = (await (await page.request.get('/__level05/state')).json()).calls;
  133 |   await capture(page, 'delivery-confirmation'); await submitDelivery(page,'passed'); await expect(page.getByRole('heading',{name:'两份作品通过'})).toBeVisible();
  134 |   expect((await (await page.request.get('/__level05/state')).json()).calls).toBe(before);
  135 |   const completion = CompletionSnapshotSchema.parse((await stored(page, 'completionSnapshots')).find(value => (value as { levelId: string }).levelId === 'session-control'));
  136 |   expect(completion.evaluationSnapshot.sessionSubmission?.arithmetic.finalRunId).toBeTruthy();
  137 |   expect(completion.evaluationSnapshot.bindings).toEqual(source.evaluationSnapshot.bindings);
  138 |   const completeBytes=Buffer.from(JSON.stringify(completion)), completeHash=createHash('sha256').update(completeBytes).digest('hex'); await writeFile(out+'/completion.json.gz',gzipSync(completeBytes));
  139 |   for (const invalid of [true, false]) {
  140 |     await select(page, 'A 算术学习'); await run(page, 'arithmetic', 5, false, invalid);
  141 |     await tab(page, '作品与交付'); if (invalid) await expect(page.getByRole('alert').filter({ hasText: /JSON/ }).first()).toBeVisible();
  142 |     await page.getByRole('button', { name: '交付评测：确认 A / B 实际材料' }).click(); await submitDelivery(page,invalid ? 'not_passed' : 'passed');
  143 |     await expect(page.getByRole('heading', { name: invalid ? '作品尚未通过' : '两份作品通过', exact: true })).toBeVisible();
  144 |     const finalRunId = await page.evaluate(async () => { const id=(globalThis as unknown as {delivery:{report:{submissionId:string}}}).delivery.report.submissionId; const db=await new Promise<IDBDatabase>(resolve=>{const r=indexedDB.open('agent-learning-workspace');r.onsuccess=()=>resolve(r.result);}); const result=await new Promise<string>(resolve=>{const r=db.transaction('sessionSubmissions').objectStore('sessionSubmissions').get(id);r.onsuccess=()=>resolve(r.result.snapshot.conditionals.finalRunId);});db.close();return result;});
  145 |     expect(finalRunId).toBe(completion.evaluationSnapshot.sessionSubmission!.conditionals.finalRunId);
  146 |   }
  147 |   await page.getByText('展开实际通过的会话内核奖励',{exact:true}).click(); await page.getByRole('button',{name:/展开实际组件/}).click(); await expect(page.getByText(/实际组件 .*只读展开/)).toBeVisible(); await page.getByText('展开实际通过的会话内核奖励',{exact:true}).click();
  148 |   for (const [name, topic] of [['A 算术学习','arithmetic'],['B 条件分支学习','conditionals']]) {
  149 |     await select(page,name!); await tab(page,'作品与交付');
  150 |     await page.evaluate(()=>{window.print=()=>undefined;});
  151 |     await page.getByRole('button',{name:'打印本卷（题目与答案分区）'}).last().click();
  152 |     await expect(page.locator('.print-selected .answers')).toHaveAttribute('open','');
  153 |     const pdf=await page.pdf({path:out+'/paper-'+topic+'.pdf',format:'A4',printBackground:true});
  154 |     const pages=(pdf.toString('latin1').match(/\/Type \/Page\b/g)??[]).length; expect(pages).toBeGreaterThanOrEqual(2); expect(pages).toBeLessThanOrEqual(6);
  155 |     await page.evaluate(()=>window.dispatchEvent(new Event('afterprint'))); await expect(page.locator('.print-selected')).toHaveCount(0);
  156 |   }
  157 |   before = (await (await page.request.get('/__level05/state')).json()).calls;
  158 |   for (const width of [1440, 420, 390]) { await page.setViewportSize({ width, height: 1000 }); await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true); await page.screenshot({ path: `${out}/delivery-${width}.png`, fullPage: true }); }
  159 |   await page.setViewportSize({ width: 1440, height: 1000 });
  160 |   await tab(page, '内核编辑'); await page.getByLabel('本次模型调用上限').selectOption('7');
  161 |   await tab(page, '作品与交付'); await page.getByRole('button', { name: '交付评测：确认 A / B 实际材料' }).click();
  162 |   const changed = page.getByRole('dialog', { name: '确认实际 A / B 交付' }), old = completion.evaluationSnapshot.sessionSubmission!;
  163 |   await changed.getByLabel(/^实际前序练习 Run/).nth(0).selectOption(old.arithmetic.exerciseRunId!); await changed.getByLabel(/^实际最终自测卷 Run/).nth(0).selectOption(old.arithmetic.finalRunId);
  164 |   await changed.getByLabel(/^实际前序练习 Run/).nth(1).selectOption(old.conditionals.exerciseRunId!); await changed.getByLabel(/^实际最终自测卷 Run/).nth(1).selectOption(old.conditionals.finalRunId);
  165 |   await changed.getByRole('button', { name: '确认交付已有两份作品' }).click(); await expect(page.getByRole('alert').filter({hasText:'两份作品都需要用当前配置'})).toContainText('两份作品都需要用当前配置重新完成第五轮');
  166 |   expect((await (await page.request.get('/__level05/state')).json()).calls).toBe(before); await changed.getByRole('button', { name: '关闭', exact: true }).click();
  167 |   await tab(page, 'Session 会话'); await page.locator('.session-workspace').scrollIntoViewIfNeeded(); await capture(page,'session-long-history'); await page.getByText('完整有效历史与实际请求详情', { exact: true }).click(); const request = page.locator('.session-detail details').filter({ has: page.getByText(/实际模型请求 ·/) }).last(); await request.locator('summary').click(); await request.getByRole('button', { name: '定位内核与代码' }).click(); await expect(page.getByRole('heading', { name: /实际运行内核 ·/ })).toBeVisible(); await expect(page.getByText('LEVEL 05 · 第 5 / 5 轮')).toBeVisible(); await capture(page,'actual-kernel-detail'); await page.getByRole('button', { name: '返回当前草稿（保留会话与教学轮）' }).click(); await tab(page, 'Session 会话');
  168 |   await page.getByRole('button', { name: '全屏工作区', exact: true }).click(); await page.keyboard.press('Escape'); await expect(page.getByRole('button', { name: '全屏工作区', exact: true })).toBeFocused(); await capture(page,'fullscreen-return');
  169 |   await select(page,'B 条件分支学习'); await page.getByRole('button', { name: '删除会话', exact: true }).click(); await page.getByRole('dialog').getByRole('button', { name: '确认删除会话' }).click();
  170 |   const preservedHash=await page.evaluate(async id=>{const db=await new Promise<IDBDatabase>(resolve=>{const r=indexedDB.open('agent-learning-workspace');r.onsuccess=()=>resolve(r.result);});const value=await new Promise<unknown>(resolve=>{const r=db.transaction('completionSnapshots').objectStore('completionSnapshots').get(id);r.onsuccess=()=>resolve(r.result);});db.close();return [...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(value))))].map(byte=>byte.toString(16).padStart(2,'0')).join('');},completion.snapshotId); expect(preservedHash).toBe(completeHash);
  171 |   expect(errors).toEqual([]);
  172 |   await writeFile(`${out}/observations.json`, JSON.stringify({ sourceSnapshotId: source.snapshotId, completion: {snapshotId:completion.snapshotId,evaluationId:completion.evaluationId,archive:'completion.json.gz',bytes:completeBytes.length,sha256:completeHash,arithmeticRun:completion.evaluationSnapshot.sessionSubmission!.arithmetic.finalRunId,conditionalsRun:completion.evaluationSnapshot.sessionSubmission!.conditionals.finalRunId}, calls: before, errors, keyboardWiring: true, screenshotWidths: [1440, 420, 390], deletionPreservedCompletion: true }, null, 2));
  173 | });
  174 | 
  175 | test('actual browser recovery, global lease, stopped queue and write-only save retry', async ({ page, context }) => {
  176 |   test.setTimeout(180000);
  177 |   const source = await open(page);
  178 |   // Fixed precondition for fault tests only. The preceding test constructs this
  179 |   // graph through all five visible rounds; no Run, evidence or grade is seeded.
  180 |   const prepared = await draft(page); prepared.solution = sessionRoundReference(importBuildLoopToSession(source), 5); prepared.editorState.fieldValues.sessionRound = 5;
  181 |   await page.evaluate(async encoded => { const value = JSON.parse(encoded); const db = await new Promise<IDBDatabase>(resolve => { const r = indexedDB.open('agent-learning-workspace'); r.onsuccess = () => resolve(r.result); }); const tx = db.transaction('drafts', 'readwrite'); tx.objectStore('drafts').put(value); await new Promise<void>(resolve => { tx.oncomplete = () => resolve(); }); db.close(); }, JSON.stringify(prepared)); await page.reload();
  182 |   async function bind() {
  183 |     await tab(page, '内核编辑'); await page.getByText('凭据与配置文件', { exact: true }).click();
  184 |     await page.locator('.session-workspace input[type=file]').setInputFiles({ name: 'explicit-test-credentials.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ configVersion: '1.0.0', connections: [{ bindingId: 'model', endpoint: 'https://api.deepseek.com', model: 'deepseek-v4-flash', options: {}, secret: 'explicit-test-browser-file-key' }] })) });
  185 |     await expect(page.getByText('已读取凭据文件并重新绑定当前后端会话。')).toBeVisible(); await tab(page, 'Session 会话');
```