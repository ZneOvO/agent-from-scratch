import { defineConfig, mergeConfig } from 'vite';
import { fileURLToPath } from 'node:url';
import root from '../../../../../../vite.config.ts';
export default mergeConfig(root, defineConfig({
  server: { port: 5183, strictPort: true, proxy: { '/api': { target: 'http://127.0.0.1:3198', changeOrigin: false }, '/fixture-details': { target: 'http://127.0.0.1:3198', changeOrigin: false } } },
  build: { outDir: '../../dist/component-details-harness', rollupOptions: { input: fileURLToPath(new URL('./details.html', import.meta.url)) } },
}));
