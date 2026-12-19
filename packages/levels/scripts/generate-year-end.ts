// 把三本意见簿写进 packages/levels/materials/year-end/<slug>.md。原文在 packages/levels/src/year-end/，规矩在 ../src/year-end.ts。
// 改了原文就重新跑，再重新生成网页快照：
//   corepack pnpm exec tsx packages/levels/scripts/generate-year-end.ts
//   corepack pnpm exec tsx scripts/build-original-webpages.ts
// packages/levels/tests/year-end.test.ts 核对两边一字不差。
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { YEAR_END_SLUGS, yearEndMarkdown } from '../src/year-end';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'materials', 'year-end');
mkdirSync(root, { recursive: true });
for (const slug of YEAR_END_SLUGS) {
  writeFileSync(join(root, `${slug}.md`), yearEndMarkdown(slug), 'utf8');
  console.log(`写好了 ${slug}.md`);
}
