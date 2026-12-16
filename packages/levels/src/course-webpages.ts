import { RAIN_NIGHT_MATERIALS } from './rain-night';
import { STATION_CABINET_MATERIALS } from './station-cabinet';

// 课程题目让模型读取的全部真实网页。课程网页库（apps/web/public/webpage-library）要为这里的每个网址准备一份快照。
// 题目里新增或改动网址时，这里要同步改，并重新生成快照：corepack pnpm webpage-library:build。
// packages/levels/tests/course-webpages.test.ts 会核对题目里出现的网址和这张表一致。
export const COURSE_WEBPAGES: readonly string[] = Object.freeze([
  'https://docs.python.org/3/tutorial/introduction.html',
  'https://docs.python.org/3/tutorial/floatingpoint.html',
  'https://docs.python.org/3/tutorial/controlflow.html',
  'https://docs.python.org/3/library/json.html',
  'https://docs.python.org/3/library/venv.html'
]);

/** 课程自己写的虚构资料。原文是 packages/levels/materials/ 下的 Markdown，网址用保留域名 .example，永远不会指向真实网站。
 * 改了原文要重新生成快照：corepack pnpm exec tsx scripts/build-original-webpages.ts（不联网）。 */
export interface OriginalWebpage { url: string; /** 原文，相对 packages/levels/materials/。 */ material: string; /** 写成的日期。 */ writtenOn: string }
export const ORIGINAL_WEBPAGES: readonly OriginalWebpage[] = Object.freeze([
  { url: RAIN_NIGHT_MATERIALS.log.url, material: 'rain-night/log.md', writtenOn: '2026-12-15' },
  { url: RAIN_NIGHT_MATERIALS.letters.url, material: 'rain-night/letters.md', writtenOn: '2026-12-15' },
  { url: RAIN_NIGHT_MATERIALS.lines.url, material: 'rain-night/lines.md', writtenOn: '2026-12-15' },
  // 驿站资料柜的五份资料：前五关换主线时用，现在还没有关卡读它们。
  ...STATION_CABINET_MATERIALS.map(({ url, material }) => ({ url, material, writtenOn: '2026-12-16' }))
]);
