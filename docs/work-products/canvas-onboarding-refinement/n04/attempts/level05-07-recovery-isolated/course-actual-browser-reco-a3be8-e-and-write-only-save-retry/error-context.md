# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: course.spec.ts >> actual browser recovery, global lease, stopped queue and write-only save retry
- Location: tests\integration\level05\e2e\course.spec.ts:252:1

# Error details

```
TimeoutError: locator.click: Timeout 15000ms exceeded.
Call log:
  - waiting for getByRole('button', { name: '建立新会话', exact: true })

```

# Page snapshot

```yaml
- main [ref=f3e3]:
  - generic [ref=f3e4]:
    - generic [ref=f3e9]:
      - heading "从零开始的 Agent 学习" [level=1] [ref=f3e10]
      - generic [ref=f3e11]: 当前关卡：会话与运行控制
    - generic [ref=f3e12]:
      - button "打开目录" [ref=f3e13] [cursor=pointer]
      - button "收起日志" [expanded] [ref=f3e16] [cursor=pointer]
      - generic [ref=f3e19]: v0.3.0
  - complementary "本关教学" [ref=f3e20]:
    - strong [ref=f3e21]: 第五关 · 会话与运行控制
    - button "更多教学" [ref=f3e22] [cursor=pointer]
    - button "重看入场教学" [ref=f3e23] [cursor=pointer]
  - status [ref=f3e24]: 开发预览：作品保存在当前浏览器；正式使用请打开桌面应用。
  - generic [ref=f3e26]:
    - group [ref=f3e27]
    - region "第五关工作区" [ref=f3e29]:
      - generic [ref=f3e30]:
        - generic [ref=f3e31]:
          - generic [ref=f3e32]: LEVEL 05 · 第 5 / 5 轮
          - heading "会话与运行控制" [level=2] [ref=f3e33]
          - paragraph [ref=f3e34]: 同一内核，独立的算术与条件分支会话。
        - generic [ref=f3e35]:
          - button "课程目录" [ref=f3e36] [cursor=pointer]
          - button "全屏工作区" [ref=f3e37] [cursor=pointer]
      - status [ref=f3e38]: 已保存 / 暂停待办 · 草稿已保存
      - generic [ref=f3e39]:
        - button "恢复连接与已保存会话" [ref=f3e40] [cursor=pointer]
        - generic [ref=f3e41]: 刷新可接回原 Run，预算不重置；排队任务保持暂停。
      - tablist "第五关入口" [ref=f3e42]:
        - tab "五轮教学" [selected] [ref=f3e43] [cursor=pointer]
        - tab "内核编辑" [ref=f3e44] [cursor=pointer]
        - tab "Session 会话" [ref=f3e45] [cursor=pointer]
        - tab "作品与交付" [ref=f3e46] [cursor=pointer]
      - generic [ref=f3e47]:
        - button "查看本轮图解教学" [ref=f3e48] [cursor=pointer]
        - heading "排队下一任务" [level=3] [ref=f3e49]
        - generic [ref=f3e50]:
          - paragraph [ref=f3e51]: 你熟悉多个会话、保存后继续、补充当前任务和排队下一任务的区别吗？可逐轮学习或回查全部教材。
          - button "我还不熟悉，逐轮学习" [ref=f3e52] [cursor=pointer]
          - button "我熟悉，仍按轮验证实际操作" [ref=f3e53] [cursor=pointer]
        - generic [ref=f3e54]:
          - heading "这轮要学什么" [level=3] [ref=f3e55]
          - paragraph [ref=f3e56]: 排队是否开启新 Run？后续任务使用同一会话、独立预算。
          - heading "最小操作" [level=3] [ref=f3e57]
          - paragraph [ref=f3e58]: 连接下一任务；启动前序练习，在它运行时另行加入最终自测卷任务。完成 A 与 B 后再确认交付版本。
          - heading "应观察什么" [level=3] [ref=f3e59]
          - paragraph [ref=f3e60]: 前序正常结束后，同会话出现新的 Run；新请求包含已保存练习和排队任务。停止、异常或刷新会暂停后续任务，需要手动继续。
          - paragraph [ref=f3e61]: 前四轮提供教学反馈，不生成通关成绩。第五轮运行结束后还需确认 A/B 实际交付。
        - group [ref=f3e62]:
          - generic "局部接线例子" [ref=f3e63] [cursor=pointer]
        - group [ref=f3e64]:
          - generic "运行前核对 A / B 任务与格式要求" [ref=f3e65] [cursor=pointer]
        - generic [ref=f3e66]:
          - generic [ref=f3e67]: A · 算术学习：本轮真实操作已观察
          - generic [ref=f3e68]: B · 条件分支学习：待完成
        - generic [ref=f3e69]:
          - button "连接本轮内核" [ref=f3e70] [cursor=pointer]
          - button "进入会话操作" [ref=f3e71] [cursor=pointer]
        - generic [ref=f3e72]:
          - button "帮助 1 · 定位" [ref=f3e73] [cursor=pointer]
          - button "帮助 2 · 概念" [ref=f3e74] [cursor=pointer]
          - button "帮助 3 · 局部示例" [ref=f3e75] [cursor=pointer]
          - button "帮助 4 · 完整参考" [ref=f3e76] [cursor=pointer]
```

# Test source

```ts
  221 |   }
  222 |   await page.getByText('展开实际通过的会话内核奖励',{exact:true}).click(); await page.getByRole('button',{name:/展开实际组件/}).click(); await expect(page.getByText(/实际组件 .*只读展开/)).toBeVisible(); await page.getByText('展开实际通过的会话内核奖励',{exact:true}).click();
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
> 321 |     await page.request.post('/__level05' + endpoint); await page.reload(); await page.getByRole('button', { name: '建立新会话', exact: true }).click(); await expect(page.getByRole('region', { name: '第五关工作区' })).toBeVisible(); await tab(page, 'Session 会话'); await select(page, '故障 A'); await expect(page.locator('.session-status')).toContainText('已保存 / 暂停待办'); if (endpoint.endsWith('signer')) await expect(page.getByRole('alert').filter({ hasText: '部分来源无法验证' })).toBeVisible();
      |                                                                                                                                           ^ TimeoutError: locator.click: Timeout 15000ms exceeded.
  322 |     expect((await (await page.request.get('/__level05/state')).json()).calls).toBe(count + 4);
  323 |   }
  324 |   await mkdir(out, { recursive: true }); await writeFile(`${out}/recovery.json`, JSON.stringify({ initialCalls: count, finalCalls: count + 4, sameRunReconnect: true, activeAToBOptionalTeaching:true, returnFromReadOnlyL1:true, unreadUpgradeDefersUntilIdle:true, queuePaused: true, explicitManualContinue: true, twoTabsLocked: true, writeRetryDispatches: 0, stopDispatches: 0, acceptedStopInputId, acceptedStopInputPaused: true }));
  325 | });
  326 | 
```