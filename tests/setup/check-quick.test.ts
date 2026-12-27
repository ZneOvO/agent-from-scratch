import { existsSync } from 'node:fs';
import { expect, it } from 'vitest';
import { LONG_TESTS, isDoc, pickTests, readArguments, readByPath } from '../../scripts/check-quick';

const long06 = 'tests/integration/level06.test.ts', page06 = 'apps/web/tests/level-06-page.test.tsx', walk = 'apps/web/tests/modules-by-hand.test.tsx', coding = 'apps/web/tests/demo-coding-page.test.tsx';
const short = 'packages/levels/tests/build-loop.test.ts', level06 = 'apps/web/src/levels/session/level-06/guide.ts';

it('只改了文档：一份都不跑，也不说漏了哪份', () => {
  expect(pickTests({ changed: ['docs/levels/06-context-and-compaction.md', 'tests/README.md', 'docs/plans/shot.webp'], affected: [] })).toEqual({ run: [], skipped: [], hit: 0 });
  // 题目资料虽然是 .md，测试拿它和代码里的原文对。
  expect(['docs/a.webp', 'README.md', 'packages/levels/README.md'].every(isDoc)).toBe(true); expect(isDoc('packages/levels/materials/cabinet/prices.md')).toBe(false);
});
it('改了某一关：短的都跑，长的不跑，说得出是哪几份', () => {
  expect(pickTests({ changed: [level06], affected: [short, long06, page06, walk] })).toEqual({ run: [short], skipped: [long06, page06, walk], hit: 4 });
});
it('带关号：那几关的长测试也跑，没牵到的也跑；别的关照旧不跑', () => {
  const picked = pickTests({ changed: [level06], affected: [short, page06, walk, coding], levels: [6] });
  expect(picked.skipped).toEqual([coding]); expect(picked.run).toEqual(expect.arrayContaining([short, page06, walk, long06]));
  expect(picked.run).toHaveLength(new Set([short, ...Object.keys(LONG_TESTS).filter(file => LONG_TESTS[file]!.includes(6))]).size);
  expect(pickTests({ changed: ['README.md'], affected: [], levels: [11] }).run).toEqual(['tests/integration/level11-demo.test.ts', 'apps/web/tests/level-11-modules.test.tsx', 'apps/web/tests/demo-anniversary-page.test.tsx']);
});
it('自己新加的、直接改过的长测试一定跑，不带关号也跑', () => {
  const added = 'apps/web/tests/modules-level-07.test.tsx';
  expect(pickTests({ changed: [added, walk], affected: [added, walk, page06] })).toEqual({ run: [added, walk], skipped: [page06], hit: 3 });
});
it('按路径读文件的测试也找得到：改了资料、快照、样式，跑读它的；改了源码，跑翻源码的那份', () => {
  const boundary = 'tests/architecture/story-boundary.test.ts', texts: Record<string, string> = {
    'a.test.ts': "import { readFileSync } from 'node:fs'; readFileSync(`packages/levels/materials/${page.material}`);",
    'b.test.ts': "import { readdir } from 'node:fs/promises'; readdir('apps/web/public/webpage-library');",
    'c.test.ts': "import { readFileSync } from 'node:fs'; css('ui/dialog.css');",
    'd.test.ts': "import { page } from '../materials/page'; // dialog.css",
    [boundary]: "import { readFile } from 'node:fs/promises';"
  };
  const found = (...changed: string[]) => readByPath(changed, Object.keys(texts), file => texts[file]!);
  expect(found('packages/levels/materials/year-end/matou-book.md')).toEqual(['a.test.ts']);
  expect(found('apps/web/public/webpage-library/index.json')).toEqual(['b.test.ts']);
  expect(found('apps/web/src/ui/dialog.css', level06)).toEqual(['c.test.ts', boundary]);
  expect(found('docs/a.webp', 'packages/levels/README.md', 'scripts/check-quick.ts')).toEqual([]);
});
it('关号写几个都行，写错了说清楚；默认和 origin/main 比', () => {
  expect(readArguments(['5', '11'])).toEqual({ levels: [5, 11], base: 'origin/main' }); expect(readArguments(['--base', 'main~1', '6'])).toEqual({ levels: [6], base: 'main~1' });
  for (const wrong of ['12', '0', 'level-05', '--base']) expect(() => readArguments([wrong])).toThrow(`看不懂“${wrong}”`);
});
it('名单里的长测试都还在，每份都写了是第几关', () => {
  for (const [file, levels] of Object.entries(LONG_TESTS)) { expect(existsSync(file), file).toBe(true); expect(levels.length, file).toBeGreaterThan(0); }
});
