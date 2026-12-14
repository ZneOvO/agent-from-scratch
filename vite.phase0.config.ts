// 阶段 0 技术验证页面的构建配置。只服务 apps/web/phase0，不影响正式构建（vite.config.ts）。
// 这里把引擎里只能在 Node 里跑的几处换成浏览器替身。替换清单就是阶段 1 要正式改掉的地方。
import { defineConfig, type Connect, type Plugin } from 'vite';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const root = dirname(fileURLToPath(import.meta.url));
const shim = (name: string) => resolve(root, 'apps/web/phase0/shims', name);
const integrations = (name: string) => resolve(root, 'packages/integrations/src', name);
const moduleSwaps = new Map([[integrations('network'), shim('network.ts')], [integrations('webpage'), shim('webpage.ts')]]);

/** 整个模块换掉：node:crypto、integrations 的 network.ts 和 webpage.ts。 */
function swapNodeModules(): Plugin {
  return { name: 'phase0-swap-node-modules', enforce: 'pre', resolveId(source, importer) {
    if (source === 'node:crypto') return shim('node-crypto.ts');
    if (!importer || !source.startsWith('.') || importer.startsWith(shim(''))) return null;
    return moduleSwaps.get(resolve(dirname(importer), source).replace(/\.ts$/, '')) ?? null;
  } };
}
/** 源码里的两处小改写：`Buffer.xxx` 改用替身，`.unref()` 改成有这个方法才调用。 */
function patchNodeGlobals(log: Set<string>): Plugin {
  return { name: 'phase0-patch-node-globals', enforce: 'pre', transform(code, id) {
    const file = id.split('?')[0]!;
    if (!file.startsWith(resolve(root, 'packages')) || !file.endsWith('.ts')) return null;
    let next = code.replace(/\.unref\(\)/g, '.unref?.()');
    if (/\bBuffer\./.test(next)) next = `import { Buffer } from ${JSON.stringify(shim('buffer.ts'))};\n${next}`;
    if (next === code) return null;
    log.add(file.slice(root.length + 1));
    return { code: next, map: null };
  } };
}
/** 检查 4a 用的慢速流：每 400 毫秒一条 Chat Completions 分片，共约 40 秒。不联网，不需要 key。 */
const slowStream: Connect.NextHandleFunction = (request, response, next) => {
  if (request.url?.split('?')[0] !== '/slow-stream') { next(); return; }
  response.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', 'x-accel-buffering': 'no' });
  let sent = 0;
  const timer = setInterval(() => {
    if (sent < 100) response.write(`data: ${JSON.stringify({ choices: [{ index: 0, delta: { content: `${++sent}\n` }, finish_reason: null }] })}\n\n`);
    else { clearInterval(timer); response.end('data: [DONE]\n\n'); }
  }, 400);
  request.on('close', () => clearInterval(timer));
};
function slowStreamServer(): Plugin {
  return { name: 'phase0-slow-stream', configureServer(server) { server.middlewares.use(slowStream); }, configurePreviewServer(server) { server.middlewares.use(slowStream); } };
}

export const patchedFiles = new Set<string>();
export const phase0Plugins = () => [swapNodeModules(), patchNodeGlobals(patchedFiles), slowStreamServer()];
export const phase0Alias = { '@agent-learning/contracts': resolve(root, 'packages/contracts/src/index.ts') };

export default defineConfig({
  root: 'apps/web/phase0',
  plugins: phase0Plugins(),
  resolve: { alias: phase0Alias },
  server: { port: 5174, strictPort: true },
  preview: { port: 5174, strictPort: true },
  build: { outDir: '../../../dist/phase0', emptyOutDir: true, target: 'es2023' }
});
