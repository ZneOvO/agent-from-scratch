import { expect, test } from './support';

test('首页可以免 Key 体验，也可以直接进入正式闯关', async ({ page, model }) => {
  await page.goto('/');
  // 课程趁空先下载好，点进去不用再等。
  await page.waitForResponse(response => /\/assets\/main-[^/]+\.js$/.test(response.url()) && response.ok());
  await expect(page.locator('.station')).toBeVisible();
  await page.locator('#start').getByRole('link', { name: '免 Key 体验', exact: true }).click();
  await expect(page.getByText('这是演示', { exact: true })).toBeVisible();
  await page.goBack();
  // 退回来过场已经收掉，按钮照样能点。
  await expect(page.getByText('正在打开课程')).toHaveCount(0);
  await page.locator('#start').getByRole('link', { name: '正式闯关', exact: true }).click();
  await expect(page.getByRole('region', { name: '连接模型工作台' })).toBeVisible();
  await expect(page.getByText('这是演示', { exact: true })).toHaveCount(0);
  await expect(page.getByText('正在打开课程')).toHaveCount(0);
  expect(model.requests).toHaveLength(0);
  expect(model.greetings).toHaveLength(0);
});

test('首页滚轮拨一格换一屏，信点一下翻面，最后一屏也能进课程', async ({ page }) => {
  await page.goto('/');
  const dots = page.getByRole('navigation', { name: '页面位置' }), here = (name: string) => expect(dots.getByRole('link', { name })).toHaveAttribute('aria-current', 'true');
  const settled = (screen: number) => expect.poll(() => page.evaluate(() => scrollY / innerHeight)).toBe(screen);
  await here('开场');
  await page.mouse.move(700, 500); await page.mouse.wheel(0, 100); await settled(1); await here('为什么学');
  await page.mouse.move(5, 500);
  const letter = page.getByRole('button', { name: /想动手/ });
  await letter.focus(); await page.keyboard.press('Enter'); await expect(letter).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Enter'); await expect(letter).toHaveAttribute('aria-pressed', 'false');
  await page.mouse.wheel(0, -100); await settled(0); await here('开场');
  await dots.getByRole('link', { name: '开始' }).click(); await settled(3); await here('开始');
  await page.locator('#begin').getByRole('link', { name: '免 Key 体验', exact: true }).click();
  await expect(page.getByText('这是演示', { exact: true })).toBeVisible();
});

test('减少动态效果时首页不动，直接打开课程；课程没下载下来能再试', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(page.locator('.station')).toHaveAttribute('data-still', '');
  await page.mouse.move(700, 500); await page.mouse.wheel(0, 100);
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(100);
  await page.route(/\/assets\/main-[^/]+\.js$/, route => route.abort());
  await page.goto('/?learn');
  await expect(page.getByRole('status')).toHaveText('课程没有下载下来。检查一下网络，再试一次');
  await page.unroute(/\/assets\/main-[^/]+\.js$/);
  await page.getByRole('button', { name: '再试一次' }).click();
  await expect(page.getByRole('region', { name: '连接模型工作台' })).toBeVisible();
});
