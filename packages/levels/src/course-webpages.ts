import { FORWARDING_CHAIN } from './forwarding-chain';
import { RAIN_NIGHT_MATERIALS, RAIN_NIGHT_PIECES, rainNightPieceMarkdown } from './rain-night';
import { STATION_CABINET_MATERIALS } from './station-cabinet';
import { YEAR_END_MATERIALS, YEAR_END_SLUGS } from './year-end';

// 课程题目让模型读取的真实网页。第 1–5 关换成驿站主线以后，课程不再读真实网页，这张表是空的。
// 以后要读真实网页，把网址加在这里，并在能访问那个网站的机器上生成快照：corepack pnpm webpage-library:build。
// packages/levels/tests/course-webpages.test.ts 会核对题目里出现的网址都有对应的快照。
export const COURSE_WEBPAGES: readonly string[] = Object.freeze([]);

/** 课程自己写的虚构资料。原文是 packages/levels/materials/ 下的 Markdown，网址用保留域名 .example，永远不会指向真实网站。
 * 改了原文要重新生成快照：corepack pnpm exec tsx scripts/build-original-webpages.ts（不联网）。 */
export interface OriginalWebpage { url: string; /** 原文，相对 packages/levels/materials/。 */ material: string; /** 写成的日期。 */ writtenOn: string; /** 网页只是原文的一段时，怎么从原文切出来。不写就是整份。 */ cut?: (markdown: string) => string }
/** 这个网页的 Markdown。raw 是 material 那个文件的全文。 */
export const originalMarkdown = (page: OriginalWebpage, raw: string): string => page.cut ? page.cut(raw) : raw;
export const ORIGINAL_WEBPAGES: readonly OriginalWebpage[] = Object.freeze([
  // 第六关“暴雨夜”：三份原文切成十三小份，一份引一份。原文不动，切法在 rain-night.ts。
  ...RAIN_NIGHT_PIECES.map(piece => ({ url: piece.url, material: `rain-night/${piece.material}.md`, writtenOn: '2026-12-21', cut: (markdown: string) => rainNightPieceMarkdown(piece, markdown) })),
  // 旧的三个整份网页。第六关改成读十三小份以后拿掉。
  { url: RAIN_NIGHT_MATERIALS.log.url, material: 'rain-night/log.md', writtenOn: '2026-12-15' },
  { url: RAIN_NIGHT_MATERIALS.letters.url, material: 'rain-night/letters.md', writtenOn: '2026-12-15' },
  { url: RAIN_NIGHT_MATERIALS.lines.url, material: 'rain-night/lines.md', writtenOn: '2026-12-15' },
  // 驿站资料柜的五份资料：第 3–5 关读它们。
  ...STATION_CABINET_MATERIALS.map(({ url, material }) => ({ url, material, writtenOn: '2026-12-16' })),
  // 第四关的三份“搬家转寄”资料：一份引一份，网址是猜不到的乱码。
  ...FORWARDING_CHAIN.map(({ url, material }) => ({ url, material, writtenOn: '2026-12-21' })),
  // 第十关的三本意见簿。原文由 packages/levels/scripts/generate-year-end.ts 写出。
  ...YEAR_END_SLUGS.map(slug => ({ url: YEAR_END_MATERIALS[slug].url, material: `year-end/${slug}.md`, writtenOn: '2026-12-19' }))
]);
