// 阶段 0 技术验证页面的构建配置。只服务 apps/web/phase0，不影响正式构建（vite.config.ts）。
// 阶段 1 之后引擎代码本身就能在浏览器里跑，这里不再做任何替换，只多提供一条慢速流给检查 4a 用。
import { defineConfig, type Connect, type Plugin } from 'vite';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const root = dirname(fileURLToPath(import.meta.url));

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

export const phase0Plugins = () => [slowStreamServer()];
export const phase0Alias = { '@agent-learning/contracts': resolve(root, 'packages/contracts/src/index.ts') };

export default defineConfig({
  root: 'apps/web/phase0',
  plugins: phase0Plugins(),
  resolve: { alias: phase0Alias },
  server: { port: 5174, strictPort: true },
  preview: { port: 5174, strictPort: true },
  build: { outDir: '../../../dist/phase0', emptyOutDir: true, target: 'es2023' }
});
