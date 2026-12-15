import { defineConfig } from 'vite';
import type { Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';

/**
 * 构建时写进 index.html 的内容安全策略。脚本、样式、图片、录像都只能来自本站。
 * connect-src 在这里先放到"本站和任意 https"，页面启动后马上收紧到默认名单里的模型服务和学习者信任的地址
 * （apps/web/src/local-backend/endpoint-policy.ts）。静态页面里没法预先知道学习者会信任哪个地址。
 * 开发服务器不加这一条：Vite 的热更新要往页面里插内联脚本。收紧 connect-src 的那一步开发时也有。
 */
export const CONTENT_SECURITY_POLICY = [
  "default-src 'none'", "script-src 'self'", "style-src 'self'", "img-src 'self' data:", "media-src 'self'", "font-src 'self'",
  "connect-src 'self' https:", "base-uri 'none'", "form-action 'none'",
].join('; ');
const contentSecurityPolicy: Plugin = {
  name: 'content-security-policy', apply: 'build',
  transformIndexHtml: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CONTENT_SECURITY_POLICY }, injectTo: 'head-prepend' }],
};

export default defineConfig({
  root: 'apps/web',
  plugins: [react(), contentSecurityPolicy],
  resolve: { alias: { '@agent-learning/contracts': fileURLToPath(new URL('./packages/contracts/src/index.ts', import.meta.url)) } },
  server: { host: '127.0.0.1', port: 5173, strictPort: true },
  preview: { host: '127.0.0.1', port: 4173, strictPort: true },
  build: { outDir: '../../dist/web', emptyOutDir: true }
});
