# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: course.spec.ts >> configuration events persist their selected values before queued saves and actual starts
- Location: tests\integration\level04\e2e\course.spec.ts:32:1

# Error details

```
Error: expect(received).toBe(expected) // Object.is equality

Expected: 6
Received: 4

Call Log:
- Timeout 15000ms exceeded while waiting on the predicate
```

# Page snapshot

```yaml
- main [ref=f1e3]:
  - generic [ref=f1e4]:
    - generic [ref=f1e9]:
      - heading "从零开始的 Agent 学习" [level=1] [ref=f1e10]
      - generic [ref=f1e11]: 当前关卡：构建循环
    - generic [ref=f1e12]:
      - button "打开目录" [ref=f1e13] [cursor=pointer]
      - button "收起日志" [expanded] [ref=f1e16] [cursor=pointer]
      - generic [ref=f1e19]: v0.2.0
  - status [ref=f1e20]: 作品保存在当前浏览器。清除站点数据会删除本地存档。
  - generic [ref=f1e23]:
    - status [ref=f1e24]: 图、配置与呈现状态已保存。
    - generic [ref=f1e25]:
      - generic [ref=f1e26]:
        - generic [ref=f1e27]:
          - generic [ref=f1e28]:
            - paragraph [ref=f1e29]: LEVEL 04 · 第 1 / 3 轮
            - heading "构建循环" [level=2] [ref=f1e30]
          - generic [ref=f1e31]: 完整图与会话保存在当前浏览器
        - generic [ref=f1e32]:
          - generic "组件图区域" [ref=f1e33]:
            - button "工具循环 第 1 轮 · 接回真实工具消息 点击编辑接线" [pressed] [ref=f1e35] [cursor=pointer]:
              - strong [ref=f1e39]: 工具循环
              - generic [ref=f1e40]: 第 1 轮 · 接回真实工具消息
              - generic [ref=f1e41]: 点击编辑接线
          - generic "模块功能页" [ref=f1e42]:
            - generic [ref=f1e43]:
              - button "收起功能页" [ref=f1e44] [cursor=pointer]
              - button "全屏显示" [ref=f1e48] [cursor=pointer]
            - heading "接回真实工具消息" [level=3] [ref=f1e51]
            - paragraph [ref=f1e52]: 新单页；结束在已回传消息组，不再调用模型。
            - tablist "循环功能" [ref=f1e53]:
              - tab "配置与限制" [active] [selected] [ref=f1e54] [cursor=pointer]
              - tab "连接执行图" [ref=f1e55] [cursor=pointer]
              - tab "实际消息与结果" [ref=f1e56] [cursor=pointer]
              - tab "尝试与恢复" [ref=f1e57] [cursor=pointer]
            - generic [ref=f1e58]:
              - generic [ref=f1e59]:
                - text: 服务地址
                - textbox "服务地址" [ref=f1e60]: https://api.deepseek.com
              - generic [ref=f1e61]:
                - text: 模型名称
                - textbox "模型名称" [ref=f1e62]: deepseek-v4-flash
              - generic [ref=f1e63]:
                - paragraph [ref=f1e64]: 凭据会发送到同源后端，仅用于绑定的模型连接。作品自动保存与凭据文件分开。
                - generic [ref=f1e65]:
                  - generic [ref=f1e66]:
                    - generic [ref=f1e67]: API key · model
                    - textbox "API key model" [ref=f1e68]
                  - generic [ref=f1e69]:
                    - button "绑定当前会话" [ref=f1e70] [cursor=pointer]
                    - button "撤销" [ref=f1e71] [cursor=pointer]
                    - generic [ref=f1e72]: 未绑定
                - group [ref=f1e73]:
                  - generic "独立凭据文件" [ref=f1e74] [cursor=pointer]
                - status [ref=f1e75]: 密钥仅在当前页面会话中保留；点击保存才会写入凭据文件。
              - generic [ref=f1e76]:
                - text: 本次模型调用上限
                - combobox "本次模型调用上限" [ref=f1e77]:
                  - option "2 次"
                  - option "3 次"
                  - option "4 次（默认）" [selected]
                  - option "5 次"
                  - option "6 次"
              - generic [ref=f1e78]:
                - checkbox "普通问答自动历史" [checked] [ref=f1e79]
                - text: 普通问答自动历史（不会补回传线或自动重复保存工具组）
              - group [ref=f1e80]:
                - generic "本次全部有效限制与继承绑定" [ref=f1e81] [cursor=pointer]
            - generic [ref=f1e82]:
              - button "运行第 1 轮" [disabled] [ref=f1e83]
              - button "保存本轮并进入第 2 轮" [disabled] [ref=f1e84]
            - paragraph [ref=f1e85]: 本次最多 4 次模型 / 4 个工具请求；每批最多 2 个。整次 300 秒；消息容量 197,632 code points。缺线可以保存，真实编译未通过不能运行。
            - generic [ref=f1e86]:
              - paragraph [ref=f1e87]:
                - text: 熟悉模型如何看到工具结果吗？
                - button "先看教学" [ref=f1e88] [cursor=pointer]
                - button "直接动手" [ref=f1e89] [cursor=pointer]
              - generic [ref=f1e90]:
                - button "查看教学" [ref=f1e91] [cursor=pointer]
                - button "提示 1" [ref=f1e92] [cursor=pointer]
      - complementary "运行日志" [ref=f1e93]:
        - region "运行观察" [ref=f1e94]:
          - heading "运行日志" [level=2] [ref=f1e96]
          - generic [ref=f1e97]: 等待第一次运行
          - status [ref=f1e101]: 尚未运行
          - group [ref=f1e102]:
            - generic "运行时间线 · 0 条事件" [ref=f1e103] [cursor=pointer]
          - group [ref=f1e104]:
            - generic "本地运行记录" [ref=f1e105] [cursor=pointer]
```

# Test source

```ts
  1   | import { test, expect } from '@playwright/test';
  2   | import type { Page } from '@playwright/test';
  3   | import { mkdir, writeFile } from 'node:fs/promises';
  4   | import { LEVEL04_FAKE_KEY } from '../../../fixtures/level04/application';
  5   | import { DraftSchema } from '@agent-learning/contracts';
  6   | import { buildLoopRules } from '../../../../packages/levels/src';
  7   | import { compileLoop, loopInput } from '../../../../apps/web/src/levels/loop-state';
  8   | import { ConversationRevisionSchema } from '@agent-learning/contracts';
  9   | const out = process.env.LEVEL04_EVIDENCE_DIR ?? 'docs/work-products/level-04-build-loop/n04/browser';
  10  | async function stored(page: Page, table: string) {
  11  |   return page.evaluate(async name => { const db = await new Promise<IDBDatabase>((resolve, reject) => { const r = indexedDB.open('agent-learning-workspace'); r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); }); const values = await new Promise<unknown[]>((resolve, reject) => { const r = db.transaction(name).objectStore(name).getAll(); r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); }); db.close(); return values; }, table);
  12  | }
  13  | async function openFourth(page: Page) {
  14  |   await page.goto('/'); await page.getByRole('button', { name: '建立新会话' }).click();
  15  |   await expect(page.getByRole('button', { name: '打开目录' })).toBeEnabled();
  16  |   const source = await (await page.request.get('/__level04/seed')).json();
  17  |   await page.evaluate(async snapshot => { const db = await new Promise<IDBDatabase>(resolve => { const r = indexedDB.open('agent-learning-workspace'); r.onsuccess = () => resolve(r.result); }); const tx = db.transaction(['completionSnapshots', 'progress'], 'readwrite'); tx.objectStore('completionSnapshots').put(snapshot); tx.objectStore('progress').put({ levelId: 'call-tools', completedSnapshotIds: [snapshot.snapshotId], acceptedEvaluationIds: [snapshot.evaluationId], unlockedCapabilities: snapshot.rewards, updatedAt: snapshot.createdAt }); await new Promise<void>((resolve, reject) => { tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error); }); db.close(); }, source);
  18  |   await page.reload(); await page.getByRole('button', { name: '打开目录' }).click();
  19  |   await page.getByRole('button', { name: /04构建循环|04 构建循环/ }).click();
  20  |   await page.getByRole('button', { name: /工具循环 第 1 轮/ }).click();
  21  |   await expect(page.getByRole('tab', { name: '连接执行图' })).toBeVisible();
  22  | }
  23  | async function wire(page: Page, from: string, to: string, keyboard = false) {
  24  |   const panel = page.locator('#module-panel');
  25  |   const source = panel.getByRole('button', { name: from, exact: true }), target = panel.getByRole('button', { name: to, exact: true });
  26  |   if (keyboard) { await source.focus(); await page.keyboard.press('Enter'); } else await source.click();
  27  |   await expect(source).toHaveAttribute('aria-pressed', 'true');
  28  |   if (keyboard) { await target.focus(); await page.keyboard.press('Space'); } else await target.click();
  29  |   await expect(source).toHaveAttribute('aria-pressed', 'false');
  30  | }
  31  |
  32  | test('configuration events persist their selected values before queued saves and actual starts', async ({ page }) => {
  33  |   await openFourth(page);
  34  |   const currentDraft = async () => DraftSchema.parse((await stored(page, 'drafts')).find(d => (d as { levelId: string }).levelId === 'build-loop'));
  35  |   await page.getByRole('tab', { name: '配置与限制' }).click();
  36  |   const limit = page.getByLabel('本次模型调用上限');
  37  |   await limit.selectOption('6');
> 38  |   await expect.poll(async () => (await currentDraft()).editorState.fieldValues.loopMaxModelCalls).toBe(6);
      |                                                                                                   ^ Error: expect(received).toBe(expected) // Object.is equality
  39  |   await expect(limit).toHaveValue('6');
  40  |   await page.getByLabel('服务地址', { exact: true }).fill('https://api.deepseek.com/v1');
  41  |   await page.getByLabel('模型名称', { exact: true }).fill('configuration-event-fixture');
  42  |   await page.getByLabel('普通问答自动历史').check();
  43  |   await expect.poll(async () => (await currentDraft()).solution.bindings[0]).toMatchObject({ endpoint: 'https://api.deepseek.com/v1', model: 'configuration-event-fixture' });
  44  |   await expect.poll(async () => (await currentDraft()).editorState.autoHistoryEnabled).toBe(true);
  45  |   expect((await currentDraft()).solution.agents[0]!.flow.nodes.find(n => n.id === 'messages')!.config.autoHistory).toBe(true);
  46  |   await page.getByRole('tab', { name: '连接执行图' }).click();
  47  |   await page.getByRole('tab', { name: '配置与限制' }).click(); await expect(limit).toHaveValue('6');
  48  |   await page.reload(); await page.getByRole('button', { name: '打开目录' }).click(); await page.getByRole('button', { name: /04.*构建循环/ }).click(); await page.getByRole('button', { name: /工具循环 第 1 轮/ }).click();
  49  |   await page.getByRole('tab', { name: '配置与限制' }).click(); await expect(limit).toHaveValue('6');
  50  |   await expect(page.getByLabel('模型名称', { exact: true })).toHaveValue('configuration-event-fixture');
  51  |   await expect(page.getByLabel('服务地址', { exact: true })).toHaveValue('https://api.deepseek.com/v1');
  52  |   await expect(page.getByLabel('普通问答自动历史')).toBeChecked();
  53  |   await page.getByLabel('API key model').fill(LEVEL04_FAKE_KEY); await page.getByRole('button', { name: '绑定当前会话' }).click();
  54  |   await expect(page.getByText('后端会话已绑定。', { exact: true })).toBeVisible();
  55  |   await page.getByRole('tab', { name: '连接执行图' }).click();
  56  |   await wire(page, 'messages output messages', 'append input messages'); await wire(page, 'call output response', 'append input response'); await wire(page, 'execute output results', 'append input results');
  57  |   const proofs = [];
  58  |   for (const selected of [2, 6]) {
  59  |     await page.getByRole('tab', { name: '配置与限制' }).click(); await limit.selectOption(String(selected));
  60  |     await page.getByLabel('普通问答自动历史').uncheck();
  61  |     await expect.poll(async () => (await currentDraft()).editorState.fieldValues.loopMaxModelCalls).toBe(selected);
  62  |     await expect.poll(async () => (await currentDraft()).editorState.autoHistoryEnabled).toBe(false);
  63  |     await page.getByRole('tab', { name: '连接执行图' }).click();
  64  |     const request = page.waitForRequest(r => r.method() === 'POST' && r.url().endsWith('/api/v1/runs'));
  65  |     await page.getByRole('button', { name: '运行第 1 轮', exact: true }).click(); const sent = (await request).postDataJSON();
  66  |     expect(sent.input.task.maxModelCalls).toBe(selected);
  67  |     await expect(page.getByRole('button', { name: '保存本轮并进入第 2 轮' })).toBeEnabled();
  68  |     const draft = await currentDraft(); const conversations = await stored(page, 'conversationRevisions');
  69  |     const conversation = ConversationRevisionSchema.parse(conversations.filter(c => (c as { draftId: string }).draftId === draft.draftId).sort((a, b) => (a as { generation: number }).generation - (b as { generation: number }).generation).at(-1));
  70  |     expect(loopInput(draft, conversation).task.maxModelCalls).toBe(selected); expect(buildLoopRules(1, selected).limits.maxModelCalls).toBe(selected); expect(compileLoop(draft, conversation).ok).toBe(true);
  71  |     proofs.push({ selected, sent, draft, attempts: await stored(page, 'loopAttempts') });
  72  |   }
  73  |   await mkdir(out, { recursive: true }); await writeFile(`${out}/configuration-events.json`, JSON.stringify({ origin: 'test', realProviderCalls: 0, proofs }, null, 2));
  74  |   await page.getByRole('tab', { name: '配置与限制' }).click(); await page.screenshot({ path: `${out}/configuration-six.png` });
  75  | });
  76  | test('formal React course: three rounds, real fixture evidence, saved reward, restore and refresh', async ({ page }) => {
  77  |   const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
  78  |   await openFourth(page);
  79  |   await page.getByRole('button', { name: '直接动手' }).click();
  80  |   await page.getByRole('tab', { name: '配置与限制' }).click();
  81  |   await expect(page.getByLabel('模型名称', { exact: true })).toHaveValue('deepseek-v4-flash');
  82  |   await page.getByLabel('API key model').fill(LEVEL04_FAKE_KEY); await page.getByRole('button', { name: '绑定当前会话' }).click();
  83  |   await expect(page.getByText('后端会话已绑定。', { exact: true })).toBeVisible();
  84  |   await page.getByRole('tab', { name: '连接执行图' }).click();
  85  |   await wire(page, 'messages output messages', 'append input messages');
  86  |   await wire(page, 'call output response', 'append input response');
  87  |   await wire(page, 'execute output results', 'append input results', true);
  88  |   await page.request.post('/__level04/hold');
  89  |   const baselineRequests = (await (await page.request.get('/__level04/state')).json()).modelRequests.length;
  90  |   await page.getByRole('button', { name: '运行第 1 轮', exact: true }).click();
  91  |   const modelNode = page.locator('#module-panel [data-node-id="call"]');
  92  |   await expect(modelNode).toHaveClass(/is-running/);
  93  |   const activation = await modelNode.getAttribute('data-activation-ids'); expect(activation).toBeTruthy();
  94  |   await page.getByRole('tab', { name: '配置与限制' }).click(); await page.getByRole('tab', { name: '连接执行图' }).click();
  95  |   await expect(modelNode).toHaveAttribute('data-activation-ids', activation!);
  96  |   expect((await (await page.request.get('/__level04/state')).json()).modelRequests.length).toBe(baselineRequests + 1);
  97  |   await page.request.post('/__level04/release-model');
  98  |   await expect(page.locator('#module-panel [data-node-id="execute"]')).toHaveClass(/is-running/);
  99  |   await mkdir(out, { recursive: true }); await page.locator('#module-panel [data-node-id="execute"]').screenshot({ path: `${out}/live-tool-activation.png` });
  100 |   await page.request.post('/__level04/release-tool');
  101 |   await expect(page.getByRole('button', { name: '保存本轮并进入第 2 轮' })).toBeEnabled();
  102 |   await expect(page.locator('#module-panel .loop-node.is-running')).toHaveCount(0);
  103 |   await page.getByRole('tab', { name: '实际消息与结果' }).click();
  104 |   await expect(page.getByLabel('本次实际消息证据')).toContainText('content 为 null');
  105 |   await mkdir(out, { recursive: true }); await page.screenshot({ path: `${out}/round1-evidence-1440.png`, fullPage: true });
  106 |   await page.getByRole('button', { name: '保存本轮并进入第 2 轮' }).click();
  107 |   await page.getByRole('tab', { name: '连接执行图' }).click();
  108 |   await wire(page, 'messages.resume output messages', 'continue input messages');
  109 |   await page.getByRole('button', { name: '运行第 2 轮', exact: true }).click();
  110 |   await expect(page.getByRole('button', { name: '保存本轮并进入第 3 轮' })).toBeEnabled();
  111 |   await page.getByRole('button', { name: '保存本轮并进入第 3 轮' }).click();
  112 |   await wire(page, 'requests output requests', 'has-requests input value');
  113 |   await wire(page, 'append output messages', 'save-history input value');
  114 |   await page.getByRole('button', { name: /循环消息状态/ }).click();
  115 |   await expect(page.getByRole('button', { name: /循环消息状态/ })).toHaveAttribute('aria-pressed', 'true');
  116 |   await page.getByRole('button', { name: 'continue input messages', exact: true }).click();
  117 |   await page.getByLabel('has-requests 分支条件').selectOption('tools');
  118 |   for (const [from, to] of [['requests', 'has-requests'], ['append', 'save-history'], ['save-history', 'continue']]) await wire(page, `${from} exit next`, `${to} entry enter`);
  119 |   await wire(page, 'has-requests exit true', 'execute entry enter');
  120 |   await wire(page, 'has-requests exit false', 'finish entry enter', true);
  121 |   await page.getByRole('button', { name: '全屏显示' }).click();
  122 |   await page.locator('#module-panel').evaluate(el => el.scrollTop = 0);
  123 |   await page.screenshot({ path: `${out}/fullscreen-viewport-1440.png` });
  124 |   await page.getByRole('button', { name: 'call output response', exact: true }).click();
  125 |   await expect(page.getByRole('button', { name: 'call output response', exact: true })).toHaveAttribute('aria-pressed', 'true');
  126 |   await page.keyboard.press('Escape'); await expect(page.getByRole('button', { name: '退出全屏' })).toBeVisible();
  127 |   await page.keyboard.press('Escape'); await expect(page.getByRole('button', { name: '全屏显示' })).toBeFocused();
  128 |   for (const width of [1440, 420, 390]) {
  129 |     await page.setViewportSize({ width, height: 1000 }); await page.emulateMedia({ reducedMotion: 'reduce' });
  130 |     expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  131 |     await page.screenshot({ path: `${out}/round3-wiring-${width}.png`, fullPage: true });
  132 |     await page.evaluate(() => window.scrollTo(0, 0));
  133 |     await page.screenshot({ path: `${out}/wiring-viewport-${width}.png` });
  134 |   }
  135 |   await page.setViewportSize({ width: 1440, height: 1000 });
  136 |   await page.getByRole('button', { name: '运行第 3 轮并评测' }).click();
  137 |   await expect(page.getByRole('region', { name: '通关奖励' })).toBeVisible();
  138 |   const snapshots = await stored(page, 'completionSnapshots'); expect(snapshots).toHaveLength(2);
```