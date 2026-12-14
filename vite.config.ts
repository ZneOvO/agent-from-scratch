import { defineConfig } from 'vite';
import type { Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';

// `--mode web` 是纯网页版：页面用自己的本地后端回答 /api/v1，不需要课程服务（`pnpm dev:web`）。
// 其他模式照旧走课程服务：`pnpm dev`、桌面版的构建、各个测试服务都不用改。
// 写成插件，是因为别的配置文件会把这份配置当作对象来合并，不能改成函数形式。
const backendMode: Plugin = {
  name: 'agent-backend-mode',
  config: (_config, { mode }) => ({ define: { 'import.meta.env.VITE_AGENT_BACKEND': JSON.stringify(mode === 'web' ? 'local' : 'server') } }),
};

export default defineConfig({
  root: 'apps/web',
  plugins: [react(), backendMode],
  resolve: { alias: { '@agent-learning/contracts': fileURLToPath(new URL('./packages/contracts/src/index.ts', import.meta.url)) } },
  server: { port: 5173, strictPort: true, proxy: { '/api': 'http://127.0.0.1:3000' } },
  build: { outDir: '../../dist/web', emptyOutDir: true }
});
