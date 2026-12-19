import { build, createServer, defineConfig, loadEnv, preview } from 'vite';
import type { Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** 本机开发和预览时，测试沙箱开在主站端口加一（apps/web/src/local-backend/sandbox-client.ts 的 sandboxOrigin）。 */
const LOCAL_SANDBOX_FRAMES = 'http://127.0.0.1:* http://localhost:*';

/**
 * 构建时写进 index.html 的内容安全策略。脚本、样式、图片、录像都只能来自本站。
 * connect-src 在这里先放到"本站和任意 https"，页面启动后马上收紧到默认名单里的模型服务和学习者信任的地址
 * （apps/web/src/local-backend/endpoint-policy.ts）。静态页面里没法预先知道学习者会信任哪个地址。
 * frame-src 只许第九关的测试沙箱：部署时是 VITE_SANDBOX_ORIGIN，本机是 127.0.0.1 和 localhost 的端口。
 * 开发服务器不加这一条：Vite 的热更新要往页面里插内联脚本。收紧 connect-src 的那一步开发时也有。
 */
export function contentSecurityPolicy(frameSources: string): string {
  return [
    "default-src 'none'", "script-src 'self'", "style-src 'self'", "img-src 'self' data:", "media-src 'self'", "font-src 'self'",
    "connect-src 'self' https:", `frame-src ${frameSources}`, "base-uri 'none'", "form-action 'none'",
  ].join('; ');
}
const contentSecurityPolicyTag = (frameSources: string): Plugin => ({
  name: 'content-security-policy', apply: 'build',
  transformIndexHtml: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: contentSecurityPolicy(frameSources) }, injectTo: 'head-prepend' }],
});

const sandboxConfigFile = fileURLToPath(new URL('./apps/sandbox/vite.config.ts', import.meta.url));
/**
 * 第九关的测试沙箱（apps/sandbox）跟着主站走，不用另开命令：
 * dev、preview 时在主站端口加一开它；build 时把它构建到主站输出目录旁边，名字加 -sandbox（dist/web → dist/web-sandbox）。
 * 部署时把那个目录放到另一个子域名，构建主站前设 VITE_SANDBOX_ORIGIN，见 apps/sandbox/README.md。
 */
function sandboxCompanion(): Plugin {
  let outDir = '', command: 'build' | 'serve' = 'serve';
  return {
    name: 'agent-learning-sandbox-companion',
    configResolved(config) { outDir = resolve(config.root, config.build.outDir); command = config.command; },
    async configureServer(server) {
      if (!server.httpServer) return;
      const sandbox = await createServer({
        configFile: sandboxConfigFile, clearScreen: false, logLevel: 'warn',
        server: { host: server.config.server.host ?? '127.0.0.1', port: (server.config.server.port ?? 5173) + 1, strictPort: true },
      });
      await sandbox.listen();
      server.config.logger.info(`  测试沙箱：http://127.0.0.1:${sandbox.config.server.port}/`);
      server.httpServer.once('close', () => void sandbox.close());
    },
    async configurePreviewServer(server) {
      const sandbox = await preview({
        configFile: sandboxConfigFile, clearScreen: false, logLevel: 'warn', build: { outDir: `${outDir}-sandbox` },
        preview: { host: server.config.preview.host ?? '127.0.0.1', port: (server.config.preview.port ?? 4173) + 1, strictPort: true },
      });
      server.httpServer.once('close', () => void sandbox.httpServer.close());
    },
    async closeBundle() {
      if (command !== 'build') return;
      await build({ configFile: sandboxConfigFile, clearScreen: false, logLevel: 'warn', build: { outDir: `${outDir}-sandbox`, emptyOutDir: true } });
    },
  };
}

export default defineConfig(({ mode }) => {
  const sandboxOrigin = loadEnv(mode, fileURLToPath(new URL('./apps/web', import.meta.url)), 'VITE_')['VITE_SANDBOX_ORIGIN']?.trim();
  return {
    root: 'apps/web',
    plugins: [react(), contentSecurityPolicyTag(sandboxOrigin || LOCAL_SANDBOX_FRAMES), sandboxCompanion()],
    resolve: { alias: { '@agent-learning/contracts': fileURLToPath(new URL('./packages/contracts/src/index.ts', import.meta.url)) } },
    server: { host: '127.0.0.1', port: 5173, strictPort: true },
    preview: { host: '127.0.0.1', port: 4173, strictPort: true },
    build: { outDir: '../../dist/web', emptyOutDir: true },
  };
});
