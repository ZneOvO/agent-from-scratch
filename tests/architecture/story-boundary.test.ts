// 台词和模型回复分得开，靠依赖方向守住：会发请求、会存记录的代码碰不到 story，story 也碰不到它们。
import { readFile, readdir } from 'node:fs/promises';
import { existsSync, statSync } from 'node:fs';
import { posix } from 'node:path';
import { expect, it } from 'vitest';

const story = 'apps/web/src/story/';
async function files(directory: string): Promise<string[]> {
  const entries = await readdir(directory, { withFileTypes: true });
  return (await Promise.all(entries.filter(entry => entry.name !== 'node_modules').map(entry => entry.isDirectory() ? files(`${directory}/${entry.name}`) : [`${directory}/${entry.name}`]))).flat().filter(file => /\.(?:ts|tsx|mts|mjs|js)$/.test(file));
}
async function imports(file: string): Promise<string[]> {
  const found = [...(await readFile(file, 'utf8')).matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*)['"]([^'"\n]+)['"]/g)].map(match => match[1]!);
  return found.map(name => {
    if (!name.startsWith('.')) return name;
    const base = posix.join(posix.dirname(file), name);
    return [base, `${base}.ts`, `${base}.tsx`, `${base}/index.ts`, `${base}/index.tsx`].find(path => existsSync(path) && statSync(path).isFile()) ?? base;
  });
}
/** 从这些文件出发，直接和间接导入到的全部仓库内文件。 */
async function reachable(from: string[]): Promise<Set<string>> {
  const seen = new Set(from);
  for (const file of seen) for (const next of await imports(file)) if (existsSync(next) && /\.tsx?$/.test(next)) seen.add(next);
  return seen;
}

it('运行引擎、关卡包、本地后端和演示脚本都不导入台词，间接的也不行', async () => {
  const guarded = [...await files('packages'), ...await files('apps/web/src/local-backend'), 'apps/web/src/demo/script.ts', 'apps/web/src/demo/director.ts'];
  expect(guarded.length).toBeGreaterThan(100);
  const reached = await reachable(guarded);
  // 确认真的顺着导入往外走了，不是一个都没解析到。
  expect(reached).toContain('apps/web/src/workspace/session-store.ts');
  expect([...reached].filter(file => file.startsWith(story))).toEqual([]);
});

it('story 只用 React、自己和基础界面，拿不到模型回复，也发不出请求', async () => {
  const own = (await files(story.slice(0, -1))).filter(file => !file.startsWith(`${story}preview/`));
  expect(own).toContain(`${story}EmployeeCard.tsx`);
  for (const file of own) {
    for (const name of await imports(file)) expect(name === 'react' || name.startsWith(story) || name.startsWith('apps/web/src/ui/'), `${file} 导入了 ${name}`).toBe(true);
    expect(await readFile(file, 'utf8'), file).not.toMatch(/\bfetch\b|indexedDB|BroadcastChannel|dispatchEvent/);
  }
});

it('别处只能从 story 的入口导入，入口不给出台词文字', async () => {
  const others = (await files('apps/web')).filter(file => !file.startsWith(story) && !/\/tests\/|\.test\./.test(file));
  for (const file of others) for (const name of await imports(file)) if (name.startsWith(story)) expect(name, file).toBe(`${story}index.ts`);
  const entry = await readFile(`${story}index.ts`, 'utf8');
  expect(entry).not.toMatch(/reactionFor|sceneFor|chatFor|level-06|export \*/);
});
