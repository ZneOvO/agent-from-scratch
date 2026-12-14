import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  root: 'apps/web',
  plugins: [react()],
  resolve: { alias: { '@agent-learning/contracts': fileURLToPath(new URL('./packages/contracts/src/index.ts', import.meta.url)) } },
  server: { port: 5173, strictPort: true, proxy: { '/api': 'http://127.0.0.1:3000' } },
  build: { outDir: '../../dist/web', emptyOutDir: true }
});
