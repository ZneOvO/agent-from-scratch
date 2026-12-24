// 会话页整页不滚：引导再长，也只在引导自己那一栏里滚（docs/plans/learner-experience/session-page-spec.md 第一节）。
import type { Page } from '@playwright/test';
import { expect, test } from './support';

/** 把演示里这一关的引导直接摆到第几个任务、都做完了：每一步都打了勾，还多一块“学到了”，这时候最长。 */
const finishTask = (page: Page, levelId: string, task: number) => page.evaluate(({ levelId, task }) => new Promise<void>((resolve, reject) => {
  const open = indexedDB.open('agent-learning-demo-workspace-v2'); open.onerror = () => reject(open.error);
  open.onsuccess = () => {
    const db = open.result, tx = db.transaction('drafts', 'readwrite'), drafts = tx.objectStore('drafts'), all = drafts.getAll();
    all.onsuccess = () => { const draft = all.result.find(item => item.levelId === levelId); Object.assign(draft.editorState.fieldValues, { sessionRound: Math.max(1, task - 1), sessionGuide: { task, looked: [], skipped: [], did: true, finished: false } }); drafts.put(draft); };
    tx.oncomplete = () => { db.close(); resolve(); }; tx.onerror = () => reject(tx.error);
  };
}), { levelId, task });

for (const [name, levelId, tasks] of [['第九关', 'coding-permissions', 6], ['第十关', 'subagents', 5], ['第十一关', 'integrated', 5]] as const) test(`${name}：引导最长的时候，1080、945、768 三种高度整页都不滚`, async ({ page }) => {
  // 这一关的开场先记成看过。
  await page.addInitScript(() => { if (location.origin !== 'null') localStorage.setItem('agent-learning-demo-story-seen', JSON.stringify([9, 10, 11].map(level => `level-${String(level).padStart(2, '0')}/opening`))); });
  await page.setViewportSize({ width: 1920, height: 1080 }); await page.goto(`/?demo=${levelId}`);
  const body = page.locator('.session-guide .guide-body'); await expect(body).toBeVisible({ timeout: 60_000 }); await expect(page.locator('.session-status')).toContainText('方案已保存');
  let longest = 0;
  for (let task = 1; task <= tasks; task++) {
    await finishTask(page, levelId, task); await page.reload(); await expect(body.locator('.guide-finished')).toBeVisible({ timeout: 60_000 }); await expect(body.locator('.guide-ticked')).not.toHaveCount(0);
    for (const height of [1080, 945, 768]) {
      await page.setViewportSize({ width: 1920, height });
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollHeight - innerHeight), { message: `第 ${task} 个任务，${height} 高` }).toBe(0);
    }
    longest = Math.max(longest, await body.evaluate(element => element.scrollHeight - element.clientHeight));
  }
  // 引导真的比一屏长，上面才算量过。
  expect(longest).toBeGreaterThan(200);
});
