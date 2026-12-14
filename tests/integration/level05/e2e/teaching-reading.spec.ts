import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';

const out = process.env.LEVEL05_EVIDENCE_DIR ?? 'test-results/level05-teaching-reading';
test.use({ viewport: { width: 1920, height: 1080 } });
async function stable(page: Page) {
  await expect(page.getByRole('region', { name: '第五关工作区' })).toBeVisible();
  await expect(page.getByRole('button', { name: '恢复连接与已保存会话' })).toBeEnabled();
  await expect(page.locator('.session-status')).toContainText(/空闲|已保存 \/ 暂停待办/);
  await expect(page.locator('.session-status')).not.toContainText(/正在重连|状态待确认|核验并恢复/);
}
async function immutable(page: Page) {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>(resolve => { const r = indexedDB.open('agent-learning-workspace'); r.onsuccess = () => resolve(r.result); });
    const result: Record<string, { count: number; sha256: string }> = {};
    for (const name of ['sessionGroups', 'sessionBlobs', 'sessionEvidence', 'sessionConsumptions', 'sessionInputs', 'sessionRuns', 'completionSnapshots']) {
      const values = await new Promise<unknown[]>(resolve => { const r = db.transaction(name).objectStore(name).getAll(); r.onsuccess = () => resolve(r.result); });
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(values)));
      result[name] = { count: values.length, sha256: [...new Uint8Array(digest)].map(x => x.toString(16).padStart(2, '0')).join('') };
    }
    db.close(); return result;
  });
}
async function top(page: Page) { await page.evaluate(() => { window.scrollTo(0, 0); document.querySelector('.session-workspace')?.scrollTo(0, 0); }); }
test('n07 retained old messages and works at 1080p without model or tool calls', async ({ page }) => {
  test.skip(!process.env.LEVEL05_RESUME_SCENE, 'Requires an explicitly retained test-only profile and matching signer.');
  await mkdir(out, { recursive: true });
  await page.goto('/');
  const establish = page.getByRole('button', { name: '建立新会话', exact: true });
  await expect.poll(async () => await establish.isVisible() || await page.getByRole('region', { name: '第五关工作区' }).isVisible()).toBe(true);
  if (await establish.isVisible()) await establish.click();
  await stable(page);
  const before = await immutable(page), initial = await (await page.request.get('/__level05/state')).json();
  const evidence: Record<string, unknown> = { viewport: { width: 1920, height: 1080 }, source: 'retained n02 pre-delivery profile; only editor teaching-round fixture changed', before };
  for (const round of process.env.LEVEL07_WORKS_ONLY ? [] : [3, 4, 5]) {
    await page.evaluate(async value => {
      const db = await new Promise<IDBDatabase>(resolve => { const r = indexedDB.open('agent-learning-workspace'); r.onsuccess = () => resolve(r.result); });
      const rows = await new Promise<{ levelId: string; editorState: { fieldValues: Record<string, unknown> } }[]>(resolve => { const r = db.transaction('drafts').objectStore('drafts').getAll(); r.onsuccess = () => resolve(r.result); });
      const draft = rows.find(row => row.levelId === 'session-control')!; draft.editorState.fieldValues.sessionRound = value;
      const tx = db.transaction('drafts', 'readwrite'); tx.objectStore('drafts').put(draft); await new Promise<void>(resolve => { tx.oncomplete = () => resolve(); }); db.close();
    }, round);
    await page.reload(); await stable(page); await page.getByRole('tab', { name: '课程', exact: true }).click(); await top(page);
    await page.screenshot({ path: `${out}/round-${round}-ordinary.png` });
    await page.locator('.session-help > summary').click();
    await page.locator('.session-course').scrollIntoViewIfNeeded(); await page.screenshot({ path: `${out}/round-${round}-advanced.png` });
  }
  await page.getByRole('tab', { name: '会话', exact: true }).click();
  await page.locator('.session-list').getByRole('button', { name: /A 算术学习/ }).click(); await stable(page);
  await page.getByRole('button', { name: '使用示例文字：当前任务', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: '示例文字' });
  await dialog.getByRole('textbox', { name: '可编辑模板文本' }).fill('只编辑学习意图；不发送，不改变旧历史。');
  await page.screenshot({ path: out + '/template-edit-preview.png' });
  await dialog.getByRole('button', { name: '取消', exact: true }).click();
  await page.getByText('查看每次发给模型的消息', { exact: true }).click();
  expect(await page.locator('.captured-request').count()).toBe(0);
  const request = page.locator('summary').filter({ hasText: /^第 \d+ 次调用模型/ }).first(); await request.click();
  await expect(page.locator('.captured-request')).toHaveCount(1);
  evidence.firstOldRequestRoles = await page.locator('.captured-request article').evaluateAll(nodes => nodes.map(node => node.getAttribute('data-role')));
  await page.locator('.captured-request').scrollIntoViewIfNeeded(); await page.screenshot({ path: out + '/old-actual-request.png' });
  const positions: unknown[] = [];
  for (const topic of ['A 算术学习', 'B 条件分支学习']) {
    await page.getByRole('tab', { name: '会话', exact: true }).click(); await page.locator('.session-list').getByRole('button', { name: new RegExp(topic) }).click(); await expect(page.locator('.session-main h3').first()).toHaveText(topic); await stable(page);
    const deliveryTab = page.getByRole('tab', { name: '作品与评测', exact: true }); await deliveryTab.click();
    // The workspace always fills the window below the top bar; there is no separate fullscreen mode.
    for (const full of [false]) {
      await top(page);
      const button = page.getByRole('button', { name: '选择作品并评测', exact: true });
      const rect = await button.boundingBox(), artifactCount = await page.locator('.session-artifact').count();
      await page.screenshot({ path: `${out}/${topic.startsWith('A') ? 'arithmetic' : 'conditionals'}-${full ? 'fullscreen' : 'ordinary'}.png` });
      await deliveryTab.focus(); let tabs = 0;
      while (!(await button.evaluate(node => node === document.activeElement)) && tabs < 120) { await page.keyboard.press('Tab'); tabs++; }
      const focused = await button.evaluate(node => node === document.activeElement);
      positions.push({ topic, full, artifactCount, initialRect: rect, tabsFromDeliveryTab: tabs, focused, focusedRect: await button.boundingBox() });
      // Between the tabs and the panel sit the viewed-session select and the two check buttons.
      if (process.env.LEVEL07_EXPECT_REACHABLE) { expect(rect!.y).toBeLessThan(1080); expect(tabs).toBeLessThanOrEqual(4); expect(focused).toBe(true); }
    }
  }
  const after = await immutable(page), final = await (await page.request.get('/__level05/state')).json();
  evidence.positions = positions; evidence.after = after; evidence.modelDelta = final.calls - initial.calls; evidence.toolDelta = final.tools.length - initial.tools.length;
  await writeFile(out + '/observations.json', JSON.stringify(evidence, null, 2));
  expect(after).toEqual(before); expect(evidence.modelDelta).toBe(0); expect(evidence.toolDelta).toBe(0);
});
