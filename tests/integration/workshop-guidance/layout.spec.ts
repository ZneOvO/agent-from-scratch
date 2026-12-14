import { test, expect } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
// @ts-expect-error Shared browser/native entry journey.
import { readTutorial } from '../canvas-onboarding-gate/read-tutorial.mjs';
// @ts-expect-error Shared fixture credential form.
import { canvasModelConnection } from '../canvas-workbench/component-connection.mjs';

test('reader, right results and selected wire fit all customer sizes and preserve live work', async ({page}) => {
  const directory = process.env.N04_EVIDENCE!;
  await mkdir(directory, {recursive:true});
  await page.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort());
  const sizes = [{width:1440,height:900},{width:1366,height:768},{width:1008,height:661}];
  const button = (name:string) => page.getByRole('button', {name,exact:true});
  const task = page.locator('.task-reader');
  const rail = page.locator('[data-action=toggle-results]');
  const identity = () => page.locator('.canvas-workbench').getAttribute('data-task-key');
  const counts = async () => (await page.request.get('/fixture-counts')).json();
  const observations: unknown[] = [];
  const capture = async (state:string, viewport:typeof sizes[number]) => {
    await page.setViewportSize(viewport);
    await page.screenshot({path:`${directory}/layout-${state}-${viewport.width}.png`});
    const geometry = await page.evaluate(() => {
      const rect = (selector:string) => document.querySelector(selector)?.getBoundingClientRect().toJSON();
      const surface = rect('[data-editable-surface]'), controls = rect('.react-flow__controls');
      // Largest full-height strip beyond the overlaid zoom controls.
      const free = {left:Math.max(surface.left,controls.right),top:surface.top,right:surface.right,bottom:surface.bottom};
      return {inner:[window.innerWidth,window.innerHeight],surface,controls,free,rail:rect('.result-rail'),toolbar:rect('.workbench-heading'),edgeTools:rect('.canvas-edge-actions'),reader:rect('.task-reader')};
    });
    if (state === 'default' || state === 'edge') {
      const {free} = geometry;
      expect((free.right-free.left)/viewport.width).toBeGreaterThanOrEqual(viewport.width > 1100 ? .78 : .72);
      expect((free.bottom-free.top)/viewport.height).toBeGreaterThanOrEqual(viewport.width > 1100 ? .68 : .58);
      expect(free.bottom).toBeLessThanOrEqual(viewport.height);
    }
    observations.push({state,viewport,geometry,taskKey:await identity()});
  };
  await page.goto('/'); await expect(page.locator('.tutorial-player')).toBeVisible();
  await page.keyboard.press('Escape'); await expect(page.locator('[data-action=read-task]')).toBeAttached();
  await expect(page.locator('.canvas-workbench')).toHaveAttribute('inert','');
  await page.locator('.app-header').getByRole('button',{name:'继续入场教学'}).click();
  await readTutorial(page,'connect-model');
  if (await button('关闭目录').first().isVisible()) await page.locator('.app-header').getByRole('button',{name:'关闭目录'}).click();
  await expect(rail).toHaveAttribute('aria-expanded','false');
  for (const viewport of sizes) await capture('default',viewport);
  await button('查看任务').focus(); await page.keyboard.press('Enter');
  await expect(task.locator('[data-task-input]')).toContainText('Agent');
  await expect(button('返回画布')).toBeFocused();
  await page.keyboard.press('Shift+Tab'); await expect(button('查看这一步的教学')).toBeFocused();
  await page.keyboard.press('Tab'); await expect(button('返回画布')).toBeFocused();
  await button('查看这一步的教学').click();
  await expect(page.locator('.tutorial-player')).toBeVisible();
  await page.keyboard.press('Escape'); await expect(task).toBeVisible(); await expect(button('查看这一步的教学')).toBeFocused();
  await button('教学输入与历史').click();
  const field = page.getByLabel('本轮用户消息',{exact:true}), original = await field.inputValue();
  const long = 'https://example.invalid/'+'long'.repeat(180)+'\n'+JSON.stringify({history:'问题。'.repeat(900)});
  await field.fill(long); await button('关闭设置').click(); await expect(task.locator('[data-task-input]')).toHaveText(long);
  for (const viewport of sizes) {
    await capture('long',viewport);
    expect(await task.locator('.task-reader-body').evaluate(el => el.scrollWidth <= el.clientWidth && el.scrollHeight > el.clientHeight)).toBe(true);
  }
  await button('教学输入与历史').click(); await field.fill(original); await button('关闭设置').click(); await expect(button('教学输入与历史')).toBeFocused(); await page.keyboard.press('Escape');
  await expect(button('查看任务')).toBeFocused();
  const add = async (kind:string) => { await page.locator(`[data-add="${kind}"]`).click(); await button('适配画布').click(); return (await page.locator(`[data-node-id^="${kind.replaceAll('.','-')}-"]`).last().getAttribute('data-node-id'))!; };
  const input=await add('input.current'), model=await add('llm.call'), output=await add('output');
  await button(`${model} 输入 text`).focus(); await page.keyboard.press('Enter');
  await expect(page.locator('.canvas-notice.repair')).toHaveText('请先选择输出端口，再选择输入端口。');
  for (const [from,to] of [[input,model],[model,output]]) {
    await button(`${from} 输出 text`).focus(); await page.keyboard.press('Enter');
    await button('查看任务').click(); await page.keyboard.press('Escape');
    await expect(button(`${from} 输出 text`)).toHaveAttribute('aria-pressed','true');
    await button(`${to} 输入 text`).focus(); await page.keyboard.press('Enter');
  }
  const edge=page.locator('.react-flow__edge').first(); await edge.focus(); await page.keyboard.press('Enter');
  const view = () => page.locator('.react-flow__viewport').getAttribute('style');
  for (const viewport of sizes) {
    await capture('edge',viewport); const before=await view();
    await button('查看任务').click(); await page.keyboard.press('Escape');
    expect(await view()).toEqual(before); await expect(edge).toHaveClass(/selected/);
    await rail.click(); await expect(button('恢复最后通过版')).toBeVisible(); await capture('expanded',viewport);
    await button('恢复最后通过版').focus(); await page.keyboard.press('Escape'); await expect(rail).toBeFocused();
  }
  await canvasModelConnection(page,model);
  await page.request.post('/fixture-hold'); await button('运行').click(); await expect(button('停止')).toBeEnabled();
  const runningBefore=await counts();
  for (const viewport of sizes) {
    await capture('running',viewport);
    await button('查看任务').click(); await expect(task).toBeVisible();
    await page.keyboard.press('Escape'); await expect(button('停止')).toBeEnabled();
  }
  await rail.click(); await expect(button('重新搭建 · 清空图')).toBeDisabled(); await expect(button('恢复最后通过版')).toBeDisabled();
  expect(await counts()).toEqual(runningBefore);
  await button('停止').click(); await page.request.post('/fixture-release'); await expect(page.locator('.workbench-status')).toContainText('已停止');
  await button('运行').click(); await expect(button('评测本次结果')).toBeEnabled();
  await button('评测本次结果').click(); await expect(page.locator('.workbench-status')).toContainText('本轮教学通过');
  await expect(page.getByRole('dialog', {name:'本轮教学通过'})).toBeVisible();
  await button('留在画布').click();
  await button('阅读组件真实 I/O').click(); await expect(page.locator('.component-details')).toBeVisible(); await button('关闭组件详情').click();
  await button('查看任务').click(); await button('教学输入与历史').click(); await field.fill(original+'；新草稿'); await button('关闭设置').click(); await button('返回画布').click();
  await button('阅读旧记录').click(); await expect(page.locator('.component-details')).toContainText('历史运行'); await button('关闭组件详情').click();
  await page.locator('.workbench-history>summary').click();
  const before = await counts(); await button('评测此历史运行').click();
  await expect(page.locator('.workbench-notice')).toContainText('历史运行 / 原配置'); expect(await counts()).toEqual(before);
  const teachingKey = await identity(); await page.getByLabel('选择任务').selectOption('connect-explain');
  await expect(page.locator('.workbench-output')).toContainText('当前输入尚未运行');
  expect(await identity()).not.toBe(teachingKey); await expect(button('评测本次结果')).toBeDisabled();
  await button('重新搭建 · 清空图').click(); await button('确认清空图').click(); await expect(page.locator('[data-node-id]')).toHaveCount(0);
  await button('撤销').click(); await expect(page.locator('[data-node-id]')).toHaveCount(3);
  await button('恢复最后通过版').click(); await button('确认恢复通过版').click(); await expect(page.locator('.workbench-notice')).toContainText('尚无全部题目通过');
  await page.reload(); await expect(rail).toHaveAttribute('aria-expanded','false');
  await writeFile(`${directory}/layout-geometry.json`,JSON.stringify({surface:'headless Chromium, isolated fixture',observations,before,after:await counts()},null,2));
});
