# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: teaching-reading.spec.ts >> n07 retained old messages and works at 1080p without model or tool calls
- Location: tests\integration\level05\e2e\teaching-reading.spec.ts:26:1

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
  - text: 当前关卡：正在连接
  - button "打开目录" [disabled]
  - button "收起日志" [expanded]
  - text: v0.3.0
  - status: 后端会话已失效。请建立新会话并重新绑定凭据；本地草稿和已保存成绩保留。
  - button "建立新会话"
  - group
  - heading "连接课程，开始构建" [level=2]
  - paragraph: 通用编辑器、运行记录和本地保存已就绪。课程内容由同源服务提供。
```

# Test source

```ts
  1  | import { test, expect } from '@playwright/test';
  2  | import type { Page } from '@playwright/test';
  3  | import { mkdir, writeFile } from 'node:fs/promises';
  4  | 
  5  | const out = process.env.LEVEL05_EVIDENCE_DIR ?? 'test-results/level05-teaching-reading';
  6  | test.use({ viewport: { width: 1920, height: 1080 } });
  7  | async function stable(page: Page) {
> 8  |   await expect(page.getByRole('region', { name: '第五关工作区' })).toBeVisible();
     |                                                              ^ Error: expect(locator).toBeVisible() failed
  9  |   await expect(page.getByRole('button', { name: '恢复连接与已保存会话' })).toBeEnabled();
  10 |   await expect(page.locator('.session-status')).toContainText(/空闲|已保存 \/ 暂停待办/);
  11 |   await expect(page.locator('.session-status')).not.toContainText(/正在重连|状态待确认|核验并恢复/);
  12 | }
  13 | async function immutable(page: Page) {
  14 |   return page.evaluate(async () => {
  15 |     const db = await new Promise<IDBDatabase>(resolve => { const r = indexedDB.open('agent-learning-workspace'); r.onsuccess = () => resolve(r.result); });
  16 |     const result: Record<string, { count: number; sha256: string }> = {};
  17 |     for (const name of ['sessionGroups', 'sessionBlobs', 'sessionEvidence', 'sessionConsumptions', 'sessionInputs', 'sessionRuns', 'completionSnapshots']) {
  18 |       const values = await new Promise<unknown[]>(resolve => { const r = db.transaction(name).objectStore(name).getAll(); r.onsuccess = () => resolve(r.result); });
  19 |       const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(values)));
  20 |       result[name] = { count: values.length, sha256: [...new Uint8Array(digest)].map(x => x.toString(16).padStart(2, '0')).join('') };
  21 |     }
  22 |     db.close(); return result;
  23 |   });
  24 | }
  25 | async function top(page: Page) { await page.evaluate(() => { window.scrollTo(0, 0); document.querySelector('.session-workspace')?.scrollTo(0, 0); }); }
  26 | test('n07 retained old messages and works at 1080p without model or tool calls', async ({ page }) => {
  27 |   await mkdir(out, { recursive: true });
  28 |   await page.goto('/');
  29 |   const establish = page.getByRole('button', { name: '建立新会话', exact: true });
  30 |   if (await establish.isVisible()) await establish.click();
  31 |   await stable(page);
  32 |   const before = await immutable(page), initial = await (await page.request.get('/__level05/state')).json();
  33 |   const evidence: Record<string, unknown> = { viewport: { width: 1920, height: 1080 }, source: 'retained n02 pre-delivery profile; only editor teaching-round fixture changed', before };
  34 |   for (const round of process.env.LEVEL07_WORKS_ONLY ? [] : [3, 4, 5]) {
  35 |     await page.evaluate(async value => {
  36 |       const db = await new Promise<IDBDatabase>(resolve => { const r = indexedDB.open('agent-learning-workspace'); r.onsuccess = () => resolve(r.result); });
  37 |       const rows = await new Promise<{ levelId: string; editorState: { fieldValues: Record<string, unknown> } }[]>(resolve => { const r = db.transaction('drafts').objectStore('drafts').getAll(); r.onsuccess = () => resolve(r.result); });
  38 |       const draft = rows.find(row => row.levelId === 'session-control')!; draft.editorState.fieldValues.sessionRound = value;
  39 |       const tx = db.transaction('drafts', 'readwrite'); tx.objectStore('drafts').put(draft); await new Promise<void>(resolve => { tx.oncomplete = () => resolve(); }); db.close();
  40 |     }, round);
  41 |     await page.reload(); await stable(page); await page.getByRole('tab', { name: '五轮教学', exact: true }).click(); await top(page);
  42 |     await page.screenshot({ path: `${out}/round-${round}-ordinary.png` });
  43 |     await page.getByText('局部接线例子', { exact: true }).click(); await page.getByRole('button', { name: /帮助 4.*完整参考/ }).click();
  44 |     await page.locator('.session-course').scrollIntoViewIfNeeded(); await page.screenshot({ path: `${out}/round-${round}-advanced.png` });
  45 |   }
  46 |   await page.getByRole('tab', { name: 'Session 会话', exact: true }).click();
  47 |   await page.locator('.session-list').getByRole('button', { name: /A 算术学习/ }).click(); await stable(page);
  48 |   await page.getByRole('button', { name: '查看与编辑当前任务模板', exact: true }).click();
  49 |   const dialog = page.getByRole('dialog', { name: '编辑并预览任务模板' });
  50 |   await dialog.getByRole('textbox', { name: '可编辑模板文本' }).fill('只编辑学习意图；不发送，不改变旧历史。');
  51 |   await dialog.getByText('发送前原文预览', { exact: true }).click(); await page.screenshot({ path: out + '/template-edit-preview.png' });
  52 |   await dialog.getByRole('button', { name: '取消模板编辑' }).click();
  53 |   await page.getByText('完整有效历史与实际请求详情', { exact: true }).click();
  54 |   expect(await page.locator('.captured-request').count()).toBe(0);
  55 |   const request = page.locator('summary').filter({ hasText: /^实际模型请求 ·/ }).first(); await request.click();
  56 |   await expect(page.locator('.captured-request')).toHaveCount(1);
  57 |   evidence.firstOldRequestRoles = await page.locator('.captured-request article').evaluateAll(nodes => nodes.map(node => node.getAttribute('data-role')));
  58 |   await page.locator('.captured-request').scrollIntoViewIfNeeded(); await page.screenshot({ path: out + '/old-actual-request.png' });
  59 |   const positions: unknown[] = [];
  60 |   for (const topic of ['A 算术学习', 'B 条件分支学习']) {
  61 |     await page.getByRole('tab', { name: 'Session 会话', exact: true }).click(); await page.locator('.session-list').getByRole('button', { name: new RegExp(topic) }).click(); await stable(page);
  62 |     const deliveryTab = page.getByRole('tab', { name: '作品与交付', exact: true }); await deliveryTab.click();
  63 |     for (const full of [false, true]) {
  64 |       if (full) await page.getByRole('button', { name: '全屏工作区', exact: true }).click();
  65 |       await top(page);
  66 |       const button = page.getByRole('button', { name: '交付评测：确认 A / B 实际材料', exact: true });
  67 |       const rect = await button.boundingBox(), artifactCount = await page.locator('.session-artifact').count();
  68 |       await page.screenshot({ path: `${out}/${topic.startsWith('A') ? 'arithmetic' : 'conditionals'}-${full ? 'fullscreen' : 'ordinary'}.png` });
  69 |       await deliveryTab.focus(); let tabs = 0;
  70 |       while (!(await button.evaluate(node => node === document.activeElement)) && tabs < 120) { await page.keyboard.press('Tab'); tabs++; }
  71 |       const focused = await button.evaluate(node => node === document.activeElement);
  72 |       positions.push({ topic, full, artifactCount, initialRect: rect, tabsFromDeliveryTab: tabs, focused, focusedRect: await button.boundingBox() });
  73 |       if (process.env.LEVEL07_EXPECT_REACHABLE) { expect(rect!.y).toBeLessThan(1080); expect(tabs).toBe(1); expect(focused).toBe(true); }
  74 |       if (full) await page.getByRole('button', { name: '退出全屏', exact: true }).click();
  75 |     }
  76 |   }
  77 |   const after = await immutable(page), final = await (await page.request.get('/__level05/state')).json();
  78 |   evidence.positions = positions; evidence.after = after; evidence.modelDelta = final.calls - initial.calls; evidence.toolDelta = final.tools.length - initial.tools.length;
  79 |   await writeFile(out + '/observations.json', JSON.stringify(evidence, null, 2));
  80 |   expect(after).toEqual(before); expect(evidence.modelDelta).toBe(0); expect(evidence.toolDelta).toBe(0);
  81 | });
  82 | 
```