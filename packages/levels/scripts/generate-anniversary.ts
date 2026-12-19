// 生成第十一关的五份题：把 packages/levels/src/anniversary-sets.ts 照每份题的数生成的文件写进
// packages/levels/materials/anniversary/<题>/（morning/ 上午底稿，noon/ 中午换进来的三个文件，set.json 这份题的数和站长的话）。
// 改了 anniversary-sets.ts 就重新跑一次：
//   corepack pnpm exec tsx packages/levels/scripts/generate-anniversary.ts
// packages/levels/tests/anniversary-sets.test.ts 核对两边一字不差。测试结果对不对，apps/sandbox/tests/anniversary-sets.test.ts 在 Pyodide 里核对。
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ANNIVERSARY_SET_IDS } from '@agent-learning/contracts';
import { anniversaryMaterials } from '../src/anniversary-sets';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'materials', 'anniversary');
for (const id of ANNIVERSARY_SET_IDS) {
  const directory = join(root, id);
  rmSync(directory, { recursive: true, force: true });
  for (const [path, text] of Object.entries(anniversaryMaterials(id))) {
    const file = join(directory, ...path.split('/'));
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, text, 'utf8');
  }
  console.log(`写好了 ${id}`);
}
