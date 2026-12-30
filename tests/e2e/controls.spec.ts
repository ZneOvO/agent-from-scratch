// 只在真实浏览器里能看到的部分。焦点、动画和弹窗滚动都用实际应用的控件检查。
import { create, select, tab } from './session-page';
import { button, expect, test } from './support';

test('换人保留在岗标记，取消后还原，键盘能保存新名字', async ({ page }) => {
  await page.goto('/?demo=build-loop');
  const open = button(page, '换人 / 改名'), dialog = page.getByRole('dialog', { name: '换人或改名' });
  const current = dialog.getByRole('radio', { name: 'DeepSeek', description: '在岗' });
  await open.click();
  await expect(current).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(dialog.getByRole('radio', { name: 'GPT' })).toBeChecked();
  await expect(current).not.toBeChecked();
  await page.keyboard.press('Escape');
  await expect(open).toBeFocused();
  await open.click();
  await expect(current).toBeChecked();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Tab');
  const name = dialog.getByRole('textbox', { name: '员工名字' });
  await expect(name).toBeFocused();
  await name.fill('小白');
  await page.keyboard.press('Enter');
  await expect(dialog).toHaveCount(0);
  await expect(button(page, '和 小白 聊一句')).toBeVisible();
  await open.click();
  await expect(dialog.getByRole('radio', { name: 'GPT', description: '在岗' })).toBeChecked();
  for (const [width, height] of [[320, 560], [568, 320]] as const) {
    await page.setViewportSize({ width, height });
    await expect(name).toBeInViewport({ ratio: 1 });
    await expect(button(page, '保存更改')).toBeInViewport({ ratio: 1 });
  }
});

test('画布按连线类型筛选时只淡化另一类，执行端口一直在', async ({ page }) => {
  await page.goto('/?demo=build-loop');
  const toolbar = page.getByRole('toolbar', { name: '画布工具' });
  const port = page.locator('[aria-label$=" 输入 enter"]');
  const wire = (kind: string) => page.locator(`.react-flow__edge[aria-label^="${kind}"] .react-flow__edge-path`).first();
  await expect(toolbar).toBeVisible();
  await expect(toolbar.getByLabel('视图选项')).toHaveCount(0);
  await expect(port.first()).toBeVisible();
  const count = await port.count();
  for (const filter of ['数据', '执行', '全部']) {
    await toolbar.getByRole('button', { name: filter, exact: true }).click();
    await expect(port).toHaveCount(count);
    await expect(port.first()).toBeVisible();
    await expect(wire('控制')).toHaveCSS('opacity', filter === '数据' ? '0.22' : '1');
    await expect(wire('数据')).toHaveCSS('opacity', filter === '执行' ? '0.22' : '1');
    if (filter === '数据') {
      const socket = page.locator('.canvas-port.control-port').filter({ has: port }).first();
      await expect(socket).toHaveCSS('opacity', '0.4');
      await port.first().hover();
      await expect(socket).toHaveCSS('opacity', '1');
    }
  }
});

test('新建会话的键盘焦点、退出和两种减少动态效果设置', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/?demo=session-control');
  const sessions = page.getByRole('tab', { name: '会话', exact: true });
  await expect(sessions).toBeVisible({ timeout: 60_000 });
  await sessions.click();
  const create = button(page, '新建会话'), prompt = page.getByRole('dialog', { name: '新建会话' });
  const name = prompt.getByRole('textbox', { name: '会话名称' });
  await create.click();
  await expect(name).toBeFocused();
  await expect(prompt.getByRole('button', { name: '确定' })).toBeDisabled();
  await name.fill('周末来信');
  await expect(prompt.getByRole('button', { name: '确定' })).toBeEnabled();
  const duration = () => prompt.evaluate(node => Number.parseFloat(getComputedStyle(node).transitionDuration));
  expect(await duration()).toBeGreaterThan(0);
  await page.keyboard.press('Escape');
  await expect(prompt).toHaveCount(0);
  await expect(create).toBeFocused();
  await expect(page.locator('[data-leaving]')).toHaveCount(0);

  await button(page, '打开目录').click();
  const navigation = page.getByRole('navigation', { name: '课程导航' });
  const reduced = navigation.getByRole('checkbox', { name: '减少动态效果' });
  await reduced.check();
  await navigation.getByRole('button', { name: '关闭目录' }).click();
  await create.click();
  await expect(name).toBeFocused();
  expect(await duration()).toBe(0);
  await prompt.getByRole('button', { name: '取消' }).click();
  await expect(create).toBeFocused();
  await button(page, '打开目录').click();
  await reduced.uncheck();
  await navigation.getByRole('button', { name: '关闭目录' }).click();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 960, height: 480 });
  await create.click();
  expect(await duration()).toBe(0);
  await expect(name).toBeFocused();
  await expect(prompt.getByRole('button', { name: '确定' })).toBeInViewport({ ratio: 1 });
  await page.keyboard.press('Escape');
  await expect(create).toBeFocused();
});

test('折叠组件箱隐藏两级标题，鼠标和键盘仍能认出图标，展开后还原', async ({ page }) => {
  await page.goto('/?demo=call-tools');
  const shelf = page.getByRole('complementary', { name: '组件架' });
  const role = shelf.getByRole('heading', { name: '只给数据' });
  const group = shelf.getByRole('heading', { name: '输入与数据' });
  const parts = shelf.locator('.canvas-shelf-part'), hint = shelf.locator('.canvas-shelf-hint');
  await expect(role).toBeVisible({ timeout: 60_000 });
  await expect(group).toBeVisible();
  const names = await parts.allTextContents();
  await button(page, '收起组件箱').click();
  await expect(shelf.locator('h2:visible, h3:visible, h4:visible')).toHaveCount(0);
  await expect(parts).toHaveText(names);
  const toggle = button(page, '展开组件箱'), first = parts.first();
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(parts.last()).toBeInViewport({ ratio: 1 });
  await first.hover();
  await expect(hint).toContainText('本轮用户消息');
  await expect(hint).toContainText('已放置 1/1');
  await toggle.hover();
  await expect(hint).toHaveCount(0);
  await toggle.focus();
  await page.keyboard.press('Tab');
  const available = shelf.getByRole('button', { name: '消息组装' });
  await expect(available).toBeFocused();
  await expect(hint).toHaveText('消息组装');
  await page.keyboard.press('Escape');
  await expect(hint).toHaveCount(0);
  await toggle.click();
  await expect(role).toBeVisible();
  await expect(group).toBeVisible();
  await expect(available).toBeVisible();
});

test('搭建小提示按关卡展示端口，关闭时焦点回到入口', async ({ page }) => {
  const tips = page.getByRole('dialog', { name: '搭建小提示' }), open = button(page, '搭建小提示');
  await page.goto('/?demo=connect-model');
  await open.click();
  await expect(tips).toContainText('圆形端口传数据');
  await expect(tips).not.toContainText('方形端口接执行线');
  await page.keyboard.press('Escape');
  await expect(tips).toHaveCount(0);
  await expect(open).toBeFocused();

  await page.goto('/?demo=build-loop');
  await open.click();
  await expect(tips).toContainText('方形端口接执行线');
  await page.setViewportSize({ width: 1008, height: 661 });
  const body = tips.locator('.center-dialog-body');
  await expect.poll(() => body.evaluate(el => el.scrollHeight - el.clientHeight)).toBe(0);
  await page.setViewportSize({ width: 360, height: 640 });
  await expect(tips.getByRole('button', { name: '回到画布' })).toBeInViewport({ ratio: 1 });
  expect(await body.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await button(page, '回到画布').click();
  await expect(tips).toHaveCount(0);
  await expect(open).toBeFocused();
});

test('会话名单在窄屏能切换长名字的会话，也能直接新建', async ({ page }) => {
  await page.goto('/?demo=session-control');
  await tab(page, '会话');
  await expect(page.locator('.session-none')).toBeVisible();
  await create(page, '周老师的寄信须知');
  await create(page, '糖糖的线路查询');
  await create(page, '站长的值班公告');
  await page.setViewportSize({ width: 390, height: 804 });
  const list = page.getByRole('navigation', { name: '会话名单' });
  await expect(button(page, '新建会话')).toBeInViewport({ ratio: 1 });
  await select(page, '周老师的寄信须知');
  await select(page, '站长的值班公告');
  await expect(list.locator('[aria-pressed=true]')).toBeInViewport({ ratio: 1 });
  expect(await list.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await expect(button(page, '新建会话')).toBeInViewport({ ratio: 1 });
});
