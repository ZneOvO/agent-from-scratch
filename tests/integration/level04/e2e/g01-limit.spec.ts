import { test, expect } from '@playwright/test';
test('g01 public model limit persists the selected value', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name: '打开目录' })).toBeEnabled();
  const source = await (await page.request.get('/__level04/seed')).json();
  await page.evaluate(async snapshot => {
    const db = await new Promise<IDBDatabase>(resolve => { const r = indexedDB.open('agent-learning-workspace'); r.onsuccess = () => resolve(r.result); });
    const tx = db.transaction(['completionSnapshots', 'progress'], 'readwrite'); tx.objectStore('completionSnapshots').put(snapshot); tx.objectStore('progress').put({ levelId: 'call-tools', completedSnapshotIds: [snapshot.snapshotId], acceptedEvaluationIds: [snapshot.evaluationId], unlockedCapabilities: snapshot.rewards, updatedAt: snapshot.createdAt }); await new Promise<void>(resolve => { tx.oncomplete = () => resolve(); }); db.close();
  }, source);
  await page.reload(); await page.getByRole('button', { name: '打开目录' }).click(); await page.getByRole('button', { name: /04.*构建循环/ }).click(); await page.getByRole('button', { name: /工具循环 第 1 轮/ }).click();
  await page.getByRole('tab', { name: '配置与限制' }).click();
  await page.getByLabel('本次模型调用上限', { exact: true }).selectOption('6');
  await expect(page.getByLabel('本次模型调用上限', { exact: true })).toHaveValue('6');
});
