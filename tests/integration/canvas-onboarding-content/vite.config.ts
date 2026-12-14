import { defineConfig, mergeConfig } from 'vite';
import root from '../../../vite.config.ts';
// Preserve the page Host through the local proxy so the genuine same-origin guard stays enabled.
const fixtureProxy = { target: 'http://127.0.0.1:3193', changeOrigin: false, headers: { host: '127.0.0.1:5183' } };
export default mergeConfig(root, defineConfig({ server: { host: '127.0.0.1', port: 5183, strictPort: true, proxy: { '/api': fixtureProxy, '/fixture-': fixtureProxy } } }));
