// 第十一关保留初次打开的检查。手动整理时优先展开执行顺序，两种窗口下都要看得出分支。
// 进四个模块再分别检查遮挡和重叠，工具模块从权限判断一直铺到回到循环的出口。
import type { Page } from '@playwright/test';
import { openDemo, toWiring } from './by-hand';
import { intoModule, outOfModule } from './session-page';
import { button, expect, test } from './support';

test.use({ viewport: { width: 1920, height: 1080 } });

/** 画布上现在放大到多少，哪几块被引导、组件箱、上下两条盖住，哪几块压着别的。 */
const measure = (page: Page) => page.evaluate(() => {
  const seen = (selector: string) => [...document.querySelectorAll<HTMLElement>(selector)].filter(item => item.getClientRects().length).map(item => ({ id: item.dataset.id ?? '', box: item.getBoundingClientRect() }));
  const surface = seen('.session-wiring .react-flow')[0]!.box, right = seen('.guide-card')[0]!.box.left, bottom = Math.min(surface.bottom, ...seen('.session-wiring .canvas-toolbar').map(item => item.box.top)), nodes = seen('.session-wiring .react-flow__node');
  return {
    zoom: new DOMMatrixReadOnly(getComputedStyle(document.querySelector('.session-wiring .react-flow__viewport')!).transform).a, count: nodes.length,
    positions: Object.fromEntries(nodes.map(({ id, box }) => [id, { left: box.left, right: box.right, top: box.top, bottom: box.bottom }] as const)),
    hidden: nodes.filter(({ box }) => box.left < surface.left || box.top < surface.top || box.right > right || box.bottom > bottom).map(item => item.id),
    crowded: nodes.flatMap((a, at) => nodes.slice(at + 1).filter(b => a.box.left < b.box.right - 1 && b.box.left < a.box.right - 1 && a.box.top < b.box.bottom - 1 && b.box.top < a.box.bottom - 1).map(b => `${a.id} 压着 ${b.id}`)),
  };
});

for (const [levelId, tidy] of [['subagents', true], ['integrated', false]] as const) test(`${tidy ? '第十关' : '第十一关'}：整理后主线向右展开，工具和回答上下分开，内外都没有遮挡`, async ({ page, model }) => {
  await openDemo(page, levelId); await toWiring(page);
  const fits = async (where: string, count: number, minZoom: number, arrange: boolean) => {
    if (arrange) await button(page, '整理布局').click();
    await page.waitForTimeout(600);
    const now = await measure(page);
    expect(now.zoom, where).toBeGreaterThanOrEqual(minZoom);
    expect(now, where).toMatchObject({ count, hidden: [], crowded: [] });
    return now.positions;
  };
  const checkFlow = async (width: number) => {
    const at = await fits(`主画布 ${width}`, 11, width === 1920 ? 0.4 : 0.25, true);
    const flow = ['module-context', 'history', 'module-compaction', 'call', 'said', 'predicate', 'module-tools', 'output'];
    for (const [index, id] of flow.slice(1).entries()) expect(at[id]!.left, id).toBeGreaterThan(at[flow[index]!]!.right);
    expect(at.round!.right).toBeLessThan(at.history!.left);
    expect(at.definitions!.right).toBeLessThan(at.call!.left);
    expect(at['module-answer']!.left).toBe(at['module-tools']!.left);
    expect(at['module-answer']!.top).toBeGreaterThan(at['module-tools']!.bottom);
    expect(at.output!.left).toBeGreaterThan(at['module-answer']!.right);
  };
  if (tidy) await checkFlow(1920);
  else await fits('刚打开', 11, 0.6, false);
  // 里面几样，加上两边的输入块、输出块。
  for (const [module, count] of [['context', 7 + 1], ['tools', 6 + 4], ['answer', 4 + 4], ['compaction', 4 + 3]] as const) { await intoModule(page, module); await fits(module, count, module === 'tools' ? 0.5 : 0.6, tidy); await outOfModule(page); }
  const check = button(page, '写死检查'); await expect(check).toHaveCount(tidy ? 0 : 1);
  if (!tidy) { await check.click(); const shown = page.locator('dialog.session-dialog[open]'); await expect(shown).toContainText('没找到只在一份题里成立的话。'); await shown.getByRole('button', { name: '关闭' }).click(); await expect(shown).toHaveCount(0); }
  if (!tidy) await checkFlow(1920);
  await page.setViewportSize({ width: 1440, height: 900 });
  await checkFlow(1440);
  if (tidy) {
    // 收起组件箱时能铺得更开。再展开时应一次回到整理时的比例，出口不能躲到引导栏后面。
    const expandedZoom = (await measure(page)).zoom;
    await page.getByRole('tab', { name: '项目', exact: true }).click();
    await toWiring(page);
    const toggle = async (name: '收起组件箱' | '展开组件箱') => {
      await button(page, name).click();
      await page.locator('.session-wiring:visible .canvas-shelf').evaluate(async box => {
        await Promise.all(box.getAnimations().map(animation => animation.finished));
      });
    };
    await toggle('收起组件箱');
    await checkFlow(1440);
    const wider = (await measure(page)).zoom;
    expect(wider).toBeGreaterThan(expandedZoom);
    await toggle('展开组件箱');
    await expect.poll(() => measure(page)).toMatchObject({ zoom: expandedZoom, count: 11, hidden: [], crowded: [] });
    // 学员已经放大去看端口，就让他留在自己选的视野里。
    await page.getByRole('combobox', { name: '调整画布缩放' }).selectOption('0.65');
    await toggle('收起组件箱'); await toggle('展开组件箱');
    expect((await measure(page)).zoom).toBeCloseTo(0.65);
  }
  expect(model.requests).toHaveLength(0);
});
