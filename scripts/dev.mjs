import { spawn } from 'node:child_process';
import { createServer } from 'vite';
import { fileURLToPath } from 'node:url';

const child = spawn(process.execPath, [fileURLToPath(import.meta.resolve('tsx/cli')), 'watch', 'apps/server/src/index.ts'], { stdio: 'inherit', windowsHide: true, env: { ...process.env, NODE_ENV: 'development' } });
const vite = await createServer();
await vite.listen();
vite.printUrls();
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => { child.kill(); void vite.close().then(() => process.exit()); });
child.once('exit', () => { void vite.close(); });
