// 核对三本意见簿的原文合不合规矩：条数、每条字数、日子、三件提得最多的事的次数、别的事不超过 3 次、正文总字数。
// 用法：corepack pnpm exec tsx packages/levels/scripts/check-year-end.ts [matou-book|shanjiao-book|hewan-book]
// 不写就三本都查。packages/levels/tests/year-end.test.ts 用同一套检查。
import { parseMaterial } from '../../integrations/node/library-original';
import { YEAR_END_BOOKS, YEAR_END_MATERIALS, YEAR_END_SLUGS, yearEndMarkdown, yearEndProblems } from '../src/year-end';
import type { YearEndSlug } from '../src/year-end';

const wanted = process.argv.slice(2).filter((slug): slug is YearEndSlug => (YEAR_END_SLUGS as readonly string[]).includes(slug));
let failed = false;
for (const slug of wanted.length ? wanted : YEAR_END_SLUGS) {
  const book = YEAR_END_BOOKS[slug], material = YEAR_END_MATERIALS[slug];
  let textLength: number | undefined, parseError = '';
  try { textLength = [...parseMaterial(yearEndMarkdown(slug)).textContent].length; } catch (error) { parseError = error instanceof Error ? error.message : String(error); }
  const counts = new Map<string, number>();
  for (const entry of book.entries) counts.set(entry.topic, (counts.get(entry.topic) ?? 0) + 1);
  const problems = [...parseError ? [`Markdown 不合规矩：${parseError}`] : [], ...yearEndProblems(slug, textLength)];
  console.log(`\n${material.name}（${slug}）：${book.entries.length} 条，正文 ${textLength ?? '?'} 字`);
  console.log(`  三件事：${material.topics.map(item => `${item.topic} ${counts.get(item.topic) ?? 0}/${item.count}`).join('，')}`);
  const others = [...counts].filter(([name]) => !material.topics.some(item => item.topic === name)).sort((a, b) => b[1] - a[1]);
  console.log(`  别的事（${others.length} 件）：${others.slice(0, 12).map(([name, count]) => `${name} ${count}`).join('，')}${others.length > 12 ? '……' : ''}`);
  if (problems.length) { failed = true; console.log(problems.map(item => `  ✗ ${item}`).join('\n')); } else console.log('  ✓ 合规矩');
}
process.exitCode = failed ? 1 : 0;
