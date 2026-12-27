import { expect, test } from './support';

test('首页可以免 Key 体验，也可以直接进入正式闯关', async ({ page, model }) => {
  await page.goto('/');
  await page.getByRole('link', { name: '免 Key 体验', exact: true }).click();
  await expect(page.getByText('这是演示', { exact: true })).toBeVisible();
  await page.goBack();
  await page.getByRole('link', { name: '正式闯关', exact: true }).click();
  await expect(page.getByRole('region', { name: '连接模型工作台' })).toBeVisible();
  await expect(page.getByText('这是演示', { exact: true })).toHaveCount(0);
  expect(model.requests).toHaveLength(0);
  expect(model.greetings).toHaveLength(0);
});
