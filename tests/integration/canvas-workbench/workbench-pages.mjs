import { expect } from '@playwright/test';
/** Use the same visible controls for development and packaged fixture journeys. */
export async function openTask(page) {
  if (!await page.locator('dialog.task-reader[open]').count()) await page.getByRole('button', {name:'查看任务',exact:true}).click();
}
export async function returnToCanvas(page) {
  const settings = page.getByRole('button', {name:'关闭设置',exact:true});
  if (await settings.count()) await settings.click();
  const back = page.getByRole('button', {name:'返回画布',exact:true});
  if (await back.count()) await back.click();
}
export async function openResults(page) {
  const trigger = page.locator('[data-action="toggle-results"]');
  if (await trigger.getAttribute('aria-expanded') === 'false') await trigger.click();
}

export async function expectEvaluation(page, result) {
  const dialog = page.locator('dialog[data-feedback-dialog][open]');
  if (result.judgment.outcome !== 'success') {
    await expect(dialog).toHaveCount(0);
    return;
  }
  await expect(dialog).toHaveCount(1);
  await expect(dialog).toHaveAttribute('data-run-id', result.judgment.runId);
  await expect(dialog).toContainText(result.judgment.summary);
  await expect(dialog.getByRole('heading')).toHaveText(result.judgment.teachingPassed ? '本轮教学通过' : '本题通过');
  if (result.judgment.acceptedCase) {
    await expect(page.getByLabel('选择任务')).toHaveValue(result.judgment.acceptedCase.case.caseId);
    await expect(dialog).toContainText(`同一方法 ${result.progress.passed}/${result.progress.required}`);
  }
}
export async function confirmNextCase(page, expectedId) {
  await page.getByRole('button', { name:'确认，进入下一题',exact:true }).click();
  await expect(page.getByLabel('选择任务')).toHaveValue(expectedId);
  await expect(page.getByRole('button', {name:'查看任务',exact:true})).toBeFocused();
  await expect(page.locator('dialog[data-feedback-dialog]')).toHaveCount(0);
}
