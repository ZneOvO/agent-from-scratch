// 第十、十一关的接线页，在真的浏览器里量（1920×1080）：外面十一样，点“整理”以后一屏看得全，字不小于 60%；四个模块逐个双击进去，里面也一样，谁也不压着谁。
// 第十一关不点“整理”，一打开就这样；工具条最右边多一个“写死检查”，没被引导盖住，点开就查。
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
    hidden: nodes.filter(({ box }) => box.left < surface.left || box.top < surface.top || box.right > right || box.bottom > bottom).map(item => item.id),
    crowded: nodes.flatMap((a, at) => nodes.slice(at + 1).filter(b => a.box.left < b.box.right - 1 && b.box.left < a.box.right - 1 && a.box.top < b.box.bottom - 1 && b.box.top < a.box.bottom - 1).map(b => `${a.id} 压着 ${b.id}`)),
  };
});

for (const [name, levelId, tidy] of [['第十关：外面十一样，四个模块里面，点“整理”以后', 'subagents', true], ['第十一关：一打开就是十一样，进四个模块里看', 'integrated', false]] as const) test(`${name}都一屏看得全，字不小于 60%`, async ({ page, model }) => {
  await openDemo(page, levelId); await toWiring(page);
  const fits = async (where: string, count: number) => { if (tidy) await button(page, '整理布局').click(); await page.waitForTimeout(600); const now = await measure(page); expect(now.zoom, where).toBeGreaterThanOrEqual(0.6); expect(now, where).toMatchObject({ count, hidden: [], crowded: [] }); };
  await fits('外面', 11);
  // 里面几样，加上两边的输入块、输出块。
  for (const [module, count] of [['context', 7 + 1], ['tools', 6 + 4], ['answer', 4 + 4], ['compaction', 4 + 3]] as const) { await intoModule(page, module); await fits(module, count); await outOfModule(page); }
  const check = button(page, '写死检查'); await expect(check).toHaveCount(tidy ? 0 : 1);
  if (!tidy) { await check.click(); const shown = page.locator('dialog.session-dialog[open]'); await expect(shown).toContainText('没找到只在一份题里成立的话。'); await shown.getByRole('button', { name: '关闭' }).click(); await expect(shown).toHaveCount(0); }
  expect(model.requests).toHaveLength(0);
});
