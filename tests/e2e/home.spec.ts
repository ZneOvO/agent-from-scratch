import { expect, test } from './support';

test('首页可以免 Key 体验，也可以直接进入正式闯关', async ({ page, model }) => {
  await page.goto('/');
  // 课程趁空先下载好，点进去不用再等。
  const early = await page.waitForResponse(response => /\/assets\/main-[^/]+\.js$/.test(response.url()) && response.ok());
  // 线上的响应头有 Vary: origin：提前下载的请求要和正式加载时一样带 Origin，不然缓存用不上，会再下载一遍。
  expect((await early.request().allHeaders())['origin']).toBe(new URL(page.url()).origin);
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
  // 换过来的时候鼠标正停在信上：还是正面，点了才翻。
  const letter = page.getByRole('button', { name: /想动手/ });
  // 按坐标点，不用 click()：信还在浮上来的时候，它会自己滚动页面去找。
  await expect.poll(() => letter.evaluate(element => getComputedStyle(element.parentElement!).opacity)).toBe('1');
  const box = (await letter.boundingBox())!; await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.waitForTimeout(300); await expect(page.locator('.letter[aria-pressed=true]')).toHaveCount(0);
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2); await expect(letter).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Enter'); await expect(letter).toHaveAttribute('aria-pressed', 'false');
  await page.mouse.wheel(0, -100); await settled(0); await here('开场');
  // 整屏离开以后，文字的动效收起来，下次来再放一遍。
  await expect(page.locator('#why')).not.toHaveAttribute('data-told'); await expect(page.locator('#start')).toHaveAttribute('data-told', '');
  await dots.getByRole('link', { name: '开始' }).click(); await settled(3); await here('开始');
  await page.locator('#begin').getByRole('link', { name: '免 Key 体验', exact: true }).click();
  await expect(page.getByText('这是演示', { exact: true })).toBeVisible();
});

test('首页换屏一口气到位：滚轮不停在半路，触控板的惯性不多换一屏，半路能反悔，键盘也能翻', async ({ page }) => {
  await page.goto('/'); const place = () => page.evaluate(() => scrollY / innerHeight), settled = (screen: number) => expect.poll(place).toBe(screen), rest = () => page.waitForTimeout(1_000);
  await expect(page.locator('.station')).toBeVisible(); await page.mouse.move(700, 500);
  // 一格：从动到停，中间没有哪一段停住。
  await page.evaluate(() => { const path: number[] = []; Object.assign(window, { path }); const step = () => { path.push(scrollY); requestAnimationFrame(step); }; requestAnimationFrame(step); });
  await page.mouse.wheel(0, 100); await settled(1);
  const stopped = await page.evaluate(() => { const path = (window as unknown as { path: number[] }).path, moving = path.filter((y, i) => i > 0 && y !== path[i - 1]), low = path.findIndex(y => y > 0), high = path.findIndex(y => y >= innerHeight - 2); let run = 0, longest = 0; for (let i = low + 1; i < high; i++) { run = path[i] === path[i - 1] ? run + 1 : 0; longest = Math.max(longest, run); } return moving.length > 5 ? longest : 999; });
  expect(stopped).toBeLessThan(6); await rest();
  // 触控板：先越来越快，松手以后一下比一下小，拖得比换屏还久。在页面里按 16 毫秒一次发，从外面发会忽快忽慢。
  await page.evaluate(async () => { for (const deltaY of [3, 12, 40, 80, ...Array.from({ length: 75 }, (_, i) => 90 * .95 ** i)]) { document.body.dispatchEvent(new WheelEvent('wheel', { deltaY, bubbles: true, cancelable: true })); await new Promise(done => setTimeout(done, 16)); } });
  await rest(); await settled(2);
  // 换到半路往回拨。
  await page.mouse.wheel(0, 100); await expect.poll(place).toBeGreaterThan(2.2); await page.mouse.wheel(0, -100); await settled(2); await rest();
  await page.keyboard.press('PageDown'); await settled(3); await page.keyboard.press('PageDown'); await rest(); await settled(3);
  await page.keyboard.press('ArrowUp'); await settled(2); await page.keyboard.press('Shift+Space'); await settled(1); await page.keyboard.press('Space'); await settled(2);
  // 往下伸的字母没有被动效的遮罩切掉。
  expect(await page.evaluate(() => [...document.querySelectorAll('.tell')].filter(element => { const range = document.createRange(); range.selectNodeContents(element); const text = range.getBoundingClientRect(), box = element.getBoundingClientRect(); return text.bottom > box.bottom + .5 || text.top < box.top - .5; }).map(element => element.textContent))).toEqual([]);
});

test('减少动态效果时首页不动，直接打开课程；课程没下载下来能再试', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(page.locator('.station')).toHaveAttribute('data-still', '');
  await page.mouse.move(700, 500); await page.mouse.wheel(0, 100);
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(100);
  // 再要的那两份地址后面带 ?again=，也一起断掉。
  const script = /\/assets\/main-[^/]+\.js(?:\?|$)/; await page.route(script, route => route.abort());
  await page.goto('/?learn');
  await expect(page.getByRole('status')).toHaveText('课程没有下载下来。检查一下网络，再试一次');
  await page.unroute(script);
  await page.getByRole('button', { name: '再试一次' }).click();
  await expect(page.getByRole('region', { name: '连接模型工作台' })).toBeVisible();
});

test('下载课程的连接卡住了：过一会儿自己再要一份，打开以后只有一个课程', async ({ page }) => {
  // 第一份一直不回，直到第二份已经打开课程，再放它过去。
  let release = () => {}; const held = new Promise<void>(done => { release = done; });
  await page.route(/\/assets\/main-[^/]+\.js$/, async route => { await held; await route.continue(); });
  // 第二份等看到那行字再放：本机太快，不等的话一闪就过去了。
  let second = () => {}; const seen = new Promise<void>(done => { second = done; });
  await page.route(/\/assets\/main-[^/]+\.js\?again=/, async route => { await seen; await route.continue(); });
  await page.goto('/?learn');
  await expect(page.getByText('网络有点慢，正在重新下载')).toBeVisible({ timeout: 30_000 }); second();
  const course = page.getByRole('region', { name: '连接模型工作台' }); await expect(course).toBeVisible();
  const late = page.waitForResponse(/\/assets\/main-[^/]+\.js$/); release(); await late; await page.waitForTimeout(1_000);
  await expect(course).toHaveCount(1); await expect(page.getByText('正在打开课程')).toHaveCount(0);
});
