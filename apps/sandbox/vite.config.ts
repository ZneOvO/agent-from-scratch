// 测试沙箱自己的 Vite 配置。平时不用单独启动：根目录的 vite.config.ts 里的 sandboxCompanion 会在
// dev、preview 时在主站端口加一的地方开它，build 时把它构建到主站输出目录旁边（dist/web → dist/web-sandbox）。
import { createReadStream } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import { SANDBOX_CSP, SANDBOX_LOCAL_FRAME_ANCESTORS } from './csp.ts';

/** Pyodide 运行要的文件，放在沙箱的 /pyodide/ 下。都来自 npm 的 pyodide 包，不从别的地方下载。 */
export const PYODIDE_FILES = Object.freeze(['pyodide.mjs', 'pyodide.asm.mjs', 'pyodide.asm.wasm', 'python_stdlib.zip', 'pyodide-lock.json']);
const TYPES: Record<string, string> = { '.mjs': 'text/javascript', '.wasm': 'application/wasm', '.zip': 'application/zip', '.json': 'application/json' };
const pyodideDir = () => dirname(createRequire(import.meta.url).resolve('pyodide/package.json'));

function pyodideAssets(): Plugin {
  return {
    name: 'agent-learning-pyodide-assets',
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const name = /^\/pyodide\/([^/?#]+)/.exec(request.url ?? '')?.[1];
        if (!name || !PYODIDE_FILES.includes(name)) { next(); return; }
        response.setHeader('Content-Type', TYPES[name.slice(name.lastIndexOf('.'))] ?? 'application/octet-stream');
        response.setHeader('X-Content-Type-Options', 'nosniff');
        createReadStream(join(pyodideDir(), name)).on('error', next).pipe(response);
      });
    },
    async generateBundle() {
      for (const name of PYODIDE_FILES) this.emitFile({ type: 'asset', fileName: `pyodide/${name}`, source: await readFile(join(pyodideDir(), name)) });
    },
  };
}

const csp: Plugin = {
  name: 'agent-learning-sandbox-csp',
  transformIndexHtml: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: SANDBOX_CSP }, injectTo: 'head-prepend' }],
};
const headers = { 'Content-Security-Policy': `${SANDBOX_CSP}; ${SANDBOX_LOCAL_FRAME_ANCESTORS}`, 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' };

export default defineConfig({
  root: dirname(fileURLToPath(import.meta.url)),
  // 根目录没有 public，也不要把主站的 public 带进来。
  publicDir: false,
  // 和主站的开发服务器同时开，各用各的依赖缓存，不互相覆盖。
  cacheDir: '../../node_modules/.vite-sandbox',
  plugins: [csp, pyodideAssets()],
  worker: { format: 'es' },
  server: { host: '127.0.0.1', port: 5174, strictPort: true, headers },
  preview: { host: '127.0.0.1', port: 4174, strictPort: true, headers },
  build: { outDir: '../../dist/web-sandbox', emptyOutDir: true, target: 'es2023' },
});
