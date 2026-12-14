import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

async function files(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  return (await Promise.all(entries.map(e => e.isDirectory() ? files(join(dir, e.name)) : [join(dir, e.name)]))).flat();
}
const diagnostics = [];
for (const file of await files('packages/contracts/src')) {
  const content = await readFile(file, 'utf8');
  for (const match of content.matchAll(/(?:from\s*|import\s*)['"]([^'"]+)['"]/g)) {
    const specifier = match[1];
    if (specifier !== 'zod' && !specifier.startsWith('./')) diagnostics.push(`${file}: shared contracts cannot import ${specifier}`);
  }
}
if (diagnostics.length) { console.error(diagnostics.join('\n')); process.exitCode = 1; }
else console.log('Shared contracts dependency boundary passed.');
