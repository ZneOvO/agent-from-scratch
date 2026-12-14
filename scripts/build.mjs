import { writeFile } from 'node:fs/promises';
import { build as buildWeb } from 'vite';
import { bundleServer, SERVER_RUNTIME_PACKAGES } from './server-bundle.mjs';

await buildWeb();
await bundleServer({ entryPoints: ['apps/server/src/index.ts'], outfile: 'dist/server/index.js', sourcemap: true });
// The Windows package copies only these packages (and their dependencies) into app/node_modules.
await writeFile('dist/server/runtime-packages.json', JSON.stringify({ packages: SERVER_RUNTIME_PACKAGES }, null, 2) + '\n');
