# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: course.spec.ts >> actual browser recovery, global lease, stopped queue and write-only save retry
- Location: tests\integration\level05\e2e\course.spec.ts:248:1

# Error details

```
Error: expect(locator).toBeVisible() failed

Locator: getByRole('region', { name: '第五关工作区' })
Expected: visible
Timeout: 15000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" getByRole('region', { name: '第五关工作区' }) with timeout 15000ms
  - waiting for getByRole('region', { name: '第五关工作区' })

```

```yaml
- main:
  - heading "从零开始的 Agent 学习" [level=1]
  - text: 当前关卡：连接模型
  - button "打开目录" [disabled]
  - text: v0.3.0
  - complementary "本关教学":
    - strong: 第一关 · 接通模型
    - button "更多教学"
    - button "重看入场教学"
  - paragraph:
    - text: 第五关工作区正在执行或等待确认，本关方案与启动入口只读。
    - button "查看活动会话"
  - group:
    - region "接通模型工作台":
      - text: 第 1 关 · 教学 1/1
      - heading "接通模型" [level=1]
      - text: 当前任务
      - combobox "选择任务" [disabled]:
        - option "教学流程" [disabled] [selected]
        - option "解释 Agent" [disabled]
        - option "学习的三个步骤" [disabled]
      - strong: 此方法 0/2
      - text: 已有历史通过版 已保存
      - button "运行" [disabled]
      - button "停止" [disabled]
      - button "评测本次结果" [disabled]
      - status:
        - strong: 运行完成
        - text: ✓ 本轮教学通过 外部模型/工具由测试替身提供；成绩不能用于正式课程。 Fixture 测试课程
        - button "教学完成 · 开始公开验收题" [disabled]
      - group: 本关目标与提示
      - group: 连接与共同设置 · 待绑定
      - group: 教学第 1 轮 · 方法 0/2
      - group: 教学输入与历史
      - region "自由搭建画布":
        - button "全部" [disabled] [pressed]
        - button "数据" [disabled]
        - button "执行" [disabled]
        - button "撤销" [disabled]
        - button "重做" [disabled]
        - button "删除所选" [disabled]
        - button "整理布局" [disabled]
        - button "适配画布" [disabled]
        - button "全图概览" [disabled]
        - button "配置详情" [disabled]
        - checkbox "显示控制端口" [disabled]
        - text: 显示控制端口
        - checkbox "紧凑端口" [checked] [disabled]
        - text: 紧凑端口 运行中 · 可调整布局
        - complementary "组件架":
          - heading "组件箱 ＋" [level=2]
          - paragraph: 可反复加入 · 每次独立实例
          - button "本轮用户消息" [disabled]
          - button "LLM Call" [disabled]
          - button "实际输出 / 结束" [disabled]
          - strong: 搭建小提示
          - text: 拖出添加组件 选中后可明确删除 双击查看详情 圆点传数据 · 方点控顺序
        - application:
          - img
          - button "Zoom In" [disabled]:
            - img
          - button "Zoom Out" [disabled]:
            - img
          - button "Fit View" [disabled]:
            - img
          - link "React Flow attribution":
            - /url: https://reactflow.dev
            - text: React Flow
        - heading "从一条消息开始" [level=3]
        - paragraph: 从左边的组件箱加入组件 把输出接到下一个组件的输入
        - status: 操作已取消；原有组件和连线保留。
      - group: 实际输出 · 运行完成 · 完整证据已保存
      - button "重新搭建 · 清空图" [disabled]
      - button "恢复最后通过版" [disabled]
```

# Test source

```ts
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
  267 |   await tab(page, '内核编辑'); await expect(page.getByLabel('模型 API ID', { exact: true })).toBeDisabled();
  268 |   await page.getByRole('button', { name: '课程目录', exact: true }).click(); await page.getByRole('button', { name: /01.*连接模型/ }).click(); await expect(page.locator('.legacy-session-lock')).toHaveAttribute('disabled', ''); await expect(page.locator('.legacy-session-lock input').first()).toBeDisabled();
> 269 |   await page.getByRole('button', { name: '查看活动会话' }).click(); await expect(page.getByRole('region', {name:'第五关工作区'})).toBeVisible(); await page.reload();
      |                                                                                                                       ^ Error: expect(locator).toBeVisible() failed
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