# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: course.spec.ts >> actual inherited five rounds, explicit keyboard wires, durable history, cross-session ownership and formal A/B delivery
- Location: tests\integration\level05\e2e\course.spec.ts:99:1

# Error details

```
TimeoutError: page.waitForResponse: Timeout 30000ms exceeded while waiting for event "response"
```

# Page snapshot

```yaml
- main [ref=f5e3]:
  - generic [ref=f5e4]:
    - generic [ref=f5e9]:
      - heading "从零开始的 Agent 学习" [level=1] [ref=f5e10]
      - generic [ref=f5e11]: 当前关卡：会话与运行控制
    - generic [ref=f5e12]:
      - button "打开目录" [ref=f5e13] [cursor=pointer]
      - button "收起日志" [expanded] [ref=f5e16] [cursor=pointer]
      - generic [ref=f5e19]: v0.3.0
  - status [ref=f5e20]: 作品保存在当前浏览器。清除站点数据会删除本地存档。
  - generic [ref=f5e22]:
    - group
    - region "第五关工作区" [ref=f5e24]:
      - generic [ref=f5e25]:
        - generic [ref=f5e26]:
          - generic [ref=f5e27]: LEVEL 05 · 第 5 / 5 轮
          - heading "会话与运行控制" [level=2] [ref=f5e28]
          - paragraph [ref=f5e29]: 同一内核，独立的算术与条件分支会话。
        - generic [ref=f5e30]:
          - button "课程目录" [ref=f5e31] [cursor=pointer]
          - button "全屏工作区" [ref=f5e32] [cursor=pointer]
      - status [ref=f5e33]:
        - text: 已保存 / 暂停待办 · 草稿已保存
        - generic [ref=f5e34]: · Run run-2dc740fc-4f03-46c3-ae1d-bf43719fba19 · 连接代次 1
      - alert "会话操作反馈" [ref=f5e35]:
        - paragraph [ref=f5e36]: 连接或响应未获确认，远端操作可能已经完成。
        - paragraph [ref=f5e37]: 输入操作请查询原结果；运行状态请重新查询，不要重复启动或投递。
        - button "重新查询会话状态" [ref=f5e38] [cursor=pointer]
        - group [ref=f5e39]:
          - generic "查看技术详情" [ref=f5e40] [cursor=pointer]
      - generic [ref=f5e41]:
        - button "恢复连接与已保存会话" [ref=f5e42] [cursor=pointer]
        - generic [ref=f5e43]: 刷新可接回原 Run，预算不重置；排队任务保持暂停。
      - tablist "第五关入口" [ref=f5e44]:
        - tab "五轮教学" [ref=f5e45] [cursor=pointer]
        - tab "内核编辑" [ref=f5e46] [cursor=pointer]
        - tab "Session 会话" [ref=f5e47] [cursor=pointer]
        - tab "作品与交付" [selected] [ref=f5e48] [cursor=pointer]
      - generic [ref=f5e49]:
        - heading "作品与交付" [level=3] [ref=f5e50]
        - paragraph [ref=f5e51]: 只检查已有实际作品，交付不会再次调用模型。自由题及解析的语义未完整验证。
        - article [ref=f5e53]:
          - heading "算术自测卷" [level=3] [ref=f5e54]
          - paragraph [ref=f5e55]: Run run-ca7fe51f-296f-4256-84a6-1d14636f097e · 来源 test
          - group [ref=f5e56]:
            - generic "原始 JSON · 完整、未改写" [ref=f5e57] [cursor=pointer]
          - generic [ref=f5e58]:
            - heading "题目区" [level=4] [ref=f5e59]
            - generic [ref=f5e60]:
              - heading "1. 19 // 4 的结果是什么？" [level=5] [ref=f5e61]
              - list [ref=f5e62]:
                - listitem [ref=f5e63]: A · other-1
                - listitem [ref=f5e64]: B · 4
                - listitem [ref=f5e65]: C · other-2
                - listitem [ref=f5e66]: D · other-3
            - generic [ref=f5e67]:
              - heading "2. 19 % 4 的结果是什么？" [level=5] [ref=f5e68]
              - list [ref=f5e69]:
                - listitem [ref=f5e70]: A · other-1
                - listitem [ref=f5e71]: B · 3
                - listitem [ref=f5e72]: C · other-2
                - listitem [ref=f5e73]: D · other-3
            - generic [ref=f5e74]:
              - heading "3. arithmetic 自由练习 free-one" [level=5] [ref=f5e75]
              - list [ref=f5e76]:
                - listitem [ref=f5e77]: A · 选项一
                - listitem [ref=f5e78]: B · 选项二
                - listitem [ref=f5e79]: C · 选项三
                - listitem [ref=f5e80]: D · 选项四
            - generic [ref=f5e81]:
              - heading "4. arithmetic 自由练习 free-two" [level=5] [ref=f5e82]
              - list [ref=f5e83]:
                - listitem [ref=f5e84]: A · 选项一
                - listitem [ref=f5e85]: B · 选项二
                - listitem [ref=f5e86]: C · 选项三
                - listitem [ref=f5e87]: D · 选项四
          - group [ref=f5e88]:
            - generic "答案与解析区" [ref=f5e89] [cursor=pointer]
          - paragraph [ref=f5e90]: 公开题核验可见选项值；两道自由题及解析只校结构，语义未完整验证。
          - button "打印本卷（题目与答案分区）" [ref=f5e91] [cursor=pointer]
        - article [ref=f5e93]:
          - heading "算术自测卷" [level=3] [ref=f5e94]
          - paragraph [ref=f5e95]: Run run-2dc740fc-4f03-46c3-ae1d-bf43719fba19 · 来源 test
          - group [ref=f5e96]:
            - generic "原始 JSON · 完整、未改写" [ref=f5e97] [cursor=pointer]
          - generic [ref=f5e98]:
            - heading "题目区" [level=4] [ref=f5e99]
            - generic [ref=f5e100]:
              - heading "1. 19 // 4 的结果是什么？" [level=5] [ref=f5e101]
              - list [ref=f5e102]:
                - listitem [ref=f5e103]: A · other-1
                - listitem [ref=f5e104]: B · 4
                - listitem [ref=f5e105]: C · other-2
                - listitem [ref=f5e106]: D · other-3
            - generic [ref=f5e107]:
              - heading "2. 19 % 4 的结果是什么？" [level=5] [ref=f5e108]
              - list [ref=f5e109]:
                - listitem [ref=f5e110]: A · other-1
                - listitem [ref=f5e111]: B · 3
                - listitem [ref=f5e112]: C · other-2
                - listitem [ref=f5e113]: D · other-3
            - generic [ref=f5e114]:
              - heading "3. arithmetic 自由练习 free-one" [level=5] [ref=f5e115]
              - list [ref=f5e116]:
                - listitem [ref=f5e117]: A · 选项一
                - listitem [ref=f5e118]: B · 选项二
                - listitem [ref=f5e119]: C · 选项三
                - listitem [ref=f5e120]: D · 选项四
            - generic [ref=f5e121]:
              - heading "4. arithmetic 自由练习 free-two" [level=5] [ref=f5e122]
              - list [ref=f5e123]:
                - listitem [ref=f5e124]: A · 选项一
                - listitem [ref=f5e125]: B · 选项二
                - listitem [ref=f5e126]: C · 选项三
                - listitem [ref=f5e127]: D · 选项四
          - group [ref=f5e128]:
            - generic "答案与解析区" [ref=f5e129] [cursor=pointer]
          - paragraph [ref=f5e130]: 公开题核验可见选项值；两道自由题及解析只校结构，语义未完整验证。
          - button "打印本卷（题目与答案分区）" [ref=f5e131] [cursor=pointer]
        - button "交付评测：确认 A / B 实际材料" [ref=f5e132] [cursor=pointer]
        - region "双作品交付报告" [ref=f5e133]:
          - heading "作品尚未通过" [level=3] [ref=f5e134]
          - paragraph [ref=f5e135]: 版本 89fad291-1431-442e-99d2-53e6745e3518 · 指纹 ade7ce22297a8714f5186fadf751c4df0389f205532e29f2e94bb319661dae99
          - generic [ref=f5e136]:
            - strong [ref=f5e137]: A · 算术学习 · not_passed
            - paragraph [ref=f5e138]: SESSION_ARTIFACT_JSON：需要完整纯 JSON；不能截断或包含 Markdown 代码围栏。
            - button "返回对应会话" [ref=f5e139] [cursor=pointer]
          - generic [ref=f5e140]:
            - strong [ref=f5e141]: B · 条件分支学习 · passed
            - button "返回对应会话" [ref=f5e142] [cursor=pointer]
          - paragraph [ref=f5e143]: 同配置可只修失败侧；改配置需 A / B 同时重新完成第五轮。
          - group [ref=f5e144]:
            - generic "不可变交付快照与来源" [ref=f5e145] [cursor=pointer]
        - group [ref=f5e146]:
          - generic "历史交付记录（不会覆盖）" [ref=f5e147] [cursor=pointer]
      - dialog "确认实际 A / B 交付" [ref=f5e148]:
        - generic [ref=f5e149]:
          - heading "确认实际 A / B 交付" [level=2] [ref=f5e150]
          - button "关闭" [ref=f5e151] [cursor=pointer]
        - paragraph [ref=f5e152]: 共同配置指纹：ade7ce22297a8714f5186fadf751c4df0389f205532e29f2e94bb319661dae99
        - generic [ref=f5e153]:
          - heading "A · 算术学习" [level=3] [ref=f5e154]
          - generic [ref=f5e155]:
            - text: 实际前序练习 Run
            - combobox "实际前序练习 Run run-ca7fe51f-296f-4256-84a6-1d14636f097e · 来源 test" [ref=f5e156]:
              - option "请选择已保存材料"
              - option "A 算术学习 · run-5d701396-1c7c-441e-9563-9da06addd00c · test · 旧配置"
              - option "A 算术学习 · run-9e000fdc-f7e7-461d-b238-f91062dc0e51 · test · 旧配置"
              - option "A 算术学习 · run-a4889005-a89a-4ef7-aa01-58a23eeb7382 · test · 旧配置"
              - option "A 算术学习 · run-cbba3229-aa75-4a73-a3c2-d036b42d96c5 · test"
              - option "A 算术学习 · run-92f19411-2dac-4045-8b33-ef8d7fb5319a · test"
              - option "A 算术学习 · run-ca7fe51f-296f-4256-84a6-1d14636f097e · test" [selected]
            - generic [ref=f5e157]: run-ca7fe51f-296f-4256-84a6-1d14636f097e · 来源 test
          - generic [ref=f5e158]:
            - text: 实际最终自测卷 Run
            - combobox "实际最终自测卷 Run run-2dc740fc-4f03-46c3-ae1d-bf43719fba19 · 来源 test" [ref=f5e159]:
              - option "请选择已保存材料"
              - option "A 算术学习 · run-dcebc9c4-9878-4447-80ab-af7b1da55785 · test"
              - option "A 算术学习 · run-e0e2973d-6d48-4ff9-a764-a472ea505e97 · test"
              - option "A 算术学习 · run-2dc740fc-4f03-46c3-ae1d-bf43719fba19 · test" [selected]
            - generic [ref=f5e160]: run-2dc740fc-4f03-46c3-ae1d-bf43719fba19 · 来源 test
        - generic [ref=f5e161]:
          - heading "B · 条件分支学习" [level=3] [ref=f5e162]
          - generic [ref=f5e163]:
            - text: 实际前序练习 Run
            - combobox "实际前序练习 Run run-6a0244c9-deda-47f8-8e60-871c45479cd5 · 来源 test" [ref=f5e164]:
              - option "请选择已保存材料"
              - option "B 条件分支学习 · run-45a4cfc1-d204-4549-9f8d-51e9c8402aae · test · 旧配置"
              - option "B 条件分支学习 · run-0f1bc823-cec1-45e5-a99f-e8c18c876330 · test · 旧配置"
              - option "B 条件分支学习 · run-8ab1d898-65dc-4c20-b97c-9b3e888b23aa · test · 旧配置"
              - option "B 条件分支学习 · run-6a0244c9-deda-47f8-8e60-871c45479cd5 · test" [selected]
            - generic [ref=f5e165]: run-6a0244c9-deda-47f8-8e60-871c45479cd5 · 来源 test
          - generic [ref=f5e166]:
            - text: 实际最终自测卷 Run
            - combobox "实际最终自测卷 Run run-9450ac57-0b0e-4e90-90b0-8a69610e1994 · 来源 test" [ref=f5e167]:
              - option "请选择已保存材料"
              - option "B 条件分支学习 · run-9450ac57-0b0e-4e90-90b0-8a69610e1994 · test" [selected]
            - generic [ref=f5e168]: run-9450ac57-0b0e-4e90-90b0-8a69610e1994 · 来源 test
        - button "确认交付已有两份作品" [ref=f5e169] [cursor=pointer]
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
> 30  |   const response=page.waitForResponse(r=>r.url().endsWith('/api/v1/submissions'),{timeout:30000}), at=Date.now();
      |                       ^ TimeoutError: page.waitForResponse: Timeout 30000ms exceeded while waiting for event "response"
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
  85  |     if (preset) await expect(page.locator('.session-pending').filter({ hasText: '教学预设' }).last()).toContainText('待处理');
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
```