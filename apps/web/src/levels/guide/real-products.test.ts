// “真实产品怎么看？”的内容只看格式：测试不联网，网页还在不在由 scripts/check-links.ts 手动查。
import { expect, it } from 'vitest';
import { missingIn, pagesToCheck } from '../../../../../scripts/check-links';
import { guidedLevel } from '../canvas';
import { sessionGuidedLevel } from '../session/levels';
import { REAL_PRODUCTS, realProductsAt } from './real-products';

const sources = REAL_PRODUCTS.flatMap(about => about.sources), label = (item: { levelId: string; task: number }) => `${item.levelId} 任务 ${item.task}`;

it('一共十三件，每一关都有，第九、十一关各两件；每件挂的任务真的在，不挂在导入上', () => {
  const levels = ['connect-model', 'compose-messages', 'call-tools', 'build-loop', 'session-control', 'context-management', 'skills-resources', 'long-term-memory', 'coding-permissions', 'coding-permissions', 'subagents', 'integrated', 'integrated'];
  expect(REAL_PRODUCTS.map(about => about.levelId)).toEqual(levels); expect(new Set(REAL_PRODUCTS.map(label)).size).toBe(REAL_PRODUCTS.length);
  for (const about of REAL_PRODUCTS) {
    const tasks: readonly { readonly title: string; readonly intro?: unknown }[] = (guidedLevel(about.levelId) ?? sessionGuidedLevel(about.levelId))!.tasks, shown = tasks.filter(task => !task.intro);
    expect(shown[about.task - 1]?.title, label(about)).toBeTruthy(); expect(realProductsAt(about.levelId, about.task)).toBe(about);
  }
  expect(realProductsAt('connect-model', 2)).toBeNull();
});
it('每条都写着产品、几句话、https 的链接、中文还是英文、哪天核对的、依据在原文哪一节', () => {
  for (const source of sources) {
    expect(source.product.trim(), source.href).toBeTruthy(); expect(source.words.length, source.product).toBeGreaterThan(30); expect(source.section.trim(), source.product).toBeTruthy();
    for (const href of [source.href, source.quoteAt ?? source.href]) expect(new URL(href).protocol, href).toBe('https:');
    expect(['中文', '英文']).toContain(source.language); expect(source.checked).toMatch(/^20\d\d-\d\d-\d\d$/); expect(new Date(source.checked).toISOString().slice(0, 10)).toBe(source.checked);
  }
  // 写着中文的，链到的真的是中文版。
  for (const source of sources) expect(/\/zh-cn\//i.test(source.href), source.href).toBe(source.language === '中文');
});
it('原话只有一句，不超过 25 个英文单词；一个来源只摘一处', () => {
  const quoted = sources.filter(source => source.quote !== undefined); expect(quoted.length).toBeGreaterThan(0);
  for (const { quote } of quoted) { expect(quote!.trim().split(/\s+/).length, quote).toBeLessThanOrEqual(25); expect(quote).not.toMatch(/[.!?]\s+\S|[“”\n]/); }
  const pages = quoted.map(source => source.quoteAt ?? source.href); expect(new Set(pages).size).toBe(pages.length);
});
it('查链接的脚本：标题、原话隔着标签、换了引号空格也找得到；真的没了就说少了哪样', () => {
  const html = '<h2 id="a">What\u200b is <b>a</b> tool&#x3F;</h2><p>it&rsquo;s <strong>one</strong>\n  &quot;kept&quot; line</p><script>var gone = "a hidden line";</script>';
  expect(missingIn(html, { section: 'What is a tool?', quote: 'one “kept” line' })).toEqual([]);
  expect(missingIn(html, { section: 'What is an agent?', quote: 'a hidden line' })).toEqual(['找不到这一节：What is an agent?', '找不到这句原话：a hidden line']);
  // 每条都查得到一节，摘了原话的都查原话；原话在另一页的，那一页单独打开。
  const pages = pagesToCheck(); expect(pages.filter(page => page.section)).toHaveLength(sources.length); expect(pages.flatMap(page => page.quote ?? [])).toEqual(sources.flatMap(source => source.quote ?? []));
  expect(pages.length).toBe(sources.length + sources.filter(source => source.quoteAt).length);
});
