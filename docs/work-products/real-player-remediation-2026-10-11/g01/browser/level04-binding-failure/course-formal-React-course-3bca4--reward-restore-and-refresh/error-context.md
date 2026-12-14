# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: course.spec.ts >> formal React course: three rounds, real fixture evidence, saved reward, restore and refresh
- Location: tests\integration\level04\e2e\course.spec.ts:84:1

# Error details

```
Error: expect(locator).toBeVisible() failed

Locator: getByText('后端会话已绑定。', { exact: true })
Expected: visible
Timeout: 15000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" getByText('后端会话已绑定。', { exact: true }) with timeout 15000ms
  - waiting for getByText('后端会话已绑定。', { exact: true })

```

```yaml
- main:
  - heading "从零开始的 Agent 学习" [level=1]
  - text: 当前关卡：构建循环
  - button "打开目录"
  - button "收起日志" [expanded]
  - text: v0.3.0
  - status: 作品保存在当前浏览器。清除站点数据会删除本地存档。
  - group:
    - status: 图、配置与呈现状态已保存。
    - paragraph: LEVEL 04 · 第 1 / 3 轮
    - heading "构建循环" [level=2]
    - text: 完整图与会话保存在当前浏览器
    - button "工具循环 第 1 轮 · 接回真实工具消息 点击编辑接线" [pressed]:
      - strong: 工具循环
      - text: 第 1 轮 · 接回真实工具消息 点击编辑接线
    - button "收起功能页"
    - button "全屏显示"
    - heading "接回真实工具消息" [level=3]
    - paragraph: 新单页；结束在已回传消息组，不再调用模型。
    - tablist "循环功能":
      - tab "配置与限制" [selected]
      - tab "连接执行图"
      - tab "实际消息与结果"
      - tab "尝试与恢复"
    - text: 服务地址
    - textbox "服务地址": https://api.deepseek.com
    - text: 模型名称
    - textbox "模型名称": deepseek-v4-flash
    - paragraph: 凭据会发送到同源后端，仅用于绑定的模型连接。作品自动保存与凭据文件分开。
    - text: API key · model
    - textbox "API key model": level04-only-deterministic-fixture-493827
    - button "绑定当前会话"
    - button "撤销"
    - text: 会话内可用
    - group: 独立凭据文件
    - status: 后端会话已绑定。尚未调用模型；运行时才验证密钥和模型是否可用。
    - text: 本次模型调用上限
    - combobox "本次模型调用上限":
      - option "2 次"
      - option "3 次"
      - option "4 次（默认）"
      - option "5 次"
      - option "6 次" [selected]
    - checkbox "普通问答自动历史" [checked]
    - text: 普通问答自动历史（不会补回传线或自动重复保存工具组）
    - group: 本次全部有效限制与继承绑定
    - button "运行第 1 轮" [disabled]
    - button "保存本轮并进入第 2 轮" [disabled]
    - paragraph: 本次最多 6 次模型 / 4 个工具请求；每批最多 2 个。整次 300 秒；消息容量 197,632 code points。缺线可以保存，真实编译未通过不能运行。
    - button "查看教学"
    - button "提示 1"
    - complementary "运行日志":
      - region "运行观察":
        - heading "运行日志" [level=2]
        - text: 等待第一次运行
        - status: 尚未运行
        - group: 运行时间线 · 0 条事件
        - group: 本地运行记录
```

# Test source

```ts
  1   | import { test, expect } from '@playwright/test';
  2   | import type { Page } from '@playwright/test';
  3   | import { mkdir, writeFile } from 'node:fs/promises';
  4   | import { LEVEL04_FAKE_KEY } from '../../../fixtures/level04/application';
  5   | import { DraftSchema, CompletionSnapshotSchema } from '@agent-learning/contracts';
  6   | import { buildLoopRules } from '../../../../packages/levels/src';
  7   | import { compileLoop, loopInput, savedLoopLimits } from '../../../../apps/web/src/levels/loop-state';
  8   | import { ConversationRevisionSchema } from '@agent-learning/contracts';
  9   | const out = process.env.LEVEL04_EVIDENCE_DIR ?? 'docs/work-products/level-04-build-loop/n04/browser';
  10  | async function stored(page: Page, table: string) {
  11  |   return page.evaluate(async name => { const db = await new Promise<IDBDatabase>((resolve, reject) => { const r = indexedDB.open('agent-learning-workspace'); r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); }); const values = await new Promise<unknown[]>((resolve, reject) => { const r = db.transaction(name).objectStore(name).getAll(); r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); }); db.close(); return values; }, table);
  12  | }
  13  | async function openFourth(page: Page) {
  14  |   await page.goto('/');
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
  38  |   await expect.poll(async () => (await currentDraft()).editorState.fieldValues.loopMaxModelCalls).toBe(6);
  39  |   await expect(limit).toHaveValue('6');
  40  |   await page.getByLabel('服务地址', { exact: true }).fill(''); await page.getByLabel('服务地址', { exact: true }).pressSequentially('https://api.deepseek.com/v1');
  41  |   await page.getByLabel('模型名称', { exact: true }).fill(''); await page.getByLabel('模型名称', { exact: true }).pressSequentially('deepseek-flash');
  42  |   if (!(await page.getByLabel('普通问答自动历史').isChecked())) await page.getByLabel('普通问答自动历史').click();
  43  |   await expect.poll(async () => (await currentDraft()).solution.bindings[0]).toMatchObject({ endpoint: 'https://api.deepseek.com/v1', model: 'deepseek-flash' });
  44  |   await expect.poll(async () => (await currentDraft()).editorState.autoHistoryEnabled).toBe(true);
  45  |   expect((await currentDraft()).solution.agents[0]!.flow.nodes.find(n => n.id === 'messages')!.config.autoHistory).toBe(true);
  46  |   await page.getByRole('tab', { name: '连接执行图' }).click();
  47  |   await page.getByRole('tab', { name: '配置与限制' }).click(); await expect(limit).toHaveValue('6');
  48  |   await page.reload(); await page.getByRole('button', { name: '打开目录' }).click(); await page.getByRole('button', { name: /04.*构建循环/ }).click(); await page.getByRole('button', { name: /工具循环 第 1 轮/ }).click();
  49  |   await page.getByRole('tab', { name: '配置与限制' }).click(); await expect(limit).toHaveValue('6');
  50  |   await expect(page.getByLabel('模型名称', { exact: true })).toHaveValue('deepseek-flash');
  51  |   await expect(page.getByLabel('服务地址', { exact: true })).toHaveValue('https://api.deepseek.com/v1');
  52  |   await expect(page.getByLabel('普通问答自动历史')).toBeChecked();
  53  |   await page.getByLabel('API key model').fill(LEVEL04_FAKE_KEY); await page.getByRole('button', { name: '绑定当前会话' }).click();
  54  |   await expect(page.getByText('后端会话已绑定。', { exact: true })).toBeVisible();
  55  |   await page.getByRole('tab', { name: '连接执行图' }).click();
  56  |   await wire(page, 'messages output messages', 'append input messages'); await wire(page, 'call output response', 'append input response'); await wire(page, 'execute output results', 'append input results');
  57  |   const proofs = [];
  58  |   for (const selected of [2, 6]) {
  59  |     await page.getByRole('tab', { name: '配置与限制' }).click(); await limit.selectOption(String(selected));
  60  |     if (await page.getByLabel('普通问答自动历史').isChecked()) await page.getByLabel('普通问答自动历史').click();
  61  |     await expect.poll(async () => (await currentDraft()).editorState.fieldValues.loopMaxModelCalls).toBe(selected);
  62  |     await expect.poll(async () => (await currentDraft()).editorState.autoHistoryEnabled).toBe(false);
  63  |     await page.reload(); await page.getByRole('button', { name: '打开目录' }).click(); await page.getByRole('button', { name: /04.*构建循环/ }).click(); await page.getByRole('button', { name: /工具循环 第 1 轮/ }).click();
  64  |     await page.getByRole('tab', { name: '配置与限制' }).click(); await expect(limit).toHaveValue(String(selected)); await expect(page.getByLabel('普通问答自动历史')).not.toBeChecked();
  65  |     await page.getByLabel('API key model').fill(LEVEL04_FAKE_KEY); await page.getByRole('button', { name: '绑定当前会话' }).click(); await expect(page.getByText('后端会话已绑定。', { exact: true })).toBeVisible();
  66  |     await page.getByRole('tab', { name: '连接执行图' }).click();
  67  |     const request = page.waitForRequest(r => r.method() === 'POST' && r.url().endsWith('/api/v1/runs'));
  68  |     await page.getByRole('button', { name: '运行第 1 轮', exact: true }).click(); const captured = await request, sent = captured.postDataJSON();
  69  |     const runId = (await (await captured.response())!.json()).handle.runId;
  70  |     expect(sent.input.task.maxModelCalls).toBe(selected);
  71  |     await expect.poll(async () => {
  72  |       const attempts = await stored(page, 'loopAttempts'); const latest = attempts.find(a => (a as { runId?: string }).runId === runId) as { error?: string; report?: { status: string; diagnostics: unknown[] } } | undefined;
  73  |       return latest?.error || (latest?.report?.status === 'completed' ? 'completed' : JSON.stringify(latest?.report ?? null));
  74  |     }).toBe('completed');
  75  |     await expect(page.getByRole('button', { name: '运行第 1 轮', exact: true })).toBeEnabled();
  76  |     const draft = await currentDraft(); const conversations = await stored(page, 'conversationRevisions');
  77  |     const conversation = ConversationRevisionSchema.parse(conversations.filter(c => (c as { draftId: string }).draftId === draft.draftId).sort((a, b) => (a as { generation: number }).generation - (b as { generation: number }).generation).at(-1));
  78  |     expect(loopInput(draft, conversation).task.maxModelCalls).toBe(selected); expect(buildLoopRules(1, selected).limits.maxModelCalls).toBe(selected); expect(compileLoop(draft, conversation).ok).toBe(true);
  79  |     proofs.push({ selected, sent, draft, attempts: await stored(page, 'loopAttempts') });
  80  |   }
  81  |   await mkdir(out, { recursive: true }); await writeFile(`${out}/configuration-events.json`, JSON.stringify({ origin: 'test', realProviderCalls: 0, proofs }, null, 2));
  82  |   await page.getByRole('tab', { name: '配置与限制' }).click(); await page.screenshot({ path: `${out}/configuration-six.png` });
  83  | });
  84  | test('formal React course: three rounds, real fixture evidence, saved reward, restore and refresh', async ({ page }) => {
  85  |   const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
  86  |   await openFourth(page);
  87  |   await page.getByRole('button', { name: '直接动手' }).click();
  88  |   await page.getByRole('tab', { name: '配置与限制' }).click();
  89  |   await expect(page.getByLabel('模型名称', { exact: true })).toHaveValue('deepseek-v4-flash');
  90  |   await page.getByLabel('本次模型调用上限').selectOption('6');
  91  |   await expect(page.getByLabel('本次模型调用上限')).toHaveValue('6');
  92  |   await page.getByLabel('API key model').fill(LEVEL04_FAKE_KEY); await page.getByRole('button', { name: '绑定当前会话' }).click();
> 93  |   await expect(page.getByText('后端会话已绑定。', { exact: true })).toBeVisible();
      |                                                             ^ Error: expect(locator).toBeVisible() failed
  94  |   await page.getByRole('tab', { name: '连接执行图' }).click();
  95  |   await page.getByRole('button', { name: 'call output text', exact: true }).click();
  96  |   await page.getByRole('button', { name: 'append input messages', exact: true }).click();
  97  |   await expect(page.locator('.loop-status')).toContainText('类型错误');
  98  |   await expect(page.locator('.loop-selection')).toContainText('call.text');
  99  |   await wire(page, 'messages output messages', 'append input messages');
  100 |   await wire(page, 'call output response', 'append input response');
  101 |   await wire(page, 'execute output results', 'append input results', true);
  102 |   await page.request.post('/__level04/hold');
  103 |   const baselineRequests = (await (await page.request.get('/__level04/state')).json()).modelRequests.length;
  104 |   await page.getByRole('button', { name: '运行第 1 轮', exact: true }).click();
  105 |   const modelNode = page.locator('#module-panel [data-node-id="call"]');
  106 |   await expect(modelNode).toHaveClass(/is-running/);
  107 |   const activation = await modelNode.getAttribute('data-activation-ids'); expect(activation).toBeTruthy();
  108 |   await page.getByRole('tab', { name: '配置与限制' }).click(); await page.getByRole('tab', { name: '连接执行图' }).click();
  109 |   await expect(modelNode).toHaveAttribute('data-activation-ids', activation!);
  110 |   expect((await (await page.request.get('/__level04/state')).json()).modelRequests.length).toBe(baselineRequests + 1);
  111 |   await page.request.post('/__level04/release-model');
  112 |   await expect(page.locator('#module-panel [data-node-id="execute"]')).toHaveClass(/is-running/);
  113 |   await mkdir(out, { recursive: true }); await page.locator('#module-panel [data-node-id="execute"]').screenshot({ path: `${out}/live-tool-activation.png` });
  114 |   await page.request.post('/__level04/release-tool');
  115 |   await expect(page.getByRole('button', { name: '保存本轮并进入第 2 轮' })).toBeEnabled();
  116 |   await expect(page.locator('#module-panel .loop-node.is-running')).toHaveCount(0);
  117 |   await page.getByRole('tab', { name: '实际消息与结果' }).click();
  118 |   await expect(page.getByLabel('本次实际消息证据')).toContainText('content 为 null');
  119 |   await mkdir(out, { recursive: true }); await page.screenshot({ path: `${out}/round1-evidence-1440.png`, fullPage: true });
  120 |   await page.getByRole('button', { name: '保存本轮并进入第 2 轮' }).click();
  121 |   await page.getByRole('tab', { name: '连接执行图' }).click();
  122 |   await wire(page, 'messages.resume output messages', 'continue input messages');
  123 |   await page.getByRole('button', { name: '运行第 2 轮', exact: true }).click();
  124 |   await expect(page.getByRole('button', { name: '保存本轮并进入第 3 轮' })).toBeEnabled();
  125 |   await page.getByRole('button', { name: '保存本轮并进入第 3 轮' }).click();
  126 |   await wire(page, 'requests output requests', 'has-requests input value');
  127 |   await wire(page, 'append output messages', 'save-history input value');
  128 |   await page.getByRole('button', { name: /循环消息状态/ }).click();
  129 |   await expect(page.getByRole('button', { name: /循环消息状态/ })).toHaveAttribute('aria-pressed', 'true');
  130 |   await page.getByRole('button', { name: 'continue input messages', exact: true }).click();
  131 |   await page.getByLabel('has-requests 分支条件').selectOption('tools');
  132 |   for (const [from, to] of [['requests', 'has-requests'], ['append', 'save-history'], ['save-history', 'continue']]) await wire(page, `${from} exit next`, `${to} entry enter`);
  133 |   await wire(page, 'has-requests exit true', 'execute entry enter');
  134 |   await wire(page, 'has-requests exit false', 'finish entry enter', true);
  135 |   await page.getByRole('button', { name: '全屏显示' }).click();
  136 |   await page.locator('#module-panel').evaluate(el => el.scrollTop = 0);
  137 |   await page.screenshot({ path: `${out}/fullscreen-viewport-1440.png` });
  138 |   await page.getByRole('button', { name: 'call output response', exact: true }).click();
  139 |   await expect(page.getByRole('button', { name: 'call output response', exact: true })).toHaveAttribute('aria-pressed', 'true');
  140 |   await page.keyboard.press('Escape'); await expect(page.getByRole('button', { name: '退出全屏' })).toBeVisible();
  141 |   await page.keyboard.press('Escape'); await expect(page.getByRole('button', { name: '全屏显示' })).toBeFocused();
  142 |   for (const width of [1440, 420, 390]) {
  143 |     await page.setViewportSize({ width, height: 1000 }); await page.emulateMedia({ reducedMotion: 'reduce' });
  144 |     expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  145 |     await page.screenshot({ path: `${out}/round3-wiring-${width}.png`, fullPage: true });
  146 |     await page.evaluate(() => window.scrollTo(0, 0));
  147 |     await page.screenshot({ path: `${out}/wiring-viewport-${width}.png` });
  148 |   }
  149 |   await page.setViewportSize({ width: 1440, height: 1000 });
  150 |   await page.request.post('/__level04/hold');
  151 |   const cancellingEvaluation = page.waitForResponse(r => r.request().method() === 'POST' && r.url().endsWith('/api/v1/evaluations'));
  152 |   await page.getByRole('button', { name: '运行第 3 轮并评测' }).click();
  153 |   const evaluationId = (await (await cancellingEvaluation).json()).handle.evaluationId;
  154 |   await expect(page.locator('#module-panel [data-node-id="call"]')).toHaveClass(/is-running/);
  155 |   const cancelResponse = page.waitForResponse(r => r.request().method() === 'POST' && r.url().includes(`/evaluations/${evaluationId}/cancel`));
  156 |   await page.getByRole('button', { name: '停止运行', exact: true }).first().click();
  157 |   try {
  158 |     await expect.poll(() => page.evaluate(async id => (await (await fetch(`/api/v1/evaluations/${id}`)).json()).report.status, evaluationId)).toBe('incomplete');
  159 |     await expect(page.getByRole('button', { name: '运行第 3 轮并评测' })).toBeDisabled();
  160 |   } finally {
  161 |     await page.request.post('/__level04/release-model'); await page.request.post('/__level04/release-tool');
  162 |   }
  163 |   await cancelResponse;
  164 |   await expect(page.getByRole('button', { name: '运行第 3 轮并评测' })).toBeEnabled();
  165 |   await expect(page.getByRole('button', { name: '停止运行', exact: true })).toHaveCount(0);
  166 |   await expect(page.locator('#module-panel .loop-node.is-running')).toHaveCount(0);
  167 |   await expect(page.getByRole('region', { name: '运行观察' }).locator('.run-status')).toHaveText('已停止');
  168 |   await expect(page.getByText('已停止。部分回复和本次尝试已保存，可以手动重试。').first()).toBeVisible();
  169 |   const stoppedAttempts = await stored(page, 'loopAttempts');
  170 |   expect(stoppedAttempts.some(a => (a as { report?: { status: string } }).report?.status === 'cancelled')).toBe(true);
  171 |   await writeFile(`${out}/stopped-state.json`, JSON.stringify({ origin: 'test', realProviderCalls: 0, attempts: stoppedAttempts, log: await page.getByRole('region', { name: '运行观察' }).innerText(), calls: await (await page.request.get('/__level04/state')).json() }, null, 2));
  172 |   await page.setViewportSize({ width: 1920, height: 1080 });
  173 |   await page.screenshot({ path: `${out}/stopped-state-1920.png` });
  174 |   await page.setViewportSize({ width: 1440, height: 1000 });
  175 |   await page.getByRole('button', { name: '运行第 3 轮并评测' }).click();
  176 |   await expect(page.getByRole('region', { name: '通关奖励' })).toBeVisible();
  177 |   const snapshots = await stored(page, 'completionSnapshots'); expect(snapshots).toHaveLength(2);
  178 |   const loopSnapshot = snapshots.map(s => CompletionSnapshotSchema.parse(s)).find(s => s.levelId === 'build-loop')!;
  179 |   expect(loopSnapshot.evaluationSnapshot.fixedInput.task.maxModelCalls).toBe(6);
  180 |   expect(savedLoopLimits(loopSnapshot)?.maxModelCalls).toBe(6);
  181 |   await writeFile(`${out}/actual-fixture-records.json`, JSON.stringify({ evidenceOrigin: 'test', realProviderCalls: 0, note: 'Formal React entry and actual HTTP kernel; deterministic provider fixture.', attempts: await stored(page, 'loopAttempts'), snapshots, readonlyCode: await page.getByLabel('只读执行代码', { exact: true }).first().textContent() }, null, 2));
  182 |   await page.getByRole('tab', { name: '实际消息与结果' }).click();
  183 |   await expect(page.getByLabel('知识卡')).toContainText('Actual Numbers');
  184 |   await expect(page.getByLabel('知识卡')).toContainText('Actual if Statements');
  185 |   await page.screenshot({ path: `${out}/round3-cards-reward-1440.png`, fullPage: true });
  186 |   await page.getByLabel('知识卡').scrollIntoViewIfNeeded();
  187 |   await page.screenshot({ path: `${out}/cards-viewport-1440.png` });
  188 |   await page.setViewportSize({ width: 390, height: 1000 });
  189 |   await page.getByLabel('知识卡').scrollIntoViewIfNeeded();
  190 |   await page.screenshot({ path: `${out}/cards-viewport-390.png` });
  191 |   await page.setViewportSize({ width: 1440, height: 1000 });
  192 |   await page.getByText('展开实际通过的工具循环与限制', { exact: true }).click();
  193 |   await page.screenshot({ path: `${out}/passed-loop-expanded-1440.png`, fullPage: true });
```