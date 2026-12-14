// 依赖边界检查。corepack pnpm lint 会运行它。
// 1. packages/contracts/src 只能导入 zod 和同目录文件。
// 2. 要在浏览器里跑的代码不能导入 Node 模块，也不能导入桌面版后端和各包里只给 Node 用的目录。
// 3. "正式来源"登记处（packages/integrations/src/real-host.ts）只有两个正式宿主入口可以导入。
import { readdir, readFile } from 'node:fs/promises';
import { builtinModules } from 'node:module';
import { dirname, join, posix, relative, resolve, sep } from 'node:path';

const root = process.cwd();
const slash = file => file.split(sep).join('/');
async function files(dir) {
  let entries;
  try { entries = await readdir(dir, { withFileTypes: true }); } catch { return []; }
  return (await Promise.all(entries.filter(e => e.name !== 'node_modules').map(e => e.isDirectory() ? files(join(dir, e.name)) : [slash(join(dir, e.name))]))).flat();
}
const isCode = file => /\.(?:ts|tsx|mts|mjs|js|jsx)$/.test(file);
function imports(content) {
  return [...content.matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*|\brequire\s*\(\s*)['"]([^'"\n]+)['"]/g)].map(match => match[1]);
}
/** 相对路径解析成仓库内的路径；包名原样返回。 */
function target(file, specifier) {
  return specifier.startsWith('.') ? slash(relative(root, resolve(root, dirname(file), specifier))) : specifier;
}

const diagnostics = [];

// 1
for (const file of await files('packages/contracts/src')) {
  for (const specifier of imports(await readFile(file, 'utf8'))) {
    if (specifier !== 'zod' && !specifier.startsWith('./')) diagnostics.push(`${file}: shared contracts cannot import ${specifier}`);
  }
}

// 2
const packages = (await readdir('packages', { withFileTypes: true })).filter(e => e.isDirectory()).map(e => e.name);
const browserRoots = [...packages.map(name => `packages/${name}/src`), 'packages/levels/server', 'apps/web/src', 'apps/web/phase0'];
// apps/web/src 里的测试、端到端用例和验证脚手架在 Node 里跑，不进浏览器包。
const nodeSideInWeb = file => /\.(?:test|spec)\.[a-z]+$/.test(file) || /\/(?:harness|e2e)\//.test(file);
const nodePackages = new Set(['undici', 'jsdom', 'fastify', 'tsx', 'vite', 'vitest', 'playwright', '@playwright/test', '@mozilla/readability', ...builtinModules]);
const nodeOnlyDirectory = /^(?:apps\/server|scripts|tests|packages\/[^/]+\/(?:node|testing|tests|scripts))(?:\/|$)/;
let browserFiles = 0;
for (const directory of browserRoots) {
  for (const file of await files(directory)) {
    if (!isCode(file) || (file.startsWith('apps/web/src/') && nodeSideInWeb(file))) continue;
    browserFiles++;
    for (const specifier of imports(await readFile(file, 'utf8'))) {
      const resolved = target(file, specifier);
      const bare = specifier.startsWith('@') ? specifier.split('/').slice(0, 2).join('/') : specifier.split('/')[0];
      if (specifier.startsWith('node:') || (!specifier.startsWith('.') && nodePackages.has(bare))) diagnostics.push(`${file}: 浏览器里要跑的代码不能导入 Node 模块 ${specifier}`);
      else if (specifier.startsWith('.') && nodeOnlyDirectory.test(resolved)) diagnostics.push(`${file}: 浏览器里要跑的代码不能导入只给 Node 用的 ${posix.normalize(resolved)}`);
    }
  }
}

// 3
const registry = 'packages/integrations/src/real-host';
const mayRegister = new Set(['packages/integrations/src/index.ts', 'packages/integrations/node/index.ts']);
for (const directory of ['apps', 'packages', 'tests', 'scripts']) {
  for (const file of await files(directory)) {
    if (!isCode(file) || mayRegister.has(file)) continue;
    for (const specifier of imports(await readFile(file, 'utf8'))) {
      if (target(file, specifier).replace(/\.ts$/, '') === registry) diagnostics.push(`${file}: 只有正式宿主入口可以导入 ${registry}`);
    }
  }
}

if (diagnostics.length) { console.error(diagnostics.join('\n')); process.exitCode = 1; }
else console.log(`依赖边界检查通过：contracts 只依赖 zod；${browserFiles} 个浏览器侧文件没有导入 Node 模块或后端代码；正式来源登记处只有宿主入口在用。`);
