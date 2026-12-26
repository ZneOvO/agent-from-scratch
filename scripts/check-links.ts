// “真实产品怎么看？”里的链接还在不在：corepack pnpm check:links
// 手动跑，要联网，不进测试。挨个打开 apps/web/src/levels/guide/real-products.ts 里的网页，看三样：
// 打不打得开、依据的那一节还在不在、摘的那句原话还在不在。什么时候跑见 tests/README.md。
// 请求里只有一个通用的程序名，不带任何和用户有关的东西。
import { REAL_PRODUCTS } from '../apps/web/src/levels/guide/real-products.ts';

/** 一次最多同时打开几个网页，每个最多等多久（毫秒）。 */
const AT_ONCE = 6, WAIT = 30_000;

export interface PageCheck { readonly href: string; readonly where: string; /** 要在这一页里找到的：哪一节，哪句原话。 */ readonly section?: string; readonly quote?: string }

const ENTITIES: Readonly<Record<string, string>> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
/** 比的时候不管空格、换行、弯引号直引号，也不管看不见的零宽字符。 */
const plain = (text: string): string => text.replace(/[\u200b-\u200d\u2060\ufeff]/g, '').replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/\s+/g, ' ').trim();
const words = (html: string): string => plain(html.replace(/<[^>]+>/g, '').replace(/&(?:#x([\da-f]+)|#(\d+)|([a-z]+));/gi, (whole, hex?: string, number?: string, name?: string) => hex ? String.fromCodePoint(parseInt(hex, 16)) : number ? String.fromCodePoint(Number(number)) : ENTITIES[name!.toLowerCase()] ?? whole));

/** 网页里找不到哪样，一样一句。都在就是空的。 */
export function missingIn(html: string, { section, quote }: Pick<PageCheck, 'section' | 'quote'>): string[] {
  const seen = html.replace(/<(script|style|noscript|template)\b[\s\S]*?<\/\1>/gi, ' ');
  const headings = [...seen.matchAll(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/gi)].map(match => words(match[2]!));
  return [
    ...section && !headings.includes(plain(section)) ? [`找不到这一节：${section}`] : [],
    ...quote && !words(seen).includes(plain(quote)) ? [`找不到这句原话：${quote}`] : [],
  ];
}

/** 要打开的网页，和各要找什么。中文页上的一节、英文页上的原话，分两次打开。 */
export const pagesToCheck = (): PageCheck[] => REAL_PRODUCTS.flatMap(about => about.sources.flatMap(source => {
  const where = `${about.levelId} 任务 ${about.task} · ${source.product}`, quote = source.quote ? { quote: source.quote } : {};
  return source.quoteAt ? [{ href: source.href, where, section: source.section }, { href: source.quoteAt, where, ...quote }] : [{ href: source.href, where, section: source.section, ...quote }];
}));

async function check(page: PageCheck): Promise<string[]> {
  try {
    const answer = await fetch(page.href, { headers: { 'user-agent': 'Mozilla/5.0 (compatible; link-check)' }, signal: AbortSignal.timeout(WAIT) });
    if (!answer.ok) return [`打不开：${answer.status}`];
    const moved = new URL(answer.url), asked = new URL(page.href), same = (url: URL) => `${url.host}${url.pathname.replace(/\/$/, '')}`;
    return [...same(moved) === same(asked) ? [] : [`搬到了 ${answer.url}`], ...missingIn(await answer.text(), page)];
  } catch (error) { return [`打不开：${error instanceof Error ? error.message : String(error)}`]; }
}

async function main(): Promise<void> {
  const pages = pagesToCheck(), problems: string[][] = [];
  let next = 0;
  await Promise.all(Array.from({ length: AT_ONCE }, async () => { while (next < pages.length) { const index = next++; problems[index] = await check(pages[index]!); } }));
  pages.forEach((page, index) => console.log(`${problems[index]!.length ? '×' : '√'} ${page.where}\n  ${page.href}${problems[index]!.map(line => `\n  ${line}`).join('')}`));
  const bad = problems.filter(list => list.length).length;
  console.log(bad ? `\n${pages.length} 个网页，${bad} 个要看。打开原文重新核对，改 real-products.ts，日期也改成今天。` : `\n${pages.length} 个网页都在，要找的都找到了。`);
  process.exitCode = bad ? 1 : 0;
}
if (import.meta.main) await main();
