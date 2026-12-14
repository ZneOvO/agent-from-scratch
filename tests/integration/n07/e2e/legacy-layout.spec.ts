import { expect, test } from '@playwright/test';
import { N07_KEY } from '../../../fixtures/n07/application';

test('legacy module remains visible after entering an oversized Unicode message', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name: '打开目录' })).toBeEnabled();
  await page.getByRole('button', { name: /^LLM Call/ }).click();
  await page.getByLabel('服务地址', { exact: true }).fill('https://api.deepseek.com');
  await page.getByLabel('模型名称', { exact: true }).fill('deepseek-flash');
  await page.getByLabel('API key model', { exact: true }).fill(N07_KEY);
  await page.getByRole('button', { name: '绑定当前会话' }).click();
  const oversized = '🙂'.repeat(2001);
  const input = page.getByLabel('当前输入', { exact: true });
  const run = page.getByRole('button', { name: '运行并评测', exact: true });
  const requestsBefore = (await (await page.request.get('/__n07/state')).json()).requestCount;
  await input.fill(oversized);
  await expect(page.getByRole('button', { name: /^LLM Call/ })).toBeVisible();
  await expect(input).toBeVisible();
  await expect(run).toBeVisible();
  await run.click();
  await expect(page.getByText(/没有截断，也没有发送模型请求/)).toBeVisible();
  await expect(input).toHaveValue(oversized);
  expect((await (await page.request.get('/__n07/state')).json()).requestCount).toBe(requestsBefore);
  await input.fill('修正后的消息');
  await expect(run).toBeEnabled();
});
